'use client';

import {
    saveWorkRules,
    type WorkRules as Rules,
    type WorkYear,
} from '@/actions/club-areas';
import MessageBox from '@/app/components/MessageBox';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';

const field =
    'h-10 w-full rounded-lg border border-slate-500 bg-white px-3 text-base';
const names = ['required', 'fee', 'fromAge', 'toAge'] as const;

export default function WorkRules({
    rules,
    types,
}: Pick<WorkYear, 'rules' | 'types'>) {
    const t = useTranslations('work');
    const [values, setValues] = useState(() =>
        Object.fromEntries(
            names.map((name) => [name, String(rules[name]).replace('.', ',')]),
        ),
    );
    const [chosen, setChosen] = useState(rules.types);
    const [error, setError] = useState('');
    const [isSaved, setIsSaved] = useState(false);
    const [isBusy, start] = useTransition();
    // Stays open after saving, so that the confirmation shows
    const [startsOpen] = useState(
        !(rules.required > 0 && rules.types.length > 0),
    );

    const save = () => {
        const numbers = Object.fromEntries(
            names.map((name) => [
                name,
                Number((values[name].trim() || 'x').replace(',', '.')),
            ]),
        ) as unknown as Rules;
        setError('');
        setIsSaved(false);
        if (names.some((name) => !Number.isFinite(numbers[name]))) {
            setError(t('rules.invalid'));
            return;
        }
        if (numbers.required > 0 && !chosen.length) {
            setError(t('rules.no_type'));
            return;
        }
        start(async () => {
            const result = await saveWorkRules({ ...numbers, types: chosen });
            if ('error' in result) setError(result.error);
            else setIsSaved(true);
        });
    };

    return (
        <details
            className="shadow-card min-w-0 rounded-3xl bg-white p-6"
            open={startsOpen}
            data-cy="work-rules"
        >
            <summary className="cursor-pointer font-semibold">
                {t('rules.title')}
            </summary>
            <p className="text-textSecondary mt-2 text-sm">{t('rules.help')}</p>
            {error && (
                <div className="mt-4">
                    <MessageBox preset="error" message={error} />
                </div>
            )}
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {names.map((name) => (
                    <label key={name} className="text-sm">
                        <span className="mb-1 block font-medium">
                            {t(`rules.${name}`)}
                        </span>
                        <input
                            className={field}
                            inputMode="decimal"
                            value={values[name]}
                            data-cy={`rule-${name}`}
                            onChange={(event) =>
                                setValues({
                                    ...values,
                                    [name]: event.target.value,
                                })
                            }
                        />
                    </label>
                ))}
            </div>
            <fieldset className="mt-4">
                <legend className="mb-2 text-sm font-medium">
                    {t('rules.types')}
                </legend>
                {types.map(({ id, title }) => (
                    <label
                        key={id}
                        className="flex w-fit cursor-pointer items-center gap-3 py-1"
                    >
                        <input
                            type="checkbox"
                            className="accent-btnBgPrimary h-5 w-5"
                            data-cy="rule-type"
                            checked={chosen.includes(id)}
                            onChange={(event) =>
                                setChosen(
                                    event.target.checked
                                        ? [...chosen, id]
                                        : chosen.filter((item) => item !== id),
                                )
                            }
                        />
                        {title}
                    </label>
                ))}
            </fieldset>
            <div className="mt-4 flex items-center gap-4">
                <button
                    type="button"
                    className="bg-btnBgPrimary cursor-pointer rounded-lg px-5 py-2 font-medium text-white disabled:opacity-50"
                    disabled={isBusy}
                    onClick={save}
                    data-cy="rules-save"
                >
                    {t('rules.save')}
                </button>
                <span role="status" className="text-sm text-green-700">
                    {isSaved && !isBusy ? t('rules.saved') : ''}
                </span>
            </div>
        </details>
    );
}
