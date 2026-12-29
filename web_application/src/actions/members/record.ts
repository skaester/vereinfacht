'use server';

import type { FormActionState } from '@/types/form-actions';
import { getPermissions } from '@/tools/access';
import { forgetMemberships, readDebitStates } from '@/tools/cleanup';
import {
    applyBulk,
    applyMandate,
    changeMandates,
    checkMandate,
    readMandates,
    type BulkMandates,
    type BulkMembership,
} from '@/tools/mandates';
import { auth } from '@/utils/auth';
import { today } from '@/utils/dates';
import { may } from '@/utils/may';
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

type StatisticsRow = Record<'active' | 'passive' | 'total', number>;

export type MemberStatistics = {
    year: number;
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

type Occasion = { id: string; name: string; number: number; date: string };
export type Birthday = Occasion & { round: boolean };
export type Jubilee = Occasion & { since: string };
export type Occasions = {
    month: string;
    birthdays: Birthday[];
    /** Of this year. Null without the right to see it. */
    jubilees: { year: number; members: Jubilee[] } | null;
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

export async function getOccasions(): Promise<Occasions | null> {
    const { status, data } = await request('/occasions');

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
    'weaponAuthorityEmail',
    'supervisorIssuedAt',
    'supervisorValidUntil',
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

    // Kept by the web application, so it is checked and stored here
    const isNew = !id;
    const mayMandate =
        Boolean(body.membershipType) &&
        may(
            await getPermissions(),
            isNew ? 'create memberships' : 'update memberships',
        );
    const mandate = {
        ref: String(form.get('mandateReference') ?? '').trim(),
        signed: String(form.get('mandateSignedAt') ?? '').trim(),
        isNew: form.get('newMandate') === 'true',
    };
    const showsMandate = mayMandate && form.has('showsMandate');
    if (showsMandate) {
        const problems = checkMandate(
            await readMandates(),
            String(form.get('membershipId') ?? '') || null,
            mandate,
            today(),
        );
        if (Object.keys(problems).length) {
            return { success: false, errors: problems };
        }
    }

    const { status, data } = await request(id ? `/${Number(id)}` : '', body);

    if (status === 200) {
        let isStored = true;
        if (data.membershipId && (showsMandate || (isNew && mayMandate))) {
            isStored = await changeMandates((stored) =>
                applyMandate(
                    stored,
                    data.membershipId,
                    data.number ?? data.id,
                    mandate,
                    isNew,
                ),
            ).catch((error) => {
                console.error('mandate', error);
                return false;
            });
        }
        revalidatePath('/', 'layout');
        // Saving a new member again would add it twice
        if (!isStored && !isNew) {
            return {
                success: false,
                errors: {
                    form: [
                        'Das Mitglied ist gespeichert, die Mandatsdaten aber nicht. Bitte noch einmal speichern.',
                    ],
                },
            };
        }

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
    mandates?: BulkMandates;
};

export type BulkResult = {
    count?: number;
    saved?: number;
    failed?: { id: string; name: string; message: string }[];
    /** "others": a different date was there already. */
    mandates?: {
        references: number;
        signed: number;
        others: number;
        example: string;
    };
    error?: string;
};

/** Without "confirm" it only checks the values and counts the entries. */
export async function changeRecords(
    order: BulkOrder,
    confirm: boolean,
): Promise<BulkResult> {
    const { mandates, ...rest } = order;
    if (mandates?.signed && mandates.signed > today()) {
        return { error: 'Das Unterschriftsdatum liegt in der Zukunft.' };
    }
    // The API checks the rights and tells whose memberships they are
    const { status, data } = await request('/bulk', {
        ...rest,
        confirm,
        ...(mandates ? { mandates: true } : {}),
    });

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
    const { memberships, ...answer } = data as BulkResult & {
        memberships?: BulkMembership[];
    };
    if (mandates && memberships) {
        const wanted = { ...mandates, replace: confirm && mandates.replace };
        if (confirm) {
            const isStored = await changeMandates((stored) => {
                answer.mandates = applyBulk(stored, memberships, wanted);
            }).catch(() => false);
            if (!isStored) {
                return {
                    error: 'Die Mandatsdaten wurden nicht gespeichert. Bitte noch einmal versuchen.',
                };
            }
        } else {
            answer.mandates = applyBulk(
                structuredClone((await readMandates()) ?? {}),
                memberships,
                wanted,
            );
        }
    }
    if (confirm) revalidatePath('/', 'layout');

    return answer;
}

export type DeletionCheck = {
    members: {
        id: string;
        name: string;
        warnings: ('active' | 'claim' | 'debit' | 'weapon')[];
    }[];
};

const problem = (status: number, data: any) =>
    (status === 422 &&
        (Object.values(data?.errors ?? {}) as string[][]).flat().join(' ')) ||
    failure(status);

/** Whom it would delete, and what speaks against it. */
export async function checkDeletion(
    target: Pick<BulkOrder, 'ids' | 'filter'>,
): Promise<DeletionCheck | { error: string }> {
    const { status, data } = await request('/bulk-delete', target);
    if (status !== 200) return { error: problem(status, data) };

    const stateOf = await readDebitStates();
    const members = data.members as {
        id: string;
        membershipId: string | null;
        name: string;
        isActive: boolean;
        mustReport: boolean;
    }[];

    return {
        members: members.map(
            ({ id, name, membershipId, isActive, mustReport }) => {
                const { hasClaim, until } = stateOf(membershipId);

                return {
                    id,
                    name,
                    warnings: [
                        ...(isActive ? ['active' as const] : []),
                        ...(hasClaim ? ['claim' as const] : []),
                        ...(until ? ['debit' as const] : []),
                        ...(mustReport ? ['weapon' as const] : []),
                    ],
                };
            },
        ),
    };
}

/** Deletes exactly these members, with their mandates and debits. */
export async function deleteMembers(ids: string[]) {
    const gone: string[] = [];
    const failed: string[] = [];
    let count = 0;
    let error = '';
    for (let start = 0; start < ids.length && !error; start += 100) {
        const { status, data } = await request('/bulk-delete', {
            ids: ids.slice(start, start + 100).map(Number),
            confirm: true,
        });
        if (status !== 200) {
            error = problem(status, data);
            break;
        }
        const deleted = data.deleted as { membershipId: string | null }[];
        count += deleted.length;
        gone.push(...deleted.flatMap(({ membershipId }) => membershipId ?? []));
        failed.push(...data.failed);
    }
    if (failed.length) error = `Nicht gelöscht: ${failed.join(', ')}.`;
    if (gone.length && !(await forgetMemberships(gone).catch(() => false))) {
        error =
            `${error} Die Mandatsdaten konnten nicht entfernt werden. Lösche sie in der Sammellastschrift unter „Alte Mandatsdaten löschen“.`.trim();
    }
    revalidatePath('/', 'layout');

    return { count, error };
}

/** Saves the order of the membership types on the current page. */
export async function saveTypeOrder(ids: string[]) {
    const { status } = await request('/type-order', { ids: ids.map(Number) });
    if (status !== 200) return { error: failure(status) };
    revalidatePath('/', 'layout');

    return {};
}
