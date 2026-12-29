'use client';

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/app/components/DropdownMenu';
import { YEAR_COOKIE, YEAR_EVENT } from '@/utils/business-years';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import IconChevronDown from '/public/svg/chevron_down.svg';

interface Props {
    year: number;
    current: number;
    /** Without a choice the year is only shown. */
    years?: number[] | null;
}

export default function BusinessYear({ year, current, years }: Props) {
    const t = useTranslations('business_year');
    const router = useRouter();
    const text = (
        <span className="whitespace-nowrap">
            <span className="hidden md:inline">{t('title')} </span>
            <b className="font-semibold">{year}</b>
        </span>
    );
    const frame =
        'ml-3 flex shrink-0 items-center gap-x-2 rounded-lg border px-3 py-1.5 text-sm md:ml-5';

    function choose(value: number) {
        // Until the browser is closed, and the current year is never fixed:
        // so it moves on by itself on 1 January
        document.cookie =
            value === current
                ? `${YEAR_COOKIE}=; path=/; max-age=0; samesite=lax`
                : `${YEAR_COOKIE}=${value}; path=/; samesite=lax`;
        window.dispatchEvent(new Event(YEAR_EVENT));
        // The page number of the other year may not exist
        const url = new URL(window.location.href);
        if (url.searchParams.has('page')) {
            url.searchParams.delete('page');
            router.replace(url.pathname + url.search);
        }
        router.refresh();
    }

    if (!years || years.length < 2) {
        return (
            <span
                className={`${frame} text-textPrimary border-slate-200`}
                aria-label={`${t('title')} ${year}`}
                data-cy="business-year"
            >
                {text}
            </span>
        );
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                className={`${frame} cursor-pointer ${
                    year === current
                        ? 'text-textPrimary border-slate-200 bg-white'
                        : 'border-amber-300 bg-amber-50 text-amber-900'
                }`}
                aria-label={t('choose', { year })}
                data-cy="business-year"
            >
                {text}
                <IconChevronDown />
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="start"
                className="max-h-80 min-w-48 overflow-y-auto"
            >
                {years.map((value) => (
                    <DropdownMenuItem
                        key={value}
                        onClick={() => choose(value)}
                        className={value === year ? 'font-semibold' : ''}
                        data-cy={`business-year-${value}`}
                    >
                        {value}
                        {value === current && ` (${t('current')})`}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
