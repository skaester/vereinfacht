import { listWeaponLicenses, type WeaponLicense } from '@/actions/club-areas';
import MessageBox from '@/app/components/MessageBox';
import Text from '@/app/components/Text/Text';
import { getPermissions } from '@/tools/access';
import { readReportTemplate } from '@/tools/report-template';
import { composeReport } from '@/tools/weapon-report';
import { may } from '@/utils/may';
import { getTranslations } from 'next-intl/server';
import ClearReports from './clear-reports';
import ReportTemplateCard from './report-template';
import WeaponTable from './weapon-table';

export default async function Page() {
    const t = await getTranslations('weapon');
    const [result, access] = await Promise.all([
        listWeaponLicenses(),
        getPermissions(),
    ]);

    if ('error' in result) {
        return <MessageBox preset="error" message={result.error} />;
    }

    const { club, mailReady } = result;
    const template = await readReportTemplate(club.logoUrl);
    const mayChange = may(access, 'update weapons');
    const departures = result.departures.filter((item) => !item.isHidden);
    const isDone = (item: WeaponLicense) =>
        Boolean(item.informedOn) || item.isDismissed;
    const open = departures.filter((item) => item.hasLeft && !isDone(item));
    const planned = departures.filter((item) => !item.hasLeft && !isDone(item));
    const done = departures.filter(isDone);
    const table = (items: WeaponLicense[], isFinished = false) => (
        <WeaponTable
            items={items.map((item) => {
                const { subject, text } = composeReport(item, template, club);

                return { ...item, subject, report: text };
            })}
            isFinished={isFinished}
            mayChange={mayChange}
            mailReady={mailReady}
            seesMembers={may(access, 'view members')}
        />
    );
    const card = 'shadow-card min-w-0 rounded-3xl bg-white p-6';

    return (
        <div className="col-span-2 flex max-w-7xl min-w-0 flex-col gap-6">
            {mayChange && (
                <ReportTemplateCard
                    initial={template}
                    club={club}
                    mayShare={may(access, 'view tools')}
                    members={[...open, ...planned, ...done]}
                />
            )}
            <section className={card} data-cy="weapons-open">
                <Text preset="headline" tag="h2">
                    {t('open', { count: open.length })}
                </Text>
                <Text className="mt-2 max-w-4xl">{t('open_help')}</Text>
                {open.length > 0 && table(open)}
            </section>
            {planned.length > 0 && (
                <section className={card} data-cy="weapons-planned">
                    <Text preset="headline" tag="h2">
                        {t('planned')}
                    </Text>
                    {table(planned)}
                </section>
            )}
            {done.length > 0 && (
                <section className={card} data-cy="weapons-done">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <Text preset="headline" tag="h2">
                            {t('done')}
                        </Text>
                        {mayChange && <ClearReports items={done} />}
                    </div>
                    {table(done, true)}
                </section>
            )}
        </div>
    );
}
