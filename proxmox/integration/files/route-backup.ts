import { backupStatusCode, placeOrder, readStatus } from '@/tools/backup';
import { getAccess, json } from '@/tools/server';

export const dynamic = 'force-dynamic';

export async function GET() {
    const access = await getAccess();
    if (!access) return json({}, 401);
    const code = await backupStatusCode(access);

    return code === 200 ? json(await readStatus()) : json({}, code);
}

export async function POST(request: Request) {
    const access = await getAccess();
    if (!access) return json({}, 401);

    // Browsers cannot send this type cross-site without a preflight request
    if (!request.headers.get('content-type')?.startsWith('application/json')) {
        return json({}, 415);
    }
    const code = await backupStatusCode(access);
    if (code !== 200) return json({}, code);

    const text = await request.text();
    if (text.length > 15_000) return json({}, 413);

    let body;
    try {
        body = JSON.parse(text);
    } catch {
        return json({}, 400);
    }
    const order = await placeOrder(body);

    return order ? json(order) : json({}, 409);
}
