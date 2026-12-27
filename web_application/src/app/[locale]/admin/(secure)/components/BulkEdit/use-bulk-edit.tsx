'use client';

import type { BulkOrder } from '@/actions/members/record';
import type { TableSelection } from '@/app/components/Table/DataTable';
import { Button } from '@/app/components/ui/button';
import { may } from '@/utils/may';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAccess } from '../AccessProvider';
import BulkEditDialog from './BulkEditDialog';

interface Props<TRow> {
    area: BulkOrder['area'];
    isEnabled: boolean;
    rows: TRow[];
    /** Number of entries on all pages. */
    total?: number;
    filter: NonNullable<BulkOrder['filter']>;
    label: (row: TRow) => string;
}

/** Checkboxes and the toolbar to edit several entries of a list at once. */
export function useBulkEdit<TRow extends { id?: string | number }>({
    area,
    isEnabled,
    rows,
    total = rows.length,
    filter,
    label,
}: Props<TRow>): {
    selection?: TableSelection;
    toolbar?: React.ReactNode;
} {
    const t = useTranslations('bulk');
    const access = useAccess();
    const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
    // Remembers the filter: "all matches" ends as soon as other ones are shown
    const [allOf, setAllOf] = useState<string | null>(null);
    const filterKey = JSON.stringify(filter);
    const isAll = allOf === filterKey && total > 0;

    if (!isEnabled || !may(access, `update ${area}`)) return {};

    const count = isAll ? total : ids.size;
    const isPageSelected =
        rows.length > 0 && rows.every(({ id }) => ids.has(String(id)));

    function clear() {
        setIds(new Set());
        setAllOf(null);
    }

    return {
        selection: {
            ids,
            isAll,
            label,
            onToggle: (changed, isSelected) =>
                setIds((current) => {
                    const next = new Set(current);
                    changed.forEach((id) =>
                        isSelected ? next.add(id) : next.delete(id),
                    );

                    return next;
                }),
        },
        toolbar: (
            <div className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                {count === 0 ? (
                    <span className="text-textSecondary">{t('hint')}</span>
                ) : (
                    <>
                        <span
                            role="status"
                            className="font-medium"
                            data-cy="bulk-count"
                        >
                            {t('selected', { count })}
                        </span>
                        <BulkEditDialog
                            area={area}
                            count={count}
                            target={
                                isAll ? { filter } : { ids: Array.from(ids) }
                            }
                            onDone={clear}
                        />
                        {!isAll && isPageSelected && total > rows.length && (
                            <Button
                                type="button"
                                variant="tertiaryGray"
                                data-cy="bulk-all"
                                onClick={() => setAllOf(filterKey)}
                            >
                                {t('select_all', { count: total })}
                            </Button>
                        )}
                        <Button
                            type="button"
                            variant="tertiaryGray"
                            data-cy="bulk-clear"
                            onClick={clear}
                        >
                            {t('clear')}
                        </Button>
                    </>
                )}
            </div>
        ),
    };
}
