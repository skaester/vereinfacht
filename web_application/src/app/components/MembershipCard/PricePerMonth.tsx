import { useTranslations } from 'next-intl';
import useCurrency from '@/hooks/useCurrency';
import Text from '../Text/Text';

interface Props {
    price: number;
    /** Number of months the price covers */
    months?: number;
    duration?: number;
}

export default function PricePerMonth({ price, months, duration }: Props) {
    const t = useTranslations();
    const { getValue, getSymbol } = useCurrency();
    const priceValue = getValue(price);
    const priceSymbol = getSymbol();

    return (
        <div className="flex items-end text-4xl">
            <div className="dark-primary:text-black/60 text-white-solid/80 mr-[1em] mb-[0.28em] text-right text-[0.4em]">
                <Text preset="label">
                    {t(`membership.per.${months || 1}` as 'membership.per.1')}
                </Text>

                {Boolean(duration) && (
                    <Text className="text-xs">
                        {t.rich('membership.minimum_month_count', {
                            count: duration!,
                            tag0: (chunks) => <span>{chunks}</span>,
                        })}
                    </Text>
                )}
            </div>
            <Text preset="display-light">
                {priceValue}
                <span className="dark-primary:text-black/40 text-white-solid/50 ml-[0.12em]">
                    {priceSymbol}
                </span>
            </Text>
        </div>
    );
}
