'use client';

import { useLayoutEffect, useRef, useState } from 'react';

export interface ColumnFit {
    id: string;
    /** Never hidden. */
    keep?: boolean;
    /** The lower, the earlier it is hidden. Without it: from right to left, last. */
    hide?: number;
}

const NONE: ReadonlySet<string> = new Set();

/** Hides less important columns as long as the table is wider than its frame. */
export function useFittingColumns(columns: ColumnFit[], data: unknown) {
    const frame = useRef<HTMLDivElement>(null);
    // null: show everything once to measure it, before the browser paints
    const [hidden, setHidden] = useState<ReadonlySet<string> | null>(null);
    const [measured, setMeasured] = useState(data);
    if (measured !== data) {
        setMeasured(data);
        setHidden(null);
    }

    useLayoutEffect(() => {
        if (hidden || !frame.current) return;
        const table = frame.current.querySelector('table');
        // Small screens show cards instead of a table
        if (!table || !window.matchMedia('(min-width: 48rem)').matches) {
            return setHidden(NONE);
        }

        let excess = table.scrollWidth - frame.current.clientWidth;
        const result = new Set<string>();
        const order = columns
            .map((column, index) => ({ ...column, index }))
            .filter(({ keep, index }) => index > 0 && !keep)
            .sort(
                (a, b) =>
                    (a.hide ?? Infinity) - (b.hide ?? Infinity) ||
                    b.index - a.index,
            );
        for (const { id } of order) {
            if (excess <= 0) break;
            const head = table.querySelector<HTMLElement>(
                `th[data-column="${CSS.escape(id)}"]`,
            );
            excess -= head?.offsetWidth ?? 0;
            result.add(id);
        }
        setHidden(result);
    }, [columns, hidden]);

    useLayoutEffect(() => {
        if (!frame.current) return;
        let width = frame.current.clientWidth;
        const observer = new ResizeObserver(([{ target }]) => {
            const difference = target.clientWidth - width;
            // A scroll bar that comes and goes must not start an endless change
            if (difference >= 0 && difference < 20) return;
            width = target.clientWidth;
            setHidden(null);
        });
        observer.observe(frame.current);

        return () => observer.disconnect();
    }, []);

    return { frame, hidden: hidden ?? NONE };
}
