import { getTranslations } from 'next-intl/server';

export default async function Page() {
    const t = await getTranslations();

    return (
        <iframe
            src="/api/tools/update-app"
            title={t('admin.update')}
            className="app-frame col-span-2 h-full w-full border-0"
        />
    );
}
