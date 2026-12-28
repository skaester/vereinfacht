import { getOccasions } from '@/actions/members/record';
import { day, escapeHtml as e, printPage } from '@/tools/print';

export const dynamic = 'force-dynamic';

export async function GET() {
    const list = (await getOccasions())?.jubilees;

    if (!list) {
        return printPage('Fehler', '<p>Diese Liste gibt es nicht.</p>');
    }

    return printPage(
        `Vereinsjubiläen ${list.year}`,
        `<h1>Vereinsjubiläen ${list.year}</h1><table><thead><tr><th>Jubiläum</th><th>Name</th><th>Eintritt</th></tr></thead><tbody>${list.members
            .map(
                (item) =>
                    `<tr><td><strong>${item.number} Jahre</strong></td><td>${e(item.name)}</td><td>${day(item.since)}</td></tr>`,
            )
            .join('')}</tbody></table>`,
    );
}
