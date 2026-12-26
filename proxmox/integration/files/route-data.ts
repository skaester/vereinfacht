import { encryptOnce, getAccess, json, mayUse, readData, writeData } from '@/tools/server';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 8_000_000;

export async function GET() {
    // Before the login check: the installer calls this after an update
    await encryptOnce();
    const access = await getAccess();
    if (!access) return json({}, 401);

    const status = await mayUse(access);
    if (status !== 200) return json({}, status);

    return json(await readData(access.clubId));
}

export async function PUT(request: Request) {
    const access = await getAccess();
    if (!access) return json({}, 401);

    // Browsers cannot send this type cross-site without a preflight request
    if (!request.headers.get('content-type')?.startsWith('application/json')) {
        return json({}, 415);
    }

    const status = await mayUse(access);
    if (status !== 200) return json({}, status);

    const text = await request.text();
    if (text.length > MAX_BYTES) return json({}, 413);

    let body;
    try {
        body = JSON.parse(text);
    } catch {
        return json({}, 400);
    }

    if (!Number.isInteger(body?.rev) || body?.data?.version !== 1) {
        return json({}, 400);
    }

    const rev = await writeData(access.clubId, body.rev, body.data);

    return rev === null ? json({}, 409) : json({ rev });
}
