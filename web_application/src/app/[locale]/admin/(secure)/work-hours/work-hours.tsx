'use client';

import {
    addWorkHours,
    deleteWorkHours,
    exemptFromWork,
    releaseWorkCharges,
    withdrawWorkCharges,
    type WorkMember,
    type WorkYear,
} from '@/actions/club-areas';
import DateInput from '@/app/components/Input/DateInput';
import MessageBox from '@/app/components/MessageBox';
import Text from '@/app/components/Text/Text';
import { formatDate, today } from '@/utils/dates';
import { Trash2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import WorkRelease from './work-release';
import WorkRules from './work-rules';

const field =
    'h-10 w-full rounded-lg border border-slate-500 bg-white px-3 text-base';
const number = (value: number) =>
    value.toLocaleString('de-DE', { maximumFractionDigits: 2 });
const euro = (value: number) =>
    value.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

function matches(search: string, member: WorkMember) {
    return search
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean)
        .every(
            (word) =>
                member.name.toLowerCase().includes(word) ||
                String(member.number) === word,
        );
}

export default function WorkHours({
    data,
    mayChange,
}: {
    data: WorkYear;
    mayChange: boolean;
}) {
    const t = useTranslations('work');
    const { year, members, rules } = data;
    const [date, setDate] = useState(
        today().startsWith(String(year)) ? today() : `${year}-12-31`,
    );
    const [task, setTask] = useState('');
    const [hours, setHours] = useState('');
    const [chosen, setChosen] = useState<string[]>([]);
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState<'all' | 'missing' | 'done'>('all');
    const [listSearch, setListSearch] = useState('');
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [isBusy, start] = useTransition();

    const run = (
        action: () => Promise<object>,
        done?: (result: any) => void,
    ) => {
        setError('');
        setMessage('');
        start(async () => {
            const result = await action();
            if ('error' in result) setError(String(result.error));
            else done?.(result);
        });
    };
    const save = () =>
        run(
            () =>
                addWorkHours({
                    date,
                    task,
                    hours: Number(hours.replace(',', '.')) || 0,
                    members: chosen,
                }),
            ({ added }) => {
                setMessage(t('added', { count: added }));
                setChosen([]);
                setSearch('');
            },
        );

    const listed = members.filter(
        (member) =>
            matches(listSearch, member) &&
            (filter === 'all' ||
                (filter === 'missing'
                    ? member.missing > 0
                    : member.entries.length > 0)),
    );
    const sum = (key: 'done' | 'missing' | 'amount') =>
        members.reduce((total, member) => total + member[key], 0);

    return (
        <div className="col-span-2 grid max-w-[100rem] items-start gap-6 xl:grid-cols-2">
            <div className="flex flex-wrap items-center gap-3 xl:col-span-2">
                {data.years.map((item) => (
                    <Link
                        key={item}
                        href={`/admin/work-hours?year=${item}`}
                        aria-current={item === year ? 'page' : undefined}
                        className={`rounded-lg border px-4 py-2 font-medium ${
                            item === year
                                ? 'bg-btnBgPrimary border-transparent text-white'
                                : 'border-slate-500 bg-white'
                        }`}
                    >
                        {item}
                    </Link>
                ))}
                <a
                    className="rounded-lg border border-slate-500 bg-white px-4 py-2 font-medium"
                    href={`/api/print/work-hours/${year}`}
                    target="_blank"
                    rel="noopener"
                    data-cy="work-print"
                >
                    {t('print')}
                </a>
            </div>
            {error && (
                <div className="xl:col-span-2">
                    <MessageBox preset="error" message={error} />
                </div>
            )}
            {mayChange && (
                <div className="flex min-w-0 flex-col gap-6">
                    <section className="shadow-card min-w-0 rounded-3xl bg-white p-6">
                        <Text preset="headline" tag="h2">
                            {t('enter')}
                        </Text>
                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                            <label className="text-sm">
                                <span className="mb-1 block font-medium">
                                    {t('date')}
                                </span>
                                <span className="relative block">
                                    <DateInput
                                        id="worked-on"
                                        value={date}
                                        onChange={(event) =>
                                            setDate(event.target.value)
                                        }
                                        className={field}
                                    />
                                </span>
                            </label>
                            <label className="text-sm">
                                <span className="mb-1 block font-medium">
                                    {t('hours_each')}
                                </span>
                                <input
                                    className={field}
                                    inputMode="decimal"
                                    placeholder={t('hours_example')}
                                    value={hours}
                                    data-cy="work-hours"
                                    onChange={(event) =>
                                        setHours(event.target.value)
                                    }
                                />
                            </label>
                            <label className="text-sm sm:col-span-2">
                                <span className="mb-1 block font-medium">
                                    {t('task')}
                                </span>
                                <input
                                    className={field}
                                    list="work-tasks"
                                    maxLength={120}
                                    placeholder={t('task_example')}
                                    value={task}
                                    data-cy="work-task"
                                    onChange={(event) =>
                                        setTask(event.target.value)
                                    }
                                />
                                <datalist id="work-tasks">
                                    {data.tasks.map((item) => (
                                        <option key={item} value={item} />
                                    ))}
                                </datalist>
                            </label>
                        </div>
                        <input
                            type="search"
                            className={`${field} mt-4`}
                            aria-label={t('search')}
                            placeholder={t('search')}
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                        />
                        <ul className="mt-3 max-h-96 divide-y divide-slate-200 overflow-y-auto border-y border-slate-200">
                            {members
                                .filter(
                                    (member) =>
                                        chosen.includes(member.id) ||
                                        (member.isActive &&
                                            matches(search, member)),
                                )
                                .map(({ id, name, number: no }) => (
                                    <li key={id} data-cy="work-member">
                                        <label className="flex cursor-pointer items-center gap-3 py-2">
                                            <input
                                                type="checkbox"
                                                className="accent-btnBgPrimary h-5 w-5 shrink-0"
                                                checked={chosen.includes(id)}
                                                onChange={(event) =>
                                                    setChosen(
                                                        event.target.checked
                                                            ? [...chosen, id]
                                                            : chosen.filter(
                                                                  (item) =>
                                                                      item !==
                                                                      id,
                                                              ),
                                                    )
                                                }
                                            />
                                            <span>
                                                {name}{' '}
                                                {no && (
                                                    <span className="text-textSecondary text-sm">
                                                        {t('number', {
                                                            number: String(no),
                                                        })}
                                                    </span>
                                                )}
                                            </span>
                                        </label>
                                    </li>
                                ))}
                        </ul>
                        <div className="mt-4 flex flex-wrap items-center gap-4">
                            <button
                                type="button"
                                className="bg-btnBgPrimary cursor-pointer rounded-lg px-5 py-2 font-medium text-white disabled:cursor-default disabled:opacity-50"
                                disabled={isBusy || !chosen.length}
                                onClick={save}
                                data-cy="work-save"
                            >
                                {t('save')}
                            </button>
                            <span role="status" className="text-sm">
                                {message ||
                                    t('chosen', { count: chosen.length })}
                            </span>
                        </div>
                    </section>
                    <WorkRules rules={rules} types={data.types} />
                </div>
            )}
            <section
                className={`shadow-card min-w-0 rounded-3xl bg-white p-6 ${mayChange ? '' : 'xl:col-span-2'}`}
            >
                <Text preset="headline" tag="h2">
                    {t('overview', { year: String(year) })}
                </Text>
                <p className="mt-2" data-cy="work-sum">
                    {t('sum', {
                        done: number(sum('done')),
                        missing: number(sum('missing')),
                    })}
                    {sum('amount') > 0 &&
                        ` ${t('sum_amount', { amount: euro(sum('amount')) })}`}
                </p>
                {mayChange && (
                    <WorkRelease
                        data={data}
                        isBusy={isBusy}
                        onRelease={() => run(() => releaseWorkCharges(year))}
                        onWithdraw={() => run(() => withdrawWorkCharges(year))}
                    />
                )}
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <input
                        type="search"
                        className={field}
                        aria-label={t('search')}
                        placeholder={t('search')}
                        value={listSearch}
                        onChange={(event) => setListSearch(event.target.value)}
                    />
                    <select
                        className={field}
                        aria-label={t('filter.label')}
                        value={filter}
                        data-cy="work-filter"
                        onChange={(event) =>
                            setFilter(event.target.value as typeof filter)
                        }
                    >
                        {(['all', 'missing', 'done'] as const).map((name) => (
                            <option key={name} value={name}>
                                {t(`filter.${name}`)}
                            </option>
                        ))}
                    </select>
                </div>
                <div className="mt-3 divide-y divide-slate-200 border-t border-slate-200">
                    {listed.map((member) => (
                        <details key={member.id} data-cy="work-row">
                            <summary className="cursor-pointer py-3">
                                <span className="ml-2 font-medium">
                                    {member.name}
                                </span>{' '}
                                <span className="text-textSecondary text-sm">
                                    {t('done', { hours: number(member.done) })}
                                    {member.isExempt && ` · ${t('is_exempt')}`}
                                </span>
                                {member.missing > 0 && (
                                    <span className="text-sm text-amber-900">
                                        {' · '}
                                        {t('missing', {
                                            hours: number(member.missing),
                                        })}
                                        {member.amount > 0 &&
                                            ` (${euro(member.amount)})`}
                                    </span>
                                )}
                                {member.charge && (
                                    <span className="text-textSecondary text-sm">
                                        {' · '}
                                        {t(`charge.${member.charge.state}`, {
                                            amount: euro(member.charge.amount),
                                        })}
                                    </span>
                                )}
                            </summary>
                            <div className="flex flex-col gap-3 pb-4 pl-6">
                                {member.entries.length > 0 ? (
                                    <ul className="divide-y divide-slate-200 border-y border-slate-200">
                                        {member.entries.map((entry) => (
                                            <li
                                                key={entry.id}
                                                className="flex items-center gap-4 py-1.5"
                                            >
                                                <span className="w-24 shrink-0 tabular-nums">
                                                    {formatDate(
                                                        entry.date,
                                                        'de',
                                                    )}
                                                </span>
                                                <span className="min-w-0 flex-1 break-words">
                                                    {entry.task}
                                                </span>
                                                <span className="text-right tabular-nums">
                                                    {t('done', {
                                                        hours: number(
                                                            entry.hours,
                                                        ),
                                                    })}
                                                </span>
                                                {mayChange && (
                                                    <button
                                                        type="button"
                                                        className="cursor-pointer text-red-600"
                                                        aria-label={t('delete')}
                                                        disabled={isBusy}
                                                        onClick={() =>
                                                            confirm(
                                                                t(
                                                                    'delete_confirm',
                                                                    {
                                                                        name: member.name,
                                                                        task: entry.task,
                                                                    },
                                                                ),
                                                            ) &&
                                                            run(() =>
                                                                deleteWorkHours(
                                                                    entry.id,
                                                                ),
                                                            )
                                                        }
                                                    >
                                                        <Trash2Icon className="h-5 w-5" />
                                                    </button>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <p className="text-textSecondary text-sm">
                                        {t('empty')}
                                    </p>
                                )}
                                {mayChange && (
                                    <label className="flex w-fit cursor-pointer items-center gap-3 text-sm">
                                        <input
                                            type="checkbox"
                                            className="accent-btnBgPrimary h-5 w-5"
                                            checked={member.isExempt}
                                            disabled={isBusy}
                                            data-cy="work-exempt"
                                            onChange={(event) => {
                                                const next =
                                                    event.target.checked;
                                                run(() =>
                                                    exemptFromWork(
                                                        member.id,
                                                        next,
                                                    ),
                                                );
                                            }}
                                        />
                                        {t('exempt')}
                                    </label>
                                )}
                            </div>
                        </details>
                    ))}
                    {!listed.length && (
                        <p className="text-textSecondary py-3">{t('nobody')}</p>
                    )}
                </div>
            </section>
        </div>
    );
}
