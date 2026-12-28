'use client';
import { useTranslations } from 'next-intl';

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/app/components/DropdownMenu';
import ThemeSwitch from './ThemeSwitch';
import IconUser from '/public/svg/user_circle.svg';
import { useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import Text from '@/app/components/Text/Text';
import IconChevronDown from '/public/svg/chevron_down.svg';

interface ProfileMenuProps {
    userName?: string | null;
    showArrow?: boolean;
}

export default function ProfileMenu({
    userName,
    showArrow = false,
}: ProfileMenuProps) {
    const t = useTranslations();
    const router = useRouter();

    return (
        <DropdownMenu>
            <DropdownMenuTrigger className="flex cursor-pointer items-center gap-x-2 px-3 py-2 text-sm font-medium">
                <IconUser />

                {userName && (
                    <Text className="hidden md:block" preset="label">
                        {userName}
                    </Text>
                )}

                {showArrow && <IconChevronDown />}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
                <ThemeSwitch />
                <DropdownMenuItem
                    onClick={() => router.push('/admin/security')}
                    data-cy="security"
                >
                    {t('admin.security')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => signOut()}>
                    {t('auth.logout')}
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
