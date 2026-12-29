'use server';

import { forgetMemberships, readDebitStates } from '@/tools/cleanup';
import { requestClubApi, type Failure } from '@/tools/club-api';

type Entry = {
    id: string;
    membershipId: string | null;
    name: string;
    number: number | null;
    leftOn: string | null;
    isDeceased: boolean;
    /** The day from which on the person is suggested. */
    dueFrom: string | null;
    blocks: ('weapon' | 'shared')[];
};
export type FormerMember = Omit<Entry, 'blocks'> & {
    blocks: (
        | { type: 'weapon' | 'shared' | 'claim' }
        | { type: 'debit'; date: string; until: string }
    )[];
};
type Overview<T> = {
    years: number;
    due: T[];
    kept: T[];
    undated: T[];
    /** Those who follow, the next one first. */
    later: T[];
};
export type Cleanup = Overview<FormerMember>;

async function complete(
    result: Overview<Entry> | Failure,
): Promise<Cleanup | Failure> {
    if ('error' in result) return result;

    const stateOf = await readDebitStates();
    const add = (item: Entry): FormerMember => {
        const { hasClaim, last, until } = stateOf(item.membershipId);

        return {
            ...item,
            blocks: [
                ...(hasClaim ? [{ type: 'claim' as const }] : []),
                ...(until
                    ? [{ type: 'debit' as const, date: last, until }]
                    : []),
                ...item.blocks.map((type) => ({ type })),
            ],
        };
    };

    return {
        ...result,
        due: result.due.map(add),
        kept: result.kept.map(add),
        undated: result.undated.map(add),
        later: result.later.map(add),
    };
}

export async function getCleanup() {
    return complete(await requestClubApi<Overview<Entry>>('member-cleanup'));
}

export async function saveCleanupYears(years: number) {
    return complete(
        await requestClubApi<Overview<Entry>>('member-cleanup/years', 'POST', {
            years,
        }),
    );
}

export async function keepFormerMember(id: string, keep: boolean) {
    return complete(
        await requestClubApi<Overview<Entry>>(
            `member-cleanup/${Number(id)}/keep`,
            'POST',
            { keep },
        ),
    );
}

export async function deleteFormerMembers(ids: string[]) {
    // Fees and debits are only known here, the API checks everything else
    const current = await getCleanup();
    if ('error' in current) return current;

    const free = current.due
        .filter(({ id, blocks }) => ids.includes(id) && !blocks.length)
        .map(({ id }) => Number(id));
    const deleted: Pick<Entry, 'id' | 'membershipId'>[] = [];
    let error = '';
    for (let start = 0; start < free.length && !error; start += 100) {
        const result = await requestClubApi<{ deleted: typeof deleted }>(
            'member-cleanup/delete',
            'POST',
            { ids: free.slice(start, start + 100) },
        );
        if ('error' in result) error = result.error;
        else deleted.push(...result.deleted);
    }
    const memberships = deleted.flatMap(({ membershipId }) =>
        membershipId ? [membershipId] : [],
    );
    const isForgotten =
        !memberships.length ||
        (await forgetMemberships(memberships).catch(() => false));

    return {
        count: deleted.length,
        skipped: error ? 0 : ids.length - deleted.length,
        hasLeftovers: !isForgotten,
        partialError: error,
    };
}
