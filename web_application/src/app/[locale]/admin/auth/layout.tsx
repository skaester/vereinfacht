import { useTranslations } from 'next-intl';
import { PropsWithChildren } from 'react';
import Text from '@/app/components/Text/Text';
import Footer from '@/app/components/Footer';

export default function AuthLayout({ children }: PropsWithChildren) {
    const t = useTranslations();

    return (
        <div className="bg-page flex min-h-screen flex-col items-center px-6">
            <div className="h-20" />
            <div className="flex w-full flex-1 flex-col items-center gap-y-6">
                <img
                    src="/svg/vereinfacht_logo.svg"
                    alt="vereinfacht logo"
                    className="h-8"
                />
                <Text
                    tag="h2"
                    preset="display-light"
                    className="text-base text-xl text-slate-600"
                >
                    {t('admin.title')}
                </Text>
                {children}
            </div>
            <Footer />
        </div>
    );
}
