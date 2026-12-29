import { getWeaponLetter } from '@/actions/club-areas';
import { day, escapeHtml as e, printPage } from '@/tools/print';
import { readReportTemplate } from '@/tools/report-template';
import { composeReport, isFilled } from '@/tools/weapon-report';
import { today } from '@/utils/dates';

export const dynamic = 'force-dynamic';

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const item = await getWeaponLetter((await params).id);

    if ('error' in item) return printPage('Fehler', `<p>${e(item.error)}</p>`);

    const template = await readReportTemplate(item.club.logoUrl);
    const report = composeReport(item, template, item.club);
    const lines = (text: string) => e(text).replaceAll('\n', '<br>');

    return printPage(
        `Meldung ${item.name}`,
        `<div contenteditable="true" spellcheck="false">
${template.showsLogo && template.logo ? `<img src="${e(template.logo)}" alt="" style="float:right;max-height:25mm;max-width:60mm">` : ''}
<div class="sender">${e(report.sender)}</div>
<div class="to">${e(item.authority) || 'Name und Anschrift der Waffenbehörde'}</div>
${report.info ? `<p class="right">${lines(report.info)}</p>` : ''}
<p class="right">${e([item.club.place, day(today())].filter(isFilled).join(', '))}</p>
<h1>${e(report.subject)}</h1>
${report.body
    .split(/\n{2,}/)
    .map((part) => `<p>${lines(part)}</p>`)
    .join('')}
<p style="white-space:pre-line">${e(report.sign)}</p>${report.sign.includes('\n') ? '' : `<p style="margin-top:18mm">${e(item.club.name)}</p>`}</div>`,
        'Zum Ändern einfach in den Text klicken. Änderungen gelten nur für diesen Ausdruck.',
    );
}
