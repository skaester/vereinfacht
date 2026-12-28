'use client';

import { useLocale, useTranslations } from 'next-intl';
import BelongsToManyCell from '@/app/components/Table/BelongsToManyCell';
import { DataTable } from '@/app/components/Table/DataTable';
import {
    TDivisionDeserialized,
    TMembershipTypeDeserialized,
} from '@/types/resources';
import { createDeleteFormAction } from '@/utils/deleteActions';
import { listDivisionSearchParams } from '@/utils/search-params';
import { ColumnDef } from '@tanstack/react-table';
import TableToolbarActions from '../../components/TableToolbarActions';
import LinkCell from '@/app/components/Table/LinkCell';

interface Props {
    divisions: TDivisionDeserialized[];
    totalPages: number;
    total?: number;
    extended?: boolean;
}

export default function DivisionsTable({
    divisions,
    totalPages,
    total,
    extended = false,
}: Props) {
    const t = useTranslations();
    const locale = useLocale();
    const deleteAction = createDeleteFormAction('divisions');

    const columns: ColumnDef<TDivisionDeserialized>[] = [
        {
            accessorKey: 'title',
            meta: { isMobileHeader: true } as any,
            header: t('division.title.label', { count: 1 }),
            cell: ({ row }) => {
                const division = row.original as TDivisionDeserialized;
                const title =
                    division.titleTranslations?.[locale] || division.title;

                return (
                    <LinkCell
                        href={`/admin/divisions/${row.original.id}`}
                        title={title}
                    />
                );
            },
        },
        ...(extended
            ? [
                  {
                      accessorKey: 'membershipTypes',
                      meta: {
                          mobileLabel: t('membership_type.title.other'),
                      } as any,
                      header: t('membership_type.title.other'),
                      cell: (cell: any) => {
                          const membershipTypes =
                              cell.getValue() as TMembershipTypeDeserialized[];

                          return (
                              <BelongsToManyCell
                                  truncate
                                  items={membershipTypes}
                                  basePath="/admin/membership-types"
                                  parentPath={`/admin/divisions/${cell.row.original.id}`}
                                  displayProperty="title"
                              />
                          );
                      },
                  },
              ]
            : []),
    ];

    return (
        <>
            {extended && (
                <TableToolbarActions createHref="/admin/divisions/create" />
            )}
            <DataTable
                sortParser={
                    extended ? listDivisionSearchParams.sort : undefined
                }
                data={divisions}
                columns={columns}
                resourceName={'divisions'}
                totalPages={totalPages}
                total={total}
                canEdit={true}
                canView={true}
                deleteAction={deleteAction}
            />
        </>
    );
}
