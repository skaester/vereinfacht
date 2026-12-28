import html from '@/tools/update-html';
import { getAccess } from '@/tools/server';

export const dynamic = 'force-dynamic';

export async function GET() {
    if (!(await getAccess())) return new Response(null, { status: 401 });

    return new Response(html, {
        headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
            'Content-Security-Policy':
                "default-src 'none'; img-src data:; font-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'",
        },
    });
}
