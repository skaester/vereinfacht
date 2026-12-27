import { listMemberships } from '@/actions/memberships/list';
import { listPaymentPeriods } from '@/actions/paymentPeriods/list';
import { getPageSize } from '@/utils/page-size';
import { WithSearchParams } from '@/types/params';
import {
    TMembershipDeserialized,
    TPaymentPeriodDeserialized,
} from '@/types/resources';
import {
    ListMembershipSearchParamsType,
    loadListMembershipsSearchParams,
} from '@/utils/search-params';
import { deserialize, DocumentObject } from 'jsonapi-fractal';
import MembershipsTable from './_components/memberships-table';

async function getMembershipsFromApi(params: ListMembershipSearchParamsType) {
    const response = await listMemberships({
        sort: params.sort ?? undefined,
        page: { size: await getPageSize(), number: params.page },
        filter: {
            query: params.query || undefined,
            status: params['filter[status]']
                ? params['filter[status]']
                : undefined,
            paymentPeriod: params.paymentPeriod.length
                ? params.paymentPeriod
                : undefined,
        },
        include: ['owner', 'membershipType'],
    });

    return response || [];
}

export default async function Page({ searchParams }: WithSearchParams) {
    const params = await loadListMembershipsSearchParams(searchParams);
    const [response, periodsResponse] = await Promise.all([
        getMembershipsFromApi(params),
        listPaymentPeriods({}).catch(() => null),
    ]);
    const periods = periodsResponse
        ? (
              deserialize(
                  periodsResponse as DocumentObject,
              ) as TPaymentPeriodDeserialized[]
          ).map(({ id, title }) => ({
              id: String(id),
              title: String(title),
          }))
        : [];
    const memberships = deserialize(
        response as DocumentObject,
    ) as TMembershipDeserialized[];
    const meta = (response as any).meta;
    const totalPages = (meta?.page?.lastPage as number) ?? 1;

    return (
        <MembershipsTable
            memberships={memberships}
            totalPages={totalPages}
            total={meta?.page?.total}
            periods={periods}
            extended={true}
        />
    );
}
