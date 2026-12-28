'use client';

import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/app/components/ui/popover';
import { paginationSearchParamParser } from '@/utils/search-params';
import { FilterIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ParserBuilder, useQueryStates } from 'nuqs';
import { PropsWithChildren } from 'react';
import DateInput from '../Input/DateInput';
import type { ColumnSort, SortState } from './SortButton';

type Parser = ParserBuilder<any>;

export type TableFilter = { label: string } & (
    | {
          type: 'select';
          key: string;
          parser: Parser;
          options: readonly { value: string; label: string }[];
      }
    | { type: 'check'; key: string; parser: Parser; help?: string }
    | { type: 'boolean'; key: string; parser: Parser; yes: string; no: string }
    | {
          type: 'dates';
          from: string;
          to: string;
          fromParser: Parser;
          toParser: Parser;
      }
);

interface Props {
    filters: TableFilter[];
    /** Columns to sort by. On phones there are no column headers to click. */
    sorts: ColumnSort[];
    /** Name of the order without any choice. */
    defaultSort?: string;
}

const field =
    'shadow-input text-textPrimary focus:ring-borderFocus h-10 w-full rounded-lg bg-white px-3 text-sm outline-hidden focus:ring-2';

function Row({ label, children }: PropsWithChildren<{ label: string }>) {
    return (
        <label className="flex flex-col gap-1.5 text-sm font-medium">
            {label}
            {children}
        </label>
    );
}

const isSet = (value: unknown) =>
    Array.isArray(value)
        ? value.length > 0
        : value !== null && value !== undefined && value !== '';

/** All filters of a list behind one funnel, as in the admin console. */
export default function TableFilters({ filters, sorts, defaultSort }: Props) {
    const t = useTranslations('general');
    const parsers: Record<string, Parser> = {};
    filters.forEach((filter) => {
        if (filter.type === 'dates') {
            parsers[filter.from] = filter.fromParser;
            parsers[filter.to] = filter.toParser;
        } else {
            parsers[filter.key] = filter.parser;
        }
    });
    const [values, setValues] = useQueryStates({
        ...parsers,
        page: paginationSearchParamParser,
    } as Record<string, Parser>);

    if (!filters.length && !sorts.length) return null;

    const set = (key: string, value: unknown) =>
        setValues({ [key]: isSet(value) ? value : null, page: null });
    const isActive = (filter: TableFilter) =>
        filter.type === 'dates'
            ? isSet(values[filter.from]) || isSet(values[filter.to])
            : filter.type === 'check'
              ? values[filter.key] === true
              : isSet(values[filter.key]);
    const count = filters.filter(isActive).length;
    const sorted = sorts.find(({ state }) => state);
    const title = t(filters.length ? 'filter.title' : 'sort.label');

    const input = (filter: TableFilter) => {
        if (filter.type === 'check') {
            return (
                <label
                    key={filter.key}
                    title={filter.help}
                    className="flex w-fit cursor-pointer items-center gap-3 text-sm font-medium"
                >
                    <input
                        type="checkbox"
                        data-cy={`${filter.key}-filter`}
                        checked={values[filter.key] === true}
                        onChange={({ target }) =>
                            set(filter.key, target.checked || null)
                        }
                    />
                    {filter.label}
                </label>
            );
        }

        if (filter.type === 'dates') {
            return (
                <fieldset key={filter.from}>
                    <legend className="mb-1.5 text-sm font-medium">
                        {filter.label}
                    </legend>
                    <div className="flex flex-col gap-2">
                        {(['from', 'to'] as const).map((end) => (
                            <div key={end} className="relative">
                                <DateInput
                                    id={filter[end]}
                                    aria-label={`${filter.label} ${t(`filter.${end}`)}`}
                                    title={t(`filter.${end}`)}
                                    className={field}
                                    value={values[filter[end]] ?? ''}
                                    onChange={({ target }) =>
                                        set(filter[end], target.value)
                                    }
                                />
                            </div>
                        ))}
                    </div>
                </fieldset>
            );
        }

        const value = values[filter.key];
        const options =
            filter.type === 'boolean'
                ? [
                      { value: 'true', label: filter.yes },
                      { value: 'false', label: filter.no },
                  ]
                : filter.options;
        const chosen = Array.isArray(value)
            ? value
            : isSet(value)
              ? [value]
              : [];

        return (
            <Row key={filter.key} label={filter.label}>
                <select
                    data-cy={`${filter.key}-filter`}
                    className={field}
                    // Addresses from before may still name several values
                    value={chosen.length > 1 ? '*' : String(chosen[0] ?? '')}
                    onChange={({ target }) =>
                        set(
                            filter.key,
                            !target.value
                                ? null
                                : filter.type === 'boolean'
                                  ? target.value === 'true'
                                  : [target.value],
                        )
                    }
                >
                    <option value="">{t('filter.all')}</option>
                    {chosen.length > 1 && (
                        <option value="*">{t('filter.several')}</option>
                    )}
                    {options.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
            </Row>
        );
    };

    return (
        <Popover>
            <PopoverTrigger
                type="button"
                title={title}
                aria-label={
                    count ? `${title}, ${t('filter.active', { count })}` : title
                }
                data-cy="table-filters"
                className={`hover:bg-btnTertiaryHover focus-visible:ring-borderFocus relative ml-auto flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg outline-hidden focus-visible:ring-2 ${
                    count ? 'text-textLink' : 'text-textSecondary'
                } ${filters.length ? '' : 'md:hidden'}`}
            >
                <FilterIcon className="size-5 fill-current" />
                {filters.length > 0 && (
                    <span
                        className="text-textLink absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-md bg-blue-50 px-1 text-xs font-medium tabular-nums ring-1 ring-blue-200"
                        data-cy="table-filters-count"
                    >
                        {count}
                    </span>
                )}
            </PopoverTrigger>
            <PopoverContent
                align="end"
                className="text-textPrimary flex max-h-(--radix-popover-content-available-height) w-80 max-w-[calc(100vw-2rem)] flex-col gap-5 overflow-y-auto rounded-xl p-6"
            >
                {filters.length > 0 && (
                    <div className="flex items-center justify-between gap-4">
                        <h2 className="text-base font-semibold">
                            {t('filter.title')}
                        </h2>
                        <button
                            type="button"
                            className="text-textError hover:text-textErrorHover cursor-pointer text-sm font-medium hover:underline disabled:cursor-default disabled:no-underline"
                            data-cy="table-filters-reset"
                            onClick={() =>
                                setValues({
                                    ...Object.fromEntries(
                                        Object.keys(parsers).map((key) => [
                                            key,
                                            null,
                                        ]),
                                    ),
                                    page: null,
                                })
                            }
                        >
                            {t('filter.reset')}
                        </button>
                    </div>
                )}
                {filters.map(input)}
                {sorts.length > 0 && (
                    <div
                        className={
                            filters.length
                                ? 'border-borderSubtle flex flex-col gap-2 border-t pt-5'
                                : 'flex flex-col gap-2'
                        }
                    >
                        <Row label={t('sort.label')}>
                            <select
                                className={field}
                                data-cy="table-sort"
                                value={sorted?.id ?? ''}
                                onChange={({ target }) => {
                                    const next = sorts.find(
                                        ({ id }) => id === target.value,
                                    );
                                    if (next) {
                                        next.sortTo(
                                            next.descFirst
                                                ? 'descending'
                                                : 'ascending',
                                        );
                                    } else {
                                        sorts[0].sortTo(undefined);
                                    }
                                }}
                            >
                                <option value="">
                                    {defaultSort ?? t('sort.usual')}
                                </option>
                                {sorts.map(({ id, label }) => (
                                    <option key={id} value={id}>
                                        {label}
                                    </option>
                                ))}
                            </select>
                        </Row>
                        {sorted && (
                            <select
                                className={field}
                                aria-label={t('sort.direction')}
                                data-cy="table-sort-direction"
                                value={sorted.state}
                                onChange={({ target }) =>
                                    sorted.sortTo(target.value as SortState)
                                }
                            >
                                <option value="ascending">
                                    {t('sort.up')}
                                </option>
                                <option value="descending">
                                    {t('sort.down')}
                                </option>
                            </select>
                        )}
                    </div>
                )}
            </PopoverContent>
        </Popover>
    );
}
