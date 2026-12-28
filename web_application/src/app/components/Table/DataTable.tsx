'use client';
import type { ParserBuilder } from 'nuqs';
import SortButton from './SortButton';
import { useColumnSort } from './useColumnSort';
import { useTranslations } from 'next-intl';

import type { ReactNode } from 'react';
import type { FormAction } from '@/types/form-actions';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/app/components/ui/table';
import { ResourceName } from '@/resources/resource';
import { Model } from '@/types/models';
import {
    ColumnDef,
    flexRender,
    getCoreRowModel,
    TableOptions,
    useReactTable,
} from '@tanstack/react-table';
import { useAccess } from '@/app/[locale]/admin/(secure)/components/AccessProvider';
import { mayOpen } from '@/utils/may';
import { TableAction } from './TableAction';
import TablePagination from './TablePagination';
import TableFilters, { type TableFilter } from './TableFilters';
import TableSearch from './TableSearch';
import type { ColumnSort } from './SortButton';
import { cn } from '@/utils/shadcn';
import Text from '../Text/Text';
import { getI18nNamespace } from '@/utils/strings';
import { useRef, useState } from 'react';
import DragHandle, { DragState } from './DragHandle';
import SideScroll from './SideScroll';

export interface TableSelection {
    ids: ReadonlySet<string>;
    /** All entries of all pages are chosen, single ones cannot be taken out. */
    isAll: boolean;
    label: (row: any) => string;
    onToggle: (ids: string[], isSelected: boolean) => void;
}

export interface TableOrder {
    label: (row: any) => string;
    disabled?: boolean;
    onMove: (from: number, to: number) => void;
}

interface DataTableProps<TData, TValue> {
    data: TData[];
    defaultColumn?: TableOptions<TData>['defaultColumn'];
    columns: ColumnDef<TData, TValue>[];
    resourceName: ResourceName;
    canView?: boolean;
    canEdit?: boolean | ((row: TData) => boolean);
    onEdit?: (row: TData) => void;
    canDelete?: boolean | ((row: TData) => boolean);
    deleteAction?: FormAction;
    totalPages?: number;
    /** Number of entries on all pages. */
    total?: number;
    /** Placeholder of the search field, if the list can be searched. */
    search?: string;
    filters?: TableFilter[];
    /** Name of the order without any choice. */
    defaultSort?: string;
    className?: string;
    header?: boolean | string;
    selection?: TableSelection;
    /** Shows a handle in front of each row to change the order. */
    order?: TableOrder;
    toolbar?: ReactNode;
    /** For lists with several pages: the server sorts. Otherwise the rows are sorted here. */
    sortParser?: ParserBuilder<any[]>;
}

interface TableActionsProps {
    renderActions: () => ReactNode;
    hasActions: boolean;
}

function TableActions({ renderActions, hasActions }: TableActionsProps) {
    if (!hasActions) {
        return null;
    }

    return <div className="flex items-center">{renderActions()}</div>;
}

export function DataTable<TData extends Model, TValue>({
    data,
    defaultColumn,
    columns,
    resourceName,
    canView = false,
    canEdit: canEditRow = false,
    onEdit,
    canDelete = false,
    deleteAction: deleteRow,
    className,
    header,
    totalPages,
    total,
    search,
    filters = [],
    defaultSort,
    selection,
    order,
    toolbar,
    sortParser,
}: DataTableProps<TData, TValue>) {
    const frame = useRef<HTMLDivElement>(null);
    const { rows, sortOf } = useColumnSort(data, columns, sortParser);
    const table = useReactTable({
        defaultColumn,
        data: rows,
        columns,
        getCoreRowModel: getCoreRowModel(),
    });
    const t = useTranslations();
    const [drag, setDrag] = useState<DragState | null>(null);
    const access = useAccess();
    const editPath = `/admin/${resourceName}/edit`;
    const canEdit = mayOpen(access, editPath) && canEditRow;
    const deleteAction = mayOpen(access, `/admin/${resourceName}/delete`)
        ? deleteRow
        : undefined;
    const hasActions = Boolean(canEdit || canView || deleteAction);
    const stickyActionsClass =
        'md:sticky md:right-0 md:z-20 md:whitespace-nowrap md:shadow-[inset_1px_0_0_0_var(--color-slate-200)]';
    // The name stays in view while the table is moved sideways
    const stickyNameClass =
        'md:sticky md:left-0 md:z-10 md:shadow-[inset_-1px_0_0_0_var(--color-slate-200)]';
    const pageIds = rows.map(({ id }) => String(id));
    const isPageSelected =
        !!selection &&
        pageIds.length > 0 &&
        (selection.isAll || pageIds.every((id) => selection.ids.has(id)));
    const isSelected = (id: string | number) =>
        !!selection && (selection.isAll || selection.ids.has(String(id)));

    const renderCheckbox = (
        label: string,
        ids: string[],
        checked: boolean,
        cy: string,
    ) => (
        <input
            type="checkbox"
            className="block"
            aria-label={label}
            title={label}
            data-cy={cy}
            checked={checked}
            disabled={selection?.isAll || !ids.length}
            onChange={(event) => selection?.onToggle(ids, event.target.checked)}
        />
    );

    const renderHandle = (row: TData, index: number, id: string) =>
        order && (
            <DragHandle
                index={index}
                count={data.length}
                name={order.label(row)}
                id={id}
                disabled={order.disabled}
                onDrag={setDrag}
                onMove={order.onMove}
            />
        );
    // A line shows where the row will be dropped
    const dropLine = (index: number) =>
        drag && drag.to === index && drag.from !== index
            ? drag.to < drag.from
                ? 'max-md:ring-2 max-md:ring-blue-600 md:[&>td]:shadow-[inset_0_3px_0_0_#2563eb]'
                : 'max-md:ring-2 max-md:ring-blue-600 md:[&>td]:shadow-[inset_0_-3px_0_0_#2563eb]'
            : '';

    const sorts = sortParser
        ? table
              .getFlatHeaders()
              .map(({ column }) => sortOf(column))
              .filter((sort): sort is ColumnSort => !!sort)
        : [];
    const hasBar = Boolean(search || filters.length);

    return (
        <div className={cn('col-span-2', className)}>
            {header && (
                <Text preset="headline">
                    {header === true
                        ? t(`${getI18nNamespace(resourceName)}.title.one`)
                        : header}
                </Text>
            )}
            <div className="md:shadow-card md:overflow-clip md:rounded-2xl md:bg-white">
                {(hasBar || sorts.length > 0) && (
                    <div
                        className={cn(
                            'flex items-center gap-3 max-md:mb-3 md:px-4 md:py-3',
                            !hasBar && 'md:hidden',
                        )}
                    >
                        {search && <TableSearch placeholder={search} />}
                        <TableFilters
                            filters={filters}
                            sorts={sorts}
                            defaultSort={defaultSort}
                        />
                    </div>
                )}
                {toolbar && (
                    <div className="max-md:mb-3 md:border-t md:border-slate-200 md:bg-slate-50 md:px-4 md:py-2">
                        {toolbar}
                    </div>
                )}
                {selection && data.length > 0 && (
                    <label className="mb-3 flex w-fit items-center gap-2 text-sm md:hidden">
                        {renderCheckbox(
                            t('bulk.select_page'),
                            pageIds,
                            isPageSelected,
                            'select-page-mobile',
                        )}
                        {t('bulk.select_page')}
                    </label>
                )}
                <Table className="md:min-w-max" frameRef={frame}>
                    <TableHeader>
                        {table.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {order && (
                                    <TableHead className="w-0 pr-0">
                                        <span className="sr-only">
                                            {t('order.title')}
                                        </span>
                                    </TableHead>
                                )}
                                {selection && (
                                    <TableHead className="w-0 pr-0">
                                        {renderCheckbox(
                                            t('bulk.select_page'),
                                            pageIds,
                                            isPageSelected,
                                            'select-page',
                                        )}
                                    </TableHead>
                                )}
                                {headerGroup.headers.map((header, index) => {
                                    const sort = sortOf(header.column);

                                    return (
                                        <TableHead
                                            key={header.id}
                                            aria-sort={sort?.state}
                                            className={
                                                index === 0
                                                    ? `${stickyNameClass} md:bg-bgSurfaceSolidSubtle`
                                                    : undefined
                                            }
                                        >
                                            {header.isPlaceholder ? null : (
                                                <div className="text-textSecondary flex items-center gap-x-1 text-sm font-medium whitespace-nowrap">
                                                    {flexRender(
                                                        header.column.columnDef
                                                            .header,
                                                        header.getContext(),
                                                    )}
                                                    {sort && (
                                                        <SortButton {...sort} />
                                                    )}
                                                </div>
                                            )}
                                        </TableHead>
                                    );
                                })}
                                {hasActions && (
                                    <TableHead
                                        className={cn(
                                            stickyActionsClass,
                                            'md:bg-bgSurfaceSolidSubtle',
                                        )}
                                    >
                                        <div className="text-textSecondary text-sm font-medium">
                                            <span>{t('general.actions')}</span>
                                        </div>
                                    </TableHead>
                                )}
                            </TableRow>
                        ))}
                    </TableHeader>
                    <TableBody>
                        {table.getRowModel().rows?.length ? (
                            table.getRowModel().rows.map((row) => {
                                const cells = row.getVisibleCells();

                                const mobileHeaderCell =
                                    cells.find(
                                        (c) =>
                                            (c.column.columnDef as any).meta
                                                ?.isMobileHeader,
                                    ) || cells[0];

                                const renderActions = () => (
                                    <>
                                        {typeof canEdit === 'function' ? (
                                            <TableAction
                                                type="edit"
                                                href={
                                                    onEdit
                                                        ? undefined
                                                        : `/admin/${resourceName}/edit/${row.original.id}`
                                                }
                                                onClick={
                                                    onEdit
                                                        ? () =>
                                                              onEdit(
                                                                  row.original,
                                                              )
                                                        : undefined
                                                }
                                                disabled={
                                                    canEdit(row.original) ===
                                                    false
                                                }
                                                id={row.original.id}
                                            />
                                        ) : (
                                            canEdit && (
                                                <TableAction
                                                    type="edit"
                                                    href={
                                                        onEdit
                                                            ? undefined
                                                            : `/admin/${resourceName}/edit/${row.original.id}`
                                                    }
                                                    onClick={
                                                        onEdit
                                                            ? () =>
                                                                  onEdit(
                                                                      row.original,
                                                                  )
                                                            : undefined
                                                    }
                                                    id={row.original.id}
                                                />
                                            )
                                        )}
                                        {typeof canDelete === 'function' &&
                                        deleteAction ? (
                                            <TableAction
                                                type="delete"
                                                deleteAction={deleteAction}
                                                disabled={
                                                    canDelete(row.original) ===
                                                    false
                                                }
                                                id={row.original.id}
                                                resourceName={resourceName}
                                            />
                                        ) : (
                                            deleteAction && (
                                                <TableAction
                                                    type="delete"
                                                    deleteAction={deleteAction}
                                                    id={row.original.id}
                                                    resourceName={resourceName}
                                                />
                                            )
                                        )}
                                    </>
                                );

                                return (
                                    <TableRow
                                        key={row.original.id ?? row.id}
                                        className={cn(
                                            'group/row',
                                            drag?.from === row.index &&
                                                'opacity-40',
                                            dropLine(row.index),
                                        )}
                                        data-state={
                                            isSelected(row.original.id!) &&
                                            'selected'
                                        }
                                        data-cy={`${row.index}-row`}
                                    >
                                        <td className="border-borderSubtle flex items-center justify-between border-b py-4 pr-3 pl-4 md:hidden">
                                            <div className="text-textPrimary flex items-center gap-3 text-base [&_a]:underline">
                                                {renderHandle(
                                                    row.original,
                                                    row.index,
                                                    `${row.original.id}-mobile`,
                                                )}
                                                {selection &&
                                                    renderCheckbox(
                                                        t('bulk.select', {
                                                            name: selection.label(
                                                                row.original,
                                                            ),
                                                        }),
                                                        [
                                                            String(
                                                                row.original.id,
                                                            ),
                                                        ],
                                                        isSelected(
                                                            row.original.id!,
                                                        ),
                                                        `select-${row.original.id}-mobile`,
                                                    )}
                                                {flexRender(
                                                    mobileHeaderCell.column
                                                        .columnDef.cell,
                                                    mobileHeaderCell.getContext(),
                                                )}
                                            </div>
                                            <TableActions
                                                hasActions={hasActions}
                                                renderActions={renderActions}
                                            />
                                        </td>

                                        {order && (
                                            <TableCell className="hidden w-0 md:table-cell md:pr-0">
                                                {renderHandle(
                                                    row.original,
                                                    row.index,
                                                    String(row.original.id),
                                                )}
                                            </TableCell>
                                        )}
                                        {selection && (
                                            <TableCell className="hidden w-0 md:table-cell md:pr-0 md:group-data-[state=selected]/row:shadow-[inset_3px_0_0_0_var(--button)]">
                                                {renderCheckbox(
                                                    t('bulk.select', {
                                                        name: selection.label(
                                                            row.original,
                                                        ),
                                                    }),
                                                    [String(row.original.id)],
                                                    isSelected(
                                                        row.original.id!,
                                                    ),
                                                    `select-${row.original.id}`,
                                                )}
                                            </TableCell>
                                        )}
                                        {cells.map((cell, index) => {
                                            const isMobileHeader =
                                                cell.id === mobileHeaderCell.id;

                                            const isLastCell =
                                                index === cells.length - 1;

                                            return (
                                                <TableCell
                                                    key={cell.id}
                                                    data-cy={`${cell.id}-cell`}
                                                    className={cn(
                                                        index === 0 &&
                                                            `${stickyNameClass} md:bg-white md:group-hover/row:bg-slate-50 md:group-data-[state=selected]/row:bg-slate-50`,
                                                        isMobileHeader
                                                            ? 'hidden md:table-cell'
                                                            : `flex md:table-cell md:items-start ${isLastCell ? '' : 'border-borderSubtle border-b md:border-0'}`,
                                                    )}
                                                >
                                                    <span className="text-textSecondary w-1/2 pr-4 text-sm font-medium break-normal hyphens-auto md:hidden md:w-auto md:pr-0">
                                                        {(
                                                            cell.column
                                                                .columnDef as any
                                                        ).meta?.mobileLabel ||
                                                            cell.column.id}
                                                    </span>
                                                    <div
                                                        className={cn(
                                                            'wrap-break text-textPrimary flex w-1/2 justify-start overflow-visible text-left md:w-auto md:flex-auto',
                                                        )}
                                                    >
                                                        {flexRender(
                                                            cell.column
                                                                .columnDef.cell,
                                                            cell.getContext(),
                                                        )}
                                                    </div>
                                                </TableCell>
                                            );
                                        })}

                                        {hasActions && (
                                            <TableCell
                                                key="actions"
                                                className={cn(
                                                    'hidden md:table-cell',
                                                    stickyActionsClass,
                                                    'md:bg-white md:group-hover/row:bg-slate-50 md:group-data-[state=selected]/row:bg-slate-50',
                                                )}
                                            >
                                                <div className="relative z-10">
                                                    <TableActions
                                                        hasActions={hasActions}
                                                        renderActions={
                                                            renderActions
                                                        }
                                                    />
                                                </div>
                                            </TableCell>
                                        )}
                                    </TableRow>
                                );
                            })
                        ) : (
                            <TableRow>
                                <TableCell
                                    colSpan={
                                        columns.length +
                                        (hasActions ? 1 : 0) +
                                        (selection ? 1 : 0) +
                                        (order ? 1 : 0)
                                    }
                                    className="flex h-24 justify-center text-center md:table-cell"
                                >
                                    {t('general.no_results')}
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
                <SideScroll frame={frame} />
                <TablePagination
                    totalPages={totalPages}
                    total={total}
                    count={rows.length}
                />
            </div>
        </div>
    );
}
