export const YEAR_COOKIE = 'business-year';
/** Tells the tools, which run in a frame, that another year was chosen. */
export const YEAR_EVENT = 'business-year';

/**
 * The moments a year starts and ends in Germany, as stored by the API (UTC).
 * On 1 January there is never summer time.
 */
export const yearRange = (year: number) => ({
    from: `${year - 1}-12-31 23:00:00`,
    to: `${year}-12-31 22:59:59`,
});
