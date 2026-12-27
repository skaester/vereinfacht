'use client';
import { useTranslations } from 'next-intl';
import { useQueryStates } from 'nuqs';

import { membershipStatusOptions } from '@/actions/memberships/list.schema';
import BelongsToCell from '@/app/components/Table/BelongsToCell';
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
import { useBulkEdit } from '../../components/BulkEdit/use-bulk-edit';
import PaymentPeriodFilter from './payment-period-filter';
import LinkCell from '@/app/components/Table/LinkCell';

interface Props {
    memberships: TMembershipDeserialized[];
    totalPages: number;
    total?: number;
    periods?: { id: string; title: string }[];
    extended?: boolean;
}

const ownerOf = (membership: TMembershipDeserialized) =>
    membership.owner as TMemberDeserialized | undefined;

export default function MembershipsTable({
    memberships,
    totalPages,
    total,
    periods = [],
    extended = false,
}: Props) {
    const t = useTranslations();
    const deleteAction = createDeleteFormAction('memberships');
    const [filter] = useQueryStates({
        query: listMembershipSearchParams.query,
        'filter[status]': listMembershipSearchParams['filter[status]'],
        paymentPeriod: listMembershipSearchParams.paymentPeriod,
    });
    const bulk = useBulkEdit({
        area: 'memberships',
        isEnabled: extended,
        rows: memberships,
        total,
        filter: {
            query: filter.query,
            status: filter['filter[status]'],
            paymentPeriod: filter.paymentPeriod,
        },
        label: (membership: TMembershipDeserialized) =>
            ownerOf(membership)?.fullName ?? '',
    });

    const columns: ColumnDef<TMembershipDeserialized>[] = [
        {
            id: 'fullName',
            accessorFn: (row) => ownerOf(row)?.fullName,
            meta: { isMobileHeader: true } as any,
            header: ({ column }) =>
                extended ? (
                    <HeaderSort
                        parser={listMembershipSearchParams.sort}
                        columnId={column.id}
                        columnTitle={t('member.name.label')}
                    />
                ) : (
                    t('member.name.label')
                ),
            cell: ({ row }) => {
                const owner = ownerOf(row.original);

                return (
                    <LinkCell
                        href={
                            owner
                                ? `/admin/members/${owner.id}`
                                : `/admin/memberships/${row.original.id}`
                        }
                        title={owner?.fullName ?? '–'}
                    />
                );
            },
        },
        {
            id: 'memberNumber',
            accessorFn: (row) =>
                (ownerOf(row) as { memberNumber?: number } | undefined)
                    ?.memberNumber,
            meta: {
                mobileLabel: t('member.member_number.short'),
                hide: 4,
            } as any,
            header: ({ column }) =>
                extended ? (
                    <HeaderSort
                        parser={listMembershipSearchParams.sort}
                        columnId={column.id}
                        columnTitle={t('member.member_number.short')}
                    />
                ) : (
                    t('member.member_number.short')
                ),
            cell: ({ row }) => (
                <TextCell>{row.getValue('memberNumber') ?? '–'}</TextCell>
            ),
        },
        {
            accessorKey: 'membershipType',
            header: t('membership_type.title.one'),
            meta: {
                mobileLabel: t('membership_type.title.one'),
                hide: 3,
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
                mobileLabel: t('membership.started_at.short'),
                hide: 1,
            } as any,
            header: ({ column }) =>
                extended ? (
                    <HeaderSort
                        parser={listMembershipSearchParams.sort}
                        columnId={column.id}
                        columnTitle={t('membership.started_at.short')}
                    />
                ) : (
                    t('membership.started_at.short')
                ),
            cell: ({ row }) => <DateField value={row.getValue('startedAt')} />,
        },
        {
            accessorKey: 'fee',
            header: t('membership.monthly_fee.label'),
            meta: {
                mobileLabel: t('membership.monthly_fee.label'),
                keep: true,
            } as any,
            cell: ({ row }) => (
                <FeeCell
                    fee={row.getValue('fee')}
                    months={row.original.feeMonths as number}
                />
            ),
        },
        {
            id: 'email',
            accessorFn: (row) => ownerOf(row)?.email,
            meta: { mobileLabel: t('member.email.label'), hide: 2 } as any,
            header: t('member.email.label'),
            cell: ({ row }) => (
                <span title={ownerOf(row.original)?.email ?? undefined}>
                    <TextCell className="overflow-hidden text-ellipsis md:max-w-60">
                        {row.getValue('email') || '–'}
                    </TextCell>
                </span>
            ),
        },
        {
            accessorKey: 'status',
            meta: {
                mobileLabel: t('membership.status.label'),
                keep: true,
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
            {extended && (
                <div className="col-span-2 flex flex-col gap-x-4 md:flex-row">
                    <TableSearch placeholder={t('member.search')} />
                    <PaymentPeriodFilter periods={periods} />
                </div>
            )}
            <DataTable
                data={memberships}
                columns={columns}
                resourceName={'memberships' as ResourceName}
                totalPages={totalPages}
                canEdit={true}
                canView={true}
                deleteAction={deleteAction}
                {...bulk}
            />
        </>
    );
}
