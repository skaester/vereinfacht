'use client';

import SidebarFooter from '@/app/components/SidebarFooter';
import List, { NavigationListItemType } from './List';
import { useMenu } from './MenuProvider';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

interface Props {
    items: NavigationListItemType[];
}

export default function Menu({ items }: Props) {
    const { isOpen } = useMenu();
    const pathname = usePathname();
    const menu = useRef<HTMLDivElement>(null);

    // Beside the tools the menu scrolls on its own: show where we are
    useEffect(() => {
        const list = menu.current?.querySelector('#main-navigation');
        const link = Array.from(list?.querySelectorAll('a') ?? []).find(
            (item) => pathname.endsWith(item.getAttribute('href') ?? '-'),
        );
        if (!list || !link || list.scrollHeight <= list.clientHeight) return;

        const frame = list.getBoundingClientRect();
        const { top, bottom } = link.getBoundingClientRect();
        if (top < frame.top || bottom > frame.bottom) {
            list.scrollTop += top - frame.top - frame.height / 2;
        }
    }, [pathname]);

    return (
        <div
            ref={menu}
            className={[
                'group z-10 flex flex-col md:relative',
                isOpen
                    ? 'is-open bg-page fixed inset-0 pt-16 md:pt-0'
                    : 'hidden md:flex',
            ].join(' ')}
        >
            <div
                id="main-navigation"
                className="animate-move-down hidden flex-1 flex-col justify-between overflow-y-auto group-[.is-open]:flex md:flex md:animate-none md:overflow-auto [&::-webkit-scrollbar]:hidden"
            >
                <List items={items} />
                <SidebarFooter />
            </div>
        </div>
    );
}
