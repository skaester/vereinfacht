'use client';

import type { WeaponLicense } from '@/actions/club-areas';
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
import { formatDate } from '@/utils/dates';
import { sortBy } from '@/utils/sort';
import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Fragment, useState, type ReactNode } from 'react';
import { useToast } from '@/hooks/toast/use-toast';
import { QuickReportButton, QuickReportDialog } from './quick-report';
import { WeaponLicenseDetails } from './weapon-license';

export type WeaponRow = WeaponLicense & { subject: string; report: string };
type Key =
    | 'name'
    | 'number'
    | 'leftOn'
    | 'permit'
    | 'authorityEmail'
    | 'state'
    | 'informedOn';

const actionCell =
    'md:sticky md:right-0 md:z-10 md:bg-white md:shadow-[inset_1px_0_0_0_var(--color-slate-200)]';

export default function WeaponTable({
    items,
    isFinished,
    ...rest
}: {
    items: WeaponRow[];
    isFinished: boolean;
    mayChange: boolean;
    mailReady: boolean;
    seesMembers: boolean;
}) {
    const t = useTranslations('weapon');
    const [sort, setSort] = useState<{ key: Key; state: SortState }>();
    const [opened, setOpened] = useState<string | null>(null);
    const [reported, setReported] = useState<WeaponRow | null>(null);
    const { toast } = useToast();
    const showsActions = rest.mayChange && !isFinished;
    const date = (iso: string | null) => (iso ? formatDate(iso, 'de') : '–');

    const permit = (item: WeaponLicense) =>
        [
            item.hasCard && t(item.isYellow ? 'has_yellow' : 'has_yes'),
            item.hunter && t('has_hunter'),
        ]
            .filter(Boolean)
            .join(', ');
    const state = (item: WeaponLicense) =>
        t(
            item.informedOn
                ? 'reported'
                : item.isDismissed
                  ? 'dismissed'
                  : item.hasLeft
                    ? 'to_report'
                    : 'leaves',
        );
    const values: Record<Key, (item: WeaponLicense) => unknown> = {
        name: ({ name }) => name,
        number: ({ number }) => number,
        leftOn: ({ leftOn }) => leftOn,
        permit,
        authorityEmail: ({ authorityEmail }) => authorityEmail,
        state,
        informedOn: ({ informedOn }) => informedOn,
    };
    const missing = <span className="text-textSecondary">{t('none')}</span>;
    const content: Record<
        Exclude<Key, 'name'>,
        (item: WeaponLicense) => ReactNode
    > = {
        number: ({ number }) => number ?? '–',
        leftOn: ({ leftOn, deceased }) =>
            deceased ? `${date(leftOn)} †` : date(leftOn),
        permit,
        authorityEmail: ({ authorityEmail }) => authorityEmail || missing,
        state: (item) => (
            <span
                className={`rounded-full px-2.5 py-0.5 text-sm ${
                    item.informedOn
                        ? 'bg-green-100 text-green-900'
                        : item.hasLeft && !item.isDismissed
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-slate-100'
                }`}
            >
                {state(item)}
            </span>
        ),
        informedOn: ({ informedOn }) => date(informedOn),
    };
    const keys: Key[] = [
        'name',
        'number',
        'leftOn',
        'permit',
        'authorityEmail',
        'state',
        ...(isFinished ? (['informedOn'] as const) : []),
    ];
    const rows = sort?.state
        ? sortBy(items, values[sort.key], sort.state === 'descending')
        : items;

    return (
        <>
            <ScrollFrame className={tableFrame}>
                <table className={tableStyle}>
                    <thead className={headStyle}>
                        <tr>
                            {keys.map((key) => {
                                const direction =
                                    sort?.key === key ? sort.state : undefined;
                                const label = t(`column.${key}`);

                                return (
                                    <th
                                        key={key}
                                        aria-sort={direction ?? 'none'}
                                        className={`px-3 py-2 font-medium whitespace-nowrap ${key === 'name' ? `${stickyCell} ${headCell}` : ''}`}
                                    >
                                        <span className="inline-flex items-center gap-1">
                                            {label}
                                            <SortButton
                                                id={key}
                                                label={label}
                                                state={direction}
                                                onSort={() =>
                                                    setSort({
                                                        key,
                                                        state: nextSort(
                                                            direction,
                                                        ),
                                                    })
                                                }
                                            />
                                        </span>
                                    </th>
                                );
                            })}
                            {showsActions && (
                                <th
                                    className={`px-3 py-2 font-medium ${actionCell} ${headCell}`}
                                >
                                    {t('quick.column')}
                                </th>
                            )}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                        {rows.map((item) => {
                            const isOpen = opened === item.id;
                            const toggle = () =>
                                setOpened(isOpen ? null : item.id);

                            return (
                                <Fragment key={item.id}>
                                    <tr
                                        className="group/row cursor-pointer hover:bg-slate-50"
                                        data-cy="weapon-license"
                                        onClick={toggle}
                                    >
                                        <td
                                            className={`px-3 py-2.5 ${stickyCell} md:group-hover/row:bg-slate-50`}
                                        >
                                            <button
                                                type="button"
                                                className="flex cursor-pointer items-center gap-2 text-left font-medium whitespace-nowrap"
                                                aria-expanded={isOpen}
                                                title={t('open_row', {
                                                    name: item.name,
                                                })}
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    toggle();
                                                }}
                                            >
                                                <ChevronRight
                                                    className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? 'rotate-90' : ''}`}
                                                />
                                                <span>
                                                    {item.name}
                                                    {!item.memberId && (
                                                        <span className="text-textSecondary block text-xs font-normal">
                                                            {t('former')}
                                                        </span>
                                                    )}
                                                </span>
                                            </button>
                                        </td>
                                        {keys.slice(1).map((key) => (
                                            <td
                                                key={key}
                                                className="px-3 py-2.5 whitespace-nowrap"
                                            >
                                                {content[
                                                    key as Exclude<Key, 'name'>
                                                ](item)}
                                            </td>
                                        ))}
                                        {showsActions && (
                                            <td
                                                className={`px-3 py-2.5 ${actionCell} md:group-hover/row:bg-slate-50`}
                                            >
                                                <QuickReportButton
                                                    item={item}
                                                    mailReady={rest.mailReady}
                                                    onOpen={() =>
                                                        setReported(item)
                                                    }
                                                />
                                            </td>
                                        )}
                                    </tr>
                                    {isOpen && (
                                        <tr data-cy="weapon-details">
                                            <td
                                                colSpan={
                                                    keys.length +
                                                    Number(showsActions)
                                                }
                                                className="bg-slate-50 p-0"
                                            >
                                                <div className="p-4 md:sticky md:left-0 md:w-[min(100%,46rem)] md:px-9">
                                                    <WeaponLicenseDetails
                                                        // Shows the saved state after a report or a new template
                                                        key={`${item.informedOn}-${item.isDismissed}-${item.report}-${item.subject}`}
                                                        item={item}
                                                        {...rest}
                                                    />
                                                </div>
                                            </td>
                                        </tr>
                                    )}
                                </Fragment>
                            );
                        })}
                    </tbody>
                </table>
            </ScrollFrame>
            {reported && (
                <QuickReportDialog
                    item={reported}
                    onClose={() => setReported(null)}
                    onSent={(description) =>
                        toast({ variant: 'success', description })
                    }
                />
            )}
        </>
    );
}
