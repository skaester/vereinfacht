'use server';

import { auth } from '@/utils/auth';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

const API = `${process.env.API_DOMAIN || ''}${process.env.API_PATH || ''}`;

type Failure = { error: string };
type Name = {
    id: string;
    name: string;
    number: number | null;
    hunter: boolean;
};
type ClubAddress = { name: string; address: string | null; city: string };

export type Training = {
    id: string;
    memberId: string;
    name: string;
    date: string;
    discipline: string;
    weapon: 'long' | 'short';
    kind: 'training' | 'competition';
    shots: number | null;
    /** Only for tournaments, for example "Pokal: 69 von 75, Platz 2 von 18" */
    result: string | null;
    enteredBy: string | null;
};
/** "missing" are entries without a number of shots. */
export type TrainingSum = {
    days: number;
    months: number;
    shots: number;
    missing: number;
};
export type DisciplineSum = TrainingSum & { name: string };
export type TrainingYear = {
    years: number[];
    club: ClubAddress;
    total: TrainingSum;
    shooters: {
        id: string;
        name: string;
        number: number | null;
        total: TrainingSum;
        disciplines: DisciplineSum[];
        entries: Training[];
    }[];
};
export type TrainingDay = {
    members: Name[];
    disciplines: string[];
    entries: Training[];
    days: Record<string, number>;
};
export type TrainingRecord = Name & {
    birthday: string | null;
    from: string;
    to: string;
    entries: Training[];
    summary: Partial<Record<'all' | Training['weapon'], TrainingSum>>;
    disciplines: DisciplineSum[];
    years: number[];
    club: ClubAddress;
};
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
export type WorkRules = {
    required: number;
    fee: number;
    fromAge: number;
    toAge: number;
    types: string[];
};
export type WorkMember = {
    id: string;
    name: string;
    number: number | null;
    isActive: boolean;
    isExempt: boolean;
    isDue: boolean;
    done: number;
    missing: number;
    amount: number;
    charge: {
        state: 'open' | 'billed' | 'collected' | 'paid' | 'waived';
        amount: number;
    } | null;
    entries: {
        id: string;
        date: string;
        task: string;
        hours: number;
        enteredBy: string | null;
    }[];
};
export type WorkYear = {
    year: number;
    years: number[];
    rules: WorkRules;
    types: { id: string; title: string }[];
    tasks: string[];
    members: WorkMember[];
    isOver: boolean;
    isOutdated: boolean;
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

export async function getTrainingDay(date?: string) {
    return request<TrainingDay>(`trainings?${query({ date })}`);
}

export async function addTrainings(
    values: Pick<
        Training,
        'date' | 'discipline' | 'weapon' | 'kind' | 'shots'
    > & {
        members: string[];
        memberShots: Record<string, number>;
    },
) {
    return request<{ added: number }>('trainings', 'POST', values);
}

export async function matchTournament(
    rows: { first: string; last: string; birthYear: number | null }[],
) {
    return request<{
        matches: ({ memberId: string; sure: boolean } | null)[];
        members: Name[];
    }>('trainings/tournament/match', 'POST', { rows });
}

export async function saveTournament(values: {
    date: string;
    event: string;
    discipline: string;
    starters: number;
    rows: {
        member: string;
        score: number;
        scoreMax: number;
        series: string;
        place: number;
        shots: number | null;
    }[];
}) {
    return request<{ saved: number; conflicts: string[] }>(
        'trainings/tournament',
        'POST',
        values,
    );
}

export async function setTrainingShots(id: string, shots: number | null) {
    return request<Training>(`trainings/${Number(id)}`, 'PATCH', { shots });
}

export async function getTrainingYear(year: number) {
    return request<TrainingYear>(`trainings/years/${Number(year)}`);
}

export async function deleteTraining(id: string) {
    return request<{ ok: true }>(`trainings/${Number(id)}`, 'DELETE');
}

export async function getTrainingRecord(
    id: string,
    from?: string,
    to?: string,
) {
    return request<TrainingRecord>(
        `trainings/members/${Number(id)}?${query({ from, to })}`,
    );
}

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

export async function getChangeLog(values: {
    search?: string;
    member?: string;
    page?: string;
}) {
    return request<ChangeLog>(`change-log?${query(values)}`);
}

export async function clearChangeLog() {
    return request<{ ok: true }>('change-log', 'DELETE');
}

export async function getWorkYear(year?: string) {
    return request<WorkYear>(`work-hours?${query({ year })}`);
}

export async function addWorkHours(values: {
    date: string;
    task: string;
    hours: number;
    members: string[];
}) {
    return request<{ added: number }>('work-hours', 'POST', values);
}

export async function deleteWorkHours(id: string) {
    return request<{ ok: true }>(`work-hours/${Number(id)}`, 'DELETE');
}

export async function saveWorkRules(rules: WorkRules) {
    return request<{ ok: true }>('work-hours/rules', 'POST', rules);
}

export async function releaseWorkCharges(year: number) {
    return request<{ released: number }>('work-hours/release', 'POST', {
        year,
    });
}

export async function withdrawWorkCharges(year: number) {
    return request<{ withdrawn: number }>('work-hours/release', 'DELETE', {
        year,
    });
}

export async function exemptFromWork(member: string, exempt: boolean) {
    return request<{ ok: true }>(
        `work-hours/members/${Number(member)}`,
        'POST',
        { exempt },
    );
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
