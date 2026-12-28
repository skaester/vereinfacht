'use client';

import { listMemberSearchParams } from '@/utils/search-params';
import { useTranslations } from 'next-intl';
import { useQueryState } from 'nuqs';

/** Also for small screens, where the header is hidden. */
export default function SortSelect({
    hasCards,
    hasDivisions,
    hasMemberships,
}: {
    hasCards: boolean;
    hasDivisions: boolean;
    hasMemberships: boolean;
}) {
    const t = useTranslations('member.sort');
    const [sort, setSort] = useQueryState('sort', listMemberSearchParams.sort);
    const options = [
        'fullName',
        'memberNumber',
        ...(hasMemberships ? (['type', 'status'] as const) : []),
        'ageClass',
        '-huntingLicense',
        ...(hasCards ? (['-weaponLicense'] as const) : []),
        ...(hasDivisions ? (['divisions'] as const) : []),
    ] as const;
    const current = options.find((option) => option === sort?.[0]);

    return (
        <label className="flex items-center gap-2">
            {t('label')}
            <select
                className="h-9 rounded-lg border border-slate-500 bg-white px-2"
                data-cy="member-sort"
                value={current ?? ''}
                onChange={(event) =>
                    setSort(
                        options.filter(
                            (option) => option === event.target.value,
                        ),
                    )
                }
            >
                <option value="">{t(sort?.length ? 'other' : 'none')}</option>
                {options.map((option) => (
                    <option key={option} value={option}>
                        {t(option.replace('-', ''))}
                    </option>
                ))}
            </select>
        </label>
    );
}
