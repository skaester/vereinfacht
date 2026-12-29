import { getBusinessYear } from '@/utils/business-year';
import { getTranslations } from 'next-intl/server';

/** Says which year a list is limited to, so that nobody misses older entries. */
export default async function YearHint({
    of,
}: {
    of: 'receipts' | 'statements';
}) {
    const t = await getTranslations('business_year');
    const { year } = await getBusinessYear();

    return (
        <p
            className="text-textSecondary col-span-2 mt-3 text-sm"
            data-cy="year-hint"
        >
            {t(`hint_${of}`, { year })}
        </p>
    );
}
