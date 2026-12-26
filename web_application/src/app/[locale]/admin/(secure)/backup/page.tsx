import { getTranslations } from 'next-intl/server';

export default async function Page() {
    const t = await getTranslations();

    return (
        <iframe
            src="/api/tools/backup-app"
            title={t('admin.backup')}
            className="col-span-2 min-h-[600px] w-full rounded-lg border-0 bg-white p-4"
            style={{ height: 'calc(100dvh - 170px)' }}
        />
    );
}
