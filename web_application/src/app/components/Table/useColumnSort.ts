'use client';

import { paginationSearchParamParser } from '@/utils/search-params';
import { sortBy } from '@/utils/sort';
import type { Column, ColumnDef } from '@tanstack/react-table';
import {
    parseAsArrayOf,
    parseAsString,
    useQueryState,
    type ParserBuilder,
} from 'nuqs';
import { useMemo, useState } from 'react';
import { nextSort, type SortButtonProps, type SortState } from './SortButton';

interface SortMeta {
    mobileLabel?: string;
    /** The name of the column for the server, if it is another one. */
    sortKey?: string;
    /** What counts in the browser, if it is not the value of the column. */
    sortValue?: (row: any) => unknown;
}

const metaOf = (column: { meta?: unknown }) => (column.meta ?? {}) as SortMeta;

const anyParser = parseAsArrayOf(parseAsString);

/** Makes every column with a value sortable, on the server or in the browser. */
export function useColumnSort<TData, TValue>(
    data: TData[],
    columns: ColumnDef<TData, TValue>[],
    parser?: ParserBuilder<any[]>,
) {
    const [query, setQuery] = useQueryState(
        'sort',
        (parser ?? anyParser) as typeof anyParser,
    );
    const [, setPage] = useQueryState('page', paginationSearchParamParser);
    const [own, setOwn] = useState<{ id: string; state: SortState }>();

    const rows = useMemo(() => {
        const column = columns.find(
            (item: any) => (item.id ?? item.accessorKey) === own?.id,
        ) as any;
        if (parser || !own?.state || !column) {
            return data;
        }
        const { sortValue } = metaOf(column);

        return sortBy(
            data,
            (row: any) =>
                sortValue
                    ? sortValue(row)
                    : column.accessorFn
                      ? column.accessorFn(row)
                      : row[column.accessorKey],
            own.state === 'descending',
        );
    }, [data, columns, own, parser]);

    function sortOf(column: Column<TData>): SortButtonProps | undefined {
        const { columnDef, id } = column;
        const { mobileLabel, sortKey = id, sortValue } = metaOf(columnDef);
        const label =
            typeof columnDef.header === 'string'
                ? columnDef.header
                : (mobileLabel ?? id);

        if (!parser) {
            const state = own?.id === id ? own.state : undefined;
            const onSort = () => setOwn({ id, state: nextSort(state) });

            return column.accessorFn || sortValue
                ? { id, label, state, onSort }
                : undefined;
        }
        // Only what the server knows
        if (!parser.parse(sortKey)?.length) {
            return undefined;
        }
        const state =
            query?.[0] === sortKey
                ? 'ascending'
                : query?.[0] === `-${sortKey}`
                  ? 'descending'
                  : undefined;

        return {
            id: sortKey,
            label,
            state,
            onSort: () => {
                const next = nextSort(state);
                setQuery(
                    next
                        ? [next === 'ascending' ? sortKey : `-${sortKey}`]
                        : null,
                );
                setPage(null);
            },
        };
    }

    return { rows, sortOf };
}
