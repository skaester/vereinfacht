import { listMemberDocuments, listWeaponLicenses } from '@/actions/club-areas';
import { memberExtraFields } from '@/actions/members/extra-fields';
import { getSupervisor } from '@/actions/supervisors';
import { getMember } from '@/actions/members/get';
import FeeCell from '@/app/components/Table/FeeCell';
import MembershipStatusBadge from '@/app/components/Table/MembershipStatusBadge';
import Text from '@/app/components/Text/Text';
import { ResourceName } from '@/resources/resource';
import { getPermissions } from '@/tools/access';
import { readData } from '@/tools/server';
import { auth } from '@/utils/auth';
import { ShowPageParams } from '@/types/params';
import { today } from '@/utils/dates';
import { may } from '@/utils/may';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ReactNode } from 'react';
import EditButton from '../../components/EditButton';
import DetailField from '../../components/Fields/DetailField';
import SupervisorDetails from '../../supervisors/supervisor-details';
import DepartureBadge from '../../weapons/departure-badge';
import MemberDocuments from '../_components/member-documents';
import NumberChange from '../_components/number-change';

interface Props {
    params: ShowPageParams;
}

interface Field {
    name: string;
    label: string;
    value: unknown;
    type?: string;
    help?: string;
}

export default async function MemberShowPage({ params }: Props) {
    const { id } = await params;
    const [member, access, t] = await Promise.all([
        getMember({
            id,
            include: [
                'divisions',
                'membership',
                'membership.owner',
                'membership.membershipType',
                'membership.paymentPeriod',
                'media',
            ],
        }),
        getPermissions(),
        getTranslations(),
    ]);

    if (!member) {
        notFound();
    }

    // Fields of this edition are not part of the generated types
    const values = member as Record<string, any>;
    const membership = values.membership?.id ? values.membership : null;
    const seesMembership = may(access, 'view memberships');
    const isShared = membership && membership.owner?.id !== values.id;
    const divisions = (values.divisions ?? []) as {
        id: string;
        title: string;
    }[];

    const list = (fields: Field[]) =>
        fields.map(({ name, ...field }) => (
            <DetailField
                key={name}
                {...(field as object)}
                label={field.label}
                attribute={name as never}
                resourceName={'members' as ResourceName}
                value={field.value as any}
            />
        ));
    const row = (label: string, content: ReactNode) => (
        <li className="rounded-lg bg-white px-3 py-2 md:flex md:gap-6">
            <Text preset="label" className="pt-0.5 md:w-64">
                {label}
            </Text>
            <div className="flex-1">{content}</div>
        </li>
    );
    const section = (title: string, content: ReactNode) => (
        <section className="flex flex-col gap-3">
            <Text preset="headline" tag="h2">
                {title}
            </Text>
            <ul className="flex flex-col gap-2">{content}</ul>
        </section>
    );
    const supervisor = await getSupervisor(id);
    const documents = seesMembership ? await listMemberDocuments(id) : null;
    const files = values.media ?? [];
    const weapons = may(access, 'view weapons')
        ? await listWeaponLicenses()
        : null;
    const license =
        weapons && !('error' in weapons)
            ? weapons.departures.find((item) => item.memberId === String(id))
            : null;
    const card =
        weapons && !('error' in weapons) ? weapons.cards[String(id)] : null;
    const years = values.membershipYears;
    // Kept by the direct debit, encrypted
    const session = await auth();
    const mandate =
        membership && seesMembership && !isShared && may(access, 'view tools')
            ? ((
                  (await readData(String(session?.club_id)).catch(() => null))
                      ?.data as any
              )?.mandates?.[membership.id] ?? {
                  // Taken over as soon as somebody opens the direct debit
                  ref: membership.mandateReference,
                  signed:
                      membership.mandateAcceptedAt &&
                      new Date(membership.mandateAcceptedAt).toLocaleDateString(
                          'sv-SE',
                          { timeZone: 'Europe/Berlin' },
                      ),
              })
            : null;

    return (
        <div className="col-span-2 container flex flex-col gap-8">
            <EditButton href={`/admin/members/edit/${id}`} />
            {license?.hasLeft && !license.isDismissed && (
                <Link href="/admin/weapons" className="w-fit">
                    <DepartureBadge informedOn={license.informedOn} />
                </Link>
            )}
            {section(
                t('member.person'),
                <>
                    {row(
                        t('member.member_number.label'),
                        <div className="flex flex-wrap items-center gap-4">
                            <Text data-cy="member-number">
                                {values.memberNumber ?? '–'}
                            </Text>
                            {values.memberNumber &&
                                may(access, 'update members') && (
                                    <NumberChange
                                        id={id}
                                        current={values.memberNumber}
                                    />
                                )}
                        </div>,
                    )}
                    {list([
                        {
                            name: 'title',
                            label: t('member.title_field.label'),
                            value: values.title,
                        },
                        {
                            name: 'name',
                            label: t('member.name.label'),
                            value: values.fullName,
                        },
                        {
                            name: 'gender',
                            label: t('general.gender.label'),
                            value: member.gender
                                ? t(`general.gender.options.${member.gender}`)
                                : null,
                        },
                        {
                            name: 'birthday',
                            label: t('member.birthday.label'),
                            type: 'date',
                            value: values.birthday,
                        },
                        {
                            name: 'age',
                            label: t('member.age.label'),
                            value: values.age,
                        },
                        {
                            name: 'ageClass',
                            label: t('member.age_class.label'),
                            value: values.startsUp
                                ? `${values.ageClass} · ${t('member.age_class.starts_up')} (${t('member.age_class.by_birth', { name: values.ageClassByBirth })})`
                                : values.ageClass,
                            help: t('member.age_class.help'),
                        },
                        {
                            name: 'email',
                            label: t('general.email'),
                            value: values.email,
                        },
                        ...(
                            [
                                'phoneNumber',
                                'address',
                                'zipCode',
                                'city',
                                'country',
                            ] as const
                        ).map((name) => ({
                            name,
                            label: t(
                                `member.${name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)}.label` as 'member.city.label',
                            ),
                            value: values[name],
                        })),
                    ])}
                </>,
            )}
            {membership &&
                section(
                    seesMembership
                        ? t('member.contract')
                        : t('membership.title.one'),
                    <>
                        {row(
                            t('membership.status.label'),
                            <MembershipStatusBadge
                                status={membership.status}
                            />,
                        )}
                        {list([
                            {
                                name: 'membershipType',
                                label: t('membership_type.title.one'),
                                value: membership.membershipType?.title,
                            },
                            {
                                name: 'startedAt',
                                label: t('membership.started_at.label'),
                                type: 'date',
                                value: membership.startedAt,
                            },
                            {
                                name: 'endedAt',
                                label:
                                    membership.status === 'deceased'
                                        ? t('membership.ended_at.deceased')
                                        : t('membership.ended_at.label'),
                                type: 'date',
                                value: membership.endedAt,
                            },
                            {
                                name: 'membershipYears',
                                label: t('member.membership_years.label'),
                                value:
                                    typeof years === 'number'
                                        ? t('member.membership_years.value', {
                                              count: years,
                                          })
                                        : null,
                            },
                        ])}
                        {seesMembership && (
                            <>
                                {row(
                                    t('membership.monthly_fee.label'),
                                    <FeeCell
                                        fee={membership.fee}
                                        months={membership.feeMonths}
                                    />,
                                )}
                                {membership.feeWaivedYear >=
                                    Number(today().slice(0, 4)) &&
                                    row(
                                        t('membership.fee_waiver.label'),
                                        <Text data-cy="fee-waived">
                                            {t('membership.fee_waiver.year', {
                                                year: String(
                                                    membership.feeWaivedYear,
                                                ),
                                            })}
                                        </Text>,
                                    )}
                                {list([
                                    {
                                        name: 'paymentPeriod',
                                        label: t('payment_period.title.one'),
                                        value: membership.paymentPeriod?.title,
                                    },
                                    {
                                        name: 'bankAccountHolder',
                                        label: t(
                                            'membership.bank_account_holder.label',
                                        ),
                                        value: membership.bankAccountHolder,
                                    },
                                    {
                                        name: 'bankIban',
                                        label: t('membership.bank_iban.label'),
                                        value: membership.bankIban,
                                    },
                                    ...(mandate
                                        ? [
                                              {
                                                  name: 'mandateReference',
                                                  label: t(
                                                      'membership.mandate.reference',
                                                  ),
                                                  value: mandate.ref,
                                              },
                                              {
                                                  name: 'mandateSignedAt',
                                                  label: t(
                                                      'membership.mandate.signed_at',
                                                  ),
                                                  type: 'date',
                                                  value: mandate.signed || null,
                                                  help: t(
                                                      'membership.mandate.help',
                                                  ),
                                              },
                                          ]
                                        : []),
                                    ...(membership.mandateText
                                        ? [
                                              {
                                                  name: 'mandateText',
                                                  label: t(
                                                      'membership.mandate.online',
                                                  ),
                                                  value: `${new Date(
                                                      membership.mandateAcceptedAt,
                                                  ).toLocaleString('de-DE', {
                                                      timeZone: 'Europe/Berlin',
                                                      dateStyle: 'medium',
                                                      timeStyle: 'short',
                                                  })} Uhr (${membership.mandateReference}): ${membership.mandateText}`,
                                              },
                                          ]
                                        : []),
                                    {
                                        name: 'admissionFeeState',
                                        label: t(
                                            'membership.admission_fee.label',
                                        ),
                                        value:
                                            t(
                                                `membership.admission_fee.${membership.admissionFeeState || 'done'}` as 'membership.admission_fee.done',
                                            ) +
                                            (membership.admissionFeeNote
                                                ? ` (${membership.admissionFeeNote})`
                                                : ''),
                                    },
                                    {
                                        name: 'notes',
                                        label: t('membership.notes.label'),
                                        value: membership.notes,
                                    },
                                ])}
                                {isShared &&
                                    row(
                                        t('membership.owner.label'),
                                        <Link
                                            className="underline"
                                            href={`/admin/memberships/${membership.id}`}
                                        >
                                            {membership.owner?.fullName ?? '–'}
                                        </Link>,
                                    )}
                            </>
                        )}
                    </>,
                )}
            {(['more', 'association'] as const).map((name) => (
                <div key={name}>
                    {section(
                        t(`member.${name}`),
                        list([
                            ...(name === 'more' && card !== null
                                ? [
                                      {
                                          name: 'weaponCard',
                                          label: t('weapon.card'),
                                          value: t(
                                              `weapon.card_options.${card === undefined ? 'no' : card ? 'yellow' : 'yes'}`,
                                          ),
                                      },
                                  ]
                                : []),
                            ...memberExtraFields[name]
                                .filter(
                                    (field) =>
                                        field.name !== 'isRangeSupervisor',
                                )
                                .map((field) => ({
                                    name: field.name,
                                    label: t(field.label),
                                    type:
                                        'type' in field
                                            ? field.type
                                            : undefined,
                                    value: values[field.name],
                                })),
                        ]),
                    )}
                </div>
            ))}
            {supervisor &&
                !('error' in supervisor) &&
                section(
                    t('supervisor.short'),
                    <SupervisorDetails
                        initial={supervisor}
                        mayChange={
                            may(access, 'update members') ||
                            may(access, 'update supervisors')
                        }
                        showsSwitch
                    />,
                )}
            {documents && !('error' in documents) && (
                <section className="flex flex-col gap-3">
                    <Text preset="headline" tag="h2">
                        {t('document.title')}
                    </Text>
                    <MemberDocuments
                        member={String(id)}
                        initial={documents.documents}
                        mayChange={may(access, 'update members')}
                    />
                </section>
            )}
            {(may(access, 'view trainings') ||
                may(access, 'view changeLog')) && (
                <nav className="flex flex-wrap gap-x-6 gap-y-2">
                    {may(access, 'view trainings') && (
                        <Link
                            className="underline"
                            href={`/admin/training/${id}`}
                        >
                            {t('training.title')}: {t('training.record')}
                        </Link>
                    )}
                    {may(access, 'view changeLog') && (
                        <Link
                            className="underline"
                            href={`/admin/change-log?member=${id}`}
                        >
                            {t('change_log.of_member')}
                        </Link>
                    )}
                </nav>
            )}
            {section(
                t('member.other'),
                <>
                    {divisions.length > 0 &&
                        row(
                            t('division.title.other'),
                            <Text>
                                {divisions.map(({ title }) => title).join(', ')}
                            </Text>,
                        )}
                    {list([
                        {
                            name: 'hasConsentedMediaPublication',
                            label: t(
                                'member.has_consented_media_publication.label',
                            ),
                            type: 'boolean',
                            value: values.hasConsentedMediaPublication,
                        },
                        ...(files.length
                            ? [
                                  {
                                      name: 'media',
                                      label: t('media.title.one'),
                                      type: 'media',
                                      value: files,
                                  },
                              ]
                            : []),
                    ])}
                </>,
            )}
        </div>
    );
}
