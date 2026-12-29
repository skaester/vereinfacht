import type { Supervisor } from '@/actions/supervisors';
import { today } from '@/utils/dates';

function inDays(days: number) {
    const date = new Date();
    date.setDate(date.getDate() + days);

    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export const stateOf = (member: Supervisor) =>
    member.validUntil && member.validUntil < today()
        ? 'expired'
        : !member.files.length
          ? 'missing'
          : member.validUntil && member.validUntil <= inDays(60)
            ? 'ending'
            : 'fine';
