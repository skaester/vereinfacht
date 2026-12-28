import type {
    DisciplineSum,
    Training,
    TrainingSum,
} from '@/actions/club-areas';
import { day, escapeHtml as e } from './print';

export const weapons = { long: 'Langwaffe', short: 'Kurzwaffe' };
const kinds = { training: 'Training', competition: 'Wettkampf' };

const shotsCell = ({ shots, missing }: TrainingSum) =>
    `<td class="right">${shots ? shots.toLocaleString('de-DE') : '–'}${missing ? `<br><small>${missing} ohne Anzahl</small>` : ''}</td>`;

export const disciplineTable = (
    disciplines: DisciplineSum[],
    total: TrainingSum,
) =>
    `<table><thead><tr><th>Disziplin</th><th class="right">Tage</th><th class="right">Schüsse</th></tr></thead><tbody>${disciplines
        .map(
            (item) =>
                `<tr><td>${e(item.name)}</td><td class="right">${item.days}</td>${shotsCell(item)}</tr>`,
        )
        .join(
            '',
        )}<tr><td><strong>Gesamt</strong></td><td class="right">${total.days}</td>${shotsCell(total)}</tr></tbody></table>`;

/** Oldest first. */
export const entryTable = (entries: Training[]) =>
    `<table><thead><tr><th>Datum</th><th>Disziplin</th><th>Waffenart</th><th>Art</th><th class="right">Schüsse</th></tr></thead><tbody>${[
        ...entries,
    ]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(
            (entry) =>
                `<tr><td>${day(entry.date)}</td><td>${e(entry.discipline)}${entry.result ? `<br><small>${e(entry.result)}</small>` : ''}</td><td>${weapons[entry.weapon]}</td><td>${kinds[entry.kind]}</td><td class="right">${entry.shots ?? '–'}</td></tr>`,
        )
        .join('')}</tbody></table>`;
