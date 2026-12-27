'use client';
import { useTranslations } from 'next-intl';

import { membershipStatusOptions } from '@/actions/memberships/list.schema';
import BelongsToCell from '@/app/components/Table/BelongsToCell';
import BelongsToManyCell from '@/app/components/Table/BelongsToManyCell';
import FeeCell from '@/app/components/Table/FeeCell';
import MembershipStatusBadge from '@/app/components/Table/MembershipStatusBadge';
import TableSearch from '@/app/components/Table/TableSearch';
import { DataTable } from '@/app/components/Table/DataTable';
import { HeaderOptionFilter } from '@/app/components/Table/HeaderOptionFilter';
import HeaderSort from '@/app/components/Table/HeaderSort';
import TextCell from '@/app/components/Table/TextCell';
import { ResourceName } from '@/resources/resource';
import {
    TMemberDeserialized,
    TMembershipDeserialized,
    TMembershipTypeDeserialized,
} from '@/types/resources';
import { createDeleteFormAction } from '@/utils/deleteActions';
import { listMembershipSearchParams } from '@/utils/search-params';
import { ColumnDef } from '@tanstack/react-table';
import DateField from '../../components/Fields/Detail/DateField';
import LinkCell from '@/app/components/Table/LinkCell';

interface Props {
    memberships: TMembershipDeserialized[];
    totalPages: number;
    extended?: boolean;
}

export default function MembershipsTable({
    memberships,
    totalPages,
    extended = false,
}: Props) {
    const t = useTranslations();
    const deleteAction = createDeleteFormAction('memberships');

    const columns: ColumnDef<TMembershipDeserialized>[] = [
        {
            accessorKey: 'owner',
            header: t('membership.owner.label'),
            cell: ({ row }) => {
                const owner = row.getValue('owner') as TMemberDeserialized;
                return owner ? (
                    <LinkCell
                        href={`/admin/members/${owner.id}`}
                        title={(owner as { fullName?: string }).fullName ?? '-'}
                    />
                ) : (
                    <TextCell>-</TextCell>
                );
            },
        },
        {
            accessorKey: 'membershipType',
            header: t('membership_type.title.one'),
            meta: {
                mobileLabel: t('membership_type.title.one'),
            } as any,
            cell: ({ row }) => {
                const membershipType = row.getValue(
                    'membershipType',
                ) as TMembershipTypeDeserialized;
                return membershipType ? (
                    <BelongsToCell
                        resource={membershipType}
                        content={membershipType.title}
                        path="/admin/membership-types"
                    />
                ) : (
                    <TextCell>-</TextCell>
                );
            },
        },
        {
            accessorKey: 'startedAt',
            meta: {
                mobileLabel: t('membership.started_at.label'),
            } as any,
            header: ({ column }) =>
                extended ? (
                    <HeaderSort
                        parser={listMembershipSearchParams.sort}
                        columnId={column.id}
                        columnTitle={t('membership.started_at.label')}
                    />
                ) : (
                    t('membership.started_at.label')
                ),
            cell: ({ row }) => <DateField value={row.getValue('startedAt')} />,
        },
        {
            accessorKey: 'fee',
            header: t('membership.monthly_fee.label'),
            meta: {
                mobileLabel: t('membership.monthly_fee.label'),
            } as any,
            cell: ({ row }) => (
                <FeeCell
                    fee={row.getValue('fee')}
                    months={row.original.feeMonths as number}
                />
            ),
        },
        {
            accessorKey: 'paymentPeriod',
            header: t('payment_period.title.one'),
            meta: {
                mobileLabel: t('payment_period.title.one'),
            } as any,
            cell: ({ row }) => {
                const paymentPeriod = row.getValue(
                    'paymentPeriod',
                ) as TMembershipDeserialized['paymentPeriod'];
                return paymentPeriod ? (
                    <TextCell>{paymentPeriod.title}</TextCell>
                ) : (
                    <TextCell>-</TextCell>
                );
            },
        },
        {
            accessorKey: 'members',
            header: t('member.title.other'),
            meta: {
                mobileLabel: t('member.title.other'),
            } as any,
            cell: ({ row }) => {
                const members =
                    (row.getValue('members') as TMemberDeserialized[]) ?? [];

                return (
                    <BelongsToManyCell
                        items={members}
                        basePath="/admin/members"
                        parentPath={`/admin/memberships/${row.original.id}`}
                        displayProperty="fullName"
                        truncate
                    />
                );
            },
        },
        {
            accessorKey: 'status',
            meta: {
                mobileLabel: t('membership.status.label'),
            } as any,
            header: () =>
                extended ? (
                    <HeaderOptionFilter
                        options={membershipStatusOptions ?? []}
                        parser={listMembershipSearchParams['filter[status]']}
                        paramKey={'filter[status]'}
                        translationKey={'membership.status'}
                    />
                ) : (
                    t('membership.status.label')
                ),
            cell: ({ row }) => (
                <MembershipStatusBadge status={row.getValue('status')} />
            ),
        },
    ];

    return (
        <>
            {extended && <TableSearch placeholder={t('member.search')} />}
            <DataTable
                data={memberships}
                columns={columns}
                resourceName={'memberships' as ResourceName}
                totalPages={totalPages}
                canEdit={true}
                canView={true}
                deleteAction={deleteAction}
            />
        </>
    );
}
