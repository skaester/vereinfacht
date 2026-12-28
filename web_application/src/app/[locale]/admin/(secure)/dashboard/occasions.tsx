'use client';

import type { Occasions as Data } from '@/actions/members/record';
import ScrollFrame from '@/app/components/Table/ScrollFrame';
import SortButton, {
    nextSort,
    type SortState,
} from '@/app/components/Table/SortButton';
import Text from '@/app/components/Text/Text';
import { toGermanDate } from '@/utils/german-date';
import { sortBy } from '@/utils/sort';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';

const cell = 'px-4 py-2.5 text-left whitespace-nowrap';

function List({
    head,
    rows,
}: {
    head: string[];
    /** Key, cells and what counts for the order of each column. */
    rows: [string, ReactNode[], (string | number)[]][];
}) {
    const [sort, setSort] = useState<{ at: number; state: SortState }>({
        at: 0,
        state: undefined,
    });
    const sorted = sort.state
        ? sortBy(
              rows,
              ([, , values]) => values[sort.at],
              sort.state === 'descending',
          )
        : rows;
    return (
        <ScrollFrame className="mt-3">
            <table className="text-textPrimary w-full border-collapse text-base">
                <thead className="text-textSecondary border-b border-slate-300 text-sm">
                    <tr>
                        {head.map((title, at) => {
                            const state =
                                sort.at === at ? sort.state : undefined;
                            return (
                                <th
                                    key={title}
                                    scope="col"
                                    aria-sort={state}
                                    className={`${cell} font-medium`}
                                >
                                    <span className="flex items-center gap-x-1">
                                        {title}
                                        <SortButton
                                            id={String(at)}
                                            label={title}
                                            state={state}
                                            onSort={() =>
                                                setSort({
                                                    at,
                                                    state: nextSort(state),
                                                })
                                            }
                                        />
                                    </span>
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                    {sorted.map(([key, cells]) => (
                        <tr key={key} data-cy="occasion">
                            {cells.map((content, index) => (
                                <td
                                    key={index}
                                    className={`${cell} tabular-nums`}
                                >
                                    {content}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </ScrollFrame>
    );
}

/** Birthdays of this month next to the anniversaries of the financial year. */
export default function Occasions({ occasions }: { occasions: Data }) {
    const t = useTranslations('dashboard');
    const { month, birthdays, jubilees } = occasions;
    const members = jubilees?.members ?? [];
    const card = 'shadow-card min-w-0 rounded-3xl bg-white p-6';
    const link = (id: string, name: string) => (
        <Link className="underline" href={`/admin/members/${id}`}>
            {name}
        </Link>
    );

    return (
        <>
            <section
                className={`${card} ${jubilees ? '' : 'xl:col-span-2'}`}
                data-cy="birthdays"
            >
                <Text preset="headline" tag="h2">
                    {t('birthdays.title', {
                        month: new Date(`${month}-15T12:00:00Z`).toLocaleString(
                            'de-DE',
                            { month: 'long', timeZone: 'Europe/Berlin' },
                        ),
                    })}
                </Text>
                {birthdays.length ? (
                    <List
                        head={[
                            t('birthdays.day'),
                            t('birthdays.name'),
                            t('birthdays.age'),
                        ]}
                        rows={birthdays.map((item) => [
                            item.id,
                            [
                                `${toGermanDate(item.date).slice(0, 6)}`,
                                link(item.id, item.name),
                                item.round ? (
                                    <strong
                                        className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-950"
                                        title={t('birthdays.round')}
                                    >
                                        {item.number}
                                    </strong>
                                ) : (
                                    item.number
                                ),
                            ],
                            [item.date, item.name, item.number],
                        ])}
                    />
                ) : (
                    <Text className="mt-3">{t('birthdays.empty')}</Text>
                )}
            </section>
            {jubilees && (
                <section className={card} data-cy="jubilees">
                    <Text preset="headline" tag="h2">
                        {t('jubilees.title', { year: String(jubilees.year) })}
                    </Text>
                    {members.length ? (
                        <>
                            <List
                                head={[
                                    t('jubilees.jubilee'),
                                    t('jubilees.name'),
                                    t('jubilees.since'),
                                ]}
                                rows={members.map((item) => [
                                    item.id,
                                    [
                                        <strong key="years">
                                            {t('jubilees.years', {
                                                count: item.number,
                                            })}
                                        </strong>,
                                        link(item.id, item.name),
                                        toGermanDate(item.since),
                                    ],
                                    [item.number, item.name, item.since],
                                ])}
                            />
                            <a
                                className="mt-4 inline-block underline"
                                href="/api/print/jubilees"
                                target="_blank"
                            >
                                {t('jubilees.print')}
                            </a>
                        </>
                    ) : (
                        <Text className="mt-3">{t('jubilees.empty')}</Text>
                    )}
                </section>
            )}
        </>
    );
}
