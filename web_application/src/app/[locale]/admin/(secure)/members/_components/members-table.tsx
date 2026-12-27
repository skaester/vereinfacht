'use client';
import { useTranslations } from 'next-intl';

import { membershipStatusOptions } from '@/actions/memberships/list.schema';
import BelongsToManyCell from '@/app/components/Table/BelongsToManyCell';
import { DataTable } from '@/app/components/Table/DataTable';
import { HeaderOptionFilter } from '@/app/components/Table/HeaderOptionFilter';
import FeeCell from '@/app/components/Table/FeeCell';
import MembershipStatusBadge from '@/app/components/Table/MembershipStatusBadge';
import TableSearch from '@/app/components/Table/TableSearch';
import { may } from '@/utils/may';
import { useAccess } from '../../components/AccessProvider';
import HeaderSort from '@/app/components/Table/HeaderSort';
import TextCell from '@/app/components/Table/TextCell';
import { ResourceName } from '@/resources/resource';
import { TDivisionDeserialized, TMemberDeserialized } from '@/types/resources';
import { createDeleteFormAction } from '@/utils/deleteActions';
import { listMemberSearchParams } from '@/utils/search-params';
import { ColumnDef } from '@tanstack/react-table';
import DateField from '../../components/Fields/Detail/DateField';
import TableToolbarActions from '../../components/TableToolbarActions';
import LinkCell from '@/app/components/Table/LinkCell';

interface Props {
    members: TMemberDeserialized[];
    totalPages: number;
    extended?: boolean;
}

export default function MembersTable({
    members,
    totalPages,
    extended = false,
}: Props) {
    const t = useTranslations();
    const deleteAction = createDeleteFormAction('members');

    const seesFees = may(useAccess(), 'view memberships');
    const hasDivisions = members.some(({ divisions }) => divisions?.length);

    const feeColumn: ColumnDef<TMemberDeserialized> = {
        id: 'fee',
        meta: { mobileLabel: t('membership.monthly_fee.label') } as any,
        header: t('membership.monthly_fee.label'),
        cell: ({ row }) => (
            <FeeCell
                fee={row.original.membership?.fee as number | undefined}
                months={row.original.membership?.feeMonths as number}
            />
        ),
    };
    const divisionsColumn: ColumnDef<TMemberDeserialized> = {
        accessorKey: 'divisions',
        meta: { mobileLabel: t('division.title.other') } as any,
        header: t('division.title.other'),
        cell: (cell) => (
            <BelongsToManyCell
                items={(cell.getValue() as TDivisionDeserialized[]) ?? []}
                basePath="/admin/divisions"
                parentPath={`/admin/members/${cell.row.original.id}`}
                displayProperty="title"
                truncate
            />
        ),
    };

    const columns: ColumnDef<TMemberDeserialized>[] = [
        {
            accessorKey: 'fullName',
            meta: { isMobileHeader: true } as any,
            header: ({ column }) =>
                extended ? (
                    <HeaderSort
                        parser={listMemberSearchParams.sort}
                        columnId={column.id}
                        columnTitle={t('member.name.label')}
                    />
                ) : (
                    t('member.name.label')
                ),
            cell: ({ row }) => {
                const member = row.original as TMemberDeserialized;

                return (
                    <LinkCell
                        href={`/admin/members/${member.id}`}
                        title={member.fullName}
                    />
                );
            },
        },
        {
            accessorKey: 'memberNumber',
            meta: { mobileLabel: t('member.member_number.short') } as any,
            header: ({ column }) =>
                extended ? (
                    <HeaderSort
                        parser={listMemberSearchParams.sort}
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
            id: 'type',
            accessorFn: (row) => row.membership?.membershipType?.title,
            meta: { mobileLabel: t('membership_type.short') } as any,
            header: t('membership_type.short'),
            cell: ({ row }) => (
                <TextCell>{row.getValue('type') ?? '–'}</TextCell>
            ),
        },
        {
            id: 'status',
            accessorFn: (row) => row.membership?.status,
            meta: { mobileLabel: t('membership.status.label') } as any,
            header: ({ column }) =>
                extended ? (
                    <HeaderOptionFilter
                        options={membershipStatusOptions}
                        parser={listMemberSearchParams.status}
                        paramKey={column.id}
                        translationKey={'membership.status'}
                    />
                ) : (
                    t('membership.status.label')
                ),
            cell: ({ row }) => (
                <MembershipStatusBadge status={row.getValue('status')} />
            ),
        },
        ...(seesFees ? [feeColumn] : []),
        {
            accessorKey: 'ageClass',
            meta: { mobileLabel: t('member.age_class.label') } as any,
            header: t('member.age_class.label'),
            cell: ({ row }) => (
                <TextCell>{row.getValue('ageClass') ?? '–'}</TextCell>
            ),
        },
        {
            id: 'startedAt',
            accessorFn: (row) => row.membership?.startedAt,
            meta: { mobileLabel: t('membership.started_at.short') } as any,
            header: ({ column }) =>
                extended ? (
                    <HeaderSort
                        parser={listMemberSearchParams.sort}
                        columnId={column.id}
                        columnTitle={t('membership.started_at.short')}
                    />
                ) : (
                    t('membership.started_at.label')
                ),
            cell: ({ row }) => <DateField value={row.getValue('startedAt')} />,
        },
        ...(hasDivisions ? [divisionsColumn] : []),
        {
            accessorKey: 'email',
            meta: { mobileLabel: t('member.email.label') } as any,
            header: t('member.email.label'),
            cell: ({ row }) => <TextCell>{row.getValue('email')}</TextCell>,
        },
    ];

    return (
        <>
            {extended && (
                <>
                    <TableToolbarActions createHref="/admin/members/create" />
                    <TableSearch placeholder={t('member.search')} />
                </>
            )}
            <DataTable
                data={members}
                columns={columns}
                resourceName={'members' as ResourceName}
                totalPages={totalPages}
                canEdit={true}
                canView={true}
                deleteAction={deleteAction}
            />
        </>
    );
}
