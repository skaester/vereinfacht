import { getWorkYear } from '@/actions/club-areas';
import { escapeHtml as e, printPage } from '@/tools/print';

export const dynamic = 'force-dynamic';

const number = (value: number) =>
    value.toLocaleString('de-DE', { maximumFractionDigits: 2 });
const euro = (value: number) =>
    value.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

/** Everybody who worked or still has to, for example for the board. */
export async function GET(
    _request: Request,
    { params }: { params: Promise<{ year: string }> },
) {
    const { year } = await params;
    const result = await getWorkYear(year);

    if ('error' in result)
        return printPage('Fehler', `<p>${e(result.error)}</p>`);

    const members = result.members.filter(
        (member) => member.isDue || member.done > 0,
    );
    const sum = (key: 'done' | 'missing' | 'amount') =>
        members.reduce((total, member) => total + member[key], 0);
    const row = (name: string, done: number, missing: number, amount: number) =>
        `<tr><td>${name}</td><td class="right">${number(done)}</td><td class="right">${missing ? number(missing) : '–'}</td><td class="right">${amount ? euro(amount) : '–'}</td></tr>`;

    return printPage(
        `Arbeitsstunden ${result.year}`,
        `<h1>Arbeitsstunden ${result.year}</h1>${
            members.length
                ? `<table><thead><tr><th>Mitglied</th><th class="right">Geleistet</th><th class="right">Fehlen</th><th class="right">Ersatzbetrag</th></tr></thead><tbody>${members
                      .map((member) =>
                          row(
                              e(member.name) +
                                  (member.number ? ` (${member.number})` : ''),
                              member.done,
                              member.missing,
                              member.amount,
                          ),
                      )
                      .join(
                          '',
                      )}${row('<strong>Gesamt</strong>', sum('done'), sum('missing'), sum('amount'))}</tbody></table>`
                : '<p>In diesem Jahr ist nichts eingetragen.</p>'
        }`,
    );
}
