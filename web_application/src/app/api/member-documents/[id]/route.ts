import { auth } from '@/utils/auth';
import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

/** Passes a scanned paper on to the API, which checks the file and the rights. */
export async function POST(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    const { id } = await params;
    const session = await auth();
    const form = await req.formData().catch(() => null);
    const file = form?.get('file');

    if (!session?.accessToken || !/^\d+$/.test(id) || !(file instanceof Blob)) {
        return NextResponse.json({ error: true }, { status: 400 });
    }

    const body = new FormData();
    body.append('file', file, (file as File).name);
    body.append('kind', String(form?.get('kind') ?? ''));
    const response = await fetch(
        `${(process.env.API_DOMAIN || '') + (process.env.API_PATH || '')}/member-documents/${id}`,
        {
            method: 'POST',
            body,
            headers: {
                Authorization: `Bearer ${session.accessToken}`,
                Accept: 'application/json',
            },
        },
    ).catch(() => null);
    const data = await response?.json().catch(() => null);
    if (response?.ok) revalidatePath('/', 'layout');

    return NextResponse.json(data, { status: response?.status ?? 502 });
}
