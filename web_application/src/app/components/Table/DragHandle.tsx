'use client';

import { useTranslations } from 'next-intl';
import { GripVertical } from 'lucide-react';
import type { KeyboardEvent, PointerEvent } from 'react';

export interface DragState {
    from: number;
    to: number;
}

interface Props {
    index: number;
    count: number;
    name: string;
    id: string;
    disabled?: boolean;
    onDrag: (state: DragState | null) => void;
    onMove: (from: number, to: number) => void;
}

/** Moves a table row by mouse, finger or arrow keys. */
export default function DragHandle({
    index,
    count,
    name,
    id,
    disabled,
    onDrag,
    onMove,
}: Props) {
    const t = useTranslations('order');

    const start = (event: PointerEvent<HTMLButtonElement>) => {
        if (event.button !== 0) return;
        const body = event.currentTarget.closest('tbody');
        if (!body) return;
        const { pointerId } = event;
        let to = index;
        onDrag({ from: index, to });

        const move = (e: globalThis.PointerEvent) => {
            if (e.pointerId !== pointerId) return;
            // The row takes the place of the one under the pointer
            const rows = Array.from(body.rows);
            const hit = rows.findIndex(
                (row) => e.clientY < row.getBoundingClientRect().bottom,
            );
            to = hit < 0 ? rows.length - 1 : hit;
            onDrag({ from: index, to });
        };
        const finish = (isDropped: boolean) => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', cancel);
            window.removeEventListener('keydown', escape);
            onDrag(null);
            if (isDropped && to !== index) onMove(index, to);
        };
        const up = (e: globalThis.PointerEvent) =>
            e.pointerId === pointerId && finish(true);
        const cancel = (e: globalThis.PointerEvent) =>
            e.pointerId === pointerId && finish(false);
        const escape = (e: globalThis.KeyboardEvent) =>
            e.key === 'Escape' && finish(false);
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', cancel);
        window.addEventListener('keydown', escape);
    };

    const onKeyDown = (event: KeyboardEvent) => {
        const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const to = index + step;
        if (to >= 0 && to < count) onMove(index, to);
    };

    return (
        <button
            type="button"
            className="text-textSecondary hover:text-textPrimary block cursor-grab touch-none p-1 select-none active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-30"
            aria-label={t('handle', { name })}
            title={t('handle', { name })}
            data-cy={`drag-${id}`}
            disabled={disabled}
            onPointerDown={start}
            onKeyDown={onKeyDown}
        >
            <GripVertical className="h-5 w-5" aria-hidden />
        </button>
    );
}
