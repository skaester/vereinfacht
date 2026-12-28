'use client';
import { useTranslations } from 'next-intl';
import { useQueryState, useQueryStates } from 'nuqs';

import { membershipStatusOptions } from '@/actions/memberships/list.schema';
import BelongsToManyCell from '@/app/components/Table/BelongsToManyCell';
import { DataTable } from '@/app/components/Table/DataTable';
import { HeaderOptionFilter } from '@/app/components/Table/HeaderOptionFilter';
import MembershipStatusBadge from '@/app/components/Table/MembershipStatusBadge';
import TableSearch from '@/app/components/Table/TableSearch';
import HeaderSort from '@/app/components/Table/HeaderSort';
import TextCell from '@/app/components/Table/TextCell';
import AgeClassCell from '@/app/components/Table/AgeClassCell';
import { ResourceName } from '@/resources/resource';
import { TDivisionDeserialized, TMemberDeserialized } from '@/types/resources';
import { createDeleteFormAction } from '@/utils/deleteActions';
import { listMemberSearchParams } from '@/utils/search-params';
import { ColumnDef } from '@tanstack/react-table';
import TableToolbarActions from '../../components/TableToolbarActions';
import { useBulkEdit } from '../../components/BulkEdit/use-bulk-edit';
import { may } from '@/utils/may';
import { ShieldCheck, StickyNote } from 'lucide-react';
import { useAccess } from '../../components/AccessProvider';
import DepartureBadge from '../../weapons/departure-badge';
import CheckboxFilter from './checkbox-filter';
import SortSelect from './sort-select';
import LinkCell from '@/app/components/Table/LinkCell';

interface Props {
    members: TMemberDeserialized[];
    totalPages: number;
    total?: number;
    extended?: boolean;
    /** Members with a weapon card who left, and when that was reported. */
    departures?: Record<string, string | null>;
    /** Members with a weapon card and whether it is the yellow one. Only for those who may see it. */
    weaponCards?: Record<string, boolean>;
    /** Whether anybody in the club has a division, so sorting never changes the columns. */
    hasDivisions?: boolean;
}

export default function MembersTable({
    members,
    totalPages,
    total,
    extended = false,
    departures = {},
    weaponCards,
    hasDivisions = false,
}: Props) {
    const t = useTranslations();
    const access = useAccess();
    const deleteAction = createDeleteFormAction('members');
    const [filter] = useQueryStates({
        query: listMemberSearchParams.query,
        status: listMemberSearchParams.status,
        notes: listMemberSearchParams.notes,
        startsUp: listMemberSearchParams.startsUp,
        supervisor: listMemberSearchParams.supervisor,
    });
    const [sort] = useQueryState('sort', listMemberSearchParams.sort);
    const isSorted = (id: string) => sort?.[0]?.endsWith(id) ?? false;
    const bulk = useBulkEdit({
        area: 'members',
        isEnabled: extended,
        rows: members,
        total,
        filter,
        label: (member: TMemberDeserialized) => member.fullName ?? '',
    });

    const divisionsColumn: ColumnDef<TMemberDeserialized> = {
        accessorKey: 'divisions',
        meta: { mobileLabel: t('division.title.other'), hide: 1 } as any,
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

    const weaponColumn = (
        cards: Record<string, boolean>,
    ): ColumnDef<TMemberDeserialized> => ({
        id: 'weaponLicense',
        accessorFn: (row) => cards[String(row.id)],
        meta: {
            mobileLabel: t('member.permit.card'),
            keep: isSorted('weaponLicense'),
        } as any,
        header: ({ column }) =>
            extended ? (
                <HeaderSort
                    parser={listMemberSearchParams.sort}
                    columnId={column.id}
                    columnTitle={t('member.permit.card')}
                />
            ) : (
                t('member.permit.card')
            ),
        cell: ({ row }) => {
            const isYellow = row.getValue('weaponLicense');

            return (
                <TextCell>
                    {isYellow === undefined
                        ? '–'
                        : t(`member.permit.${isYellow ? 'yellow' : 'yes'}`)}
                </TextCell>
            );
        },
    });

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

                const notes = member.membership?.notes;

                return (
                    <span className="flex items-center gap-2">
                        <LinkCell
                            href={`/admin/members/${member.id}`}
                            title={member.fullName}
                        />
                        {(member as any).isRangeSupervisor && (
                            <ShieldCheck
                                role="img"
                                aria-label={t('supervisor.short')}
                                className={`h-4 w-4 shrink-0 ${(member as any).hasSupervisorProof ? 'text-green-700' : 'text-amber-600'}`}
                                data-cy="is-supervisor"
                            >
                                <title>
                                    {(member as any).hasSupervisorProof
                                        ? t('supervisor.short')
                                        : `${t('supervisor.short')}: ${t('supervisor.no_files')}`}
                                </title>
                            </ShieldCheck>
                        )}
                        {String(member.id) in departures && (
                            <DepartureBadge
                                informedOn={departures[String(member.id)]}
                            />
                        )}
                        {notes && (
                            <span
                                role="img"
                                title={`${t('membership.notes.label')}: ${notes}`}
                                aria-label={`${t('membership.notes.label')}: ${notes}`}
                                data-cy="has-notes"
                            >
                                <StickyNote className="h-4 w-4 shrink-0 text-amber-600" />
                            </span>
                        )}
                    </span>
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
            meta: {
                mobileLabel: t('membership.status.label'),
                keep: true,
            } as any,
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
        {
            accessorKey: 'ageClass',
            meta: { mobileLabel: t('member.age_class.label') } as any,
            header: t('member.age_class.label'),
            cell: ({ row }) => <AgeClassCell member={row.original} />,
        },
        {
            id: 'huntingLicense',
            accessorFn: (row) => (row as any).hasHuntingLicense,
            meta: {
                mobileLabel: t('member.has_hunting_license.label'),
                keep: isSorted('huntingLicense'),
            } as any,
            header: ({ column }) =>
                extended ? (
                    <HeaderSort
                        parser={listMemberSearchParams.sort}
                        columnId={column.id}
                        columnTitle={t('member.has_hunting_license.label')}
                    />
                ) : (
                    t('member.has_hunting_license.label')
                ),
            cell: ({ row }) => (
                <TextCell>
                    {row.getValue('huntingLicense')
                        ? t('member.permit.yes')
                        : '–'}
                </TextCell>
            ),
        },
        ...(weaponCards ? [weaponColumn(weaponCards)] : []),
        ...(hasDivisions ? [divisionsColumn] : []),
    ];

    return (
        <>
            {extended && (
                <>
                    <TableToolbarActions createHref="/admin/members/create" />
                    <TableSearch placeholder={t('member.search')} />
                    <div className="col-span-2 mb-2 flex flex-wrap gap-x-8 gap-y-2">
                        {may(access, 'view memberships') && (
                            <CheckboxFilter
                                name="notes"
                                label={t('membership.notes.has')}
                                help={t('membership.notes.has_help')}
                            />
                        )}
                        <CheckboxFilter
                            name="startsUp"
                            label={t('member.age_class.filter')}
                        />
                        <CheckboxFilter
                            name="supervisor"
                            label={t('supervisor.filter')}
                        />
                        <SortSelect hasCards={Boolean(weaponCards)} />
                    </div>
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
                {...bulk}
            />
        </>
    );
}
