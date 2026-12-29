/** A page of its own for printing, without the menu around it. */
export const escapeHtml = (value: unknown) =>
    String(value ?? '').replace(
        /[&<>"']/g,
        (sign) => `&#${sign.charCodeAt(0)};`,
    );

export const day = (iso: string | null) =>
    iso ? iso.split('-').reverse().join('.') : '–';

export function printPage(title: string, body: string, hint = '') {
    return new Response(
        `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title><style>
@page { size: A4; margin: 20mm 20mm 18mm 25mm }
body { font: 11pt/1.45 Arial, Helvetica, sans-serif; color: #000; margin: 0 auto; max-width: 165mm }
h1 { font-size: 15pt; margin: 0 0 5mm } p { margin: 0 0 4mm }
table { width: 100%; border-collapse: collapse; font-size: 10pt; margin: 5mm 0 } th, td { text-align: left; padding: 1.5mm 2mm; border-bottom: .2mm solid #999 }
thead { display: table-header-group } tr { break-inside: avoid }
.sender { font-size: 8pt; border-bottom: .2mm solid #666; display: inline-block; margin: 25mm 0 2mm } .to { min-height: 32mm; white-space: pre-line }
.right { text-align: right } .sign { display: flex; gap: 15mm; margin-top: 18mm; break-inside: avoid } .sign div { flex: 1; border-top: .2mm solid #000; padding-top: 1mm; font-size: 9pt }
.bar { background: #eef2f7; padding: 4mm; margin: 0 0 8mm; font-size: 10.5pt } .bar button { font: inherit; font-weight: bold; padding: 2mm 5mm; margin-right: 4mm; cursor: pointer }
[contenteditable]:focus { outline: .3mm dashed #888 }
@media screen { body { padding: 5mm } } @media print { .bar { display: none } }
</style></head><body><div class="bar"><button onclick="print()">Drucken</button>${escapeHtml(hint)}</div>${body}</body></html>`,
        {
            headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'no-store',
                'Referrer-Policy': 'no-referrer',
                'Content-Security-Policy':
                    "default-src 'none'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
            },
        },
    );
}
