import { cookies } from 'next/headers';
import {
    ALL_ENTRIES,
    DEFAULT_PAGE_SIZE,
    PAGE_SIZE_COOKIE,
    pageSizes,
} from './page-sizes';

/** How many entries per page the user wants to see, the same for every list. */
export async function getPageSize() {
    const value = (await cookies()).get(PAGE_SIZE_COOKIE)?.value;
    if (value === 'all') return ALL_ENTRIES;

    return (
        pageSizes.find((size) => size === Number(value)) ?? DEFAULT_PAGE_SIZE
    );
}
