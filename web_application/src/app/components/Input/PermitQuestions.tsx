'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import TextInput from './TextInput';

const PERMITS = ['hasYellowWeaponLicense', 'hasHuntingLicense'] as const;
type Answers = Partial<Record<(typeof PERMITS)[number], boolean | null>>;

interface Props {
    /** For forms with several persons. */
    prefix?: string;
    values?: Answers & { weaponAuthorityEmail?: string };
    errors?: Record<string, string[] | undefined>;
}

/** Asked for everybody who joins the club, without a default answer. */
export default function PermitQuestions({
    prefix = '',
    values = {},
    errors = {},
}: Props) {
    const t = useTranslations('application.permits');
    const [answers, setAnswers] = useState<Answers>(values);
    const [email, setEmail] = useState(values.weaponAuthorityEmail ?? '');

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
                                    onChange={() =>
                                        setAnswers((current) => ({
                                            ...current,
                                            [name]: answer,
                                        }))
                                    }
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
            {PERMITS.some((name) => answers[name]) && (
                <div>
                    <TextInput
                        id={`${prefix}weaponAuthorityEmail`}
                        name={`${prefix}weaponAuthorityEmail`}
                        type="email"
                        label={t('authority_email')}
                        help={t('authority_help')}
                        maxLength={255}
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                    />
                    {errors.weaponAuthorityEmail && (
                        <p className="mt-1 text-sm text-red-600">
                            {errors.weaponAuthorityEmail.join(' ')}
                        </p>
                    )}
                </div>
            )}
        </>
    );
}
