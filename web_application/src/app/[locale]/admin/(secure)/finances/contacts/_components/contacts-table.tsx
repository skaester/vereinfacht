'use client';
import { useTranslations } from 'next-intl';

import { financeContactTypeOptions } from '@/actions/financeContacts/list.schema';
import { DataTable } from '@/app/components/Table/DataTable';
import TextCell from '@/app/components/Table/TextCell';
import { ResourceName } from '@/resources/resource';
import { TFinanceContactDeserialized } from '@/types/resources';
import { createDeleteFormAction } from '@/utils/deleteActions';
import { listFinanceContactSearchParams } from '@/utils/search-params';
import { ColumnDef } from '@tanstack/react-table';
import { Building2, CircleUserRound } from 'lucide-react';
import LinkCell from '@/app/components/Table/LinkCell';
interface Props {
    contacts: TFinanceContactDeserialized[];
    totalPages: number;
    total?: number;
}

export default function ContactsTable({ contacts, totalPages, total }: Props) {
    const t = useTranslations();
    const deleteAction = createDeleteFormAction('finance-contacts');

    const columns: ColumnDef<TFinanceContactDeserialized>[] = [
        {
            accessorKey: 'contactType',
            meta: { mobileLabel: t('contact.contact_type.label') } as any,
            header: t('contact.contact_type.label'),
            cell: ({ row }) => {
                const { contactType } = row.original;
                return contactType === 'person' ? (
                    <CircleUserRound />
                ) : (
                    <Building2 />
                );
            },
        },
        {
            accessorKey: 'fullName',
            meta: { isMobileHeader: true } as any,
            header: t('contact.name.label'),
            cell: ({ row }) => {
                const contact = row.original as TFinanceContactDeserialized;

                return (
                    <LinkCell
                        href={`/admin/finances/contacts/${contact.id}`}
                        title={contact.fullName}
                    />
                );
            },
        },
        {
            accessorKey: 'companyName',
            meta: { mobileLabel: t('contact.company_name.label') } as any,
            header: t('contact.company_name.label'),
            cell: ({ row }) => (
                <TextCell>{row.getValue('companyName')}</TextCell>
            ),
        },
        {
            accessorKey: 'city',
            meta: { mobileLabel: t('contact.city.label') } as any,
            header: t('contact.city.label'),
            cell: ({ row }) => <TextCell>{row.getValue('city')}</TextCell>,
        },
        {
            accessorKey: 'email',
            meta: { mobileLabel: t('contact.email.label') } as any,
            header: t('contact.email.label'),
            cell: ({ row }) => <TextCell>{row.getValue('email')}</TextCell>,
        },
    ];

    return (
        <DataTable
            sortParser={listFinanceContactSearchParams.sort}
            data={contacts}
            columns={columns}
            resourceName={'finances/contacts' as ResourceName}
            totalPages={totalPages}
            total={total}
            filters={[
                {
                    type: 'select',
                    key: 'contactType',
                    label: t('contact.contact_type.label'),
                    parser: listFinanceContactSearchParams.contactType,
                    options: financeContactTypeOptions.map((value) => ({
                        value,
                        label: t(`contact.contact_type.${value}`),
                    })),
                },
            ]}
            canEdit={(contact) => (contact.isExternal ? false : true)}
            canView={true}
            canDelete={(contact) => (contact.isExternal ? false : true)}
            deleteAction={deleteAction}
        />
    );
}
