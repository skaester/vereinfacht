'use client';

import { useTranslations } from 'next-intl';
import { Button } from '../ui/button';
import IconSorting from '/public/svg/sorting.svg';
import IconSortingAscending from '/public/svg/sorting_ascending.svg';
import IconSortingDescending from '/public/svg/sorting_descending.svg';

export type SortState = 'ascending' | 'descending' | undefined;

/** The next click: ascending, descending, back to the usual order. */
export const nextSort = (state: SortState): SortState =>
    state === undefined
        ? 'ascending'
        : state === 'ascending'
          ? 'descending'
          : undefined;

export interface SortButtonProps {
    id: string;
    label: string;
    state: SortState;
    onSort: () => void;
}

/** The order of a column, also to choose it from a list. */
export interface ColumnSort extends SortButtonProps {
    sortTo: (state: SortState) => void;
    /** Descending is the useful order, e.g. those with a permit first. */
    descFirst?: boolean;
}

export default function SortButton({
    id,
    label,
    state,
    onSort,
}: SortButtonProps) {
    const t = useTranslations('general.sort');
    const title = t(state ?? 'none', { name: label });

    return (
        <Button
            type="button"
            className="cursor-pointer"
            variant="tertiaryGray"
            size="iconSm"
            title={title}
            aria-label={title}
            data-cy={`sort-${id}`}
            onClick={onSort}
            rightIcon={
                state === 'descending' ? (
                    <IconSortingDescending />
                ) : state === 'ascending' ? (
                    <IconSortingAscending />
                ) : (
                    <IconSorting />
                )
            }
        />
    );
}
