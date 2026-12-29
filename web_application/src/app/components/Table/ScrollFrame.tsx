'use client';

import { PropsWithChildren, useRef } from 'react';
import SideScroll from './SideScroll';

/** Column that stays in view while a table in a ScrollFrame is moved sideways. */
export const stickyCell =
    'md:sticky md:left-0 md:z-10 md:bg-white md:shadow-[inset_-1px_0_0_0_var(--color-slate-200)]';

/** The same look for all simple tables. */
export const tableFrame =
    'mt-4 overflow-clip rounded-xl border border-slate-200';
export const tableStyle = 'text-textPrimary w-full border-collapse text-base';
export const headStyle =
    'text-textSecondary bg-bgSurfaceSolidSubtle border-b border-slate-200 text-left text-sm';
/** For the first column of the head, it covers the others as well. */
export const headCell = 'whitespace-nowrap md:bg-bgSurfaceSolidSubtle!';

/** Box for a simple table, with a scroll bar at the lower edge of the screen. */
export default function ScrollFrame({
    children,
    className = '',
}: PropsWithChildren<{ className?: string }>) {
    const frame = useRef<HTMLDivElement>(null);

    return (
        <div className={className}>
            <div
                ref={frame}
                className="overflow-x-auto md:[scrollbar-width:none] md:[&::-webkit-scrollbar]:hidden"
            >
                {children}
            </div>
            <SideScroll frame={frame} />
        </div>
    );
}
