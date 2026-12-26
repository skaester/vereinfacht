import { fetchPermissions } from '@/tools/access';
import { isPng, saveLogo } from '@/tools/logo';
import { getAccess, json } from '@/tools/server';
import { may } from '@/utils/may';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 3_000_000;

/** Stores the picture only. The club uses it once its form is saved. */
export async function POST(request: Request) {
    const access = await getAccess();
    if (!access) return json({}, 401);

    // Browsers cannot send this type cross-site without a preflight request
    if (request.headers.get('content-type') !== 'image/png')
        return json({}, 415);
    if (Number(request.headers.get('content-length')) > MAX_BYTES)
        return json({}, 413);

    const { status, access: permissions } = await fetchPermissions(
        access.token,
    );
    if (!permissions) return json({}, status);
    if (!may(permissions, 'update own club')) return json({}, 403);

    const data = Buffer.from(await request.arrayBuffer());
    if (data.length > MAX_BYTES) return json({}, 413);
    if (!isPng(data)) return json({}, 415);

    return json({ url: await saveLogo(access.clubId, data) });
}
