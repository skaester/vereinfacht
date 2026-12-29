import { listSupervisors, type Supervisor } from '@/actions/supervisors';
import MessageBox from '@/app/components/MessageBox';
import { getPermissions } from '@/tools/access';
import type { WithSearchParams } from '@/types/params';
import { today } from '@/utils/dates';
import { may } from '@/utils/may';
import { getPageSize } from '@/utils/page-size';
import { loadListSupervisorsSearchParams } from '@/utils/search-params';
import { sortBy } from '@/utils/sort';
import SupervisorsTable from './supervisors-table';

const orders: Record<string, (member: Supervisor) => unknown> = {
    name: ({ name }) => name,
    number: ({ number }) => number,
    issuedAt: ({ issuedAt }) => issuedAt,
    validUntil: ({ validUntil }) => validUntil,
    // Those without a proof first
    files: ({ files }) => Math.min(files.length, 1),
};

export default async function Page({ searchParams }: WithSearchParams) {
    const [params, result, access, size] = await Promise.all([
        loadListSupervisorsSearchParams(searchParams),
        listSupervisors(),
        getPermissions(),
        getPageSize(),
    ]);

    if ('error' in result) {
        return <MessageBox preset="error" message={result.error} />;
    }

    const words = params.query.toLowerCase().split(/\s+/).filter(Boolean);
    const found = result.members.filter(
        ({ name, number, files, validUntil }) =>
            words.every((word) =>
                `${name} ${number ?? ''}`.toLowerCase().includes(word),
            ) &&
            (!params.missing || !files.length) &&
            (!params.expired || (validUntil && validUntil < today())),
    );
    const key = params.sort?.[0] ?? '';
    const order = orders[key.replace('-', '')];
    const sorted = order ? sortBy(found, order, key.startsWith('-')) : found;
    const pages = Math.max(1, Math.ceil(sorted.length / size));
    const start = (Math.min(Math.max(params.page, 1), pages) - 1) * size;

    return (
        <SupervisorsTable
            members={sorted.slice(start, start + size)}
            total={sorted.length}
            totalPages={pages}
            mayChange={
                may(access, 'update supervisors') ||
                may(access, 'update members')
            }
            mayAdd={may(access, 'update members')}
            seesMembers={may(access, 'view members')}
        />
    );
}
