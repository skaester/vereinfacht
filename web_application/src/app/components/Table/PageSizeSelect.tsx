'use client';

import {
    DEFAULT_PAGE_SIZE,
    PAGE_SIZE_COOKIE,
    pageSizes,
} from '@/utils/page-sizes';
import { paginationSearchParamParser } from '@/utils/search-params';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useQueryState } from 'nuqs';
import { ChangeEvent, useEffect, useState } from 'react';

/** Remembered in a cookie, so every list opens the way the user left it. */
export default function PageSizeSelect() {
    const t = useTranslations('general.pagination');
    const router = useRouter();
    const [, setPage] = useQueryState('page', paginationSearchParamParser);
    const [size, setSize] = useState(String(DEFAULT_PAGE_SIZE));

    useEffect(() => {
        const stored = document.cookie.match(
            new RegExp(`(?:^|; )${PAGE_SIZE_COOKIE}=([^;]+)`),
        )?.[1];
        if (stored) setSize(stored);
    }, []);

    async function change(event: ChangeEvent<HTMLSelectElement>) {
        const value = event.target.value;
        document.cookie = `${PAGE_SIZE_COOKIE}=${value}; path=/; max-age=31536000; samesite=lax`;
        setSize(value);
        await setPage(null);
        router.refresh();
    }

    return (
        <label className="text-textSecondary mt-2 ml-auto flex w-fit items-center gap-2 text-sm md:mt-0 md:py-2">
            {t('per_page')}
            <select
                value={size}
                onChange={change}
                data-cy="page-size"
                className="text-textPrimary shadow-input h-9 rounded-md bg-white px-2"
            >
                {pageSizes.map((value) => (
                    <option key={value} value={value}>
                        {value}
                    </option>
                ))}
                <option value="all">{t('all')}</option>
            </select>
        </label>
    );
}
