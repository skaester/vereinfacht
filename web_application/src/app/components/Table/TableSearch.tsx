'use client';

import { Search } from 'lucide-react';
import { useQueryState } from 'nuqs';
import { useEffect, useRef, useState } from 'react';
import {
    paginationSearchParamParser,
    querySearchParamParser,
} from '@/utils/search-params';

interface Props {
    placeholder: string;
}

/** Searches all entries while typing, not only those of the current page. */
export default function TableSearch({ placeholder }: Props) {
    const [query, setQuery] = useQueryState('query', querySearchParamParser);
    const [, setPage] = useQueryState('page', paginationSearchParamParser);
    const [text, setText] = useState(query);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

    useEffect(() => () => clearTimeout(timer.current), []);

    function search(value: string, wait: number) {
        setText(value);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
            setPage(null);
            setQuery(value.trim() || null);
        }, wait);
    }

    return (
        <div className="relative col-span-2 mb-2 w-full md:max-w-md">
            <Search className="pointer-events-none absolute top-3.5 left-3 h-5 w-5 text-slate-600" />
            <input
                type="search"
                value={text}
                maxLength={100}
                placeholder={placeholder}
                aria-label={placeholder}
                data-cy="table-search"
                className="shadow-input focus:ring-borderFocus h-10 w-full rounded-lg bg-white px-3 py-2 pl-10 outline-hidden placeholder:text-slate-600 focus:ring-2 md:text-sm"
                onChange={(event) => search(event.target.value, 400)}
                onKeyDown={(event) => event.key === 'Enter' && search(text, 0)}
            />
        </div>
    );
}
