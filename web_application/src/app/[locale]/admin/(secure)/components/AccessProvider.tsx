'use client';

import type { Permissions } from '@/tools/access';
import { createContext, PropsWithChildren, useContext } from 'react';

const AccessContext = createContext<Permissions | null>(null);

export function AccessProvider({
    access,
    children,
}: PropsWithChildren<{ access: Permissions | null }>) {
    return (
        <AccessContext.Provider value={access}>
            {children}
        </AccessContext.Provider>
    );
}

export const useAccess = () => useContext(AccessContext);
