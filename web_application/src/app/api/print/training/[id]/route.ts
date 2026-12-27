import { getTrainingRecord } from '@/actions/club-areas';
import { day, escapeHtml as e, printPage } from '@/tools/print';
import { disciplineTable, entryTable, weapons } from '@/tools/training-print';
import { today } from '@/utils/dates';

export const dynamic = 'force-dynamic';

export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const url = new URL(request.url);
    const record = await getTrainingRecord(
        (await params).id,
        url.searchParams.get('from') ?? undefined,
        url.searchParams.get('to') ?? undefined,
    );

    if ('error' in record)
        return printPage('Fehler', `<p>${e(record.error)}</p>`);

    const { club, summary } = record;
    const count = (value?: { days: number; months: number }) =>
        value
            ? `${value.days} ${value.days === 1 ? 'Tag' : 'Tage'} in ${value.months} ${value.months === 1 ? 'Monat' : 'verschiedenen Monaten'}`
            : 'kein Tag';

    return printPage(
        `Schießnachweis ${record.name}`,
        `<p>${[club.name, club.address, club.city].filter(Boolean).map(e).join('<br>')}</p>
<h1>Nachweis über die Teilnahme am Schießen</h1>
<p><strong>${e(record.name)}</strong>${record.birthday ? `, geboren am ${day(record.birthday)}` : ''}${record.number ? `, Mitgliedsnummer ${record.number}` : ''}<br>Zeitraum: ${day(record.from)} bis ${day(record.to)}</p>
<p>${(['long', 'short'] as const)
            .filter((weapon) => summary[weapon])
            .map(
                (weapon) => `${weapons[weapon]}: ${count(summary[weapon])}<br>`,
            )
            .join(
                '',
            )}<strong>Gesamt: ${count(summary.all?.days ? summary.all : undefined)}</strong></p>
${summary.all && record.entries.length ? disciplineTable(record.disciplines, summary.all) : ''}
${entryTable(record.entries)}
<div class="sign"><div>Ort, Datum (${day(today())})</div><div>Unterschrift des Vereins, Stempel</div></div>`,
        'Bitte vor dem Unterschreiben prüfen.',
    );
}
