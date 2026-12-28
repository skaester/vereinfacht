import { listWeaponLicenses, type WeaponLicense } from '@/actions/club-areas';
import MessageBox from '@/app/components/MessageBox';
import SortParamSelect from '@/app/components/Table/SortParamSelect';
import Text from '@/app/components/Text/Text';
import { getPermissions } from '@/tools/access';
import { may } from '@/utils/may';
import { sortBy } from '@/utils/sort';
import { getTranslations } from 'next-intl/server';
import ClearReports from './clear-reports';
import { WeaponLicenseItem } from './weapon-license';

const orders: Record<string, (item: WeaponLicense) => unknown> = {
    name: ({ name }) => name,
    number: ({ number }) => number,
    leftOn: ({ leftOn }) => leftOn,
    informedOn: ({ informedOn }) => informedOn,
    authority: ({ authority }) => authority,
    city: ({ city }) => city,
};

export default async function Page({
    searchParams,
}: {
    searchParams: Promise<{ sort?: string }>;
}) {
    const { sort = '' } = await searchParams;
    const t = await getTranslations('weapon');
    const [result, access] = await Promise.all([
        listWeaponLicenses(),
        getPermissions(),
    ]);

    if ('error' in result) {
        return <MessageBox preset="error" message={result.error} />;
    }

    const mayChange = may(access, 'update weapons');
    const departures = result.departures.filter((item) => !item.isHidden);
    const isDone = (item: WeaponLicense) =>
        Boolean(item.informedOn) || item.isDismissed;
    const open = departures.filter((item) => item.hasLeft && !isDone(item));
    const planned = departures.filter((item) => !item.hasLeft && !isDone(item));
    const done = departures.filter(isDone);
    const list = (items: WeaponLicense[]) => (
        <div className="mt-3 divide-y divide-slate-200 border-t border-slate-200">
            {(orders[sort] ? sortBy(items, orders[sort]) : items).map(
                (item) => (
                    <WeaponLicenseItem
                        // Shows the saved state after a report or a dismissal
                        key={`${item.id}-${item.informedOn}-${item.isDismissed}`}
                        item={item}
                        mayChange={mayChange}
                        mailReady={result.mailReady}
                        seesMembers={may(access, 'view members')}
                    />
                ),
            )}
        </div>
    );
    const card = 'shadow-card rounded-3xl bg-white p-6';

    return (
        <div className="col-span-2 flex max-w-4xl flex-col gap-6">
            {departures.length > 1 && (
                <SortParamSelect
                    value={orders[sort] ? sort : ''}
                    options={['', ...Object.keys(orders)].map((key) => [
                        key,
                        t(`sort.${key || 'none'}` as 'sort.none'),
                    ])}
                />
            )}
            <section className={card} data-cy="weapons-open">
                <Text preset="headline" tag="h2">
                    {t('open', { count: open.length })}
                </Text>
                <Text className="mt-2">{t('open_help')}</Text>
                {open.length > 0 && list(open)}
            </section>
            {planned.length > 0 && (
                <section className={card} data-cy="weapons-planned">
                    <Text preset="headline" tag="h2">
                        {t('planned')}
                    </Text>
                    {list(planned)}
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
                    {list(done)}
                </section>
            )}
        </div>
    );
}
