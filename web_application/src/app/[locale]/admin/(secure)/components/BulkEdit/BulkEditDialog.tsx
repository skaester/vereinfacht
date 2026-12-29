'use client';

import {
    BulkOrder,
    BulkResult,
    changeRecords,
    getRecordOptions,
    RecordOptions,
} from '@/actions/members/record';
import { membershipStatusOptions } from '@/actions/memberships/list.schema';
import SelectInput, { Option } from '@/app/components/Input/SelectInput';
import TextInput from '@/app/components/Input/TextInput';
import Text from '@/app/components/Text/Text';
import { Button } from '@/app/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/app/components/ui/dialog';
import { may } from '@/utils/may';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAccess } from '../AccessProvider';

interface Props {
    area: BulkOrder['area'];
    count: number;
    target: Pick<BulkOrder, 'ids' | 'filter'>;
    onDone: () => void;
}

interface Field {
    name: string;
    label: string;
    type: 'text' | 'date' | 'select' | 'boolean';
    options?: Option[];
    required?: boolean;
}

/** Clearing a value has to be chosen, just ticking the field is not enough. */
const EMPTY = 'empty';

export default function BulkEditDialog({ area, count, target, onDone }: Props) {
    const t = useTranslations();
    const access = useAccess();
    const router = useRouter();
    const [isOpen, setIsOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [options, setOptions] = useState<RecordOptions | null>(null);
    // Only fields that are part of it are changed
    const [values, setValues] = useState<Record<string, string>>({});
    const [checked, setChecked] = useState<BulkResult | null>(null);
    const [result, setResult] = useState<BulkResult | null>(null);
    const [replaces, setReplaces] = useState(false);

    const year = new Date().getFullYear();
    const yesNo = [
        { value: 'true', label: t('bulk.yes') },
        { value: 'false', label: t('bulk.no') },
    ];
    const contract: Field[] = [
        {
            name: 'membershipType',
            label: t('membership_type.title.one'),
            type: 'select',
            required: true,
            options: options?.types.map(({ id, title }) => ({
                value: id,
                label: title,
            })),
        },
        {
            name: 'membershipStatus',
            label: t('membership.status.label'),
            type: 'select',
            required: true,
            options: membershipStatusOptions
                .filter((status) => status !== 'deceased')
                .map((value) => ({
                    value,
                    label: t(`membership.status.${value}`),
                })),
        },
    ];
    const mandates: Field[] = may(access, 'update memberships')
        ? [
              {
                  name: 'mandateReference',
                  label: t('bulk.mandate_reference'),
                  type: 'select',
                  required: true,
                  options: [
                      { value: 'missing', label: t('bulk.mandate_missing') },
                  ],
              },
              {
                  name: 'mandateSignedAt',
                  label: t('membership.mandate.signed_at'),
                  type: 'date',
                  required: true,
              },
          ]
        : [];
    const fields: Field[] =
        area === 'members'
            ? [
                  ...(may(access, 'update memberships') ? contract : []),
                  ...mandates,
                  {
                      name: 'hasHuntingLicense',
                      label: t('member.has_hunting_license.label'),
                      type: 'boolean',
                      required: true,
                      options: yesNo,
                  },
                  ...(may(access, 'update weapons')
                      ? [
                            {
                                name: 'weaponCard',
                                label: t('weapon.card'),
                                type: 'select' as const,
                                required: true,
                                options: (['no', 'yellow', 'yes'] as const).map(
                                    (value) => ({
                                        value,
                                        label: t(
                                            `weapon.card_options.${value}`,
                                        ),
                                    }),
                                ),
                            },
                            {
                                name: 'weaponAuthorityEmail',
                                label: t('weapon.authority_email'),
                                type: 'text' as const,
                            },
                        ]
                      : []),
                  {
                      name: 'isRangeSupervisor',
                      label: t('supervisor.is'),
                      type: 'boolean',
                      required: true,
                      options: yesNo,
                  },
                  {
                      name: 'gender',
                      label: t('general.gender.label'),
                      type: 'select',
                      options: [
                          { value: EMPTY, label: t('bulk.none') },
                          ...['male', 'female', 'other'].map((value) => ({
                              value,
                              label: t(`general.gender.options.${value}`),
                          })),
                      ],
                  },
                  ...(
                      [
                          ['zipCode', 'member.zip_code.label'],
                          ['city', 'member.city.label'],
                          ['country', 'member.country.label'],
                          ['nationality', 'member.nationality.label'],
                          ['functions', 'member.functions.label'],
                      ] as const
                  ).map(([name, label]) => ({
                      name,
                      label: t(label),
                      type: 'text' as const,
                  })),
                  {
                      name: 'associationJoinedAt',
                      label: t('member.association_joined_at.label'),
                      type: 'date',
                  },
                  {
                      name: 'stateAssociationJoinedAt',
                      label: t('member.state_association_joined_at.label'),
                      type: 'date',
                  },
              ]
            : [
                  ...contract,
                  ...mandates,
                  {
                      name: 'startedAt',
                      label: t('membership.started_at.label'),
                      type: 'date',
                      required: true,
                  },
                  {
                      name: 'endedAt',
                      label: t('membership.ended_at.label'),
                      type: 'date',
                  },
                  {
                      name: 'paymentPeriod',
                      label: t('payment_period.title.one'),
                      type: 'select',
                      options: [
                          { value: EMPTY, label: t('bulk.no_period') },
                          ...(options?.periods ?? []).map(({ id, title }) => ({
                              value: id,
                              label: title,
                          })),
                      ],
                  },
                  {
                      name: 'feeWaivedYear',
                      label: t('bulk.fee_waiver'),
                      type: 'select',
                      options: [
                          {
                              value: EMPTY,
                              label: t('membership.fee_waiver.collect'),
                          },
                          ...[year, year + 1].map((value) => ({
                              value: String(value),
                              label: t('membership.fee_waiver.year', {
                                  year: String(value),
                              }),
                          })),
                      ],
                  },
                  {
                      name: 'waiveAdmissionFee',
                      label: t('bulk.waive'),
                      type: 'boolean',
                      required: true,
                      options: [
                          { value: 'true', label: t('bulk.waive_yes') },
                          { value: 'false', label: t('bulk.waive_no') },
                      ],
                  },
              ];

    const chosen = fields.filter(({ name }) => name in values);
    const missing = chosen.filter(
        ({ name, required, options: list }) =>
            (required || list) && !values[name],
    );

    function toggle(open: boolean) {
        if (isLoading) return;
        // The selection is only cleared once the result has been read
        if (!open && result) onDone();
        setIsOpen(open);
        setValues({});
        setChecked(null);
        setResult(null);
        setReplaces(false);
        if (open && !options) getRecordOptions().then(setOptions);
    }

    function change(name: string, value: string | null) {
        setChecked(null);
        setValues(({ [name]: _removed, ...rest }) =>
            value === null ? rest : { ...rest, [name]: value },
        );
    }

    function shown({ name, type, options: list }: Field) {
        const value = values[name];
        if (list) return list.find((option) => option.value === value)?.label;
        if (!value.trim()) return t('bulk.cleared');

        return type === 'date' ? value.split('-').reverse().join('.') : value;
    }

    async function send(confirm: boolean) {
        setIsLoading(true);
        const response = await changeRecords(
            {
                area,
                ...target,
                changes: Object.fromEntries(
                    chosen
                        .filter(({ name }) => !name.startsWith('mandate'))
                        .map(({ name, type }) => [
                            name,
                            type === 'boolean'
                                ? values[name] === 'true'
                                : values[name] === EMPTY
                                  ? null
                                  : values[name].trim() || null,
                        ]),
                ),
                ...(chosen.some(({ name }) => name.startsWith('mandate'))
                    ? {
                          mandates: {
                              references: 'mandateReference' in values,
                              signed: values.mandateSignedAt || undefined,
                              replace: replaces,
                          },
                      }
                    : {}),
            },
            confirm,
        ).catch((): BulkResult => ({
            error: t('member.member_number.failed'),
        }));
        setIsLoading(false);

        if (!confirm || response.error) return setChecked(response);
        setResult(response);
        router.refresh();
    }

    const isConfirming = Boolean(checked && !checked.error);

    return (
        <Dialog open={isOpen} onOpenChange={toggle}>
            <DialogTrigger asChild>
                <Button type="button" data-cy="bulk-edit">
                    {t('bulk.edit')}
                </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto">
                <DialogHeader>
                    <DialogTitle asChild>
                        <Text preset="headline">
                            {isConfirming && !result
                                ? t('bulk.confirm_title', {
                                      count: checked?.count ?? count,
                                  })
                                : t('bulk.title', { count })}
                        </Text>
                    </DialogTitle>
                    <DialogDescription asChild>
                        <Text>
                            {result
                                ? t('bulk.done', { saved: result.saved ?? 0 })
                                : isConfirming
                                  ? t('bulk.unchanged_rest')
                                  : t('bulk.description')}
                        </Text>
                    </DialogDescription>
                </DialogHeader>

                {result?.mandates && (
                    <Text data-cy="bulk-mandates-done">
                        {t('bulk.mandate_done', result.mandates)}
                    </Text>
                )}
                {result ? (
                    Boolean(result.failed?.length) && (
                        <div role="alert" data-cy="bulk-failed">
                            <Text className="font-medium">
                                {t('bulk.failed', {
                                    count: result.failed!.length,
                                })}
                            </Text>
                            <ul className="mt-2 max-h-72 list-disc overflow-y-auto pl-5">
                                {result.failed!.map(({ id, name, message }) => (
                                    <li key={id}>
                                        <strong>{name}:</strong> {message}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )
                ) : isConfirming ? (
                    <>
                        <dl
                            className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2"
                            data-cy="bulk-summary"
                        >
                            {chosen.map((field) => (
                                <div key={field.name} className="contents">
                                    <dt className="text-textSecondary">
                                        {field.label}
                                    </dt>
                                    <dd className="font-medium wrap-anywhere">
                                        {shown(field)}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                        {checked?.mandates && (
                            <div
                                className="mt-4 flex flex-col gap-2"
                                data-cy="bulk-mandates"
                            >
                                {'mandateReference' in values && (
                                    <p>
                                        {t('bulk.mandate_references', {
                                            count: checked.mandates.references,
                                            example: checked.mandates.example,
                                        })}
                                    </p>
                                )}
                                {'mandateSignedAt' in values && (
                                    <p>
                                        {t('bulk.mandate_signed', {
                                            count: checked.mandates.signed,
                                        })}
                                    </p>
                                )}
                                {checked.mandates.others > 0 && (
                                    <label className="flex cursor-pointer items-start gap-3">
                                        <input
                                            type="checkbox"
                                            className="mt-1"
                                            checked={replaces}
                                            data-cy="bulk-replace"
                                            onChange={(event) =>
                                                setReplaces(
                                                    event.target.checked,
                                                )
                                            }
                                        />
                                        {t('bulk.mandate_replace', {
                                            count: checked.mandates.others,
                                        })}
                                    </label>
                                )}
                            </div>
                        )}
                    </>
                ) : (
                    <div className="flex flex-col divide-y divide-slate-200">
                        {fields.map((field) => {
                            const { name, label, type } = field;
                            const isActive = name in values;

                            return (
                                <div
                                    key={name}
                                    className="grid items-center gap-x-4 py-2 sm:grid-cols-2"
                                >
                                    <label className="flex cursor-pointer items-center gap-3">
                                        <input
                                            type="checkbox"

                                            data-cy={`bulk-${name}`}
                                            checked={isActive}
                                            onChange={(event) =>
                                                change(
                                                    name,
                                                    event.target.checked
                                                        ? // Nothing to choose from
                                                          field.options
                                                              ?.length === 1
                                                            ? String(
                                                                  field
                                                                      .options[0]
                                                                      .value,
                                                              )
                                                            : ''
                                                        : null,
                                                )
                                            }
                                        />
                                        {label}
                                    </label>
                                    {!isActive ? (
                                        <span className="text-textSecondary text-sm">
                                            {t('bulk.unchanged')}
                                        </span>
                                    ) : field.options || type === 'select' ? (
                                        <SelectInput
                                            id={`bulk-value-${name}`}
                                            name={name}
                                            aria-label={label}
                                            options={field.options}
                                            defaultValue={values[name]}
                                            handleChange={(event) =>
                                                change(name, event.target.value)
                                            }
                                        />
                                    ) : (
                                        <TextInput
                                            id={`bulk-value-${name}`}
                                            type={type}
                                            aria-label={label}
                                            maxLength={255}
                                            value={values[name]}
                                            onChange={(event) =>
                                                change(name, event.target.value)
                                            }
                                        />
                                    )}
                                </div>
                            );
                        })}
                        <div className="text-textSecondary flex flex-col gap-1 pt-3 text-sm">
                            {chosen.some(
                                (field) => !field.required && !field.options,
                            ) && <p>{t('bulk.empty_hint')}</p>}
                            {chosen.some(({ name }) =>
                                name.startsWith('mandate'),
                            ) && <p>{t('bulk.mandate_hint')}</p>}
                            {'membershipStatus' in values && (
                                <p>{t('bulk.deceased_hint')}</p>
                            )}
                        </div>
                    </div>
                )}

                {checked?.error && (
                    <Text className="text-red-600">{checked.error}</Text>
                )}

                <DialogFooter className="gap-2">
                    {result ? (
                        <Button
                            type="button"
                            onClick={() => toggle(false)}
                            data-cy="bulk-close"
                        >
                            {t('bulk.close')}
                        </Button>
                    ) : (
                        <>
                            <Button
                                type="button"
                                variant="tertiaryGray"
                                disabled={isLoading}
                                onClick={() =>
                                    isConfirming
                                        ? setChecked(null)
                                        : toggle(false)
                                }
                            >
                                {t(isConfirming ? 'bulk.back' : 'bulk.cancel')}
                            </Button>
                            <Button
                                type="button"
                                isLoading={isLoading}
                                disabled={
                                    !chosen.length ||
                                    missing.length > 0 ||
                                    isLoading
                                }
                                onClick={() => send(isConfirming)}
                                data-cy="bulk-send"
                            >
                                {t(isConfirming ? 'bulk.confirm' : 'bulk.next')}
                            </Button>
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
