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
        <label className="shadow-input focus-within:ring-borderFocus flex w-fit items-center rounded-lg bg-white text-sm focus-within:ring-2">
            <span className="text-textSecondary border-r border-slate-200 px-3 py-2">
                {t('per_page')}
            </span>
            <select
                value={size}
                onChange={change}
                data-cy="page-size"
                className="text-textPrimary h-9 cursor-pointer rounded-r-lg bg-white px-2 outline-hidden"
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
