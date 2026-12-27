import { listWeaponLicenses, type WeaponLicense } from '@/actions/club-areas';
import MessageBox from '@/app/components/MessageBox';
import Text from '@/app/components/Text/Text';
import { getPermissions } from '@/tools/access';
import { may } from '@/utils/may';
import { getTranslations } from 'next-intl/server';
import { AddWeaponLicense, WeaponLicenseItem } from './weapon-license';

export default async function Page() {
    const t = await getTranslations('weapon');
    const [result, access] = await Promise.all([
        listWeaponLicenses(),
        getPermissions(),
    ]);

    if ('error' in result) {
        return <MessageBox preset="error" message={result.error} />;
    }

    const mayChange = may(access, 'update weapons');
    const { licenses } = result;
    const open = licenses.filter((item) => item.hasLeft && !item.informedOn);
    const done = licenses.filter((item) => item.hasLeft && item.informedOn);
    const holders = licenses.filter((item) => !item.hasLeft);
    const list = (items: WeaponLicense[]) => (
        <div className="mt-3 divide-y divide-slate-200 border-t border-slate-200">
            {items.map((item) => (
                <WeaponLicenseItem
                    key={item.id}
                    item={item}
                    mayChange={mayChange}
                    mailReady={result.mailReady}
                    seesMembers={may(access, 'view members')}
                />
            ))}
        </div>
    );
    const card = 'shadow-card rounded-3xl bg-white p-6';

    return (
        <div className="col-span-2 flex max-w-4xl flex-col gap-6">
            <section className={card} data-cy="weapons-open">
                <Text preset="headline" tag="h2">
                    {t('open', { count: open.length })}
                </Text>
                <Text className="mt-2">{t('open_help')}</Text>
                {open.length > 0 && list(open)}
            </section>
            <section className={card} data-cy="weapons-holders">
                <Text preset="headline" tag="h2">
                    {t('holders', { count: holders.length })}
                </Text>
                {mayChange && <AddWeaponLicense members={result.members} />}
                {holders.length > 0 && list(holders)}
            </section>
            {done.length > 0 && (
                <section className={card} data-cy="weapons-done">
                    <Text preset="headline" tag="h2">
                        {t('done')}
                    </Text>
                    {list(done)}
                </section>
            )}
        </div>
    );
}
