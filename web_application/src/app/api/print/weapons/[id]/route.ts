import { getWeaponLetter } from '@/actions/club-areas';
import { day, escapeHtml as e, printPage } from '@/tools/print';
import { today } from '@/utils/dates';

export const dynamic = 'force-dynamic';

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const item = await getWeaponLetter((await params).id);

    if ('error' in item) return printPage('Fehler', `<p>${e(item.error)}</p>`);

    const { club } = item;
    const sentence = item.deceased
        ? `das folgende Mitglied unseres Vereins ist am ${day(item.leftOn)} verstorben:`
        : item.hasLeft
          ? `das folgende Mitglied ist am ${day(item.leftOn)} aus unserem Verein ausgeschieden:`
          : `das folgende Mitglied scheidet am ${day(item.leftOn)} aus unserem Verein aus:`;

    return printPage(
        `Meldung ${item.name}`,
        `<div contenteditable="true" spellcheck="false">
<div class="sender">${[club.name, club.address, club.city].filter(Boolean).map(e).join(' · ')}</div>
<div class="to">${e(item.authority) || 'Name und Anschrift der Waffenbehörde'}</div>
<p class="right">${e([club.place, day(today())].filter(Boolean).join(', '))}</p>
<h1>Ausscheiden eines Mitglieds mit Waffenbesitzkarte</h1>
<p>Sehr geehrte Damen und Herren,</p>
<p>${sentence}</p>
<p><strong>${e(item.name)}</strong>${item.birthday ? `<br>geboren am ${day(item.birthday)}` : ''}${[
            item.address,
            item.city,
        ]
            .filter(Boolean)
            .map((line) => `<br>${e(line)}`)
            .join('')}</p>
<p>Nach unserer Kenntnis besitzt die genannte Person eine Waffenbesitzkarte. Wir teilen Ihnen das Ausscheiden nach § 15 Absatz 5 des Waffengesetzes mit.</p>
${club.email ? `<p>Für Rückfragen erreichen Sie uns unter ${e(club.email)}.</p>` : ''}
<p>Mit freundlichen Grüßen</p><p style="margin-top:18mm">${e(club.name)}</p></div>`,
        'Zum Ändern einfach in den Text klicken. Änderungen gelten nur für diesen Ausdruck.',
    );
}
