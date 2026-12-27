'use client';

import {
    listMemberSearchParams,
    paginationSearchParamParser,
} from '@/utils/search-params';
import { useQueryState } from 'nuqs';

export default function CheckboxFilter({
    name,
    label,
    help,
}: {
    name: 'notes' | 'startsUp' | 'supervisor';
    label: string;
    help?: string;
}) {
    const [isActive, setIsActive] = useQueryState(
        name,
        listMemberSearchParams[name],
    );
    const [, setPage] = useQueryState('page', paginationSearchParamParser);

    return (
        <label
            className="flex w-fit cursor-pointer items-center gap-3"
            title={help}
        >
            <input
                type="checkbox"
                className="accent-btnBgPrimary h-5 w-5"
                data-cy={`${name}-filter`}
                checked={isActive}
                onChange={(event) => {
                    setPage(null);
                    setIsActive(event.target.checked || null);
                }}
            />
            {label}
        </label>
    );
}
