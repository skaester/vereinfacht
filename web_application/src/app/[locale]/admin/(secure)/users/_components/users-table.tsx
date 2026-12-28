'use client';
import { useTranslations } from 'next-intl';
import { roleName } from '@/utils/role-name';

import { DataTable } from '@/app/components/Table/DataTable';
import HeaderSort from '@/app/components/Table/HeaderSort';
import TextCell from '@/app/components/Table/TextCell';
import { ResourceName } from '@/resources/resource';
import { TUserDeserialized } from '@/types/resources';
import { createDeleteFormAction } from '@/utils/deleteActions';
import { listUserSearchParams } from '@/utils/search-params';
import { ColumnDef } from '@tanstack/react-table';
import DateField from '../../components/Fields/Detail/DateField';
import TableToolbarActions from '../../components/TableToolbarActions';
import { Badge } from '@/app/components/ui/badge';
import LinkCell from '@/app/components/Table/LinkCell';

const formatLogin = (value: string) =>
    new Date(value).toLocaleString('de-DE', {
        timeZone: 'Europe/Berlin',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

interface Props {
    users: TUserDeserialized[];
}

export default function UsersTable({ users }: Props) {
    const t = useTranslations();
    const deleteAction = createDeleteFormAction('users');

    const columns: ColumnDef<TUserDeserialized>[] = [
        {
            accessorKey: 'name',
            header: ({ column }) => (
                <HeaderSort
                    parser={listUserSearchParams.sort}
                    columnId={column.id}
                    columnTitle={t('user.title.label')}
                />
            ),
            cell: ({ row }) => {
                const user = row.original;

                return (
                    <LinkCell
                        href={`/admin/users/${user.id}`}
                        title={user.name}
                    />
                );
            },
        },
        {
            accessorKey: 'email',
            meta: {
                mobileLabel: t('general.email'),
            } as any,
            header: t('general.email'),
            cell: ({ row }) => <TextCell>{row.getValue('email')}</TextCell>,
        },
        {
            accessorKey: 'role',
            header: t('role.title.other'),
            meta: {
                mobileLabel: t('role.title.other'),
            } as any,
            cell: ({ row }) => {
                const roles = row.original.roles as
                    { name: string }[] | undefined;

                if (!roles?.length) {
                    return <TextCell>–</TextCell>;
                }

                return (
                    <div className="flex flex-wrap gap-2">
                        {roles.map((role) => (
                            <Badge
                                key={role.name}
                                variant={
                                    role.name === 'club admin'
                                        ? 'secondary'
                                        : 'default'
                                }
                            >
                                {roleName(role)}
                            </Badge>
                        ))}
                    </div>
                );
            },
        },
        {
            accessorKey: 'lastLoginAt',
            header: ({ column }) => (
                <HeaderSort
                    parser={listUserSearchParams.sort}
                    columnId={column.id}
                    columnTitle={t('user.last_login')}
                />
            ),
            meta: {
                mobileLabel: t('user.last_login'),
            } as any,
            cell: ({ row }) => {
                const { lastLoginAt } = row.original as {
                    lastLoginAt?: string | null;
                };

                return (
                    <TextCell>
                        {lastLoginAt
                            ? formatLogin(lastLoginAt)
                            : t('user.never')}
                    </TextCell>
                );
            },
        },
        {
            accessorKey: 'createdAt',
            header: t('general.created_at'),
            meta: {
                mobileLabel: t('general.created_at'),
            } as any,
            cell: ({ row }) => <DateField value={row.getValue('createdAt')} />,
        },
        {
            accessorKey: 'updatedAt',
            header: t('general.updated_at'),
            meta: {
                mobileLabel: t('general.updated_at'),
            } as any,
            cell: ({ row }) => <DateField value={row.getValue('updatedAt')} />,
        },
    ];

    return (
        <>
            <TableToolbarActions createHref="/admin/users/create/" />
            <DataTable
                data={users}
                columns={columns}
                resourceName={'users' as ResourceName}
                canView={true}
                canEdit={true}
                deleteAction={deleteAction}
            />
        </>
    );
}
