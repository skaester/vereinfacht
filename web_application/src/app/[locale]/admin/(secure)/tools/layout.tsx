import { getTranslations } from 'next-intl/server';
import { PropsWithChildren } from 'react';
import ToolFrame from './ToolFrame';

export default async function Layout({ children }: PropsWithChildren) {
    const t = await getTranslations();

    return (
        <>
            <ToolFrame title={t('admin.tools')} />
            {children}
        </>
    );
}
