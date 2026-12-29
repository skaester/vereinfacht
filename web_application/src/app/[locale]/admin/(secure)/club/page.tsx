import { getTranslations } from 'next-intl/server';
import { getOne } from '@/actions/fetchAdminResources';
import { DetailFieldDef } from '@/resources/resource';
import { Club } from '@/types/models';
import { LocalizedPageParams } from '@/types/params';
import { auth } from '@/utils/auth';
import { redirect } from 'next/navigation';
import Text from '@/app/components/Text/Text';
import EditButton from '../components/EditButton';
import DetailField from '../components/Fields/DetailField';
import { TextLink } from '@/app/components/TextLink';
import { getApplyUrl } from '@/utils/apply-url';

interface Props {
    params: LocalizedPageParams;
}

async function getClubData(locale: string) {
    const session = await auth();

    if (!session || !session.club_id) {
        return redirect('/login');
    }

    const [club] = await getOne<Club>(
        'clubs',
        session.club_id,
        { include: ['taxAccountChart'] },
        locale,
    );

    return club;
}

export default async function ClubPage({ params }: Props) {
    const { locale } = await params;
    const club = await getClubData(locale);
    const t = await getTranslations();
    const applyUrl = club.slug
        ? await getApplyUrl(club.slug, locale)
        : undefined;

    const fields: DetailFieldDef<Club>[] = [
        {
            attribute: 'title',
            label: t('club.title.label'),
        },
        {
            attribute: 'extendedTitle',
            label: t('club.extended_title.label'),
        },
        {
            attribute: 'applyTitle',
            label: t('club.apply_title.label'),
            type: 'html',
        },
        {
            attribute: 'applyUrl',
            label: t('club.apply_url.label'),
            type: 'link',
            value: applyUrl,
        },
        {
            attribute: 'address',
            label: t('club.address.label'),
            value: `${club['address']}\n${club['zipCode']} ${club['city']}\n${club['country']}`,
        },
        {
            attribute: 'email',
            label: t('club.email.label'),
        },
        {
            attribute: 'websiteUrl',
            label: t('club.website_url.label'),
            type: 'link',
        },
        {
            attribute: 'primaryColor',
            label: t('club.primary_color.label'),
            type: 'color',
        },
        {
            attribute: 'logoUrl',
            label: t('club.logo.label'),
            help: '',
            type: 'image',
        },
        {
            attribute: 'privacyStatementUrl',
            label: t('club.privacy_statement_url.label'),
            type: 'link',
        },
        {
            attribute: 'contributionStatementUrl',
            label: t('club.contribution_statement_url.label'),
            type: 'link',
        },
        {
            attribute: 'constitutionUrl',
            label: t('club.constitution_url.label'),
            type: 'link',
        },
        {
            attribute: 'taxAccountChart',
            label: t('club.tax_account_chart.label'),
            value: club['taxAccountChart']?.title ?? '-',
        },
        {
            attribute: 'taxAccountChartSource',
            label: t('club.tax_account_chart_source.label'),
            formatValue: () =>
                t.rich('club.tax_account_chart_source.content', {
                    githubLink: (chunks) => (
                        <TextLink href="https://github.com/spritelite/SKR03/">
                            {chunks}
                        </TextLink>
                    ),
                    datevLink: (chunks) => (
                        <TextLink href="https://www.datev.de/web/de/shop/produkt-details/kontenrahmen-datev-skr-03-11174">
                            {chunks}
                        </TextLink>
                    ),
                }),
        },
        {
            attribute: 'membershipStartCycleType',
            label: t('club.membership_start_cycle_type.label'),
            formatValue: (value) =>
                t(`club.membership_start_cycle_type.${value}`),
        },
        {
            attribute: 'allowVoluntaryContribution',
            label: t('club.allow_voluntary_contribution.label'),
            type: 'boolean',
        },
        {
            attribute: 'hasConsentedMediaPublicationIsRequired',
            label: t('club.has_consented_media_publication_is_required.label'),
            type: 'boolean',
        },
        {
            attribute: 'hasConsentedMediaPublicationDefaultValue',
            label: t(
                'club.has_consented_media_publication_default_value.label',
            ),
            type: 'boolean',
        },
    ];

    const columns = [
        [
            {
                title: t('club.section.club'),
                names: [
                    'title',
                    'extendedTitle',
                    'address',
                    'email',
                    'websiteUrl',
                ],
            },
            {
                title: t('club.section.look'),
                names: ['primaryColor', 'logoUrl'],
            },
            {
                title: t('club.section.accounting'),
                names: ['taxAccountChart', 'taxAccountChartSource'],
            },
        ],
        [
            {
                title: t('club.section.application'),
                names: [
                    'applyTitle',
                    'applyUrl',
                    'privacyStatementUrl',
                    'contributionStatementUrl',
                    'constitutionUrl',
                    'membershipStartCycleType',
                    'allowVoluntaryContribution',
                    'hasConsentedMediaPublicationIsRequired',
                    'hasConsentedMediaPublicationDefaultValue',
                ],
            },
        ],
    ];

    return (
        <div className="@container col-span-2 flex w-full min-w-0 flex-col gap-6">
            <EditButton href="/admin/club/edit" />
            <div className="flex flex-col gap-6 @4xl:grid @4xl:grid-cols-2 @4xl:items-start">
                {columns.map((column, index) => (
                    <div key={index} className="flex min-w-0 flex-col gap-6">
                        {column.map(({ title, names }) => (
                            <section
                                key={title}
                                className="shadow-card flex min-w-0 flex-col gap-3 rounded-3xl bg-white p-6"
                            >
                                <Text preset="headline" tag="h2">
                                    {title}
                                </Text>
                                <ul className="flex flex-col divide-y divide-slate-100 wrap-anywhere [&>li]:rounded-none [&>li]:px-0">
                                    {fields
                                        .filter(({ attribute }) =>
                                            names.includes(String(attribute)),
                                        )
                                        .map((field) => (
                                            <DetailField<Club>
                                                key={String(field.attribute)}
                                                {...field}
                                                resourceName="clubs"
                                                id={field.attribute}
                                                value={
                                                    field.value ??
                                                    club[field.attribute]
                                                }
                                            />
                                        ))}
                                </ul>
                            </section>
                        ))}
                    </div>
                ))}
            </div>
        </div>
    );
}
