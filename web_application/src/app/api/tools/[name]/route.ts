import { callApi, getAccess, json } from '@/tools/server';

export const dynamic = 'force-dynamic';

// Name in the address -> name in the API
const reads: Record<string, string> = {
    mail: 'mail',
    transactions: 'transactions',
    reminder: 'reminder',
    divisions: 'divisions',
    import: 'import',
    finances: 'finances',
    'bank-transactions': 'bank-transactions',
};
const writes: Record<string, [string, number]> = {
    mail: ['mail', 3_000_000],
    'mail-file': ['mail-file', 11_600_000],
    paper: ['paper', 11_600_000],
    reminder: ['reminder', 20_000],
    import: ['import', 1_000_000],
    memberships: ['memberships', 200_000],
};

type Context = { params: Promise<{ name: string }> };

export async function GET(request: Request, { params }: Context) {
    const access = await getAccess();
    if (!access) return json({}, 401);
    const { name } = await params;

    if (!Object.hasOwn(reads, name)) return json({}, 404);

    // Only the period of an export is passed on
    const given = new URL(request.url).searchParams;
    const query = new URLSearchParams();
    for (const key of ['from', 'to']) {
        const day = given.get(key);
        if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) query.set(key, day);
    }

    return callApi(access, reads[name] + (query.size ? `?${query}` : ''));
}

export async function POST(request: Request, { params }: Context) {
    const access = await getAccess();
    if (!access) return json({}, 401);
    const { name } = await params;
    if (!Object.hasOwn(writes, name)) return json({}, 404);

    // Browsers cannot send this type cross-site without a preflight request
    if (!request.headers.get('content-type')?.startsWith('application/json')) {
        return json({}, 415);
    }

    const [target, limit] = writes[name];
    const text = await request.text();
    if (!text || text.length > limit) return json({}, text ? 413 : 400);

    return callApi(access, target, text);
}
