'use client';

import {
    listMemberSearchParams,
    paginationSearchParamParser,
} from '@/utils/search-params';
import { useTranslations } from 'next-intl';
import { useQueryState } from 'nuqs';

export default function NotesFilter() {
    const t = useTranslations('membership.notes');
    const [isActive, setIsActive] = useQueryState(
        'notes',
        listMemberSearchParams.notes,
    );
    const [, setPage] = useQueryState('page', paginationSearchParamParser);

    return (
        <label className="col-span-2 mb-2 flex w-fit cursor-pointer items-center gap-3">
            <input
                type="checkbox"
                className="accent-btnBgPrimary h-5 w-5"
                data-cy="notes-filter"
                checked={isActive}
                onChange={(event) => {
                    setPage(null);
                    setIsActive(event.target.checked || null);
                }}
            />
            {t('has')}
        </label>
    );
}
