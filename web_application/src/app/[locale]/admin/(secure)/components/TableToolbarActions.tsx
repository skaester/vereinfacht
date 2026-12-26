'use client';

import React from 'react';
import { mayOpen } from '@/utils/may';
import { useAccess } from './AccessProvider';
import CreateButton from './CreateButton';

interface TableActionsProps {
    createHref: string;
    children?: React.ReactNode;
}

export default function TableToolbarActions({
    createHref,
    children,
}: TableActionsProps) {
    const access = useAccess();

    return (
        <div className="col-span-2 flex flex-wrap items-center justify-start gap-1 py-2 md:col-span-1 md:justify-end">
            {children}
            {mayOpen(access, createHref) && <CreateButton href={createHref} />}
        </div>
    );
}
