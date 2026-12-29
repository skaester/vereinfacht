'use client';
import { useTranslations } from 'next-intl';

import IconMenu from '/public/svg/menu.svg';
import IconClose from '/public/svg/close_new.svg';
import { useMenu } from './MenuProvider';
import { type ComponentProps } from 'react';
import BusinessYear from './BusinessYear';
import ClubLogo from './ClubLogo';
import ProfileMenu from '../ProfileMenu';
import NavigationToggle from './NavigationToggle';

interface TopBarProps {
    clubLogoUrl?: string;
    clubTitle?: string;
    userName?: string;
    businessYear: ComponentProps<typeof BusinessYear>;
}

export default function TopBar({
    clubLogoUrl,
    clubTitle,
    userName,
    businessYear,
}: TopBarProps) {
    const t = useTranslations();
    const { isOpen, toggleMenu } = useMenu();

    return (
        <header className="shadow-topbar relative z-20 flex min-h-16 w-full shrink-0 items-center justify-between bg-white">
            <div className="flex min-w-0 items-center px-4 py-3">
                <ClubLogo logoUrl={clubLogoUrl} title={clubTitle} />
                <BusinessYear {...businessYear} />
            </div>

            <div className="text-textSecondary flex shrink-0 items-center px-4">
                <ProfileMenu userName={userName} showArrow={true} />

                <div className="flex items-center md:hidden">
                    <NavigationToggle
                        icon={isOpen ? IconClose : IconMenu}
                        onClick={toggleMenu}
                        aria-expanded={isOpen}
                        aria-controls="main-navigation"
                        aria-label={
                            isOpen
                                ? t('admin.close_navigation')
                                : t('admin.open_navigation')
                        }
                    />
                </div>
            </div>
        </header>
    );
}
