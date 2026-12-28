'use client';

import {
    addTrainings,
    deleteTraining,
    setTrainingShots,
    type Training,
    type TrainingDay,
} from '@/actions/club-areas';
import DateInput from '@/app/components/Input/DateInput';
import MessageBox from '@/app/components/MessageBox';
import Text from '@/app/components/Text/Text';
import { formatDate } from '@/utils/dates';
import { Trash2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

const field =
    'h-10 w-full rounded-lg border border-slate-500 bg-white px-3 text-base';

export default function TrainingDayForm({
    data,
    date,
    mayChange,
}: {
    data: TrainingDay;
    date: string;
    mayChange: boolean;
}) {
    const t = useTranslations('training');
    const router = useRouter();
    const [discipline, setDiscipline] = useState(data.disciplines[0] ?? '');
    const [weapon, setWeapon] = useState<Training['weapon']>('long');
    const [kind, setKind] = useState<Training['kind']>('training');
    const [shots, setShots] = useState('');
    // Only for those who shot another number than the others
    const [memberShots, setMemberShots] = useState<Record<string, string>>({});
    const [chosen, setChosen] = useState<string[]>([]);
    const [search, setSearch] = useState('');
    const [showsHunters, setShowsHunters] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [isBusy, start] = useTransition();

    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    const hunters = data.members.filter(({ hunter }) => hunter).length;
    // Whoever is searched for or already ticked always shows
    const shown = data.members.filter(
        ({ id, name, number, hunter }) =>
            words.every(
                (word) =>
                    name.toLowerCase().includes(word) ||
                    String(number) === word,
            ) &&
            (!hunter ||
                showsHunters ||
                words.length > 0 ||
                chosen.includes(id)),
    );

    const save = () => {
        setError('');
        setMessage('');
        start(async () => {
            const result = await addTrainings({
                date,
                discipline,
                weapon,
                kind,
                shots: Number(shots) || null,
                memberShots: Object.fromEntries(
                    chosen
                        .filter((id) => Number(memberShots[id]))
                        .map((id) => [id, Number(memberShots[id])]),
                ),
                members: chosen,
            });
            if ('error' in result) {
                setError(result.error);
            } else {
                setMessage(t('added', { count: result.added }));
                setChosen([]);
                setMemberShots({});
                setSearch('');
            }
        });
    };
    const changeShots = (entry: Training, value: string) => {
        const next = Number(value) || null;
        if (next === entry.shots) return;
        setError('');
        start(async () => {
            const result = await setTrainingShots(entry.id, next);
            if ('error' in result) setError(result.error);
        });
    };
    const remove = (entry: Training) => {
        if (
            !confirm(
                t('delete_confirm', {
                    name: entry.name,
                    discipline: entry.discipline,
                }),
            )
        )
            return;
        setError('');
        setMessage('');
        start(async () => {
            const result = await deleteTraining(entry.id);
            if ('error' in result) setError(result.error);
        });
    };

    return (
        <div className="col-span-2 grid max-w-[100rem] items-start gap-6 xl:grid-cols-2">
            <section className="shadow-card min-w-0 rounded-3xl bg-white p-6">
                <Text preset="headline" tag="h2">
                    {mayChange ? t('enter') : t('record')}
                </Text>
                <Link
                    className="mt-1 inline-block text-sm underline"
                    href={`/admin/training/year?year=${date.slice(0, 4)}`}
                    data-cy="to-year"
                >
                    {t('year')}
                </Link>
                {mayChange && (
                    <Link
                        className="mt-1 ml-6 inline-block text-sm underline"
                        href="/admin/training/tournament"
                        data-cy="to-tournament"
                    >
                        {t('tournament')}
                    </Link>
                )}
                {error && (
                    <MessageBox
                        className="mt-3"
                        preset="error"
                        message={error}
                    />
                )}
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <label className="text-sm">
                        <span className="mb-1 block font-medium">
                            {t('date')}
                        </span>
                        <span className="relative block">
                            <DateInput
                                id="training-date"
                                value={date}
                                className={field}
                                onChange={(event) => {
                                    if (
                                        event.target.value &&
                                        event.target.value !== date
                                    ) {
                                        setMessage('');
                                        router.push(
                                            `/admin/training?date=${event.target.value}`,
                                        );
                                    }
                                }}
                            />
                        </span>
                    </label>
                    {mayChange && (
                        <>
                            <label className="text-sm">
                                <span className="mb-1 block font-medium">
                                    {t('discipline')}
                                </span>
                                <input
                                    className={field}
                                    list="disciplines"
                                    maxLength={60}
                                    placeholder={t('discipline_example')}
                                    value={discipline}
                                    data-cy="discipline"
                                    onChange={(event) =>
                                        setDiscipline(event.target.value)
                                    }
                                />
                                <datalist id="disciplines">
                                    {data.disciplines.map((name) => (
                                        <option key={name} value={name} />
                                    ))}
                                </datalist>
                            </label>
                            <label className="text-sm">
                                <span className="mb-1 block font-medium">
                                    {t('weapon')}
                                </span>
                                <select
                                    className={field}
                                    value={weapon}
                                    onChange={(event) =>
                                        setWeapon(
                                            event.target
                                                .value as Training['weapon'],
                                        )
                                    }
                                >
                                    {(['long', 'short'] as const).map(
                                        (name) => (
                                            <option key={name} value={name}>
                                                {t(`weapons.${name}`)}
                                            </option>
                                        ),
                                    )}
                                </select>
                            </label>
                            <label className="text-sm">
                                <span className="mb-1 block font-medium">
                                    {t('kind')}
                                </span>
                                <select
                                    className={field}
                                    value={kind}
                                    onChange={(event) =>
                                        setKind(
                                            event.target
                                                .value as Training['kind'],
                                        )
                                    }
                                >
                                    {(['training', 'competition'] as const).map(
                                        (name) => (
                                            <option key={name} value={name}>
                                                {t(`kinds.${name}`)}
                                            </option>
                                        ),
                                    )}
                                </select>
                            </label>
                            <label className="text-sm">
                                <span className="mb-1 block font-medium">
                                    {t('shots_each')}
                                </span>
                                <input
                                    type="number"
                                    min={1}
                                    max={5000}
                                    className={field}
                                    placeholder={t('shots_example')}
                                    value={shots}
                                    data-cy="shots"
                                    onChange={(event) =>
                                        setShots(event.target.value)
                                    }
                                />
                            </label>
                        </>
                    )}
                </div>
                <input
                    type="search"
                    className={`${field} mt-4`}
                    placeholder={t('search')}
                    aria-label={t('search')}
                    value={search}
                    data-cy="training-search"
                    onChange={(event) => setSearch(event.target.value)}
                />
                {hunters > 0 && (
                    <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm">
                        <input
                            type="checkbox"
                            className="accent-btnBgPrimary h-4 w-4"
                            data-cy="show-hunters"
                            checked={showsHunters}
                            onChange={(event) =>
                                setShowsHunters(event.target.checked)
                            }
                        />
                        <span>
                            {t('hunters', { count: hunters })}{' '}
                            <span className="text-textSecondary">
                                {t('hunters_help')}
                            </span>
                        </span>
                    </label>
                )}
                <ul className="mt-3 max-h-[28rem] divide-y divide-slate-200 overflow-y-auto border-y border-slate-200">
                    {shown.map(({ id, name, number, hunter }) => (
                        <li
                            key={id}
                            className="flex items-center gap-3 py-2 pr-2"
                            data-cy="training-member"
                        >
                            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                                {mayChange && (
                                    <input
                                        type="checkbox"
                                        className="accent-btnBgPrimary h-5 w-5 shrink-0"
                                        checked={chosen.includes(id)}
                                        onChange={(event) =>
                                            setChosen(
                                                event.target.checked
                                                    ? [...chosen, id]
                                                    : chosen.filter(
                                                          (other) =>
                                                              other !== id,
                                                      ),
                                            )
                                        }
                                    />
                                )}
                                <span className="min-w-0">
                                    {name}{' '}
                                    <span className="text-textSecondary text-sm">
                                        {number
                                            ? t('number', {
                                                  number: String(number),
                                              })
                                            : ''}
                                    </span>
                                </span>
                                {hunter && (
                                    <span className="rounded-full bg-slate-100 px-2 text-sm">
                                        {t('hunter')}
                                    </span>
                                )}
                            </label>
                            {mayChange && chosen.includes(id) && (
                                <input
                                    type="number"
                                    min={1}
                                    max={5000}
                                    className="h-9 w-24 rounded-lg border border-slate-500 bg-white px-2 text-right"
                                    aria-label={`${t('shots')}: ${name}`}
                                    title={t('shots')}
                                    placeholder={shots || t('shots')}
                                    value={memberShots[id] ?? ''}
                                    data-cy="member-shots"
                                    onChange={(event) =>
                                        setMemberShots({
                                            ...memberShots,
                                            [id]: event.target.value,
                                        })
                                    }
                                />
                            )}
                            <Link
                                className="text-sm whitespace-nowrap underline"
                                href={`/admin/training/${id}`}
                            >
                                {t('days', { count: data.days[id] ?? 0 })}
                            </Link>
                        </li>
                    ))}
                    {!shown.length && (
                        <li className="text-textSecondary py-3">
                            {t('nobody')}
                        </li>
                    )}
                </ul>
                {mayChange && (
                    <div className="mt-4 flex flex-wrap items-center gap-4">
                        <button
                            type="button"
                            className="bg-btnBgPrimary cursor-pointer rounded-lg px-5 py-2 font-medium text-white disabled:cursor-default disabled:opacity-50"
                            data-cy="training-save"
                            disabled={
                                isBusy || !chosen.length || !discipline.trim()
                            }
                            onClick={save}
                        >
                            {t('save')}
                        </button>
                        <span className="text-sm">
                            {t('chosen', { count: chosen.length })}
                        </span>
                        <span role="status" className="text-sm text-green-700">
                            {message}
                        </span>
                    </div>
                )}
            </section>
            <section className="shadow-card min-w-0 rounded-3xl bg-white p-6">
                <Text preset="headline" tag="h2">
                    {t('that_day', { date: formatDate(date, 'de') })}
                </Text>
                <ul className="mt-3 divide-y divide-slate-200">
                    {data.entries.map((entry) => (
                        <li
                            key={entry.id}
                            className="flex items-center gap-3 py-2"
                            data-cy="training-entry"
                        >
                            <span className="flex-1">
                                <span className="font-medium">
                                    {entry.name}
                                </span>
                                <span className="text-textSecondary block text-sm">
                                    {entry.discipline},{' '}
                                    {t(`weapons.${entry.weapon}`)},{' '}
                                    {t(`kinds.${entry.kind}`)}
                                </span>
                                {entry.result && (
                                    <span className="block text-sm">
                                        {entry.result}
                                    </span>
                                )}
                            </span>
                            {mayChange ? (
                                <label className="flex items-center gap-2 text-sm">
                                    <input
                                        key={entry.shots ?? 0}
                                        type="number"
                                        min={1}
                                        max={5000}
                                        className="h-9 w-24 rounded-lg border border-slate-500 bg-white px-2 text-right text-base"
                                        aria-label={`${t('shots')}: ${entry.name}`}
                                        defaultValue={entry.shots ?? ''}
                                        data-cy="entry-shots"
                                        onBlur={(event) =>
                                            changeShots(
                                                entry,
                                                event.target.value,
                                            )
                                        }
                                        onKeyDown={(event) =>
                                            event.key === 'Enter' &&
                                            event.currentTarget.blur()
                                        }
                                    />
                                    {t('shots')}
                                </label>
                            ) : (
                                entry.shots !== null && (
                                    <span className="text-sm">
                                        {t('shots_count', {
                                            count: entry.shots,
                                        })}
                                    </span>
                                )
                            )}
                            {mayChange && (
                                <button
                                    type="button"
                                    className="cursor-pointer text-red-600"
                                    aria-label={`${t('delete')}: ${entry.name}`}
                                    disabled={isBusy}
                                    onClick={() => remove(entry)}
                                >
                                    <Trash2Icon className="h-5 w-5" />
                                </button>
                            )}
                        </li>
                    ))}
                    {!data.entries.length && (
                        <li className="text-textSecondary py-2">{t('none')}</li>
                    )}
                </ul>
            </section>
        </div>
    );
}
