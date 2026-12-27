import { useTranslations } from 'next-intl';
import Text from '../Text/Text';

/** Class the member starts in, and whether that differs from the year of birth. */
export default function AgeClassCell({
    member,
}: {
    member: Record<string, any>;
}) {
    const t = useTranslations('member.age_class');

    return (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Text>{member.ageClass ?? '–'}</Text>
            {member.startsUp && (
                <span
                    className="rounded-full bg-amber-100 px-2 py-0.5 text-sm whitespace-nowrap text-amber-900"
                    title={t('by_birth', { name: member.ageClassByBirth })}
                    data-cy="starts-up"
                >
                    {t('starts_up')}
                </span>
            )}
        </span>
    );
}
