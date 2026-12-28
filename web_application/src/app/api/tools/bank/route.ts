import { answerTan, bankAllowed, fetchTransactions, send, status } from '@/tools/bank';
import { getAccess, json } from '@/tools/server';

export const dynamic = 'force-dynamic';

export async function GET() {
    const access = await getAccess();
    if (!access) return json({}, 401);
    const allowed = await bankAllowed(access);
    if (allowed === null) return json({}, 503);
    if (!allowed) return json({ active: false });

    return json(await status());
}

export async function POST(request: Request) {
    const access = await getAccess();
    if (!access) return json({}, 401);

    // Browsers cannot send this type cross-site without a preflight request
    if (!request.headers.get('content-type')?.startsWith('application/json')) {
        return json({}, 415);
    }
    const allowed = await bankAllowed(access);
    if (allowed === null) {
        return json({ message: 'Der Server ist gerade überlastet. Bitte in einer Minute noch einmal versuchen.' }, 503);
    }
    if (!allowed) return json({}, 403);

    const body = await request.json().catch(() => null);

    if (body?.tan && Number.isInteger(body.tan.id)) {
        const value = body.tan.value;
        const known = answerTan(body.tan.id, value === null ? null : String(value ?? '').trim());
        return json({}, known ? 200 : 409);
    }
    if (body?.fetch === true) {
        const result = await fetchTransactions(access);
        return json({ message: result.message ?? '' }, result.status);
    }
    if (body?.order && Array.isArray(body.order.items)) {
        const result = await send(access, body.order);
        return json({ message: result.message ?? '' }, result.status);
    }

    return json({}, 400);
}
