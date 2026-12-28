'use client';
import { useTranslations } from 'next-intl';

import { DataTable } from '@/app/components/Table/DataTable';
import { ResourceName } from '@/resources/resource';
import { TTaxAccountDeserialized } from '@/types/resources';
import { createDeleteFormAction } from '@/utils/deleteActions';
import { listTaxAccountSearchParams } from '@/utils/search-params';
import { ColumnDef } from '@tanstack/react-table';
import LinkCell from '@/app/components/Table/LinkCell';

interface Props {
    taxAccounts: TTaxAccountDeserialized[];
    totalPages: number;
    total?: number;
}

export default function TaxAccountsTable({
    taxAccounts,
    totalPages,
    total,
}: Props) {
    const t = useTranslations();
    const deleteAction = createDeleteFormAction('tax-accounts');

    const columns: ColumnDef<TTaxAccountDeserialized>[] = [
        {
            header: t('tax_account.account_number.label'),
            accessorKey: 'accountNumber',
            cell: ({ row }) => {
                const taxAccount = row.original;

                return (
                    <LinkCell
                        href={`/admin/tax-accounts/${taxAccount.id}`}
                        title={taxAccount.accountNumber}
                    />
                );
            },
        },
        {
            header: t('tax_account.description.label'),
            accessorKey: 'description',
            meta: {
                mobileLabel: t('tax_account.description.label'),
            } as any,
        },
    ];

    return (
        <DataTable
            sortParser={listTaxAccountSearchParams.sort}
            data={taxAccounts}
            columns={columns}
            resourceName={'tax-accounts' as ResourceName}
            totalPages={totalPages}
            total={total}
            canEdit={true}
            canView={true}
            deleteAction={deleteAction}
        />
    );
}
