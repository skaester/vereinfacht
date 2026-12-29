'use client';

import type { FormerMember } from '@/actions/cleanup';
import ScrollFrame, {
    headCell,
    headStyle,
    stickyCell,
    tableFrame,
    tableStyle,
} from '@/app/components/Table/ScrollFrame';
import SortButton, {
    nextSort,
    type SortState,
} from '@/app/components/Table/SortButton';
import { sortBy } from '@/utils/sort';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';

export const germanDate = (iso: string) => iso.split('-').reverse().join('.');

const columns = {
    name: ({ name }: FormerMember) => name,
    number: ({ number }: FormerMember) => number,
    left: ({ leftOn }: FormerMember) => leftOn,
    dueFrom: ({ dueFrom }: FormerMember) => dueFrom,
    state: ({ blocks }: FormerMember) => blocks.length,
};
type Key = keyof typeof columns;

interface Props {
    items: FormerMember[];
    links: { claim: string; weapon: string };
    /** Without it nobody can be chosen. */
    selection?: { chosen: string[]; onChange: (chosen: string[]) => void };
    isBusy?: boolean;
    action: (item: FormerMember) => ReactNode;
    keys?: Key[];
}

export default function FormerTable({
    items,
    links,
    selection,
    isBusy,
    action,
    keys = ['name', 'number', 'left', 'state'],
}: Props) {
    const t = useTranslations('cleanup');
    const [sort, setSort] = useState<{ key: Key; state: SortState }>();
    const rows = sort?.state
        ? sortBy(items, columns[sort.key], sort.state === 'descending')
        : items;
    const free = items.filter(({ blocks }) => !blocks.length);
    const cell = 'px-3 py-2.5 align-top';

    const reasons = ({ blocks }: FormerMember) =>
        blocks.length ? (
            <ul className="space-y-1">
                {blocks.map((block) => {
                    const text =
                        block.type === 'debit'
                            ? t('block.debit', {
                                  date: germanDate(block.date),
                                  until: germanDate(block.until),
                              })
                            : t(`block.${block.type}`);
                    const href =
                        block.type === 'claim' || block.type === 'weapon'
                            ? links[block.type]
                            : '';

                    return (
                        <li key={block.type} className="text-amber-900">
                            {href ? (
                                <Link className="underline" href={href}>
                                    {text}
                                </Link>
                            ) : (
                                text
                            )}
                        </li>
                    );
                })}
            </ul>
        ) : (
            t('free')
        );

    const content: Record<Key, (item: FormerMember) => ReactNode> = {
        name: ({ id, name }) => (
            <Link
                className="font-medium underline"
                href={`/admin/members/${id}`}
            >
                {name}
            </Link>
        ),
        number: ({ number }) => number ?? '–',
        left: ({ leftOn, isDeceased }) =>
            !leftOn
                ? '–'
                : isDeceased
                  ? t('deceased', { date: germanDate(leftOn) })
                  : germanDate(leftOn),
        dueFrom: ({ dueFrom }) => (dueFrom ? germanDate(dueFrom) : '–'),
        state: reasons,
    };

    return (
        <ScrollFrame className={tableFrame}>
            <table className={tableStyle}>
                <thead className={headStyle}>
                    <tr>
                        {selection && (
                            <th className="w-10 px-3 py-2">
                                <input
                                    type="checkbox"
                                    aria-label={t('select_all')}
                                    title={t('select_all')}
                                    data-cy="cleanup-select-all"
                                    disabled={isBusy || !free.length}
                                    checked={
                                        free.length > 0 &&
                                        selection.chosen.length === free.length
                                    }
                                    onChange={({ target }) =>
                                        selection.onChange(
                                            target.checked
                                                ? free.map(({ id }) => id)
                                                : [],
                                        )
                                    }
                                />
                            </th>
                        )}
                        {keys.map((key) => {
                            const state =
                                sort?.key === key ? sort.state : undefined;

                            return (
                                <th
                                    key={key}
                                    aria-sort={state ?? 'none'}
                                    className={`px-3 py-2 font-medium whitespace-nowrap ${key === 'name' ? `${stickyCell} ${headCell}` : ''}`}
                                >
                                    <span className="inline-flex items-center gap-1">
                                        {t(key)}
                                        <SortButton
                                            id={key}
                                            label={t(key)}
                                            state={state}
                                            onSort={() =>
                                                setSort({
                                                    key,
                                                    state: nextSort(state),
                                                })
                                            }
                                        />
                                    </span>
                                </th>
                            );
                        })}
                        <th className="px-3 py-2 font-medium">
                            {t('actions')}
                        </th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                    {rows.map((item) => (
                        <tr key={item.id} data-cy={`former-${item.id}`}>
                            {selection && (
                                <td className={cell}>
                                    <input
                                        type="checkbox"
                                        aria-label={t('select', {
                                            name: item.name,
                                        })}
                                        disabled={
                                            isBusy || item.blocks.length > 0
                                        }
                                        checked={selection.chosen.includes(
                                            item.id,
                                        )}
                                        onChange={({ target }) =>
                                            selection.onChange(
                                                target.checked
                                                    ? [
                                                          ...selection.chosen,
                                                          item.id,
                                                      ]
                                                    : selection.chosen.filter(
                                                          (id) =>
                                                              id !== item.id,
                                                      ),
                                            )
                                        }
                                    />
                                </td>
                            )}
                            {keys.map((key) => (
                                <td
                                    key={key}
                                    className={`${cell} ${key === 'name' ? stickyCell : key === 'state' ? 'min-w-56' : 'whitespace-nowrap'}`}
                                >
                                    {content[key](item)}
                                </td>
                            ))}
                            <td className={`${cell} whitespace-nowrap`}>
                                {action(item)}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </ScrollFrame>
    );
}
