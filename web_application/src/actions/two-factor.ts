'use server';

import { auth } from '@/utils/auth';
import { redirect } from 'next/navigation';

export type TwoFactorState = {
    enabled: boolean;
    codesLeft: number;
    recoveryCodes?: string[];
};
type Failure = { error: string };

async function request<T>(
    path = '',
    method = 'GET',
    body?: Record<string, string>,
): Promise<T | Failure> {
    const session = await auth();
    if (!session?.accessToken) redirect('/admin/auth/login');

    const response = await fetch(
        `${process.env.API_DOMAIN || ''}${process.env.API_PATH || ''}/two-factor${path}`,
        {
            method,
            headers: {
                Authorization: `Bearer ${session.accessToken}`,
                Accept: 'application/json',
                'Accept-Language': 'de',
                ...(body ? { 'Content-Type': 'application/json' } : {}),
            },
            body: body ? JSON.stringify(body) : undefined,
            cache: 'no-store',
        },
    ).catch(() => null);
    const data = await response?.json().catch(() => null);

    if (response?.ok && data) return data;

    return {
        error:
            response?.status === 422
                ? ((Object.values(data?.errors ?? {}) as string[][])[0]?.[0] ??
                  'Die Angaben sind nicht gültig.')
                : response?.status === 429
                  ? 'Zu viele Versuche. Bitte eine Minute warten.'
                  : response?.status === 409
                    ? 'Der Stand hat sich geändert. Bitte die Seite neu laden.'
                    : 'Das hat nicht geklappt. Bitte noch einmal versuchen.',
    };
}

export async function getTwoFactor() {
    return request<TwoFactorState>();
}

export async function startTwoFactor(password: string) {
    return request<{ secret: string; qr: string }>('', 'POST', { password });
}

export async function confirmTwoFactor(code: string) {
    return request<TwoFactorState>('/confirm', 'POST', { code });
}

export async function renewRecoveryCodes(password: string, code: string) {
    return request<TwoFactorState>('/codes', 'POST', { password, code });
}

export async function stopTwoFactor(password: string, code: string) {
    return request<TwoFactorState>('', 'DELETE', { password, code });
}
