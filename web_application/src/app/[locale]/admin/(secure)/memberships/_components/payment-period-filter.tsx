'use client';

import {
    listMembershipSearchParams,
    paginationSearchParamParser,
} from '@/utils/search-params';
import { useTranslations } from 'next-intl';
import { useQueryState } from 'nuqs';

interface Props {
    periods: { id: string; title: string }[];
}

export default function PaymentPeriodFilter({ periods }: Props) {
    const t = useTranslations('payment_period');
    const [value, setValue] = useQueryState(
        'paymentPeriod',
        listMembershipSearchParams.paymentPeriod,
    );
    const [, setPage] = useQueryState('page', paginationSearchParamParser);

    return (
        <select
            aria-label={t('title.one')}
            data-cy="payment-period-filter"
            className="shadow-input mb-2 h-12 w-full rounded-md bg-white px-3 outline-hidden focus:ring-2 focus:ring-slate-600 md:w-auto md:max-w-sm"
            value={value[0] ?? ''}
            onChange={(event) => {
                setPage(null);
                setValue(event.target.value ? [event.target.value] : null);
            }}
        >
            <option value="">{t('filter.all')}</option>
            <option value="none">{t('filter.none')}</option>
            {periods.map(({ id, title }) => (
                <option key={id} value={id}>
                    {title}
                </option>
            ))}
        </select>
    );
}
