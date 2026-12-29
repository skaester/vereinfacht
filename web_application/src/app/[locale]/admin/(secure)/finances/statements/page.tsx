import { listStatements } from '@/actions/statements/list';
import { getPageSize } from '@/utils/page-size';
import { WithSearchParams } from '@/types/params';
import { TStatementDeserialized } from '@/types/resources';
import {
    ListStatementSearchParamsType,
    loadListStatementsSearchParams,
} from '@/utils/search-params';
import { deserialize, DocumentObject } from 'jsonapi-fractal';
import { getPermissions } from '@/tools/access';
import { may } from '@/utils/may';
import { getBusinessYear } from '@/utils/business-year';
import { yearRange } from '@/utils/business-years';
import YearHint from '../../components/YearHint';
import BankFetch from './_components/bank-fetch';
import AccountsList from './_components/accounts-list';
import StatementsTable from './_components/statements-table';
import TableToolbarActions from '../../components/TableToolbarActions';

async function getStatementsFromApi(params: ListStatementSearchParamsType) {
    const response = await listStatements({
        sort: params.sort ?? undefined,
        page: { size: await getPageSize(), number: params.page },
        filter: {
            statementType: Array.isArray(params.statementType)
                ? params.statementType[0]
                : (params.statementType ?? undefined),
            date: yearRange((await getBusinessYear()).year),
            ...(params.accountId ? { financeAccountId: params.accountId } : {}),
        },
        include: ['transactions.statement.financeAccount', 'financeAccount'],
        fields: {
            'finance-accounts': [
                'title',
                'iban',
                'initialBalance',
                'accountType',
            ],
        },
    });

    return response || [];
}

export default async function Page({ searchParams }: WithSearchParams) {
    const params = await loadListStatementsSearchParams(searchParams);
    const [response, access] = await Promise.all([
        getStatementsFromApi(params),
        getPermissions(),
    ]);
    const statements = deserialize(
        response as DocumentObject,
    ) as TStatementDeserialized[];
    const meta = (response as any).meta;
    const totalPages = (meta?.page?.lastPage as number) ?? 1;

    return (
        <>
            <TableToolbarActions createHref="/admin/finances/statements/create" />
            {may(access, 'create statements') &&
                may(access, 'view tools') &&
                may(access, 'view financeAccounts') && <BankFetch />}
            <div className="col-span-2 flex min-w-0 gap-6">
                <AccountsList />
                <StatementsTable
                    statements={statements}
                    totalPages={totalPages}
                    total={meta?.page?.total}
                />
            </div>
            <YearHint of="statements" />
        </>
    );
}
