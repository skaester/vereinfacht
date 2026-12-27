import {
    callApi,
    encryptOnce,
    getAccess,
    json,
    mandateChanges,
    mayUse,
    readData,
    writeData,
} from '@/tools/server';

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

    // Only used when the revision still matches, so this is what gets replaced
    const before = await readData(access.clubId);
    const rev = await writeData(access.clubId, body.rev, body.data);

    if (rev === null) return json({}, 409);

    const changes = mandateChanges(before.data, body.data);
    for (let start = 0; start < changes.length; start += 5000) {
        const answer = await callApi(
            access,
            'mandate-changes',
            JSON.stringify({ changes: changes.slice(start, start + 5000) }),
        );
        if (!answer.ok) console.error('change log', answer.status);
    }

    return json({ rev });
}
