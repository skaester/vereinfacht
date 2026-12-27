import { useTranslations } from 'next-intl';
import CurrencyText from '../Text/CurrencyText';
import Text from '../Text/Text';

interface Props {
    fee?: number | null;
    months?: number | null;
}

/** An amount with the time it is for, e.g. "75,00 € pro Jahr". */
export default function FeeCell({ fee, months }: Props) {
    const t = useTranslations();

    if (fee === null || fee === undefined) return <Text>–</Text>;

    return (
        <div className="flex flex-wrap items-baseline gap-x-1.5 whitespace-nowrap">
            <CurrencyText suppressHydrationWarning value={fee} />
            <Text>
                {t(`membership.per.${months || 1}` as 'membership.per.1')}
            </Text>
        </div>
    );
}
