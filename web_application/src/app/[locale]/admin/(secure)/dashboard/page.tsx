import { getCurrentClub } from '@/actions/clubs/getCurrent';
import Loading from '@/app/[locale]/loading';
import { auth } from '@/utils/auth';
import { getPermissions } from '@/tools/access';
import { may } from '@/utils/may';
import { redirect } from 'next/navigation';
import { getMemberStatistics, getOccasions } from '@/actions/members/record';
import Occasions from './occasions';
import AgeClasses from './age-classes';
import { listWeaponLicenses } from '@/actions/club-areas';
import MessageBox from '@/app/components/MessageBox';
import Text from '@/app/components/Text/Text';
import { formatDate, today } from '@/utils/dates';
import Link from 'next/link';
import { getYearSummary } from '@/tools/business-year';
import YearSummary from './year-summary';
import MemberStatistics from './member-statistics';
import { getLocale, getTranslations } from 'next-intl/server';
import { getApplyUrl } from '@/utils/apply-url';
import CardJoinSignalChat from '../components/CardJoinSignalChat';
import CardSupport from '../components/CardSupport';
import CardVisitApplyForm from '../components/CardVisitApplyForm';
import CardVisitClubWebsite from '../components/CardVisitClubWebsite';
import IconEmail from '/public/svg/email.svg';
import IconPhone from '/public/svg/phone.svg';

export default async function DashboardPage() {
    const session = await auth();
    const t = await getTranslations();

    if (!session || !session.club_id) {
        return redirect('/login');
    }

    const club = await getCurrentClub();

    if (!club) {
        return <Loading />;
    }

    // Built by the web application itself, so it matches the current environment
    // (e.g. http://localhost:3000 in development).
    const applyUrl = club.slug
        ? await getApplyUrl(club.slug, await getLocale())
        : null;
    const access = await getPermissions();
    const weapons = may(access, 'view weapons')
        ? await listWeaponLicenses()
        : null;
    const unreported =
        weapons && !('error' in weapons)
            ? weapons.departures.filter(
                  (item) =>
                      item.hasLeft && !item.informedOn && !item.isDismissed,
              ).length
            : 0;
    const summary = await getYearSummary();
    const [statistics, occasions] = may(access, 'view members')
        ? await Promise.all([getMemberStatistics(), getOccasions()])
        : [null, null];

    return (
        <div className="col-span-2 grid w-full gap-6 xl:grid-cols-2">
            {summary && <YearSummary summary={summary} />}
            {unreported > 0 && (
                <Link
                    href="/admin/weapons"
                    className="xl:col-span-2"
                    data-cy="weapons-unreported"
                >
                    <MessageBox
                        preset="hint"
                        message={`${t('weapon.title')}: ${t('weapon.open', { count: unreported })}`}
                    />
                </Link>
            )}
            {statistics && statistics.licenses.length > 0 && (
                <section
                    className="shadow-card rounded-3xl bg-white p-6 xl:col-span-2"
                    data-cy="licenses-ending"
                >
                    <Text preset="headline" tag="h2">
                        {t('dashboard.licenses.title')}
                    </Text>
                    <ul className="mt-3 grid gap-x-8 gap-y-2 md:grid-cols-2">
                        {statistics.licenses.map(({ id, name, date }) => (
                            <li key={id} className="flex flex-wrap gap-x-3">
                                <Link
                                    className="underline"
                                    href={`/admin/members/${id}`}
                                >
                                    {name}
                                </Link>
                                <span
                                    className={
                                        date < today()
                                            ? 'font-medium text-red-700'
                                            : ''
                                    }
                                >
                                    {t(
                                        date < today()
                                            ? 'dashboard.licenses.ended'
                                            : 'dashboard.licenses.ends',
                                        { date: formatDate(date, 'de') },
                                    )}
                                </span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            {statistics && <MemberStatistics statistics={statistics} />}
            <div
                className={
                    statistics
                        ? 'grid auto-rows-[minmax(11rem,1fr)] gap-6 sm:grid-cols-2 xl:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]'
                        : 'grid auto-rows-[12rem] gap-6 sm:grid-cols-2 xl:col-span-2 xl:grid-cols-4'
                }
            >
                {applyUrl != null && <CardVisitApplyForm url={applyUrl} />}
                {club?.websiteUrl != null && (
                    <CardVisitClubWebsite
                        url={club.websiteUrl}
                        logoUrl={club.logoUrl}
                    />
                )}
                {process.env.SIGNAL_INVITE_URL != null && (
                    <CardJoinSignalChat url={process.env.SIGNAL_INVITE_URL} />
                )}
                {process.env.SUPPORT_PHONE_NUMBER != null && (
                    <CardSupport
                        url={`tel:${process.env.SUPPORT_PHONE_NUMBER.replace(/\s/g, '')}`}
                        title={t('admin.support_phone')}
                        text={process.env.SUPPORT_PHONE_NUMBER}
                        icon={<IconPhone className="mb-2 h-8 fill-blue-500" />}
                    />
                )}
                {process.env.SUPPORT_EMAIL_ADDRESS != null && (
                    <CardSupport
                        url={`mailto:${process.env.SUPPORT_EMAIL_ADDRESS}`}
                        title={t('admin.support_email')}
                        text={process.env.SUPPORT_EMAIL_ADDRESS}
                        icon={<IconEmail className="mb-2 h-8 fill-blue-500" />}
                    />
                )}
            </div>
            {occasions && <Occasions occasions={occasions} />}
            {statistics && <AgeClasses statistics={statistics} />}
        </div>
    );
}
