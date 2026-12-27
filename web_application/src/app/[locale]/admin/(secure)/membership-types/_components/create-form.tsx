'use client';
import { useLocale, useTranslations } from 'next-intl';

import { TMembershipTypeDeserialized } from '@/types/resources';
import { useActionState, useState } from 'react';
import TranslationField from '../../components/Fields/Form/TranslationField';
import ActionForm from '../../components/Form/ActionForm';
import FormField from '../../components/Form/FormField';
import type { FormActionState } from '@/types/form-actions';
import SelectInput from '@/app/components/Input/SelectInput';
import TextInput from '@/app/components/Input/TextInput';
import InputLabel from '@/app/components/Input/InputLabel';

interface Props {
    action: (
        state: FormActionState,
        payload: FormData,
    ) => Promise<FormActionState>;
    data?: TMembershipTypeDeserialized;
    /** The other types of the club */
    types: { id: string; title: string }[];
}

export default function CreateForm({ data, action, types }: Props) {
    // Fields of this edition are not part of the generated types
    const values = (data ?? {}) as Record<string, any>;
    const t = useTranslations();
    const locale = useLocale();
    const [monthlyFee, setMonthlyFee] = useState(Number(data?.monthlyFee ?? 0));
    const [feeMonths, setFeeMonths] = useState(
        data ? Number(data.feeMonths ?? 1) : 12,
    );

    const [formState, formAction] = useActionState<FormActionState, FormData>(
        action,
        { success: false },
    );

    const defaultTitleValue = data?.titleTranslations
        ? Object.entries(data.titleTranslations).map(([locale, value]) => ({
              locale: locale as any,
              value: value as string,
          }))
        : [];

    const defaultDescriptionValue = data?.descriptionTranslations
        ? Object.entries(data.descriptionTranslations).map(
              ([locale, value]) => ({
                  locale: locale as any,
                  value: value as string,
              }),
          )
        : [];

    return (
        <ActionForm
            action={formAction}
            state={formState}
            type={data ? 'update' : 'create'}
            translationKey="membership_type"
            loading={false}
        >
            <div className="grid gap-x-8 gap-y-4 lg:grid-cols-2">
                <FormField errors={formState.errors?.['titleTranslations']}>
                    <TranslationField
                        id="titleTranslations"
                        name="titleTranslations"
                        type="translation"
                        label={t('membership_type.title.label')}
                        help=""
                        defaultValue={defaultTitleValue}
                        required
                    />
                </FormField>
                <FormField
                    errors={formState.errors?.['descriptionTranslations']}
                >
                    <TranslationField
                        id="descriptionTranslations"
                        name="descriptionTranslations"
                        type="translation"
                        label={t('membership_type.description.label')}
                        help=""
                        defaultValue={defaultDescriptionValue}
                        richText
                        required
                    />
                </FormField>
                <fieldset className="relative flex flex-col gap-2 rounded-lg border border-slate-200 p-4">
                    <InputLabel
                        forInput="minimumNumberOfMembers"
                        value={t('membership_type.number_of_members.label')}
                        className="absolute -top-[0.6rem] left-2 bg-white px-2"
                    />
                    <FormField
                        errors={formState.errors?.['minimumNumberOfMembers']}
                    >
                        <TextInput
                            id="minimumNumberOfMembers"
                            name="minimumNumberOfMembers"
                            type="number"
                            min="0"
                            step="1"
                            label={t(
                                'membership_type.minimum_number_of_members.label',
                            )}
                            defaultValue={(
                                data?.minimumNumberOfMembers ?? 1
                            ).toString()}
                            required
                        />
                    </FormField>
                    <FormField
                        errors={formState.errors?.['maximumNumberOfMembers']}
                    >
                        <TextInput
                            id="maximumNumberOfMembers"
                            name="maximumNumberOfMembers"
                            type="number"
                            min="0"
                            step="1"
                            label={t(
                                'membership_type.maximum_number_of_members.label',
                            )}
                            defaultValue={(
                                data?.maximumNumberOfMembers ?? 1
                            ).toString()}
                            help={t('membership_type.number_of_members.help')}
                            required
                        />
                    </FormField>
                </fieldset>
                <fieldset className="relative flex flex-col gap-2 rounded-lg border border-slate-200 p-4">
                    <InputLabel
                        forInput="minimumNumberOfDivisions"
                        value={t('membership_type.number_of_divisions.label')}
                        className="absolute -top-[0.6rem] left-2 bg-white px-2"
                    />
                    <FormField
                        errors={formState.errors?.['minimumNumberOfDivisions']}
                    >
                        <TextInput
                            id="minimumNumberOfDivisions"
                            name="minimumNumberOfDivisions"
                            type="number"
                            min="0"
                            step="1"
                            label={t(
                                'membership_type.minimum_number_of_divisions.label',
                            )}
                            defaultValue={
                                data?.minimumNumberOfDivisions?.toString() || ''
                            }
                        />
                    </FormField>
                    <FormField
                        errors={formState.errors?.['maximumNumberOfDivisions']}
                    >
                        <TextInput
                            id="maximumNumberOfDivisions"
                            name="maximumNumberOfDivisions"
                            type="number"
                            min="0"
                            step="1"
                            label={t(
                                'membership_type.maximum_number_of_divisions.label',
                            )}
                            defaultValue={
                                data?.maximumNumberOfDivisions?.toString() || ''
                            }
                        />
                    </FormField>
                </fieldset>
                <FormField errors={formState.errors?.['feeMonths']}>
                    <SelectInput
                        id="feeMonths"
                        name="feeMonths"
                        label={t('membership_type.fee_months.label')}
                        help={t('membership_type.fee_months.help')}
                        defaultValue={feeMonths}
                        handleChange={(event) =>
                            setFeeMonths(Number(event.target.value))
                        }
                        options={([1, 3, 6, 12] as const).map((months) => ({
                            value: months,
                            label: t(`membership.per.${months}`),
                        }))}
                        required
                    />
                </FormField>
                <FormField errors={formState.errors?.['monthlyFee']}>
                    <TextInput
                        id="monthlyFee"
                        name="monthlyFee"
                        type="number"
                        step="0.01"
                        label={t('membership_type.monthly_fee.label')}
                        defaultValue={data?.monthlyFee?.toString()}
                        onChange={(event) =>
                            setMonthlyFee(Number(event.target.value))
                        }
                        help={
                            monthlyFee > 0 && feeMonths < 12
                                ? t('membership_type.monthly_fee.per_year', {
                                      fee: (
                                          (monthlyFee * 12) /
                                          feeMonths
                                      ).toLocaleString(locale, {
                                          style: 'currency',
                                          currency: 'EUR',
                                      }),
                                  })
                                : undefined
                        }
                        required
                    />
                </FormField>
                <FormField errors={formState.errors?.['admissionFee']}>
                    <TextInput
                        id="admissionFee"
                        name="admissionFee"
                        type="number"
                        step="0.01"
                        label={t('membership_type.admission_fee.label')}
                        defaultValue={data?.admissionFee?.toString()}
                    />
                </FormField>
                <FormField errors={formState.errors?.['ageLimit']}>
                    <TextInput
                        id="ageLimit"
                        name="ageLimit"
                        type="number"
                        min="1"
                        max="120"
                        step="1"
                        label={t('membership_type.age_limit.label')}
                        help={t('membership_type.age_limit.help')}
                        defaultValue={values.ageLimit?.toString()}
                    />
                </FormField>
                <FormField errors={formState.errors?.['nextTypeId']}>
                    <SelectInput
                        id="nextTypeId"
                        name="nextTypeId"
                        label={t('membership_type.next_type.label')}
                        defaultValue={values.nextTypeId?.toString() ?? ''}
                        options={[
                            {
                                value: '',
                                label: t('membership_type.next_type.none'),
                            },
                            ...types
                                .filter(({ id }) => id !== values.id)
                                .map(({ id, title }) => ({
                                    value: id,
                                    label: title,
                                })),
                        ]}
                    />
                </FormField>
                <FormField errors={formState.errors?.['minimumNumberOfMonths']}>
                    <TextInput
                        id="minimumNumberOfMonths"
                        name="minimumNumberOfMonths"
                        help={t(
                            'membership_type.minimum_number_of_months.help',
                        )}
                        type="number"
                        min="0"
                        max="24"
                        label={t(
                            'membership_type.minimum_number_of_months.label',
                        )}
                        defaultValue={data?.minimumNumberOfMonths?.toString()}
                        required
                    />
                </FormField>
            </div>
        </ActionForm>
    );
}
