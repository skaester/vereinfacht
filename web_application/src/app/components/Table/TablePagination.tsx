'use client';

import { paginationSearchParamParser } from '@/utils/search-params';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useQueryState } from 'nuqs';
import PageSizeSelect from './PageSizeSelect';

interface Props {
    totalPages?: number;
    /** Number of entries on all pages. */
    total?: number;
    /** Number of entries on this page. */
    count: number;
}

/** The first and last two pages and those around the current one, 0 is a gap. */
export function visiblePages(current: number, last: number): number[] {
    const pages = [1, 2, current - 1, current, current + 1, last - 1, last];
    if (current <= 3) pages.push(3, 4);
    if (current >= last - 2) pages.push(last - 3, last - 2);
    const sorted = Array.from(new Set(pages))
        .filter((page) => page >= 1 && page <= last)
        .sort((a, b) => a - b);

    return sorted.flatMap((page, index) => {
        const gap = page - (sorted[index - 1] ?? 0);

        return gap === 2 ? [page - 1, page] : gap > 2 ? [0, page] : [page];
    });
}

const cell =
    'flex h-9 min-w-9 items-center justify-center px-2 text-sm font-semibold outline-hidden sm:min-w-10 sm:px-3';
const link = `${cell} focus-visible:ring-borderFocus cursor-pointer hover:bg-slate-50 focus-visible:z-10 focus-visible:ring-2`;

export default function TablePagination({ totalPages, total, count }: Props) {
    const t = useTranslations('general.pagination');
    const [page, setPage] = useQueryState('page', paginationSearchParamParser);

    if (totalPages === undefined) return null;

    const isLast = page >= totalPages;
    const from =
        total === undefined
            ? 0
            : isLast
              ? total - count + 1
              : (page - 1) * count + 1;

    return (
        <div
            className="grid items-center gap-3 py-3 max-md:justify-items-center md:grid-cols-[1fr_auto_1fr] md:border-t md:border-slate-200 md:px-6"
            data-cy="table-footer"
        >
            <p
                className="text-textPrimary text-sm font-medium"
                data-cy="table-range"
            >
                {total !== undefined &&
                    count > 0 &&
                    t('range', { from, to: from + count - 1, total })}
            </p>
            <PageSizeSelect />
            {totalPages > 1 && (
                <nav
                    aria-label={t('label')}
                    className="shadow-input max-w-full overflow-clip rounded-lg bg-white md:justify-self-end"
                >
                    <ul className="flex divide-x divide-slate-200">
                        {page > 1 && (
                            <li>
                                <button
                                    type="button"
                                    className={`${link} text-textSecondary`}
                                    title={t('previous')}
                                    aria-label={t('previous')}
                                    data-cy="table-pagination-previous-button"
                                    onClick={() => setPage(page - 1)}
                                >
                                    <ChevronLeft className="size-5" />
                                </button>
                            </li>
                        )}
                        {visiblePages(page, totalPages).map((item, index) => (
                            <li key={item || `gap-${index}`}>
                                {item === 0 ? (
                                    <span
                                        className={`${cell} text-textSecondary`}
                                    >
                                        …
                                    </span>
                                ) : item === page ? (
                                    <span
                                        aria-current="page"
                                        className={`${cell} text-textLink bg-slate-50`}
                                    >
                                        {item}
                                    </span>
                                ) : (
                                    <button
                                        type="button"
                                        className={link}
                                        aria-label={t('page', { page: item })}
                                        data-cy={`table-pagination-button-${item}`}
                                        onClick={() => setPage(item)}
                                    >
                                        {item}
                                    </button>
                                )}
                            </li>
                        ))}
                        {!isLast && (
                            <li>
                                <button
                                    type="button"
                                    className={`${link} text-textSecondary`}
                                    title={t('next')}
                                    aria-label={t('next')}
                                    data-cy="table-pagination-next-button"
                                    onClick={() => setPage(page + 1)}
                                >
                                    <ChevronRight className="size-5" />
                                </button>
                            </li>
                        )}
                    </ul>
                </nav>
            )}
        </div>
    );
}
