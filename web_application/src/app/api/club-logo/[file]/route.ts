import { readLogo } from '@/tools/logo';

export const dynamic = 'force-dynamic';

/** Public, as the logo is shown on the membership application form. */
export async function GET(
    _request: Request,
    { params }: { params: Promise<{ file: string }> },
) {
    const data = await readLogo((await params).file);

    return data
        ? new Response(new Uint8Array(data), {
              headers: {
                  'Content-Type': 'image/png',
                  'Cache-Control': 'public, max-age=31536000, immutable',
                  'X-Content-Type-Options': 'nosniff',
              },
          })
        : new Response(null, { status: 404 });
}
