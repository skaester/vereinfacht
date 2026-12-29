import 'server-only';

import { getBusinessYear } from '@/utils/business-year';
import { cache } from 'react';
import { getAccess, readData } from './server';

const API = `${process.env.API_DOMAIN || ''}${process.env.API_PATH || ''}`;

type Sums = { income: number; expense: number };
type Answer = {
    current: number;
    year: number;
    first: number;
    sums: Record<string, Sums> | null;
    fees: {
        next: string | null;
        list: { id: string; cents: number; yearly: boolean }[];
    } | null;
};
type Run = {
    due: string;
    items?: Record<string, number>;
    admission?: Record<string, number>;
    extra?: Record<string, { cents: number }>;
};
type Claim = {
    mid: string;
    cents: number;
    due: string;
    from?: string;
    status: string;
};
type Stored = {
    runs?: Run[];
    claims?: Claim[];
    donations?: { date: string; cents: number }[];
};

export type YearSummary = {
    year: number;
    isCurrent: boolean;
    /** Only for the current year: who had to pay before is not recorded. */
    fees: { cents: number; members: number; next: string | null } | null;
    collected: { cents: number; members: number };
    open: { cents: number; members: number } | null;
    donations: { cents: number; before: number };
    sums: { now: Sums; before: Sums } | null;
};

// The layout and the dashboard ask for it within the same request
const load = cache(async () => {
    const { year } = await getBusinessYear();
    const access = await getAccess();
    if (!access) return null;

    const response = await fetch(`${API}/tools/business-year?year=${year}`, {
        headers: {
            Authorization: `Bearer ${access.token}`,
            Accept: 'application/json',
        },
        cache: 'no-store',
    }).catch(() => null);
    // The API decides who may see this, also for what is stored here
    if (!response?.ok) return null;

    return {
        answer: (await response.json()) as Answer,
        stored: ((await readData(access.clubId)).data ?? {}) as Stored,
    };
});

const yearOf = (date?: string) => Number(date?.slice(0, 4));

/** All years with entries, latest first. Null without access to the finances. */
export async function getBusinessYears() {
    const loaded = await load().catch(() => null);
    if (!loaded) return null;
    const { answer, stored } = loaded;
    const first = Math.min(
        answer.first,
        ...[
            ...(stored.donations ?? []).map(({ date }) => yearOf(date)),
            ...(stored.runs ?? []).map(({ due }) => yearOf(due)),
        ].filter((year) => year > answer.current - 30),
    );

    return Array.from(
        { length: answer.current - first + 1 },
        (_, index) => answer.current - index,
    );
}

/** Fees by membership in cents, without admission fees and other amounts. */
export function feesOf(stored: Stored, year: number) {
    const collected = new Map<string, number>();
    const add = (id: string, cents: number) =>
        collected.set(id, (collected.get(id) ?? 0) + cents);

    for (const run of stored.runs ?? []) {
        if (yearOf(run.due) !== year) continue;
        for (const [id, cents] of Object.entries(run.items ?? {})) {
            const fee =
                cents -
                (run.admission?.[id] ?? 0) -
                (run.extra?.[id]?.cents ?? 0);
            if (fee > 0) add(id, fee);
        }
    }

    const waived = new Set<string>();
    const claimed = new Map<string, number>();
    for (const claim of stored.claims ?? []) {
        if (yearOf(claim.due) !== year) continue;
        const id = String(claim.mid);
        if (claim.from === 'fee') {
            if (claim.status === 'paid') add(id, claim.cents);
            if (claim.status === 'waived') waived.add(id);
        }
        // Returned by the bank: the money is gone until it is paid again
        if (claim.from === 'return' && claim.status !== 'paid') {
            const back = Math.min(claim.cents, collected.get(id) ?? 0);
            if (back > 0) add(id, -back);
            if (claim.status === 'waived') waived.add(id);
        }
        if (claim.status === 'open' && claim.from !== 'admission') {
            claimed.set(id, (claimed.get(id) ?? 0) + claim.cents);
        }
    }

    return { collected, waived, claimed };
}

export async function getYearSummary(): Promise<YearSummary | null> {
    const loaded = await load().catch(() => null);
    if (!loaded) return null;
    const { answer, stored } = loaded;
    const { year } = answer;
    const { collected, waived, claimed } = feesOf(stored, year);
    const total = (values: IterableIterator<number>) => {
        const list = Array.from(values).filter((cents) => cents > 0);

        return {
            cents: list.reduce((sum, cents) => sum + cents, 0),
            members: list.length,
        };
    };
    const donated = (of: number) =>
        (stored.donations ?? [])
            .filter(({ date }) => yearOf(date) === of)
            .reduce((sum, { cents }) => sum + cents, 0);

    let fees: YearSummary['fees'] = null;
    let open = total(claimed.values());
    if (answer.fees) {
        const missing = new Map<string, number>();
        for (const { id, cents, yearly } of answer.fees.list) {
            const paid = collected.get(id) ?? 0;
            // A yearly fee is settled with the first payment, whatever was agreed
            if (waived.has(id) || (yearly && paid > 0)) continue;
            missing.set(id, cents - paid);
        }
        open = total(missing.values());
        // Including those who paid and left, so that the three amounts add up
        const due = new Map(collected);
        missing.forEach((cents, id) => {
            if (cents > 0) due.set(id, (due.get(id) ?? 0) + cents);
        });
        fees = { ...total(due.values()), next: answer.fees.next };
    }

    return {
        year,
        isCurrent: year === answer.current,
        fees,
        collected: total(collected.values()),
        open: answer.fees || year !== answer.current ? open : null,
        donations: { cents: donated(year), before: donated(year - 1) },
        sums: answer.sums && {
            now: answer.sums[year],
            before: answer.sums[year - 1],
        },
    };
}
