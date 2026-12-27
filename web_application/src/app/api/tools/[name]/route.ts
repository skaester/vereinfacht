import { callApi, getAccess, json } from '@/tools/server';

export const dynamic = 'force-dynamic';

// Name in the address -> name in the API
const reads: Record<string, string> = {
    mail: 'mail',
    transactions: 'transactions',
    reminder: 'reminder',
    divisions: 'divisions',
    import: 'import',
};
const writes: Record<string, [string, number]> = {
    mail: ['mail', 3_000_000],
    'mail-file': ['mail-file', 11_600_000],
    paper: ['paper', 11_600_000],
    reminder: ['reminder', 20_000],
    import: ['import', 1_000_000],
};

type Context = { params: Promise<{ name: string }> };

export async function GET(_request: Request, { params }: Context) {
    const access = await getAccess();
    if (!access) return json({}, 401);
    const { name } = await params;

    return Object.hasOwn(reads, name)
        ? callApi(access, reads[name])
        : json({}, 404);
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
