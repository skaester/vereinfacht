import { auth } from '@/utils/auth';
import { cache } from 'react';

const API = `${process.env.API_DOMAIN || ''}${process.env.API_PATH || ''}`;

export type Permissions = { superAdmin: boolean; permissions: string[] };

type Result = { status: number; access: Permissions | null };

// The API accepts 60 requests per minute and user, so an answer is kept briefly.
// Route handlers are bundled separately, so shared state lives on globalThis
const KEEP_FOR = 15_000;
const known = ((globalThis as any).__toolsAccess ??= new Map()) as Map<
    string,
    { until: number; result: Result }
>;

export async function fetchPermissions(token: string): Promise<Result> {
    const now = Date.now();
    known.forEach(({ until }, key) => until < now && known.delete(key));
    const kept = known.get(token);
    if (kept) return kept.result;

    const response = await fetch(`${API}/tools/access`, {
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
        },
        cache: 'no-store',
    }).catch(() => null);

    const result = {
        status: response?.status ?? 502,
        access: response?.ok ? ((await response.json()) as Permissions) : null,
    };
    if (result.access) known.set(token, { until: now + KEEP_FOR, result });

    return result;
}

/**
 * Permissions of the current user, only to adapt the interface: the API checks
 * every request itself. Null when they are unknown, then nothing is hidden.
 */
export const getPermissions = cache(async () => {
    const session = await auth();

    return session?.accessToken
        ? (await fetchPermissions(session.accessToken)).access
        : null;
});
