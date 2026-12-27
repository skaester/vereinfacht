'use server';

import { auth } from '@/utils/auth';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

const API = `${process.env.API_DOMAIN || ''}${process.env.API_PATH || ''}`;

export type Supervisor = {
    id: string;
    name: string;
    number: number | null;
    isSupervisor: boolean;
    issuedAt: string | null;
    validUntil: string | null;
    files: { id: string; name: string; size: number }[];
};

type Failure = { error: string };

async function request<T>(
    path: string,
    method = 'GET',
    body?: unknown,
): Promise<T | Failure> {
    const session = await auth();
    if (!session?.accessToken) redirect('/admin/auth/login');

    const response = await fetch(`${API}/supervisors${path}`, {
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

    if (response?.ok && data) return data;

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
                    : 'Das hat nicht geklappt. Bitte noch einmal versuchen.',
    };
}

export async function listSupervisors() {
    return request<{ members: Supervisor[] }>('');
}

export async function getSupervisor(id: string) {
    return request<Supervisor>(`/${Number(id)}`);
}

export async function saveSupervisor(
    id: string,
    values: Pick<Supervisor, 'isSupervisor' | 'issuedAt' | 'validUntil'>,
) {
    const result = await request<Supervisor>(`/${Number(id)}`, 'POST', values);
    if (!('error' in result)) revalidatePath('/', 'layout');

    return result;
}

export async function deleteSupervisorProof(id: string, file: string) {
    const result = await request<Supervisor>(
        `/${Number(id)}/proofs/${Number(file)}`,
        'DELETE',
    );
    if (!('error' in result)) revalidatePath('/', 'layout');

    return result;
}
