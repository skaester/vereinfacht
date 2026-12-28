'use client';

import { RefObject, useEffect, useRef, useState } from 'react';

interface Props {
    /** The box around the table that is wider than the screen. */
    frame: RefObject<HTMLDivElement | null>;
}

/**
 * Scroll bar for wide tables. It sticks to the lower edge of the screen, the
 * one of the table itself would only appear below the last row.
 */
export default function SideScroll({ frame }: Props) {
    const bar = useRef<HTMLDivElement>(null);
    // 0: everything fits
    const [width, setWidth] = useState(0);

    useEffect(() => {
        const box = frame.current;
        if (!box) return;
        const measure = () =>
            setWidth(
                box.scrollWidth > box.clientWidth + 1 ? box.scrollWidth : 0,
            );
        const follow = () => {
            if (bar.current) bar.current.scrollLeft = box.scrollLeft;
        };
        const observer = new ResizeObserver(measure);
        observer.observe(box);
        if (box.firstElementChild) observer.observe(box.firstElementChild);
        box.addEventListener('scroll', follow);

        return () => {
            observer.disconnect();
            box.removeEventListener('scroll', follow);
        };
    }, [frame]);

    if (!width) return null;

    return (
        <div
            ref={bar}
            aria-hidden="true"
            tabIndex={-1}
            data-cy="side-scroll"
            className="sticky bottom-0 z-30 hidden min-h-3.5 overflow-x-scroll overflow-y-hidden rounded-full bg-slate-200 md:block [&::-webkit-scrollbar]:h-3.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-500 [&::-webkit-scrollbar-thumb]:hover:bg-slate-600 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-slate-200"
            onScroll={(event) => {
                if (frame.current) {
                    frame.current.scrollLeft = event.currentTarget.scrollLeft;
                }
            }}
        >
            <div style={{ width }} className="h-px" />
        </div>
    );
}
