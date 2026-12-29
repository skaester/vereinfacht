import {
    ListReceiptSearchParamsType,
    loadListReceiptsSearchParams,
} from '@/utils/search-params';
import { WithSearchParams } from '@/types/params';
import { deserialize, DocumentObject } from 'jsonapi-fractal';
import { getPageSize } from '@/utils/page-size';
import { TReceiptDeserialized } from '@/types/resources';
import { listReceipts } from '@/actions/receipts/list';
import { getBusinessYear } from '@/utils/business-year';
import { yearRange } from '@/utils/business-years';
import YearHint from '../../components/YearHint';
import ReceiptsTable from './_components/receipts-table';

async function getReceiptsFromApi(params: ListReceiptSearchParamsType) {
    const fromDate = params.bookingDateFrom;
    const toDate = params.bookingDateTo;

    const bookingDateFilter: Record<string, string> = {};
    if (fromDate) {
        bookingDateFilter.from = fromDate;
    }
    if (toDate) {
        bookingDateFilter.to = toDate;
    }

    // Dates chosen in the filter may lie in any year
    if (!fromDate && !toDate) {
        Object.assign(
            bookingDateFilter,
            yearRange((await getBusinessYear()).year),
        );
    }

    const response = await listReceipts({
        sort: params.sort ?? undefined,
        page: { size: await getPageSize(), number: params.page },
        filter: {
            receiptType: params.receiptType ? params.receiptType : undefined,
            status: params.status ? params.status : undefined,
            media: params.media ?? undefined,
            ...(Object.keys(bookingDateFilter).length > 0 && {
                bookingDate: bookingDateFilter,
            }),
        },
        include: ['financeContact', 'media', 'taxAccount', 'transactions'],
    });

    return response || [];
}

export default async function Page({ searchParams }: WithSearchParams) {
    const params = await loadListReceiptsSearchParams(searchParams);

    const response = await getReceiptsFromApi(params);
    const receipts = deserialize(
        response as DocumentObject,
    ) as TReceiptDeserialized[];
    const meta = (response as any).meta;
    const totalPages = (meta?.page?.lastPage as number) ?? 1;

    return (
        <>
            <ReceiptsTable
                receipts={receipts}
                allIds={meta.page?.allIds}
                totalPages={totalPages}
                total={meta?.page?.total}
                extended={true}
            />
            {!params.bookingDateFrom && !params.bookingDateTo && (
                <YearHint of="receipts" />
            )}
        </>
    );
}
