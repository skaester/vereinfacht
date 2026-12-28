import ContactsTable from './_components/contacts-table';
import {
    ListFinanceContactSearchParamsType,
    loadListFinanceContactsSearchParams,
} from '@/utils/search-params';
import { WithSearchParams } from '@/types/params';
import { deserialize, DocumentObject } from 'jsonapi-fractal';
import { getPageSize } from '@/utils/page-size';
import { TFinanceContactDeserialized } from '@/types/resources';
import { listFinanceContacts } from '@/actions/financeContacts/list';
import TableToolbarActions from '../../components/TableToolbarActions';

async function getContactsFromApi(params: ListFinanceContactSearchParamsType) {
    const response = await listFinanceContacts({
        sort: params.sort ?? undefined,
        page: { size: await getPageSize(), number: params.page },
        filter: {
            contactType: params.contactType ?? undefined,
        },
    });

    return response || [];
}

export default async function Page({ searchParams }: WithSearchParams) {
    const params = await loadListFinanceContactsSearchParams(searchParams);
    const response = await getContactsFromApi(params);
    const contacts = deserialize(
        response as DocumentObject,
    ) as TFinanceContactDeserialized[];
    const meta = (response as any).meta;
    const totalPages = (meta?.page?.lastPage as number) ?? 1;

    return (
        <>
            <TableToolbarActions createHref="/admin/finances/contacts/create/" />
            <ContactsTable
                contacts={contacts}
                totalPages={totalPages}
                total={meta?.page?.total}
            />
        </>
    );
}
