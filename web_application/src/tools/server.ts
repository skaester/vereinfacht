import { fetchPermissions } from '@/tools/access';
import { auth } from '@/utils/auth';
import { may } from '@/utils/may';
import {
    createCipheriv,
    createDecipheriv,
    createHash,
    randomBytes,
} from 'node:crypto';
import {
    mkdir,
    readdir,
    readFile,
    rename,
    rm,
    writeFile,
} from 'node:fs/promises';
import path from 'node:path';

const API = `${process.env.API_DOMAIN || ''}${process.env.API_PATH || ''}`;
const DATA_DIR = process.env.TOOLS_DATA_DIR || '/data';
const resources = ['members', 'memberships'] as const;
type Resource = (typeof resources)[number];

export type Access = { token: string; clubId: string };

export const json = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function getAccess(): Promise<Access | null> {
    const session = await auth().catch(() => null);
    const clubId = String(session?.club_id ?? '');

    return session?.accessToken && /^\d+$/.test(clubId)
        ? { token: session.accessToken, clubId }
        : null;
}

const headers = (access: Access) => ({
    Authorization: `Bearer ${access.token}`,
    Accept: 'application/vnd.api+json',
});

/**
 * All IDs the user may see. The API verifies the token and the "view"
 * permission of the resource on every call.
 */
async function listIds(access: Access, resource: Resource) {
    const response = await fetch(
        `${API}/${resource}?page[number]=1&page[size]=1`,
        { headers: headers(access), cache: 'no-store' },
    );

    if (!response.ok) {
        return { status: response.status, ids: [] as string[] };
    }

    const body = await response.json();

    return {
        status: 200,
        ids: ((body.meta?.page?.allIds ?? []) as unknown[]).map(String),
    };
}

export async function mayUse(access: Access) {
    const { status, access: permissions } = await fetchPermissions(
        access.token,
    );

    return permissions && !may(permissions, 'view tools') ? 403 : status;
}

/** Asks the add-on's part of the API, which checks the permission. */
export async function requestApi(access: Access, name: string, body?: string) {
    const response = await fetch(`${API}/tools/${name}`, {
        method: body ? 'POST' : 'GET',
        headers: {
            ...headers(access),
            Accept: 'application/json',
            ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body,
        cache: 'no-store',
    }).catch(() => null);

    return {
        status: response?.status ?? 502,
        body: (await response?.json().catch(() => null)) ?? {},
    };
}

export async function callApi(access: Access, name: string, body?: string) {
    const result = await requestApi(access, name, body);

    return json(result.body, result.status);
}

export const isResource = (value: string): value is Resource =>
    (resources as readonly string[]).includes(value);

export async function exportCsv(access: Access, resource: Resource) {
    const { status, ids: allIds } = await listIds(access, resource);

    if (status !== 200) return new Response(null, { status });

    let ids = allIds;

    // Super admins see the records of every club, but the export only accepts
    // those of the current one. The API names the others, so drop them once.
    for (let attempt = 0; attempt < 2; attempt++) {
        if (!ids.length) return new Response(null, { status: 204 });

        const form = new FormData();
        ids.forEach((id) => form.append('ids[]', id));
        form.append('resourceName', resource);

        const response = await fetch(`${API}/export/table`, {
            method: 'POST',
            body: form,
            headers: headers(access),
            cache: 'no-store',
        });

        if (response.ok) {
            return new Response(await response.text(), {
                headers: {
                    'Content-Type': 'text/csv; charset=utf-8',
                    'Cache-Control': 'no-store',
                },
            });
        }

        if (response.status !== 422 || attempt > 0) {
            return new Response(null, { status: response.status });
        }

        const text = await response.text();
        const foreign = new Set(
            (text.match(/\bids[./]\d+/g) ?? []).map((key) => +key.slice(4)),
        );

        if (!foreign.size) return new Response(null, { status: 422 });
        ids = ids.filter((_, index) => !foreign.has(index));
    }

    return new Response(null, { status: 500 });
}

type Stored = { rev: number; data: unknown };

// clubId only contains digits, see getAccess()
const fileOf = (clubId: string) => path.join(DATA_DIR, `club-${clubId}.json`);
const templateOf = (clubId: string, slot: string) =>
    path.join(DATA_DIR, `vorlage-${clubId}-${slot}.json`);

/** Uploaded letterheads and Word templates, one per slot. */
const slots = ['paper', 'word', 'single', 'multi'];
export const isSlot = (value: string) => slots.includes(value);

// The file holds IBANs and mandates, so it is encrypted (AES-256-GCM)
const KEY = process.env.TOOLS_DATA_KEY
    ? createHash('sha256').update(process.env.TOOLS_DATA_KEY).digest()
    : null;

function seal(text: string) {
    if (!KEY) return text;

    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', KEY, iv);
    const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);

    return JSON.stringify({
        enc: Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64'),
    });
}

/** Files from before the encryption are plain and stay readable. */
function open(text: string): { stored: Stored; plain: boolean } {
    const parsed = JSON.parse(text);
    if (typeof parsed.enc !== 'string') return { stored: parsed, plain: true };
    if (!KEY) throw new Error('TOOLS_DATA_KEY is missing');

    const raw = Buffer.from(parsed.enc, 'base64');
    const decipher = createDecipheriv('aes-256-gcm', KEY, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));

    return {
        stored: JSON.parse(
            decipher.update(raw.subarray(28), undefined, 'utf8') +
                decipher.final('utf8'),
        ),
        plain: false,
    };
}

async function save(clubId: string, stored: Stored, target = fileOf(clubId)) {
    await mkdir(DATA_DIR, { recursive: true });
    await writeFile(`${target}.tmp`, seal(JSON.stringify(stored)), {
        mode: 0o600,
    });
    await rename(`${target}.tmp`, target);
}

/** For files written before the encryption. */
async function encryptStored() {
    if (!KEY) return;
    const names = await readdir(DATA_DIR).catch(() => [] as string[]);

    for (const name of names) {
        const clubId = name.match(/^club-(\d+)\.json$/)?.[1];
        if (!clubId) continue;
        const { stored, plain } = open(await readFile(fileOf(clubId), 'utf8'));
        if (plain) await save(clubId, stored);
    }
}

export async function readData(clubId: string): Promise<Stored> {
    try {
        return open(await readFile(fileOf(clubId), 'utf8')).stored;
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return { rev: 0, data: null };
        }
        throw error;
    }
}

let queue: Promise<unknown> = Promise.resolve();
let started = false;

/** Encrypts older files once, in line with all other writes. */
export function encryptOnce() {
    if (!started) {
        started = true;
        queue = queue
            .then(encryptStored)
            .catch((error) => console.error(error));
    }
    return queue;
}

/** Returns the new revision, or null when someone else saved in the meantime. */
export function writeData(clubId: string, rev: number, data: unknown) {
    const result = queue.then(async () => {
        if ((await readData(clubId)).rev !== rev) return null;

        await save(clubId, { rev: rev + 1, data });

        return rev + 1;
    });
    queue = result.catch(() => null);

    return result;
}

type Mandates = Record<string, { ref?: string; signed?: string } | undefined>;

/** Which mandates differ, for the change log. */
export function mandateChanges(before: unknown, after: unknown) {
    const of = (data: unknown) =>
        ((data as { mandates?: Mandates } | null)?.mandates ?? {}) as Mandates;
    const [old, now] = [of(before), of(after)];

    return Object.keys({ ...old, ...now })
        .filter((id) => /^\d+$/.test(id))
        .flatMap((id) =>
            (
                [
                    ['mandate_reference', 'ref'],
                    ['mandate_signed_at', 'signed'],
                ] as const
            )
                .filter(
                    ([, key]) =>
                        (old[id]?.[key] || '') !== (now[id]?.[key] || ''),
                )
                .map(([field, key]) => ({
                    membership: Number(id),
                    field,
                    old: String(old[id]?.[key] || '').slice(0, 100),
                    new: String(now[id]?.[key] || '').slice(0, 100),
                })),
        );
}

export async function readTemplates(clubId: string) {
    const entries = await Promise.all(
        slots.map(async (slot) => {
            const text = await readFile(templateOf(clubId, slot), 'utf8').catch(
                () => null,
            );

            return [slot, text ? open(text).stored.data : null];
        }),
    );

    return Object.fromEntries(entries);
}

/** Stores a template, or removes it without a value. */
export function writeTemplate(clubId: string, slot: string, value: unknown) {
    const target = templateOf(clubId, slot);
    const result = queue.then(() =>
        value
            ? save(clubId, { rev: 0, data: value }, target)
            : rm(target, { force: true }),
    );
    queue = result.catch(() => null);

    return result;
}
