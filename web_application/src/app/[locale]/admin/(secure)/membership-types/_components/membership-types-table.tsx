'use client';

import { useLocale, useTranslations } from 'next-intl';
import { DataTable } from '@/app/components/Table/DataTable';
import HeaderSort from '@/app/components/Table/HeaderSort';
import TextCell from '@/app/components/Table/TextCell';
import { ResourceName } from '@/resources/resource';
import { TMembershipTypeDeserialized } from '@/types/resources';
import { createDeleteFormAction } from '@/utils/deleteActions';
import { htmlToText } from '@/utils/strings';
import { listMembershipTypesSearchParams } from '@/utils/search-params';
import { ColumnDef } from '@tanstack/react-table';
import TableToolbarActions from '../../components/TableToolbarActions';
import LinkCell from '@/app/components/Table/LinkCell';
import { saveTypeOrder } from '@/actions/members/record';
import { mayOpen } from '@/utils/may';
import { useAccess } from '../../components/AccessProvider';
import { useQueryState } from 'nuqs';
import { useEffect, useState, useTransition } from 'react';

interface Props {
    membershipTypes: TMembershipTypeDeserialized[];
    totalPages?: number;
    extended?: boolean;
}

export default function MembershipTypesTable({
    membershipTypes,
    totalPages,
    extended = false,
}: Props) {
    const t = useTranslations();
    const locale = useLocale();
    const deleteAction = createDeleteFormAction('membership-types');

    const access = useAccess();
    const canSort = extended && mayOpen(access, '/admin/membership-types/edit');
    const [sort] = useQueryState('sort', listMembershipTypesSearchParams.sort);
    const isSorted = !!sort?.length;
    const [rows, setRows] = useState(membershipTypes);
    const [error, setError] = useState('');
    const [isSaving, startSaving] = useTransition();
    useEffect(() => setRows(membershipTypes), [membershipTypes]);

    const onMove = (from: number, to: number) => {
        const next = [...rows];
        next.splice(to, 0, ...next.splice(from, 1));
        setRows(next);
        setError('');
        startSaving(async () => {
            const result = await saveTypeOrder(
                next.map(({ id }) => String(id)),
            ).catch(() => ({ error: t('order.failed') }));
            if (result.error) {
                setRows(rows);
                setError(result.error);
            }
        });
    };

    const columns: ColumnDef<TMembershipTypeDeserialized>[] = [
        {
            accessorKey: 'title',
            header: ({ column }) =>
                extended ? (
                    <HeaderSort
                        parser={listMembershipTypesSearchParams.sort}
                        columnId={column.id}
                        columnTitle={t('membership_type.title.label', {
                            count: 1,
                        })}
                    />
                ) : (
                    t('membership_type.title.label', { count: 1 })
                ),
            cell: ({ row }) => {
                const membershipType = row.original;
                const title =
                    membershipType.titleTranslations?.[locale] ||
                    membershipType.title;

                return (
                    <LinkCell
                        href={`/admin/membership-types/${membershipType.id}`}
                        title={title}
                    />
                );
            },
        },
        {
            accessorKey: 'description',
            meta: {
                mobileLabel: t('membership_type.description.label'),
            } as any,
            header: t('membership_type.description.label'),
            cell: ({ row }) => {
                const description =
                    row.original.descriptionTranslations?.[locale] ||
                    row.getValue('description');
                return <TextCell>{htmlToText(description)}</TextCell>;
            },
        },
        {
            accessorKey: 'monthlyFee',
            meta: {
                mobileLabel: t('membership_type.monthly_fee.label'),
                keep: true,
            } as any,
            header: t('membership_type.monthly_fee.label'),
            cell: ({ getValue, row }) => {
                const monthlyFee = getValue() as number;
                return (
                    <TextCell>
                        {monthlyFee.toLocaleString(locale, {
                            style: 'currency',
                            currency: 'EUR',
                        })}{' '}
                        {t(
                            `membership.per.${row.original.feeMonths || 1}` as 'membership.per.1',
                        )}
                    </TextCell>
                );
            },
        },
    ];

    return (
        <>
            {extended && (
                <TableToolbarActions createHref="/admin/membership-types/create" />
            )}
            <DataTable
                data={rows}
                columns={columns}
                resourceName={'membership-types' as ResourceName}
                totalPages={totalPages}
                canEdit={true}
                canView={true}
                deleteAction={deleteAction}
                order={
                    canSort && rows.length > 1
                        ? {
                              label: (row: TMembershipTypeDeserialized) =>
                                  row.titleTranslations?.[locale] ||
                                  row.title ||
                                  '',
                              disabled: isSorted || isSaving,
                              onMove,
                          }
                        : undefined
                }
                toolbar={
                    canSort &&
                    rows.length > 1 && (
                        <p
                            className={
                                error
                                    ? 'text-sm text-red-700'
                                    : 'text-textSecondary text-sm'
                            }
                            role="status"
                            data-cy="order-hint"
                        >
                            {error ||
                                t(
                                    isSorted
                                        ? 'order.sorted'
                                        : isSaving
                                          ? 'order.saving'
                                          : 'order.hint',
                                )}
                        </p>
                    )
                }
            />
        </>
    );
}
