'use client';

import { useTranslations } from 'next-intl';

const PERMITS = ['hasYellowWeaponLicense', 'hasHuntingLicense'] as const;

interface Props {
    /** For forms with several persons. */
    prefix?: string;
    values?: Partial<Record<(typeof PERMITS)[number], boolean | null>>;
    errors?: Record<string, string[] | undefined>;
}

/** Asked for everybody who joins the club, without a default answer. */
export default function PermitQuestions({
    prefix = '',
    values = {},
    errors = {},
}: Props) {
    const t = useTranslations('application.permits');

    return (
        <>
            {PERMITS.map((name) => (
                <fieldset key={name} data-cy={`${prefix}${name}`}>
                    <legend className="font-medium">{t(name)} *</legend>
                    <div className="mt-2 flex gap-6">
                        {([true, false] as const).map((answer) => (
                            <label
                                key={String(answer)}
                                className="flex cursor-pointer items-center gap-2"
                            >
                                <input
                                    type="radio"
                                    className="h-5 w-5"
                                    name={`${prefix}${name}`}
                                    value={String(answer)}
                                    defaultChecked={values[name] === answer}
                                    required
                                />
                                {t(answer ? 'yes' : 'no')}
                            </label>
                        ))}
                    </div>
                    {errors[name] && (
                        <p className="mt-1 text-sm text-red-600">
                            {errors[name].join(' ')}
                        </p>
                    )}
                </fieldset>
            ))}
        </>
    );
}
