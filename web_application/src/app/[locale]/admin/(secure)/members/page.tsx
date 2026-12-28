import { getRecordOptions } from '@/actions/members/record';
import { listMembers } from '@/actions/members/list';
import { listWeaponLicenses } from '@/actions/club-areas';
import { getPermissions } from '@/tools/access';
import { may } from '@/utils/may';
import { getPageSize } from '@/utils/page-size';
import { WithSearchParams } from '@/types/params';
import { TMemberDeserialized } from '@/types/resources';
import {
    ListMembersSearchParamsType,
    loadListMembersSearchParams,
} from '@/utils/search-params';
import { deserialize, DocumentObject } from 'jsonapi-fractal';
import MembersTable from './_components/members-table';

async function getMembershipFromApi(params: ListMembersSearchParamsType) {
    const response = await listMembers({
        sort: params.sort ?? undefined,
        page: { size: await getPageSize(), number: params.page },
        filter: {
            query: params.query || undefined,
            membershipStatus: params.status.length ? params.status : undefined,
            hasNotes: params.notes || undefined,
            startsUp: params.startsUp || undefined,
            supervisor: params.supervisor || undefined,
            media: params.media ?? undefined,
        },
        include: ['membership', 'membership.membershipType', 'divisions'],
    });

    return response || [];
}

export default async function Page({ searchParams }: WithSearchParams) {
    const params = await loadListMembersSearchParams(searchParams);
    const [response, options] = await Promise.all([
        getMembershipFromApi(params),
        getRecordOptions(),
    ]);
    const weapons = may(await getPermissions(), 'view weapons')
        ? await listWeaponLicenses()
        : null;
    const departures = Object.fromEntries(
        (weapons && !('error' in weapons) ? weapons.licenses : [])
            .filter((item) => item.memberId && item.hasLeft)
            .map((item) => [item.memberId, item.informedOn]),
    );
    const weaponCards =
        weapons && !('error' in weapons)
            ? Object.fromEntries(
                  weapons.licenses
                      .filter((item) => item.memberId)
                      .map((item) => [item.memberId, item.isYellow]),
              )
            : undefined;
    const members = deserialize(
        response as DocumentObject,
    ) as TMemberDeserialized[];
    const meta = (response as any).meta;
    const totalPages = (meta?.page?.lastPage as number) ?? 1;

    return (
        <MembersTable
            members={members}
            totalPages={totalPages}
            total={meta?.page?.total}
            extended={true}
            departures={departures}
            weaponCards={weaponCards}
            hasDivisions={options.usesDivisions}
        />
    );
}
