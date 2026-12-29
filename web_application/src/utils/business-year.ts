import { cookies } from 'next/headers';
import { YEAR_COOKIE } from './business-years';
import { today } from './dates';

/**
 * The business year to look at. It is the calendar year, and as long as nobody
 * chooses an earlier one it moves on by itself on 1 January.
 */
export async function getBusinessYear() {
    const current = Number(today().slice(0, 4));
    const value = (await cookies()).get(YEAR_COOKIE)?.value ?? '';
    const chosen = /^\d{4}$/.test(value) ? Number(value) : current;

    return { current, year: chosen < current ? chosen : current };
}
