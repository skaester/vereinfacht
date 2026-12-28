'use server';

import { requestClubApi as request } from '@/tools/club-api';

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
