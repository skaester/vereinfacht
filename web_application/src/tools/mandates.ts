import 'server-only';

import {
    callApi,
    getAccess,
    mandateChanges,
    readData,
    writeData,
    type Access,
} from './server';

/** As the direct debit stores them, by the ID of the membership. */
export type Mandate = {
    ref?: string;
    signed?: string;
    last?: string;
    lastIban?: string;
};
type Mandates = Record<string, Mandate>;
type ToolsData = { club?: { mandatePrefix?: string }; mandates?: Mandates };

/** What the direct debit starts with, before anybody has opened it. */
const EMPTY = {
    version: 1,
    club: { name: '', iban: '', id: '' },
    purpose: 'Mitgliedsbeitrag {jahr} {name}',
    mandates: {},
    runs: [],
    templates: [],
    claims: [],
    txDone: [],
    donations: [],
};

const prefixOf = (data: ToolsData) =>
    (data.club?.mandatePrefix ?? '')
        .normalize('NFD')
        .replace(/[^A-Za-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 20) || 'MITGLIED';

const isUsed = (mandates: Mandates, ref: string, except?: string) =>
    Object.entries(mandates).some(
        ([id, mandate]) =>
            id !== except && mandate?.ref?.toUpperCase() === ref.toUpperCase(),
    );

/** "MITGLIED-533", or "MITGLIED-533-2" once the first one is taken. */
export function nextReference(data: ToolsData, number: number | string) {
    const first = `${prefixOf(data)}-${number}`;
    let ref = first;
    for (let n = 2; isUsed(data.mandates ?? {}, ref); n++)
        ref = `${first}-${n}`;

    return ref;
}

export async function readMandates(): Promise<ToolsData | null> {
    const access = await getAccess();
    if (!access) return null;

    return ((await readData(access.clubId)).data ?? EMPTY) as ToolsData;
}

/** Changes the stored mandates, again if somebody else saved in between. */
export async function changeMandates(change: (data: ToolsData) => void) {
    const access = await getAccess();
    if (!access) return false;

    for (let attempt = 0; attempt < 5; attempt++) {
        const { rev, data: stored } = await readData(access.clubId);
        const before = structuredClone(stored ?? EMPTY) as ToolsData;
        const after = structuredClone(before);
        after.mandates ??= {};
        change(after);
        const changes = mandateChanges(before, after);
        if (!changes.length) return true;
        if ((await writeData(access.clubId, rev, after)) !== null) {
            await log(access, changes);
            return true;
        }
    }

    return false;
}

async function log(access: Access, changes: ReturnType<typeof mandateChanges>) {
    for (let start = 0; start < changes.length; start += 5000) {
        const answer = await callApi(
            access,
            'mandate-changes',
            JSON.stringify({ changes: changes.slice(start, start + 5000) }),
        );
        if (!answer.ok) console.error('change log', answer.status);
    }
}

export type MandateInput = {
    ref: string;
    signed: string;
    /** The member signed a new one, so it needs a reference of its own. */
    isNew: boolean;
};

/** Problems of the values by the name of the field. */
export function checkMandate(
    data: ToolsData | null,
    id: string | null,
    { ref, signed, isNew }: MandateInput,
    today: string,
) {
    const errors: Record<string, string[]> = {};
    if (ref && !isNew) {
        if (!/^[A-Za-z0-9+?/:().,' -]{1,35}$/.test(ref)) {
            errors.mandateReference = [
                'Höchstens 35 Zeichen, erlaubt sind Buchstaben ohne Umlaute, Ziffern und Bindestriche.',
            ];
        } else if (isUsed(data?.mandates ?? {}, ref, id ?? undefined)) {
            errors.mandateReference = [
                'Diese Mandatsreferenz gehört schon zu einem anderen Mitglied.',
            ];
        }
    }
    if (signed && !/^\d{4}-\d\d-\d\d$/.test(signed)) {
        errors.mandateSignedAt = ['Bitte ein gültiges Datum eintragen.'];
    } else if (signed > today) {
        errors.mandateSignedAt = ['Das Datum liegt in der Zukunft.'];
    } else if (isNew && !signed) {
        errors.mandateSignedAt = [
            'Bitte eintragen, wann das neue Mandat unterschrieben wurde.',
        ];
    }

    return errors;
}

export function applyMandate(
    data: ToolsData,
    id: string,
    number: number | string,
    { ref, signed, isNew }: MandateInput,
    isNewMember: boolean,
) {
    const mandates = (data.mandates ??= {});
    const old = mandates[id];
    if (!old && !ref && !signed && !isNewMember) return;

    const mandate = {
        last: '',
        lastIban: '',
        ...old,
        ref: isNew ? '' : ref,
        signed,
    };
    // A new mandate starts with the current account
    if (isNew) mandate.lastIban = '';
    if (!mandate.ref && (isNew || signed || isNewMember)) {
        mandate.ref = nextReference(data, number);
    }
    mandates[id] = mandate;
}

export type BulkMandates = {
    /** Gives a reference to everybody who has none. */
    references?: boolean;
    signed?: string;
    /** Also where another date is stored already. */
    replace?: boolean;
};
export type BulkMembership = {
    id: string;
    number: number;
    online: { ref: string; signed: string } | null;
};

/** Changes all of them and tells how many it concerns. */
export function applyBulk(
    data: ToolsData,
    list: BulkMembership[],
    { references, signed, replace }: BulkMandates,
) {
    const mandates = (data.mandates ??= {});
    const result = { references: 0, signed: 0, others: 0, example: '' };
    for (const { id, number, online } of list) {
        const mandate: Mandate = {
            ref: '',
            signed: '',
            last: '',
            lastIban: '',
            ...(mandates[id] ?? online),
        };
        if (references && !mandate.ref) {
            mandate.ref = nextReference(data, number);
            result.references++;
            result.example ||= mandate.ref;
        }
        if (signed && mandate.signed !== signed) {
            if (mandate.signed) result.others++;
            if (!mandate.signed || replace) {
                mandate.signed = signed;
                result.signed++;
            }
        }
        mandates[id] = mandate;
    }

    return result;
}
