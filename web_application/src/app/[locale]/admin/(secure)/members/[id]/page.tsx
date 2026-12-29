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
import SupervisorFacts from '../../supervisors/supervisor-facts';
import DepartureBadge from '../../weapons/departure-badge';
import MemberDocuments from '../_components/member-documents';
import NumberChange from '../_components/number-change';

interface Props {
    params: ShowPageParams;
}

const card = 'shadow-card flex min-w-0 flex-col gap-3 rounded-3xl bg-white p-6';

const column = 'contents min-w-0 flex-col gap-6 @4xl:flex';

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
    // On small screens the columns dissolve and the order counts
    const section = (title: string, content: ReactNode, order: string) => (
        <section className={`${card} ${order}`}>
            <Text preset="headline" tag="h2">
                {title}
            </Text>
            <ul className="flex flex-col divide-y divide-slate-100 wrap-anywhere [&>li]:rounded-none [&>li]:px-0 md:[&>li>*:first-child]:w-48 md:[&>li>*:first-child]:shrink-0">
                {content}
            </ul>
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
    const weaponCard =
        weapons && !('error' in weapons) ? weapons.cards[String(id)] : null;
    const authorityEmail =
        weapons && !('error' in weapons) ? weapons.emails[String(id)] : null;
    const years = values.membershipYears;
    // Kept by the direct debit, encrypted
    const session = await auth();
    const mandate =
        membership && seesMembership && !isShared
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

    const extras = (name: 'more' | 'association') =>
        section(
            t(`member.${name}`),
            <>
                {list([
                    ...(name === 'more' && weaponCard !== null
                        ? [
                              {
                                  name: 'weaponCard',
                                  label: t('weapon.card'),
                                  value: t(
                                      `weapon.card_options.${weaponCard === undefined ? 'no' : weaponCard ? 'yellow' : 'yes'}`,
                                  ),
                              },
                              {
                                  name: 'weaponAuthorityEmail',
                                  label: t('weapon.authority_email'),
                                  value: authorityEmail,
                              },
                          ]
                        : []),
                    ...memberExtraFields[name]
                        .filter((field) => field.name !== 'isRangeSupervisor')
                        .map((field) => ({
                            name: field.name,
                            label: t(field.label),
                            type: 'type' in field ? field.type : undefined,
                            value: values[field.name],
                        })),
                ])}
                {name === 'more' && supervisor && !('error' in supervisor) && (
                    <SupervisorFacts member={supervisor} row={row} />
                )}
            </>,
            name === 'more' ? 'order-3' : 'order-4',
        );

    return (
        <div className="@container col-span-2 flex max-w-[100rem] flex-col gap-6">
            <EditButton href={`/admin/members/edit/${id}`} />
            {license?.hasLeft && !license.isDismissed && (
                <Link href="/admin/weapons" className="w-fit">
                    <DepartureBadge informedOn={license.informedOn} />
                </Link>
            )}
            <div className="flex flex-col gap-6 @4xl:grid @4xl:grid-cols-2 @4xl:items-start">
                <div className={column}>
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
                                        ? t(
                                              `general.gender.options.${member.gender}`,
                                          )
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
                        'order-1',
                    )}
                    {extras('more')}
                </div>
                <div className={column}>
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
                                                ? t(
                                                      'membership.ended_at.deceased',
                                                  )
                                                : t(
                                                      'membership.ended_at.label',
                                                  ),
                                        type: 'date',
                                        value: membership.endedAt,
                                    },
                                    {
                                        name: 'membershipYears',
                                        label: t(
                                            'member.membership_years.label',
                                        ),
                                        value:
                                            typeof years === 'number'
                                                ? t(
                                                      'member.membership_years.value',
                                                      {
                                                          count: years,
                                                      },
                                                  )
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
                                                t(
                                                    'membership.fee_waiver.label',
                                                ),
                                                <Text data-cy="fee-waived">
                                                    {t(
                                                        'membership.fee_waiver.year',
                                                        {
                                                            year: String(
                                                                membership.feeWaivedYear,
                                                            ),
                                                        },
                                                    )}
                                                </Text>,
                                            )}
                                        {list([
                                            {
                                                name: 'paymentPeriod',
                                                label: t(
                                                    'payment_period.title.one',
                                                ),
                                                value: membership.paymentPeriod
                                                    ?.title,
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
                                                label: t(
                                                    'membership.bank_iban.label',
                                                ),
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
                                                          value:
                                                              mandate.signed ||
                                                              null,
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
                                                          ).toLocaleString(
                                                              'de-DE',
                                                              {
                                                                  timeZone:
                                                                      'Europe/Berlin',
                                                                  dateStyle:
                                                                      'medium',
                                                                  timeStyle:
                                                                      'short',
                                                              },
                                                          )} Uhr (${membership.mandateReference}): ${membership.mandateText}`,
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
                                                label: t(
                                                    'membership.notes.label',
                                                ),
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
                                                    {membership.owner
                                                        ?.fullName ?? '–'}
                                                </Link>,
                                            )}
                                    </>
                                )}
                            </>,
                            'order-2',
                        )}
                    {extras('association')}
                    {documents && !('error' in documents) && (
                        <section className={`${card} order-5`}>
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
                    {section(
                        t('member.other'),
                        <>
                            {divisions.length > 0 &&
                                row(
                                    t('division.title.other'),
                                    <Text>
                                        {divisions
                                            .map(({ title }) => title)
                                            .join(', ')}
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
                        'order-6',
                    )}
                </div>
            </div>
            {may(access, 'view changeLog') && (
                <nav>
                    <Link
                        className="underline"
                        href={`/admin/change-log?member=${id}`}
                    >
                        {t('change_log.of_member')}
                    </Link>
                </nav>
            )}
        </div>
    );
}
