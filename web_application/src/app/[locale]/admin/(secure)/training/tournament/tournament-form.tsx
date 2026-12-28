'use client';

import { matchTournament, saveTournament } from '@/actions/club-areas';
import DateInput from '@/app/components/Input/DateInput';
import MessageBox from '@/app/components/MessageBox';
import Text from '@/app/components/Text/Text';
import { today } from '@/utils/dates';
import { readTournament, type Tournament } from '@/utils/tournament';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState, useTransition } from 'react';

const field =
    'h-10 w-full rounded-lg border border-slate-500 bg-white px-3 text-base';

type Found = Exclude<
    Awaited<ReturnType<typeof matchTournament>>,
    { error: string }
>;

export default function TournamentForm() {
    const t = useTranslations('training');
    const r = useTranslations('training.results');
    const [file, setFile] = useState<Tournament | null>(null);
    const [found, setFound] = useState<Found | null>(null);
    const [event, setEvent] = useState('');
    const [date, setDate] = useState('');
    const [discipline, setDiscipline] = useState('');
    // By position in the file
    const [members, setMembers] = useState<Record<number, string>>({});
    const [shots, setShots] = useState<Record<number, string>>({});
    const [showsOthers, setShowsOthers] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [isBusy, start] = useTransition();

    const chosen = Object.entries(members).filter(([, id]) => id);
    const isTwice = (id: string) =>
        chosen.filter(([, other]) => other === id).length > 1;
    const name = (id: string) =>
        found?.members.find((member) => member.id === id)?.name ?? '';

    const read = async (upload: File | undefined) => {
        setError('');
        setMessage('');
        setFile(null);
        setFound(null);
        if (!upload) return;
        const next = readTournament(await upload.text());
        if (!next) return setError(r('invalid'));
        if (!next.rows.length) return setError(r('no_scores'));
        start(async () => {
            const result = await matchTournament(
                next.rows.map(({ first, last, birthYear }) => ({
                    first,
                    last,
                    birthYear,
                })),
            );
            if ('error' in result) return setError(result.error);
            setFile(next);
            setFound(result);
            setEvent(next.name);
            setDiscipline(next.discipline);
            setShowsOthers(!result.matches.some(Boolean));
            // Only sure matches are chosen, the others are a suggestion
            setMembers(
                Object.fromEntries(
                    result.matches.flatMap((match, index) =>
                        match?.sure ? [[index, match.memberId]] : [],
                    ),
                ),
            );
            setShots(
                Object.fromEntries(
                    next.rows.map((row, index) => [index, String(row.targets)]),
                ),
            );
        });
    };
    const save = () => {
        if (!file) return;
        setError('');
        setMessage('');
        start(async () => {
            const result = await saveTournament({
                date,
                event,
                discipline,
                starters: file.starters,
                rows: chosen.map(([index, member]) => {
                    const row = file.rows[Number(index)];
                    return {
                        member,
                        score: row.score,
                        scoreMax: row.scoreMax,
                        series: row.series.join(', '),
                        place: row.place,
                        shots: Number(shots[Number(index)]) || null,
                    };
                }),
            });
            if ('error' in result) return setError(result.error);
            setMessage(r('saved', { count: result.saved }));
            if (result.conflicts.length) {
                setError(
                    r('conflicts', { names: result.conflicts.join(', ') }),
                );
            }
        });
    };

    return (
        <section className="shadow-card col-span-2 max-w-6xl min-w-0 rounded-3xl bg-white p-6">
            <Text preset="headline" tag="h2">
                {r('title')}
            </Text>
            <p className="mt-2 max-w-3xl">{r('help')}</p>
            <label className="mt-4 block w-fit text-sm">
                <span className="mb-1 block font-medium">{r('file')}</span>
                <input
                    type="file"
                    accept=".json,application/json"
                    data-cy="tournament-file"
                    disabled={isBusy}
                    onChange={(change) => read(change.target.files?.[0])}
                />
            </label>
            {error && (
                <MessageBox className="mt-4" preset="error" message={error} />
            )}
            {file && found && (
                <>
                    <div className="mt-5 grid gap-4 sm:grid-cols-3">
                        <label className="text-sm">
                            <span className="mb-1 block font-medium">
                                {r('event')}
                            </span>
                            <input
                                className={field}
                                maxLength={120}
                                placeholder={r('event_example')}
                                value={event}
                                data-cy="tournament-event"
                                onChange={(change) =>
                                    setEvent(change.target.value)
                                }
                            />
                        </label>
                        <label className="text-sm">
                            <span className="mb-1 block font-medium">
                                {t('date')}
                            </span>
                            <span className="relative block">
                                <DateInput
                                    id="tournament-date"
                                    value={date}
                                    max={today()}
                                    className={field}
                                    onChange={(change) =>
                                        setDate(change.target.value)
                                    }
                                />
                            </span>
                            <span className="text-textSecondary mt-1 block">
                                {r('date_help')}
                            </span>
                        </label>
                        <label className="text-sm">
                            <span className="mb-1 block font-medium">
                                {t('discipline')}
                            </span>
                            <input
                                className={field}
                                maxLength={60}
                                value={discipline}
                                onChange={(change) =>
                                    setDiscipline(change.target.value)
                                }
                            />
                        </label>
                    </div>
                    <ul className="mt-5 divide-y divide-slate-200 border-y border-slate-200">
                        {file.rows.map((row, index) => {
                            const match = found.matches[index];
                            const member = members[index] ?? '';
                            if (!match && !member && !showsOthers) return null;

                            return (
                                <li
                                    key={index}
                                    className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3"
                                    data-cy="tournament-row"
                                >
                                    <span className="min-w-56 flex-1">
                                        <span className="font-medium">
                                            {row.first} {row.last}
                                        </span>
                                        {row.birthYear
                                            ? ` (${row.birthYear})`
                                            : ''}
                                        <span className="text-textSecondary block text-sm">
                                            {[
                                                r('place', {
                                                    place: row.place,
                                                    starters: file.starters,
                                                }),
                                                r('score', {
                                                    score: String(row.score),
                                                    max: String(row.scoreMax),
                                                }),
                                                row.club,
                                            ]
                                                .filter(Boolean)
                                                .join(' · ')}
                                        </span>
                                        {match && !match.sure && !member && (
                                            <button
                                                type="button"
                                                className="mt-1 cursor-pointer text-left text-sm underline"
                                                data-cy="tournament-suggestion"
                                                onClick={() =>
                                                    setMembers({
                                                        ...members,
                                                        [index]: match.memberId,
                                                    })
                                                }
                                            >
                                                {r('maybe', {
                                                    name: name(match.memberId),
                                                })}
                                            </button>
                                        )}
                                        {member && isTwice(member) && (
                                            <span className="block text-sm text-red-700">
                                                {r('duplicate')}
                                            </span>
                                        )}
                                    </span>
                                    <select
                                        className={`${field} sm:w-64`}
                                        aria-label={`${r('member')}: ${row.first} ${row.last}`}
                                        value={member}
                                        onChange={(change) =>
                                            setMembers({
                                                ...members,
                                                [index]: change.target.value,
                                            })
                                        }
                                    >
                                        <option value="">{r('skip')}</option>
                                        {found.members.map((item) => (
                                            <option
                                                key={item.id}
                                                value={item.id}
                                            >
                                                {item.name}
                                                {item.number
                                                    ? ` (${item.number})`
                                                    : ''}
                                            </option>
                                        ))}
                                    </select>
                                    <label className="flex items-center gap-2 text-sm">
                                        <input
                                            type="number"
                                            min={1}
                                            max={5000}
                                            className="h-10 w-24 rounded-lg border border-slate-500 bg-white px-2 text-right text-base disabled:opacity-50"
                                            disabled={!member}
                                            value={shots[index] ?? ''}
                                            onChange={(change) =>
                                                setShots({
                                                    ...shots,
                                                    [index]:
                                                        change.target.value,
                                                })
                                            }
                                        />
                                        {t('shots')}
                                    </label>
                                </li>
                            );
                        })}
                    </ul>
                    <p className="text-textSecondary mt-3 text-sm">
                        {r('shots_help')}
                    </p>
                    <label className="mt-3 flex w-fit items-center gap-2 text-sm">
                        <input
                            type="checkbox"
                            checked={showsOthers}
                            data-cy="tournament-others"
                            onChange={(change) =>
                                setShowsOthers(change.target.checked)
                            }
                        />
                        {r('others', {
                            count: found.matches.filter((match) => !match)
                                .length,
                        })}
                    </label>
                    <div className="mt-4 flex flex-wrap items-center gap-4">
                        <button
                            type="button"
                            className="bg-btnBgPrimary cursor-pointer rounded-lg px-5 py-2 font-medium text-white disabled:cursor-default disabled:opacity-50"
                            data-cy="tournament-save"
                            disabled={
                                isBusy ||
                                !chosen.length ||
                                !date ||
                                !event.trim() ||
                                !discipline.trim() ||
                                chosen.some(([, id]) => isTwice(id))
                            }
                            onClick={save}
                        >
                            {r('save', { count: chosen.length })}
                        </button>
                        {!date && (
                            <span className="text-sm">{r('no_date')}</span>
                        )}
                        <span role="status" className="text-sm text-green-700">
                            {message}
                        </span>
                        {message && (
                            <Link
                                className="text-sm underline"
                                href={`/admin/training?date=${date}`}
                            >
                                {r('to_day')}
                            </Link>
                        )}
                    </div>
                </>
            )}
            <Link
                className="mt-6 inline-block underline"
                href="/admin/training"
            >
                {t('back')}
            </Link>
        </section>
    );
}
