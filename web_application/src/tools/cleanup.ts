import 'server-only';

import { getAccess, readData, writeData } from './server';

/** After a debit the mandate has to be proven for this long. */
const PROOF_MONTHS = 14;

type Run = {
    before?: Record<string, unknown>;
    items?: Record<string, unknown>;
    admission?: Record<string, unknown>;
    extra?: Record<string, unknown>;
    activate?: string[];
    bank?: { status?: string };
};
type Data = {
    mandates?: Record<string, { last?: string } | undefined>;
    claims?: { mid: string; status: string }[];
    runs?: Run[];
    later?: Record<string, string[]>;
};

export type DebitState = {
    hasClaim: boolean;
    last: string;
    /** The day until which the mandate has to be kept, or empty. */
    until: string;
};

export const today = () =>
    new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });

function addMonths(iso: string, months: number) {
    const [year, month, day] = iso.split('-').map(Number);
    const last = new Date(Date.UTC(year, month + months, 0)).getUTCDate();

    return new Date(Date.UTC(year, month - 1 + months, Math.min(day, last)))
        .toISOString()
        .slice(0, 10);
}

/** What the direct debit and the open fees know, by the ID of the membership. */
export async function readDebitStates() {
    const access = await getAccess();
    const data = ((access && (await readData(access.clubId)).data) ??
        {}) as Data;
    const open = new Set(
        data.claims
            ?.filter(({ status }) => status === 'open')
            .map(({ mid }) => String(mid)),
    );

    return (membership: string | null): DebitState => {
        const last = (membership && data.mandates?.[membership]?.last) || '';
        const until = /^\d{4}-\d\d-\d\d$/.test(last)
            ? addMonths(last, PROOF_MONTHS)
            : '';

        return {
            hasClaim: Boolean(membership && open.has(membership)),
            last,
            until: until >= today() ? until : '',
        };
    };
}

/** Removes the mandates, debits and fees of deleted memberships. */
export async function forgetMemberships(ids: string[]) {
    const access = await getAccess();
    if (!access) return false;
    const gone = new Set(ids);

    // Again if somebody else saved in between
    for (let attempt = 0; attempt < 5; attempt++) {
        const { rev, data: stored } = await readData(access.clubId);
        if (!stored) return true;

        const data = structuredClone(stored) as Data;
        for (const id of ids) {
            delete data.mandates?.[id];
            for (const run of data.runs ?? []) {
                delete run.before?.[id];
                delete run.items?.[id];
                delete run.admission?.[id];
                delete run.extra?.[id];
            }
        }
        for (const run of data.runs ?? []) {
            if (run.activate) {
                run.activate = run.activate.filter((id) => !gone.has(id));
            }
        }
        for (const [day, list] of Object.entries(data.later ?? {})) {
            data.later![day] = list.filter((id) => !gone.has(id));
        }
        if (data.claims) {
            data.claims = data.claims.filter(
                ({ mid }) => !gone.has(String(mid)),
            );
        }
        if ((await writeData(access.clubId, rev, data)) !== null) return true;
    }

    return false;
}
