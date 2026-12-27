import { getTrainingYear } from '@/actions/club-areas';
import { escapeHtml as e, printPage } from '@/tools/print';
import { disciplineTable, entryTable } from '@/tools/training-print';

export const dynamic = 'force-dynamic';

/** Every shooter of one year, each on a page of their own. */
export async function GET(
    _request: Request,
    { params }: { params: Promise<{ year: string }> },
) {
    const year = Number((await params).year);
    const result = await getTrainingYear(year);

    if ('error' in result)
        return printPage('Fehler', `<p>${e(result.error)}</p>`);

    return printPage(
        `Schießjahr ${year}`,
        result.shooters
            .map(
                (shooter, index) =>
                    `<section${index ? ' style="break-before:page"' : ''}><p>${e(result.club.name)}</p><h1>Jahresübersicht ${year}</h1><p><strong>${e(shooter.name)}</strong>${shooter.number ? `, Mitgliedsnummer ${shooter.number}` : ''}</p>${disciplineTable(shooter.disciplines, shooter.total)}${entryTable(shooter.entries)}</section>`,
            )
            .join('') || '<p>In diesem Jahr ist nichts eingetragen.</p>',
        'Jede Person steht auf einer eigenen Seite.',
    );
}
