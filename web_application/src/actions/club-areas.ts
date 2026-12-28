'use server';

import { auth } from '@/utils/auth';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

const API = `${process.env.API_DOMAIN || ''}${process.env.API_PATH || ''}`;

type Failure = { error: string };
type ClubAddress = { name: string; address: string | null; city: string };

export type WeaponLicense = {
    id: string;
    memberId: string | null;
    name: string;
    number: number | null;
    birthday: string | null;
    address: string | null;
    city: string;
    hunter: boolean;
    /** The card for sport shooters. */
    isYellow: boolean;
    /** A weapon possession card of any kind. */
    hasCard: boolean;
    /** Somebody decided that no report is needed. */
    isDismissed: boolean;
    /** Cleared from the list, the member keeps the date. */
    isHidden: boolean;
    /** The authority is the one of another member from the same town. */
    isSuggested?: boolean;
    authority: string | null;
    authorityEmail: string | null;
    /** Text of the email to the authority, only after a departure. */
    report?: string | null;
    leftOn: string | null;
    deceased: boolean;
    hasLeft: boolean;
    informedOn: string | null;
};
export type WeaponLetter = WeaponLicense & {
    subject: string;
    reason: string;
    club: ClubAddress & { email: string | null; place: string | null };
};
export type MemberDocument = {
    id: string;
    name: string;
    kind: 'application' | 'mandate' | 'termination' | 'other';
    date: string;
};
export type ChangeLog = {
    /** Only super admins may empty the log. */
    mayClear: boolean;
    entries: {
        id: string;
        memberId: string | null;
        subject: string;
        field: string;
        old: string | null;
        new: string | null;
        by: string;
        at: string;
    }[];
    page: number;
    pages: number;
    total: number;
};

async function request<T>(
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

const query = (values: Record<string, string | undefined>) =>
    new URLSearchParams(
        Object.entries(values).filter((entry): entry is [string, string] =>
            Boolean(entry[1]),
        ),
    ).toString();

export async function listWeaponLicenses() {
    return request<{
        departures: WeaponLicense[];
        /** Members with a weapon card and whether it is the yellow one. */
        cards: Record<string, boolean>;
        mailReady: boolean;
    }>('weapon-licenses');
}

export async function getWeaponLetter(id: string) {
    return request<WeaponLetter>(`weapon-licenses/${Number(id)}`);
}

export async function saveWeaponLicense(
    id: string,
    values: Pick<
        WeaponLicense,
        'authority' | 'authorityEmail' | 'informedOn' | 'isDismissed'
    >,
) {
    return request<WeaponLicense>(
        `weapon-licenses/${Number(id)}`,
        'POST',
        values,
    );
}

export async function mailWeaponLicense(
    id: string,
    values: { email: string; text: string },
) {
    return request<WeaponLicense>(
        `weapon-licenses/${Number(id)}/mail`,
        'POST',
        values,
    );
}

export async function clearWeaponReports(ids: string[]) {
    return request<{ count: number }>('weapon-licenses/clear', 'POST', {
        ids: ids.map(Number),
    });
}

export async function getChangeLog(values: {
    search?: string;
    member?: string;
    page?: string;
    sort?: string;
    /** All fields in the order of their German names. */
    fields?: string;
}) {
    return request<ChangeLog>(`change-log?${query(values)}`);
}

export async function clearChangeLog() {
    return request<{ ok: true }>('change-log', 'DELETE');
}

export async function listMemberDocuments(member: string) {
    return request<{ documents: MemberDocument[] }>(
        `member-documents/${Number(member)}`,
    );
}

export async function deleteMemberDocument(member: string, id: string) {
    return request<{ documents: MemberDocument[] }>(
        `member-documents/${Number(member)}/${Number(id)}`,
        'DELETE',
    );
}
