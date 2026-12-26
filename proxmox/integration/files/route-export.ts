import { exportCsv, getAccess, isResource } from '@/tools/server';

export const dynamic = 'force-dynamic';

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ resource: string }> },
) {
    const access = await getAccess();
    if (!access) return new Response(null, { status: 401 });

    const { resource } = await params;
    if (!isResource(resource)) return new Response(null, { status: 404 });

    return exportCsv(access, resource);
}
