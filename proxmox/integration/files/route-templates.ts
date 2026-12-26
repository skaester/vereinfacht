import {
    getAccess,
    isSlot,
    json,
    mayUse,
    readTemplates,
    writeTemplate,
} from '@/tools/server';

export const dynamic = 'force-dynamic';

const PICTURE = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;
const BASE64 = /^[A-Za-z0-9+/=]+$/;

export async function GET() {
    const access = await getAccess();
    if (!access) return json({}, 401);
    const status = await mayUse(access);

    return status === 200 ? json(await readTemplates(access.clubId)) : json({}, status);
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
    if (text.length > 6_000_000) return json({}, 413);

    let body;
    try {
        body = JSON.parse(text);
    } catch {
        return json({}, 400);
    }
    const { slot, file } = body ?? {};
    const valid =
        file === null ||
        (typeof file?.name === 'string' &&
            file.name.length <= 200 &&
            typeof file.data === 'string' &&
            (slot === 'paper' ? PICTURE : BASE64).test(file.data));
    if (!isSlot(slot) || !valid) return json({}, 400);

    await writeTemplate(
        access.clubId,
        slot,
        file && { name: file.name, data: file.data },
    );

    return json({ saved: true });
}
