'use server';

import type { FormActionState } from '@/types/form-actions';
import { auth } from '@/utils/auth';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { memberExtraFields } from './extra-fields';

const API = `${process.env.API_DOMAIN || ''}${process.env.API_PATH || ''}`;

export type RecordOptions = {
    /** Whether any member of the club has a division. */
    usesDivisions?: boolean;
    types: {
        id: string;
        title: string;
        fee: number;
        feeMonths: number;
        admissionFee: number;
        divisions: { id: string; title: string }[];
    }[];
    periods: { id: string; title: string }[];
    ageClasses?: {
        year: number;
        disabled: string[];
        classes: { key: string; from: number; men: string; women: string }[];
    };
};

export type AgeClassSettings = {
    year: number;
    classes: {
        key: string;
        men: string;
        women: string;
        from: number;
        to: number | null;
        isOn: boolean;
        members: number;
        starters: number;
    }[];
};

type StatisticsRow = { types: Record<string, number>; total: number };

export type MemberStatistics = {
    year: number;
    types: { id: string; title: string }[];
    rows: Record<
        'men' | 'women' | 'juniors' | 'other' | 'total' | 'license',
        StatisticsRow
    >;
    /** Youngest class first. An empty name: without a class. */
    ages: ({ name: string; total: number } & Partial<
        Record<
            | 'active'
            | 'passive'
            | 'active.male'
            | 'active.female'
            | 'passive.male'
            | 'passive.female',
            number
        >
    >)[];
    /** Hunting licences that end soon or have ended. */
    licenses: { id: string; name: string; date: string }[];
    moved: { id: string; name: string; type: string; date: string }[];
};

export type NumberResult = {
    number?: number;
    same?: boolean;
    former?: boolean;
    other?: { id: number; name: string } | null;
    error?: string;
};

async function request(path: string, body?: unknown) {
    const session = await auth();
    if (!session?.accessToken) redirect('/admin/auth/login');

    const response = await fetch(`${API}/member-records${path}`, {
        method: body ? 'POST' : 'GET',
        headers: {
            Authorization: `Bearer ${session.accessToken}`,
            Accept: 'application/json',
            'Accept-Language': 'de',
            ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',
    }).catch(() => null);

    return {
        status: response?.status ?? 502,
        data: await response?.json().catch(() => null),
    };
}

const failure = (status: number) =>
    status === 403
        ? 'Dir fehlt die Berechtigung dafür.'
        : status === 404
          ? 'Diesen Eintrag gibt es nicht mehr.'
          : status === 429
            ? 'Zu viele Anfragen. Bitte eine Minute warten.'
            : 'Das hat nicht geklappt. Bitte noch einmal versuchen.';

export async function getRecordOptions(): Promise<RecordOptions> {
    const { status, data } = await request('/options');

    return status === 200 ? data : { types: [], periods: [] };
}

export async function getMemberStatistics(): Promise<MemberStatistics | null> {
    const { status, data } = await request('/statistics');

    return status === 200 ? data : null;
}

export async function getAgeClasses(): Promise<
    AgeClassSettings | { error: string }
> {
    const { status, data } = await request('/age-classes');

    return status === 200 ? data : { error: failure(status) };
}

export async function saveAgeClasses(
    disabled: string[],
): Promise<AgeClassSettings | { error: string }> {
    const { status, data } = await request('/age-classes', { disabled });
    if (status !== 200) {
        return { error: (status === 422 && data?.message) || failure(status) };
    }
    revalidatePath('/', 'layout');

    return data;
}

const memberTexts = [
    'title',
    'firstName',
    'lastName',
    'gender',
    'email',
    'birthday',
    'chosenAgeClass',
    'weaponCard',
    'phoneNumber',
    'address',
    'zipCode',
    'city',
    'country',
    ...memberExtraFields.more
        .filter((field) => !('type' in field && field.type === 'boolean'))
        .map(({ name }) => name),
    ...memberExtraFields.association.map(({ name }) => name),
];
const membershipTexts = [
    'membershipType',
    'paymentPeriod',
    'membershipStatus',
    'startedAt',
    'endedAt',
    'bankAccountHolder',
    'bankIban',
    'voluntaryContribution',
    'notes',
    'admissionFeeNote',
    'feeWaivedYear',
];

/** Saves the member together with the membership, see MemberRecordController. */
export async function saveRecord(
    id: string | null,
    _previousState: FormActionState,
    form: FormData,
): Promise<FormActionState> {
    const body: Record<string, unknown> = {
        ...Object.fromEntries(
            ['hasHuntingLicense', 'hasYellowWeaponLicense']
                .filter((name) => form.has(name))
                .map((name) => [name, form.get(name) === 'true']),
        ),
        isRangeSupervisor: form.get('isRangeSupervisor') === 'true',
        hasConsentedMediaPublication:
            form.get('hasConsentedMediaPublication') === 'true',
        media:
            String(form.get('relationships[media][media]') ?? '')
                .match(/\d+/g)
                ?.map(Number) ?? [],
    };
    // Only what the form shows: other values stay as they are
    [...memberTexts, ...membershipTexts].forEach((name) => {
        if (form.has(name)) {
            body[name] = String(form.get(name)).trim() || null;
        }
    });
    if (form.has('showsDivisions')) {
        body.divisions = form.getAll('divisions').map(Number);
    }
    if (form.has('showsAdmissionFee')) {
        body.waiveAdmissionFee = form.get('waiveAdmissionFee') === 'true';
    }

    const { status, data } = await request(id ? `/${Number(id)}` : '', body);

    if (status === 200) {
        revalidatePath('/', 'layout');

        return { success: true };
    }

    const errors: Record<string, string[]> = {};
    Object.entries(
        (status === 422 && data?.errors) || { form: [failure(status)] },
    ).forEach(([name, messages]) => {
        (errors[name.split('.')[0]] ??= []).push(...(messages as string[]));
    });

    return { success: false, errors };
}

export async function changeMemberNumber(
    id: string,
    number: number,
    confirm = false,
    from?: number,
): Promise<NumberResult> {
    const { status, data } = await request(`/${Number(id)}/number`, {
        number,
        confirm,
        from,
    });

    if (status !== 200) {
        return {
            error:
                (status === 422 &&
                    (
                        Object.values(data?.errors ?? {}) as string[][]
                    )[0]?.[0]) ||
                failure(status),
        };
    }
    if (confirm) revalidatePath('/', 'layout');

    return data;
}

export type BulkOrder = {
    area: 'members' | 'memberships';
    /** Either single entries or all those the filter of the list finds. */
    ids?: string[];
    filter?: {
        query?: string;
        status?: string[];
        paymentPeriod?: string[];
        notes?: boolean;
        startsUp?: boolean;
        supervisor?: boolean;
    };
    changes: Record<string, string | boolean | null>;
};

export type BulkResult = {
    count?: number;
    saved?: number;
    failed?: { id: string; name: string; message: string }[];
    error?: string;
};

/** Without "confirm" it only checks the values and counts the entries. */
export async function changeRecords(
    order: BulkOrder,
    confirm: boolean,
): Promise<BulkResult> {
    const { status, data } = await request('/bulk', { ...order, confirm });

    if (status !== 200) {
        return {
            error:
                (status === 422 &&
                    (Object.values(data?.errors ?? {}) as string[][])
                        .flat()
                        .join(' ')) ||
                failure(status),
        };
    }
    if (confirm) revalidatePath('/', 'layout');

    return data;
}

/** Saves the order of the membership types on the current page. */
export async function saveTypeOrder(ids: string[]) {
    const { status } = await request('/type-order', { ids: ids.map(Number) });
    if (status !== 200) return { error: failure(status) };
    revalidatePath('/', 'layout');

    return {};
}
