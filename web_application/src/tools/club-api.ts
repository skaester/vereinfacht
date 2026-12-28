import 'server-only';

import { auth } from '@/utils/auth';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

const API = `${process.env.API_DOMAIN || ''}${process.env.API_PATH || ''}`;

export type Failure = { error: string };

/** Asks the part of the API that belongs to the areas of this fork. */
export async function requestClubApi<T>(
    path: string,
    method = 'GET',
    body?: unknown,
): Promise<T | Failure> {
    const session = await auth();
    if (!session?.accessToken) redirect('/admin/auth/login');

    const response = await fetch(`${API}/${path}`, {
        method,
        headers: {
            Authorization: `Bearer ${session.accessToken}`,
            Accept: 'application/json',
            'Accept-Language': 'de',
            ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',
    }).catch(() => null);
    const data = await response?.json().catch(() => null);

    if (response?.ok && data) {
        if (method !== 'GET') revalidatePath('/', 'layout');

        return data;
    }

    return {
        error:
            response?.status === 403
                ? 'Dir fehlt die Berechtigung dafür.'
                : response?.status === 404
                  ? 'Diesen Eintrag gibt es nicht mehr.'
                  : response?.status === 422
                    ? ((
                          Object.values(data?.errors ?? {}) as string[][]
                      )[0]?.[0] ?? 'Die Angaben sind nicht gültig.')
                    : response?.status === 429
                      ? 'Zu viele Anfragen. Bitte eine Minute warten.'
                      : 'Das hat nicht geklappt. Bitte noch einmal versuchen.',
    };
}
