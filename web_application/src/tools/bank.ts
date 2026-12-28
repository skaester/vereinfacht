import type { Access } from '@/tools/server';
import { fetchPermissions } from '@/tools/access';
import { readData, requestApi } from '@/tools/server';
import { may } from '@/utils/may';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Connection to a Hibiscus Payment-Server in the private "bank" network.
 * Hibiscus holds the bank credentials, this app never sees the PIN.
 */
const DATA_DIR = process.env.TOOLS_DATA_DIR || '/data';
const URL_BASE = process.env.HIBISCUS_URL || '';
const PASSWORD = process.env.HIBISCUS_PASSWORD || '';
const CLUB = process.env.HIBISCUS_CLUB_ID || '';
const TAN_SECRET = process.env.HIBISCUS_TAN_SECRET || '';
const TAN_WAIT = 4.5 * 60_000;
const RUN_LIMIT = 20 * 60_000;

export type Status = 'laeuft' | 'gesendet' | 'unklar' | 'fehler';
type Entry = {
    id: string;
    time: string;
    due: string;
    count: number;
    sum: number;
    status: Status;
    message: string;
};
type Tan = {
    id: number;
    text: string;
    type: string;
    payload: string;
    until: number;
    answer: (tan: string | null) => void;
};
export type Item = {
    iban: string;
    name: string;
    cents: number;
    purpose: string;
    mandate: string;
    signed: string;
};
export type Order = {
    id: string;
    account: string;
    due: string;
    creditorId: string;
    items: Item[];
};

/** Fetching transactions. Lost on a restart, then it is simply done again. */
export type Fetching = {
    status: 'laeuft' | 'fertig' | 'fehler';
    message: string;
    accounts: { title: string; added: number; known: number }[];
};

// Route handlers are bundled separately, so shared state lives on globalThis
const state = ((globalThis as any).__toolsBank ??= {
    tan: null,
    tanCount: 0,
    running: null,
    fetching: null,
}) as {
    tan: Tan | null;
    tanCount: number;
    running: string | null;
    fetching: Fetching | null;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const ALLOWED_FOR = 60_000;
const allowed = new Map<string, number>();

/**
 * Bank access belongs to exactly one club and needs access to its finances.
 * Returns null when the API gave no clear answer. It only accepts 60 requests
 * per minute and user, so a positive answer is kept for a moment.
 */
export async function bankAllowed(access: Access): Promise<boolean | null> {
    if (!URL_BASE || !PASSWORD || !CLUB || access.clubId !== CLUB) return false;

    const now = Date.now();
    allowed.forEach((until, token) => until < now && allowed.delete(token));
    if (allowed.has(access.token)) return true;

    const { status, access: permissions } = await fetchPermissions(
        access.token,
    );

    if (permissions) {
        const ok =
            may(permissions, 'view tools') &&
            may(permissions, 'view financeAccounts');
        if (ok) allowed.set(access.token, now + ALLOWED_FOR);
        return ok;
    }

    return [401, 403, 404].includes(status) ? false : null;
}

/* ---------- Hibiscus ---------- */
async function hibiscus(pathname: string, init: RequestInit = {}) {
    const response = await fetch(URL_BASE + pathname, {
        ...init,
        headers: {
            ...(init.headers as Record<string, string>),
            Authorization: `Basic ${Buffer.from(`admin:${PASSWORD}`).toString('base64')}`,
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(20_000),
    });

    if (!response.ok)
        throw new Error(`Hibiscus antwortet mit ${response.status}`);

    return Buffer.from(await response.arrayBuffer()).toString('utf8');
}

const escape = (value: string) =>
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const unescape = (value: string) =>
    value
        .replace(/&#x([0-9a-f]+);/gi, (_, n) =>
            String.fromCodePoint(parseInt(n, 16)),
        )
        .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, '&');

function encode(value: unknown): string {
    if (typeof value === 'number')
        return `<value><double>${value.toFixed(2)}</double></value>`;
    if (Array.isArray(value)) {
        return `<value><array><data>${value.map(encode).join('')}</data></array></value>`;
    }
    if (value && typeof value === 'object') {
        const members = Object.entries(value)
            .map(
                ([key, entry]) =>
                    `<member><name>${key}</name>${encode(entry)}</member>`,
            )
            .join('');
        return `<value><struct>${members}</struct></value>`;
    }

    return `<value><string>${escape(String(value))}</string></value>`;
}

/** Small XML-RPC parser: tags become nested values, everything else is text. */
export function decode(xml: string): any {
    const tokens = xml.match(/<[^>]+>|[^<]+/g) ?? [];
    let at = 0;
    const name = (token: string) =>
        token.replace(/^<\/?|\/?>$|\s.*$/g, '').replace(/^.*:/, '');

    function skipTo(...tags: string[]) {
        while (at < tokens.length && !tags.includes(tokens[at])) at++;
    }
    function value(): any {
        at++; // <value>
        let text = '';
        while (at < tokens.length && !tokens[at].startsWith('<'))
            text += tokens[at++];
        const tag = tokens[at] ?? '';
        if (tag === '</value>') {
            at++;
            return unescape(text);
        }
        let result: any = null;
        const type = name(tag);
        at++;
        if (tag.endsWith('/>')) {
            result = type === 'string' ? '' : null;
        } else if (type === 'struct') {
            result = {};
            for (;;) {
                skipTo('<member>', '</struct>');
                if (tokens[at] !== '<member>') break;
                skipTo('<name>');
                const key = unescape(tokens[at + 1]);
                skipTo('<value>', '<value/>');
                if (tokens[at] === '<value/>') at++;
                else result[key] = value();
            }
            at++;
        } else if (type === 'array') {
            result = [];
            for (;;) {
                skipTo('<value>', '</array>');
                if (tokens[at] !== '<value>') break;
                result.push(value());
            }
            at++;
        } else {
            result = '';
            while (at < tokens.length && !tokens[at].startsWith('</'))
                result += tokens[at++];
            result = unescape(result);
            if (['i4', 'int', 'double'].includes(type)) result = Number(result);
            at++;
        }
        skipTo('</value>');
        at++;

        return result;
    }

    const fault = xml.includes('<fault>');
    skipTo('<value>');
    const result = at < tokens.length ? value() : null;

    if (fault) {
        const text = String(result?.faultString ?? 'Unbekannter Fehler');
        throw new Error(text.replace(/^(\w+\.)+\w*Exception: */g, ''));
    }

    return result;
}

async function rpc(method: string, ...params: unknown[]) {
    return decode(
        await hibiscus('/xmlrpc/', {
            method: 'POST',
            headers: { 'Content-Type': 'text/xml; charset=utf-8' },
            body:
                `<?xml version="1.0" encoding="UTF-8"?><methodCall><methodName>hibiscus.xmlrpc.${method}</methodName><params>` +
                `${params.map((param) => `<param>${encode(param)}</param>`).join('')}</params></methodCall>`,
        }),
    );
}

const isRunning = async () =>
    /<b>Synchronisierung l\S*uft\.\.\.<\/b>/.test(
        await hibiscus('/hibiscus/index.html'),
    );

type LogLine = { level: string; text: string; date: string };

/** Newest first. */
const readLog = async (count: number) =>
    JSON.parse(await hibiscus(`/webadmin/rest/log/last/${count}`)) as LogLine[];

/** Messages since the job was created. */
async function bankMessages() {
    try {
        const lines = await readLog(400);
        const start = lines.findIndex((line) =>
            String(line.text).startsWith('created bundle transfer'),
        );

        return describe(lines.slice(0, start < 0 ? 0 : start));
    } catch {
        return '';
    }
}

/** What went wrong, in the words of the bank if possible. */
function describe(recent: LogLine[]) {
    try {
        if (recent.some((line) => /\b3956\b/.test(String(line.text)))) {
            return 'Die Freigabe lag der Bank noch nicht vor.';
        }
        const texts = recent
            .filter((line) => line.level === 'ERROR')
            .map((line) => unescape(String(line.text)).split('\n')[0])
            // Drop the Java origin that Hibiscus appends
            .map((text) => text.replace(/\s*\borg\.kapott\.\S+\(.*$/, ''));
        // The bank's own words help most, technical messages only without them
        const bank = texts
            .map(
                (text) =>
                    text
                        .match(
                            /(?:Meldung der Bank: *)?\b(9\d{3}: ?[^(]+)/,
                        )?.[1]
                        ?.trim() ?? '',
            )
            .filter(Boolean);

        return Array.from(new Set(bank.length ? bank : texts))
            .slice(0, 3)
            .map((text) => text.slice(0, 200))
            .join(' · ');
    } catch {
        return '';
    }
}

/* ---------- Journal: what was handed to the bank, survives restarts ---------- */
const journalFile = path.join(DATA_DIR, `bank-${CLUB || '0'}.json`);

async function readJournal(): Promise<Entry[]> {
    try {
        return JSON.parse(await readFile(journalFile, 'utf8'));
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
        throw error;
    }
}

let writing: Promise<unknown> = Promise.resolve();

function record(entry: Entry) {
    const result = writing.then(async () => {
        const list = (await readJournal()).filter(
            (other) => other.id !== entry.id,
        );
        await mkdir(DATA_DIR, { recursive: true });
        await writeFile(
            `${journalFile}.tmp`,
            JSON.stringify([...list, entry]),
            {
                mode: 0o600,
            },
        );
        await rename(`${journalFile}.tmp`, journalFile);
    });
    writing = result.catch(() => null);

    return result;
}

/* ---------- Sending ---------- */
const findJob = async (id: string) =>
    ((await rpc('sepasammellastschrift.find', {})) as any[]).find(
        (job) => job.name === id,
    );

/** Decides the outcome. Unsent jobs are removed so they can never be sent later unattended. */
async function settle(entry: Entry) {
    const job = await findJob(entry.id);

    if (job?.ausgefuehrt === 'true') {
        return record({ ...entry, status: 'gesendet', message: '' });
    }

    const messages = await bankMessages();
    if (job) await rpc('sepasammellastschrift.delete', String(job.id));

    return record({ ...entry, status: 'unklar', message: messages });
}

const postForm = (pathname: string, form: Record<string, string>) =>
    hibiscus(pathname, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(form).toString(),
    });

const execute = () => postForm('/hibiscus/index.html', { action: 'execute' });

/**
 * Chooses what the next synchronisation does with an account. Debits and
 * transactions never run together: fetching cannot send a debit by accident.
 */
async function choose(
    account: string,
    ...parts: ('sepalast' | 'umsatz' | 'saldo' | 'camt')[]
) {
    const url = `/hibiscus/account.html?id=${encodeURIComponent(account)}`;
    // Hibiscus would list old transactions twice if the format changed later
    const camt = (await hibiscus(url))
        .match(/<input[^>]*>/g)
        ?.some(
            (input) => /name="camt"/.test(input) && /\bchecked\b/.test(input),
        );

    return postForm(url, {
        action: 'store',
        id: account,
        ...(camt ? { camt: '1' } : {}),
        ...Object.fromEntries(parts.map((part) => [part, '1'])),
    });
}

async function listAccounts() {
    return ((await rpc('konto.find')) as any[]).map((account) => ({
        id: String(account.id),
        iban: String(account.iban || ''),
        name: String(account.bezeichnung || ''),
    }));
}

async function run(entry: Entry) {
    const start = Date.now();
    try {
        await execute();

        for (let idle = 0; idle < 3 && Date.now() - start < RUN_LIMIT;) {
            await sleep(2000);
            idle = (await isRunning()) ? 0 : idle + 1;
            if ((await findJob(entry.id))?.ausgefuehrt === 'true') break;
        }
        await settle(entry);
    } catch (error) {
        // Stays "laeuft" in the journal, so status() tries to settle it again
        console.error('Hibiscus:', (error as Error).message);
    } finally {
        state.running = null;
    }
}

export async function send(
    access: Access,
    order: Order,
): Promise<{ status: number; message?: string }> {
    const items = order.items;
    const sum = items.reduce((total, item) => total + item.cents, 0);
    const valid =
        /^[0-9a-f-]{36}$/.test(order.id) &&
        /^\d{4}-\d\d-\d\d$/.test(order.due) &&
        items.length > 0 &&
        items.every(
            (item) =>
                Number.isInteger(item.cents) &&
                item.cents > 0 &&
                /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(item.iban) &&
                /^\d{4}-\d\d-\d\d$/.test(item.signed) &&
                [item.name, item.mandate, item.purpose].every(
                    (text) => typeof text === 'string',
                ),
        );
    if (!valid)
        return { status: 400, message: 'Die Angaben sind unvollständig.' };

    // The run must already be saved, otherwise the protection against double debits is lost
    const stored = (await readData(access.clubId)).data as any;
    const saved = stored?.runs?.find(
        (other: any) => other.bank?.id === order.id,
    );
    if (!saved || saved.sum !== sum || saved.due !== order.due) {
        return {
            status: 409,
            message:
                'Der Einzug ist nicht gespeichert. Bitte die Seite neu laden.',
        };
    }

    if (state.running)
        return { status: 409, message: 'Es läuft bereits eine Übertragung.' };
    state.running = order.id;

    let started = false;
    try {
        if ((await readJournal()).some((other) => other.id === order.id)) {
            return {
                status: 409,
                message: 'Dieser Einzug wurde schon übergeben.',
            };
        }
        if (await isRunning()) {
            return {
                status: 409,
                message:
                    'Hibiscus ist gerade beschäftigt. Bitte in einer Minute erneut versuchen.',
            };
        }

        const entry: Entry = {
            id: order.id,
            time: new Date().toISOString(),
            due: order.due,
            count: items.length,
            sum,
            status: 'laeuft',
            message: '',
        };
        await record(entry);

        try {
            await choose(order.account, 'sepalast');
            await rpc('sepasammellastschrift.create', {
                name: order.id,
                konto: order.account,
                termin:
                    order.due > entry.time.slice(0, 10)
                        ? entry.time.slice(0, 10)
                        : order.due,
                targetdate: order.due,
                sequencetype: 'RCUR',
                sepatype: 'CORE',
                batchbook: 'true',
                buchungen: items.map((item, index) => ({
                    name: item.name,
                    kontonummer: item.iban,
                    betrag: item.cents / 100,
                    verwendungszweck: item.purpose,
                    endtoendid: `VF${order.id.replace(/-/g, '').slice(0, 20)}-${index + 1}`,
                    mandateid: item.mandate,
                    sigdate: item.signed,
                    creditorid: order.creditorId,
                })),
            });
        } catch (error) {
            // Not started yet, so nothing can have reached the bank
            const message = (error as Error).message;
            const job = await findJob(order.id).catch(() => null);
            if (job) await rpc('sepasammellastschrift.delete', String(job.id));
            await record({ ...entry, status: 'fehler', message });
            return { status: 422, message };
        }

        started = true;
        void run(entry);

        return { status: 202 };
    } finally {
        if (!started) state.running = null;
    }
}

/* ---------- Fetching transactions ---------- */
const plainIban = (iban: string) => iban.replace(/\s/g, '').toUpperCase();
/** "1.234,56", "1234.56" or "75": the separator depends on the language of Hibiscus. */
export function cents(amount: unknown) {
    const [, sign, whole, rest = ''] =
        /^(-?)([\d.,]*?\d)(?:[.,](\d{1,2}))?$/.exec(String(amount).trim()) ??
        [];
    if (!whole) throw new Error(`Unbekannter Betrag: ${amount}`);
    const value =
        Number(whole.replace(/[.,]/g, '')) * 100 + Number(rest.padEnd(2, '0'));

    return sign ? -value : value;
}

type Target = { id: string; bankId: string; title: string };

const listTransactions = async (account: string) =>
    (await rpc('umsatz.list', { konto_id: account })) as Record<
        string,
        string
    >[];

async function fetchNow(access: Access, targets: Target[], others: string[]) {
    const start = Date.now();
    const result: Fetching = { status: 'laeuft', message: '', accounts: [] };
    state.fetching = result;
    try {
        for (const id of others) await choose(id);
        for (const { bankId } of targets) {
            // The balance makes Hibiscus ask for recent transactions only next
            // time. So not before older ones have really arrived once.
            const has = (await listTransactions(bankId)).length > 0;
            // The newer format is only used if the bank offers it
            await choose(bankId, 'umsatz', has ? 'saldo' : 'camt');
        }
        const last = JSON.stringify((await readLog(1))[0] ?? null);
        await execute();
        for (let idle = 0; idle < 3;) {
            if (Date.now() - start > RUN_LIMIT)
                throw new Error('Die Bank hat nicht rechtzeitig geantwortet.');
            await sleep(2000);
            idle = (await isRunning()) ? 0 : idle + 1;
        }

        const lines = await readLog(2000);
        const from = lines.findIndex((line) => JSON.stringify(line) === last);
        const recent = from < 0 ? lines : lines.slice(0, from);
        const done = recent.filter((line) =>
            String(line.text).includes('umsatz list fetched successfully'),
        ).length;

        for (const target of targets) {
            const list = await listTransactions(target.bankId);
            const { status, body } = await requestApi(
                access,
                'bank-transactions',
                JSON.stringify({
                    account: Number(target.id),
                    rows: list.map((item) => ({
                        date: item.datum || item.valuta,
                        valued: item.valuta || item.datum,
                        cents: cents(item.betrag),
                        iban: item.empfaenger_konto || null,
                        name: item.empfaenger_name || null,
                        kind: item.art || null,
                        text: item.zweck || null,
                        gvc: item.gvcode || null,
                    })),
                }),
            );
            if (status !== 201) {
                throw new Error(
                    status === 401
                        ? 'Deine Anmeldung ist abgelaufen. Bitte neu anmelden und noch einmal abrufen.'
                        : `Die Umsätze konnten nicht gespeichert werden (${status}).`,
                );
            }
            result.accounts.push({
                title: target.title,
                added: body.added,
                known: body.known,
            });
        }
        if (done < targets.length) {
            throw new Error(
                describe(recent) ||
                    'Die Bank hat nicht alle Umsätze geliefert. Vielleicht fehlte die Freigabe.',
            );
        }
        state.fetching = { ...result, status: 'fertig' };
    } catch (error) {
        console.error('Hibiscus:', (error as Error).message);
        state.fetching = {
            ...result,
            status: 'fehler',
            message: (error as Error).message.slice(0, 500),
        };
    } finally {
        for (const id of [...targets.map(({ bankId }) => bankId), ...others])
            await choose(id, 'sepalast').catch(() => null);
        state.running = null;
    }
}

export async function fetchTransactions(
    access: Access,
): Promise<{ status: number; message?: string }> {
    if (state.running)
        return { status: 409, message: 'Es läuft bereits eine Übertragung.' };
    state.running = 'fetch';

    let started = false;
    try {
        const { status, body } = await requestApi(access, 'bank-transactions');
        if (status !== 200) {
            return {
                status,
                message:
                    status === 403
                        ? 'Dir fehlt die Berechtigung dafür.'
                        : 'Die Konten konnten nicht geladen werden.',
            };
        }
        if (
            (await isRunning()) ||
            (await readJournal()).some((entry) => entry.status === 'laeuft')
        ) {
            return {
                status: 409,
                message:
                    'Hibiscus ist gerade beschäftigt. Bitte in einer Minute erneut versuchen.',
            };
        }
        const accounts = await listAccounts();
        const targets = accounts.flatMap((account) => {
            const own = (
                body as { id: string; title: string; iban: string }[]
            ).find(
                (item) => item.iban && item.iban === plainIban(account.iban),
            );

            return own
                ? [{ id: own.id, bankId: account.id, title: own.title }]
                : [];
        });
        if (!targets.length) {
            return {
                status: 422,
                message: accounts.length
                    ? `Lege hier zuerst ein Bankkonto mit dieser IBAN an: ${accounts.map(({ iban }) => iban).join(' oder ')}`
                    : 'Es ist noch kein Bankzugang eingerichtet.',
            };
        }

        started = true;
        void fetchNow(
            access,
            targets,
            accounts
                .map(({ id }) => id)
                .filter((id) => !targets.some(({ bankId }) => bankId === id)),
        );

        return { status: 202 };
    } catch (error) {
        console.error('Hibiscus:', (error as Error).message);
        return {
            status: 502,
            message: 'Hibiscus ist gerade nicht erreichbar.',
        };
    } finally {
        if (!started) state.running = null;
    }
}

let settling = false;

export async function status() {
    const journal = await readJournal();
    // Left over from a restart in the middle of a transfer
    const open = journal.find(
        (entry) => entry.status === 'laeuft' && entry.id !== state.running,
    );
    if (open && !settling && !state.running) {
        settling = true;
        try {
            if (!(await isRunning())) await settle(open);
        } catch {
            // Hibiscus not ready yet, next request tries again
        } finally {
            settling = false;
        }
    }

    let accounts: { id: string; iban: string; name: string }[] | null = null;
    try {
        accounts = await listAccounts();
    } catch {
        accounts = null;
    }

    return {
        active: true,
        accounts,
        tan: pendingTan(),
        fetching: state.fetching,
        runs: (await readJournal()).slice(-20),
    };
}

/* ---------- Approval (TAN) ---------- */
export function pendingTan() {
    const tan = state.tan;

    return (
        tan && {
            id: tan.id,
            text: tan.text,
            type: tan.type,
            payload: tan.payload,
            until: tan.until,
        }
    );
}

export function answerTan(id: number, tan: string | null) {
    if (state.tan?.id !== id) return false;
    state.tan.answer(tan);

    return true;
}

export const isTanSecret = (secret: string) =>
    TAN_SECRET.length >= 32 && secret === TAN_SECRET;

/** Called by Hibiscus. Answers as soon as somebody approved in the browser. */
export async function askForTan(xml: string) {
    const params = (xml.match(/<param>[\s\S]*?<\/param>/g) ?? []).map((param) =>
        decode(param),
    );
    // Hibiscus passes either four strings or one array of four
    const [text = '', , type = 'NORMAL', payload = ''] = Array.isArray(
        params[0],
    )
        ? params[0]
        : params;

    state.tan?.answer(null);
    const answer = await new Promise<string | null>((resolve) => {
        const timer = setTimeout(() => resolve(null), TAN_WAIT);
        state.tan = {
            id: ++state.tanCount,
            text: String(text || ''),
            type: String(type),
            payload: String(payload || ''),
            until: Date.now() + TAN_WAIT,
            answer: (value) => {
                clearTimeout(timer);
                resolve(value);
            },
        };
    });
    state.tan = null;

    if (answer === null) {
        return '<?xml version="1.0" encoding="UTF-8"?><methodResponse><fault><value><struct><member><name>faultCode</name><value><int>1</int></value></member><member><name>faultString</name><value><string>Freigabe abgebrochen</string></value></member></struct></value></fault></methodResponse>';
    }

    return `<?xml version="1.0" encoding="UTF-8"?><methodResponse><params><param>${encode(answer)}</param></params></methodResponse>`;
}
