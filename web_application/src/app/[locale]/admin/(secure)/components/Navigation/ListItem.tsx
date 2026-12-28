'use client';
import Text from '@/app/components/Text/Text';
import { usePathname } from '@/i18n/navigation';

export interface NavigationListItemProps {
    href: string;
    title: string;
    icon: React.ReactNode;
    activeIcon?: React.ReactNode;
}

const normalizePath = (path?: string) => {
    if (!path) return '/';
    let cleanPath = path.split('?')[0];
    if (cleanPath.endsWith('/') && cleanPath.length > 1) {
        cleanPath = cleanPath.slice(0, -1);
    }
    return cleanPath;
};

export default function ListItem({
    title,
    href,
    icon,
    activeIcon,
}: NavigationListItemProps) {
    const pathname = usePathname();

    const normalizedCurrentPath = normalizePath(pathname);
    const normalizedHref = normalizePath(href);

    const isActive = href
        ? normalizedCurrentPath === normalizedHref ||
          normalizedCurrentPath.startsWith(normalizedHref + '/')
        : false;

    return (
        <div
            className={[
                'flex cursor-pointer items-center gap-3 rounded-lg p-2 font-medium transition-colors duration-100',
                isActive
                    ? 'text-textLink bg-slate-100'
                    : 'text-slate-700 hover:bg-slate-100 [&_svg]:text-slate-600',
            ].join(' ')}
        >
            <span className="flex shrink-0 items-center justify-center">
                {isActive ? activeIcon : icon}
            </span>
            <Text preset="label">{title}</Text>
        </div>
    );
}
