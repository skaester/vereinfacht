import { answerTan, askForTan, isTanSecret, pendingTan } from '@/tools/bank';
import { json } from '@/tools/server';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ secret: string }> };

/** Hibiscus asks for an approval (XML-RPC) and waits for the answer. */
export async function POST(request: Request, { params }: Props) {
    if (!isTanSecret((await params).secret)) return new Response(null, { status: 404 });

    return new Response(await askForTan(await request.text()), {
        headers: { 'Content-Type': 'text/xml; charset=utf-8' },
    });
}

/** Used by the setup script on the server itself. */
export async function GET(_request: Request, { params }: Props) {
    if (!isTanSecret((await params).secret)) return new Response(null, { status: 404 });

    return json({ tan: pendingTan() });
}

export async function PUT(request: Request, { params }: Props) {
    if (!isTanSecret((await params).secret)) return new Response(null, { status: 404 });

    const body = await request.json().catch(() => null);
    const value = body?.value;

    return json({}, answerTan(body?.id, value === null ? null : String(value ?? '')) ? 200 : 409);
}
