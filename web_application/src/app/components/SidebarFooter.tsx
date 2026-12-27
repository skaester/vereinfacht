'use client';
import { useTranslations } from 'next-intl';

import Text from '@/app/components/Text/Text';
import { TextLink } from './TextLink';

const FORK = 'https://github.com/skaester/vereinfacht';

const version = process.env.NEXT_PUBLIC_APP_VERSION;

const links = [
    ['original', 'https://github.com/vereinfacht/vereinfacht'],
    ['license', `${FORK}/blob/proxmox/LICENSE`],
    ['source', FORK],
] as const;

/** Names the origin and the rights of the original, as its licence asks for. */
export default function SidebarFooter() {
    const t = useTranslations('general.fork');

    return (
        <footer
            className="border-borderSubtle text-textSecondary flex flex-col justify-start gap-3 border-t p-5 text-sm md:px-4"
            data-cy="fork-notice"
        >
            <div className="flex w-0 min-w-full flex-row items-center gap-3 md:flex-col md:items-start md:gap-1">
                <Text className="text-sm">{t('based_on')}</Text>

                <a
                    href="https://vereinfacht.digital"
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center"
                >
                    <img
                        src="/svg/vereinfacht_logo.svg"
                        alt="vereinfacht"
                        className="h-5 pt-1"
                    />
                </a>
            </div>
            <p className="w-0 min-w-full text-xs">{t('rights')}</p>
            <div className="flex w-0 min-w-full flex-row flex-wrap items-center">
                {links.map(([name, href], index) => (
                    <span key={name}>
                        {index > 0 && <span className="px-2">&bull;</span>}
                        <TextLink
                            className="text-textSecondary hover:text-slate-600"
                            href={href}
                            target="_blank"
                            size="sm"
                        >
                            {t(name)}
                        </TextLink>
                    </span>
                ))}
            </div>
            {version && (
                <p className="text-xs" data-cy="app-version">
                    {t('version', { version: version.replace(/^v(?=\d)/, '') })}
                </p>
            )}
        </footer>
    );
}
