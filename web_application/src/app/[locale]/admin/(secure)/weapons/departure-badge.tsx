import { formatDate } from '@/utils/dates';
import { useTranslations } from 'next-intl';

/** Whether the authority knows that a member with a weapon card has left. */
export default function DepartureBadge({
    informedOn,
}: {
    informedOn: string | null;
}) {
    const t = useTranslations('weapon');

    return (
        <span
            data-cy="departure"
            className={`w-fit rounded-full px-2.5 py-0.5 text-sm whitespace-nowrap ${
                informedOn
                    ? 'bg-green-100 text-green-900'
                    : 'bg-red-100 text-red-900'
            }`}
        >
            {informedOn
                ? t('badge_informed', { date: formatDate(informedOn, 'de') })
                : t('badge_open')}
        </span>
    );
}
