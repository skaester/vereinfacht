import type { Access } from '@/tools/server';
import { randomBytes } from 'node:crypto';
import {
    access as exists,
    readFile,
    rename,
    stat,
    writeFile,
} from 'node:fs/promises';
import path from 'node:path';

/**
 * Hands orders to the backup service that runs outside of Docker. This app
 * can only place an order and read the status, never touch the backups.
 */
const API = `${process.env.API_DOMAIN || ''}${process.env.API_PATH || ''}`;
const DIR = process.env.BACKUP_CONTROL_DIR || '/steuerung';
const REQUEST = path.join(DIR, 'auftrag/auftrag.json');
const ACTIONS = [
    'save',
    'backup',
    'list',
    'restore',
    'check',
    'update',
    'delete',
];

const allowed = new Map<string, number>();

/** 200 for super admins, otherwise the status to answer with. */
export async function backupStatusCode(access: Access) {
    const now = Date.now();
    allowed.forEach((until, token) => until < now && allowed.delete(token));
    if (allowed.has(access.token)) return 200;

    const response = await fetch(`${API}/tools/backup`, {
        headers: {
            Authorization: `Bearer ${access.token}`,
            Accept: 'application/json',
        },
        cache: 'no-store',
    }).catch(() => null);

    if (response?.ok) allowed.set(access.token, now + 60_000);

    return response && [200, 401, 403].includes(response.status)
        ? response.status
        : 503;
}

export async function readStatus() {
    const [text, alive, pending] = await Promise.all([
        readFile(path.join(DIR, 'status/status.json'), 'utf8').catch(
            () => '{}',
        ),
        stat(path.join(DIR, 'status/leben')).then(
            (s) => s.mtimeMs,
            () => 0,
        ),
        exists(REQUEST).then(
            () => true,
            () => false,
        ),
    ]);
    const status = JSON.parse(text);

    return {
        ...status,
        pending,
        // While it works, the service does not report in between
        running: !!status.busy || Date.now() - alive < 60_000,
    };
}

export async function placeOrder(body: any): Promise<{ id: string } | null> {
    if (!ACTIONS.includes(body?.action)) return null;

    const status = await readStatus();
    // Without the service the order, with its passwords, would just lie around
    if (status.pending || status.busy || !status.running) return null;

    const id = randomBytes(8).toString('hex');
    const temporary = `${REQUEST}.${id}`;
    await writeFile(temporary, JSON.stringify({ ...body, id }), {
        mode: 0o600,
    });
    await rename(temporary, REQUEST);
    // Sessions may belong to another state after a restore
    if (body.action === 'restore') allowed.clear();

    return { id };
}
