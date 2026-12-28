import { getTranslations } from 'next-intl/server';

export default async function Page() {
    const t = await getTranslations();

    return (
        <iframe
            src="/api/tools/update-app"
            title={t('admin.update')}
            className="col-span-2 min-h-[600px] w-full border-0"
            style={{ height: 'calc(100dvh - 170px)' }}
        />
    );
}
