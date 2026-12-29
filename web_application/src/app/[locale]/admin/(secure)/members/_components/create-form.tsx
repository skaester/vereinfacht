'use client';

import { memberExtraFields } from '@/actions/members/extra-fields';
import type { RecordOptions } from '@/actions/members/record';
import type { Supervisor } from '@/actions/supervisors';
import { membershipStatusOptions } from '@/actions/memberships/list.schema';
import ActionForm from '@/app/[locale]/admin/(secure)/components/Form/ActionForm';
import FormField from '@/app/[locale]/admin/(secure)/components/Form/FormField';
import Checkbox from '@/app/components/Input/Checkbox';
import { MediaInput } from '@/app/components/Input/MediaInput';
import PermitQuestions from '@/app/components/Input/PermitQuestions';
import SelectInput from '@/app/components/Input/SelectInput';
import TextInput, { TextInputProps } from '@/app/components/Input/TextInput';
import MessageBox from '@/app/components/MessageBox';
import Text from '@/app/components/Text/Text';
import type { FormActionState } from '@/types/form-actions';
import { Club } from '@/types/models';
import { TMemberDeserialized } from '@/types/resources';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { PropsWithChildren, useActionState, useState } from 'react';
import SupervisorDetails from '../../supervisors/supervisor-details';
import NumberChange from './number-change';

interface Props {
    action: (
        state: FormActionState,
        payload: FormData,
    ) => Promise<FormActionState>;
    data?: TMemberDeserialized;
    options: RecordOptions;
    /** Whether the user may see and change fee, bank account and status. */
    withMembership: boolean;
    /** Only for those who may change it, new members are asked a question instead. */
    weaponCard?: 'no' | 'yes' | 'yellow';
    authorityEmail?: string;
    /** As stored for the direct debit, only for existing members. */
    mandate?: { ref?: string; signed?: string };
    /** Dates and certificate of a range supervisor, only for existing members. */
    supervisor?: Supervisor;
    today: string;
    club: Pick<
        Club,
        | 'hasConsentedMediaPublicationDefaultValue'
        | 'allowVoluntaryContribution'
    >;
}

const day = (value: unknown) => (value ? String(value).slice(0, 10) : '');

/** On small screens the columns dissolve and the order counts. */
const column = 'contents min-w-0 flex-col gap-6 @4xl:flex';

function Section({
    title,
    order,
    children,
}: PropsWithChildren<{ title: string; order: string }>) {
    return (
        <section
            className={`${order} shadow-card @container flex flex-col gap-4 rounded-3xl bg-white p-6`}
        >
            <Text preset="headline" tag="h2">
                {title}
            </Text>
            <div className="grid gap-x-6 gap-y-4 @md:grid-cols-2">
                {children}
            </div>
        </section>
    );
}

export default function CreateForm({
    data,
    action,
    options,
    withMembership,
    weaponCard,
    authorityEmail,
    mandate,
    supervisor,
    today,
    club,
}: Props) {
    const t = useTranslations();
    // Fields of this edition are not part of the generated types
    const values = (data ?? {}) as Record<string, any>;
    const membership = (values.membership ?? null) as Record<
        string,
        any
    > | null;
    const isShared = Boolean(
        membership?.id && membership.owner?.id !== values.id,
    );
    const only = <T extends { id: string }>(list: T[]) =>
        list.length === 1 ? list[0].id : '';

    const [loading, setLoading] = useState(false);
    const [number, setNumber] = useState<number | undefined>(
        values.memberNumber,
    );
    const [typeId, setTypeId] = useState<string>(
        String(membership?.membershipType?.id ?? only(options.types)),
    );
    const [status, setStatus] = useState<string>(
        membership?.status ?? 'active',
    );
    const [isWaived, setIsWaived] = useState(
        membership?.admissionFeeState === 'waived',
    );
    const [isRenewed, setIsRenewed] = useState(false);
    const [isSupervisor, setIsSupervisor] = useState(
        Boolean(values.isRangeSupervisor),
    );
    const [state, formAction] = useActionState<FormActionState, FormData>(
        action,
        { success: false },
    );

    const year = Number(today.slice(0, 4));
    const type = options.types.find(({ id }) => id === typeId);
    // Classes that are too young for the member cannot be chosen
    const { ageClasses } = options;
    const born = Number(day(values.birthday).slice(0, 4));
    const natural = born
        ? ageClasses?.classes.findLast(
              ({ from }) => ageClasses.year - born >= from,
          )
        : undefined;
    const chosenAgeClass = String(values.chosenAgeClass ?? '');
    const ageClassOptions = (ageClasses?.classes ?? []).filter(
        ({ key, from }) =>
            key === chosenAgeClass ||
            (!ageClasses?.disabled.includes(key) &&
                !(natural && from < 21 && from < natural.from)),
    );
    const money = (value: number) =>
        value.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
    const showsAdmissionFee =
        Boolean(type?.admissionFee || isWaived) &&
        ['open', 'waived'].includes(membership?.admissionFeeState ?? 'open');

    const input = (
        name: string,
        label: string,
        props: Partial<TextInputProps> = {},
        value: unknown = values[name],
    ) => (
        <FormField key={name} errors={state.errors?.[name]}>
            <TextInput
                id={name}
                name={name}
                label={label}
                defaultValue={
                    props.type === 'date' ? day(value) : String(value ?? '')
                }
                {...(props as object)}
            />
        </FormField>
    );

    const extras = (section: 'more' | 'association') => (
        <Section
            title={t(`member.${section}`)}
            order={section === 'more' ? 'order-4' : 'order-5'}
        >
            {section === 'more' && weaponCard && (
                <FormField errors={state.errors?.weaponCard}>
                    <SelectInput
                        id="weaponCard"
                        name="weaponCard"
                        label={t('weapon.card')}
                        defaultValue={weaponCard}
                        options={(['no', 'yellow', 'yes'] as const).map(
                            (value) => ({
                                value,
                                label: t(`weapon.card_options.${value}`),
                            }),
                        )}
                    />
                </FormField>
            )}
            {section === 'more' &&
                weaponCard &&
                input(
                    'weaponAuthorityEmail',
                    t('weapon.authority_email'),
                    { type: 'email', maxLength: 255 },
                    authorityEmail,
                )}
            {memberExtraFields[section]
                .filter(
                    ({ name }) =>
                        name !== 'mobileNumber' &&
                        // Asked above for new members
                        (data || name !== 'hasHuntingLicense'),
                )
                .map((field) =>
                    'type' in field && field.type === 'boolean' ? (
                        <FormField
                            key={field.name}
                            errors={state.errors?.[field.name]}
                        >
                            <SelectInput
                                id={field.name}
                                name={field.name}
                                label={t(field.label)}
                                defaultValue={String(
                                    Boolean(values[field.name]),
                                )}
                                handleChange={(event) =>
                                    field.name === 'isRangeSupervisor' &&
                                    setIsSupervisor(
                                        event.target.value === 'true',
                                    )
                                }
                                options={[
                                    {
                                        value: 'false',
                                        label: t('general.no'),
                                    },
                                    {
                                        value: 'true',
                                        label: t('general.yes'),
                                    },
                                ]}
                            />
                        </FormField>
                    ) : (
                        input(field.name, t(field.label), {
                            type: 'type' in field ? field.type : 'text',
                        })
                    ),
                )}
            {section === 'more' && isSupervisor && (
                <>
                    {input(
                        'supervisorIssuedAt',
                        t('supervisor.issuedAt'),
                        { type: 'date' },
                        supervisor?.issuedAt,
                    )}
                    {input(
                        'supervisorValidUntil',
                        t('supervisor.validUntil'),
                        { type: 'date' },
                        supervisor?.validUntil,
                    )}
                    <div className="flex flex-col gap-2 @md:col-span-2">
                        <span className="text-sm font-medium">
                            {t('supervisor.proof')}
                        </span>
                        {supervisor && (
                            <SupervisorDetails
                                initial={supervisor}
                                mayChange
                                onlyFiles
                            />
                        )}
                        <Text preset="body-sm" className="text-textSecondary">
                            {t(
                                supervisor
                                    ? 'supervisor.at_once'
                                    : 'supervisor.later',
                            )}
                        </Text>
                    </div>
                </>
            )}
        </Section>
    );

    return (
        <ActionForm
            action={formAction}
            state={state}
            type={data ? 'update' : 'create'}
            translationKey="member"
            loading={loading}
        >
            {state.errors?.form && (
                <MessageBox
                    preset="error"
                    message={state.errors.form.join(' ')}
                />
            )}
            <div className="@container">
                <div className="flex flex-col gap-6 @4xl:grid @4xl:grid-cols-2 @4xl:items-start">
                    <div className={column}>
                        <Section title={t('member.person')} order="order-1">
                            <div className="flex flex-wrap items-end gap-4 @md:col-span-2">
                                <div>
                                    <Text preset="label">
                                        {t('member.member_number.label')}
                                    </Text>
                                    <Text
                                        className="mt-1 text-xl font-medium"
                                        data-cy="member-number"
                                    >
                                        {number ??
                                            t('member.member_number.automatic')}
                                    </Text>
                                </div>
                                {number && (
                                    <NumberChange
                                        id={String(values.id)}
                                        current={number}
                                        onChanged={setNumber}
                                    />
                                )}
                            </div>
                            {input('firstName', t('contact.first_name.label'), {
                                required: true,
                            })}
                            {input('lastName', t('contact.last_name.label'), {
                                required: true,
                            })}
                            {input('title', t('member.title_field.label'))}
                            <FormField errors={state.errors?.gender}>
                                <SelectInput
                                    id="gender"
                                    name="gender"
                                    label={t('general.gender.label')}
                                    defaultValue={values.gender ?? ''}
                                    options={[
                                        {
                                            value: '',
                                            label: t(
                                                'general.gender.options.none',
                                            ),
                                        },
                                        ...(
                                            ['male', 'female', 'other'] as const
                                        ).map((value) => ({
                                            value,
                                            label: t(
                                                `general.gender.options.${value}`,
                                            ),
                                        })),
                                    ]}
                                />
                            </FormField>
                            {input('birthday', t('member.birthday.label'), {
                                type: 'date',
                            })}
                            {ageClasses && (
                                <FormField
                                    errors={state.errors?.chosenAgeClass}
                                >
                                    <SelectInput
                                        id="chosenAgeClass"
                                        name="chosenAgeClass"
                                        label={t('member.age_class.label')}
                                        help={t('member.age_class.choose_help')}
                                        defaultValue={chosenAgeClass}
                                        options={[
                                            {
                                                value: '',
                                                label: t(
                                                    'member.age_class.automatic',
                                                ),
                                            },
                                            ...ageClassOptions.map(
                                                ({ key, men, women }) => ({
                                                    value: key,
                                                    label:
                                                        (men === women
                                                            ? men
                                                            : `${men} / ${women}`) +
                                                        (natural &&
                                                        natural.key !== key
                                                            ? ` (${t('member.age_class.starts_up')})`
                                                            : ''),
                                                }),
                                            ),
                                        ]}
                                    />
                                </FormField>
                            )}
                            {input('email', t('general.email'), {
                                type: 'email',
                            })}
                            {input(
                                'phoneNumber',
                                t('member.phone_number.label'),
                            )}
                            {input(
                                'mobileNumber',
                                t('member.mobile_number.label'),
                            )}
                            {input('address', t('member.address.label'))}
                            {input('zipCode', t('contact.zip_code.label'))}
                            {input('city', t('contact.city.label'))}
                            {input('country', t('contact.country.label'))}
                            {!data && (
                                <div className="grid gap-x-6 gap-y-4 @md:col-span-2 @md:grid-cols-2">
                                    <PermitQuestions errors={state.errors} />
                                </div>
                            )}
                        </Section>

                        {extras('more')}
                    </div>
                    <div className={column}>
                        {withMembership && isShared && (
                            <Section
                                title={t('member.contract')}
                                order="order-2"
                            >
                                <Text className="@md:col-span-2">
                                    {t('member.shared_membership')}{' '}
                                    <Link
                                        className="underline"
                                        href={`/admin/memberships/${membership?.id}`}
                                    >
                                        {t('member.shared_membership_link')}
                                    </Link>
                                </Text>
                            </Section>
                        )}
                        {withMembership && !isShared && (
                            <Section
                                title={t('member.contract')}
                                order="order-2"
                            >
                                <FormField
                                    errors={state.errors?.membershipType}
                                >
                                    <SelectInput
                                        id="membershipType"
                                        name="membershipType"
                                        label={t('membership_type.title.one')}
                                        defaultValue={typeId}
                                        handleChange={(event) =>
                                            setTypeId(event.target.value)
                                        }
                                        options={options.types.map((item) => ({
                                            value: item.id,
                                            label: item.title,
                                        }))}
                                        help={
                                            type &&
                                            `${money(type.fee)} ${t(`membership.per.${type.feeMonths || 1}` as 'membership.per.1')}`
                                        }
                                        required
                                    />
                                </FormField>
                                <FormField
                                    errors={state.errors?.membershipStatus}
                                >
                                    <SelectInput
                                        id="membershipStatus"
                                        name="membershipStatus"
                                        label={t('membership.status.label')}
                                        defaultValue={status}
                                        handleChange={(event) =>
                                            setStatus(event.target.value)
                                        }
                                        options={membershipStatusOptions.map(
                                            (value) => ({
                                                value,
                                                label: t(
                                                    `membership.status.${value}`,
                                                ),
                                            }),
                                        )}
                                        help={
                                            t.has(
                                                `membership.status_help.${status}`,
                                            )
                                                ? t(
                                                      `membership.status_help.${status}` as 'membership.status_help.inactive',
                                                  )
                                                : undefined
                                        }
                                        required
                                    />
                                </FormField>
                                {input(
                                    'startedAt',
                                    t('membership.started_at.label'),
                                    { type: 'date', required: true },
                                    membership?.startedAt ??
                                        (membership ? '' : today),
                                )}
                                {input(
                                    'endedAt',
                                    status === 'deceased'
                                        ? t('membership.ended_at.deceased')
                                        : t('membership.ended_at.label'),
                                    {
                                        type: 'date',
                                        required: status === 'deceased',
                                    },
                                    membership?.endedAt,
                                )}
                                <FormField errors={state.errors?.paymentPeriod}>
                                    <SelectInput
                                        id="paymentPeriod"
                                        name="paymentPeriod"
                                        label={t('payment_period.title.one')}
                                        defaultValue={String(
                                            membership
                                                ? (membership.paymentPeriod
                                                      ?.id ?? '')
                                                : (options.periods.find(
                                                      ({ title }) =>
                                                          /^jährlich/i.test(
                                                              title,
                                                          ),
                                                  )?.id ??
                                                      only(options.periods)),
                                        )}
                                        options={[
                                            { value: '', label: '–' },
                                            ...options.periods.map((item) => ({
                                                value: item.id,
                                                label: item.title,
                                            })),
                                        ]}
                                    />
                                </FormField>
                                {club.allowVoluntaryContribution &&
                                    input(
                                        'voluntaryContribution',
                                        t(
                                            'membership.voluntary_contribution.label',
                                        ),
                                        { type: 'number', min: 0, step: 0.01 },
                                        membership?.voluntaryContribution,
                                    )}
                                {input(
                                    'bankAccountHolder',
                                    t('membership.bank_account_holder.label'),
                                    {
                                        help: t(
                                            'membership.bank_account_holder.hint',
                                        ),
                                    },
                                    membership?.bankAccountHolder,
                                )}
                                {input(
                                    'bankIban',
                                    t('membership.bank_iban.label'),
                                    { autoComplete: 'off' },
                                    membership?.bankIban,
                                )}
                                <input
                                    type="hidden"
                                    name="showsMandate"
                                    value="1"
                                />
                                <input
                                    type="hidden"
                                    name="membershipId"
                                    value={membership?.id ?? ''}
                                />
                                {data ? (
                                    input(
                                        'mandateReference',
                                        t('membership.mandate.reference'),
                                        {
                                            maxLength: 35,
                                            autoComplete: 'off',
                                            disabled: isRenewed,
                                            help: t(
                                                'membership.mandate.automatic',
                                            ),
                                        },
                                        mandate?.ref,
                                    )
                                ) : (
                                    <Text
                                        preset="body-sm"
                                        className="self-center"
                                    >
                                        {t('membership.mandate.new_member')}
                                    </Text>
                                )}
                                {input(
                                    'mandateSignedAt',
                                    t('membership.mandate.signed_at'),
                                    {
                                        type: 'date',
                                        help: t(
                                            'membership.mandate.signed_help',
                                        ),
                                    },
                                    mandate?.signed,
                                )}
                                {mandate?.ref && (
                                    <div className="@md:col-span-2">
                                        <Checkbox
                                            id="newMandate"
                                            name="newMandate"
                                            label={t(
                                                'membership.mandate.renew',
                                            )}
                                            defaultValue={false}
                                            handleChange={(event) =>
                                                setIsRenewed(
                                                    event.target.checked,
                                                )
                                            }
                                        />
                                    </div>
                                )}
                                <SelectInput
                                    id="feeWaivedYear"
                                    name="feeWaivedYear"
                                    label={t('membership.fee_waiver.label')}
                                    help={t('membership.fee_waiver.help')}
                                    defaultValue={
                                        membership?.feeWaivedYear >= year
                                            ? String(membership?.feeWaivedYear)
                                            : ''
                                    }
                                    options={[
                                        {
                                            value: '',
                                            label: t(
                                                'membership.fee_waiver.collect',
                                            ),
                                        },
                                        ...[year, year + 1].map((value) => ({
                                            value: String(value),
                                            label: t(
                                                'membership.fee_waiver.year',
                                                {
                                                    year: String(value),
                                                },
                                            ),
                                        })),
                                    ]}
                                />
                                {input(
                                    'notes',
                                    t('membership.notes.label'),
                                    { maxLength: 1500 },
                                    membership?.notes,
                                )}
                                {showsAdmissionFee && (
                                    <div className="flex flex-col gap-3 @md:col-span-2">
                                        <input
                                            type="hidden"
                                            name="showsAdmissionFee"
                                            value="1"
                                        />
                                        <Checkbox
                                            id="waiveAdmissionFee"
                                            name="waiveAdmissionFee"
                                            label={t(
                                                'membership.admission_fee.waive',
                                                {
                                                    amount: money(
                                                        type?.admissionFee ?? 0,
                                                    ),
                                                },
                                            )}
                                            help={t(
                                                'membership.admission_fee.help',
                                            )}
                                            defaultValue={isWaived}
                                            handleChange={(event) =>
                                                setIsWaived(
                                                    event.target.checked,
                                                )
                                            }
                                        />
                                        {isWaived &&
                                            input(
                                                'admissionFeeNote',
                                                t(
                                                    'membership.admission_fee.note',
                                                ),
                                                { maxLength: 255 },
                                                membership?.admissionFeeNote,
                                            )}
                                    </div>
                                )}
                            </Section>
                        )}

                        {type && type.divisions.length > 0 && (
                            <Section
                                title={t('division.title.other')}
                                order="order-3"
                            >
                                <input
                                    type="hidden"
                                    name="showsDivisions"
                                    value="1"
                                />
                                <FormField errors={state.errors?.divisions}>
                                    {type.divisions.map((division) => (
                                        <label
                                            key={division.id}
                                            className="flex items-center gap-3"
                                        >
                                            <input
                                                type="checkbox"
                                                name="divisions"
                                                value={division.id}
                                                defaultChecked={(
                                                    (values.divisions ??
                                                        []) as {
                                                        id: string;
                                                    }[]
                                                ).some(
                                                    ({ id }) =>
                                                        id === division.id,
                                                )}
                                                className="h-5 w-5 accent-slate-600"
                                            />
                                            <Text preset="body-sm">
                                                {division.title}
                                            </Text>
                                        </label>
                                    ))}
                                </FormField>
                            </Section>
                        )}

                        {extras('association')}
                    </div>
                </div>
            </div>
            <FormField errors={state.errors?.hasConsentedMediaPublication}>
                <Checkbox
                    id="hasConsentedMediaPublication"
                    name="hasConsentedMediaPublication"
                    label={t('member.label_consent_media_publication')}
                    defaultValue={
                        data?.hasConsentedMediaPublication ??
                        club.hasConsentedMediaPublicationDefaultValue
                    }
                />
            </FormField>
            {/* New papers are added on the page of the member */}
            {(data?.media?.length ?? 0) > 0 && (
                <FormField errors={state.errors?.media}>
                    <MediaInput
                        id="member-media"
                        label={t('member.media.label')}
                        media={data?.media}
                        multiple={true}
                        collectionName="members"
                        accept={'.png, .jpg, .jpeg, .pdf'}
                        setLoading={setLoading}
                    />
                </FormField>
            )}
        </ActionForm>
    );
}
