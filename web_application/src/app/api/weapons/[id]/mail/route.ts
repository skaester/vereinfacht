import { getWeaponLetter } from '@/actions/club-areas';
import { readReportTemplate } from '@/tools/report-template';
import { getAccess, json } from '@/tools/server';
import { revalidatePath } from 'next/cache';

export const dynamic = 'force-dynamic';

const API = `${process.env.API_DOMAIN || ''}${process.env.API_PATH || ''}`;
const MAX_BYTES = 9_000_000;

/** A route instead of an action, because of the size of the attachments. */
export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const { id } = await params;
    const access = await getAccess();
    if (!access || !/^\d+$/.test(id)) return json({}, access ? 404 : 401);
    // Not sent by forms of other sites
    if (request.headers.get('x-requested-with') !== 'vereinfacht') {
        return json({}, 400);
    }
    if (Number(request.headers.get('content-length')) > MAX_BYTES) {
        return json(
            { error: 'Die Anhänge sind zusammen größer als 8 MB.' },
            413,
        );
    }
    const given = await request.formData().catch(() => null);
    const item = await getWeaponLetter(id);
    if (!given || 'error' in item) {
        return json({ error: given && 'error' in item ? item.error : '' }, 422);
    }

    const { logo, showsLogo } = await readReportTemplate(item.club.logoUrl);
    const body = new FormData();
    for (const name of ['email', 'subject', 'text']) {
        body.append(name, String(given.get(name) ?? ''));
    }
    if (showsLogo && logo) body.append('logo', logo);
    for (const file of given.getAll('files')) {
        if (file instanceof File) body.append('files[]', file, file.name);
    }
    const response = await fetch(`${API}/weapon-licenses/${id}/mail`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${access.token}`,
            Accept: 'application/json',
            'Accept-Language': 'de',
        },
        body,
        cache: 'no-store',
    }).catch(() => null);
    const data = await response?.json().catch(() => null);
    if (response?.ok) {
        revalidatePath('/', 'layout');
        return json({ ok: true });
    }

    return json(
        {
            error:
                (Object.values(data?.errors ?? {}) as string[][])[0]?.[0] ??
                (response?.status === 403
                    ? 'Dir fehlt die Berechtigung dafür.'
                    : 'Die E-Mail wurde nicht gesendet. Bitte noch einmal versuchen.'),
        },
        response?.status ?? 502,
    );
}
