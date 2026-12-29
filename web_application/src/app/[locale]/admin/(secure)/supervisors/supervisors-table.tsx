'use client';

import type { Supervisor } from '@/actions/supervisors';
import { DataTable } from '@/app/components/Table/DataTable';
import LinkCell from '@/app/components/Table/LinkCell';
import type { TableFilter } from '@/app/components/Table/TableFilters';
import TextCell from '@/app/components/Table/TextCell';
import Text from '@/app/components/Text/Text';
import { Button } from '@/app/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/app/components/ui/dialog';
import type { ResourceName } from '@/resources/resource';
import { formatDate } from '@/utils/dates';
import { listSupervisorSearchParams } from '@/utils/search-params';
import type { ColumnDef } from '@tanstack/react-table';
import { FileTextIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { stateOf } from './state';
import SupervisorDetails from './supervisor-details';

interface Props {
    members: Supervisor[];
    total: number;
    totalPages: number;
    mayChange: boolean;
    mayAdd: boolean;
    seesMembers: boolean;
}

export default function SupervisorsTable({
    members,
    total,
    totalPages,
    mayChange,
    mayAdd,
    seesMembers,
}: Props) {
    const t = useTranslations('supervisor');
    const router = useRouter();
    const [edited, setEdited] = useState<Supervisor | null>(null);

    const columns: ColumnDef<Supervisor>[] = [
        {
            accessorKey: 'name',
            header: t('column.name'),
            meta: { mobileLabel: t('column.name') } as any,
            cell: ({ row: { original } }) =>
                seesMembers ? (
                    <LinkCell
                        href={`/admin/members/${original.id}`}
                        title={original.name}
                    />
                ) : (
                    <TextCell className="font-medium">{original.name}</TextCell>
                ),
        },
        {
            accessorKey: 'number',
            header: t('column.number'),
            meta: { mobileLabel: t('column.number') } as any,
            cell: ({ row }) => (
                <TextCell>{row.original.number ?? '–'}</TextCell>
            ),
        },
        {
            accessorKey: 'issuedAt',
            header: t('column.issuedAt'),
            meta: { mobileLabel: t('column.issuedAt') } as any,
            cell: ({ row: { original } }) => (
                <TextCell>
                    {original.issuedAt
                        ? formatDate(original.issuedAt, 'de')
                        : '–'}
                </TextCell>
            ),
        },
        {
            accessorKey: 'validUntil',
            header: t('column.validUntil'),
            meta: { mobileLabel: t('column.validUntil') } as any,
            cell: ({ row: { original } }) => {
                const state = stateOf(original);
                const date =
                    original.validUntil &&
                    formatDate(original.validUntil, 'de');

                return (
                    <TextCell
                        className={
                            state === 'expired'
                                ? 'text-red-600'
                                : state === 'ending'
                                  ? 'text-amber-900'
                                  : ''
                        }
                    >
                        {!date
                            ? t('unlimited')
                            : state === 'expired'
                              ? t('expired_on', { date })
                              : state === 'ending'
                                ? t('ending_on', { date })
                                : date}
                    </TextCell>
                );
            },
        },
        {
            accessorKey: 'files',
            header: t('column.files'),
            meta: { mobileLabel: t('column.files') } as any,
            cell: ({ row: { original } }) =>
                original.files.length ? (
                    <ul>
                        {original.files.map((file) => (
                            <li key={file.id}>
                                <a
                                    className="inline-flex items-center gap-2 underline"
                                    href={`/api/supervisors/${original.id}/proofs/${file.id}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    data-cy="supervisor-file"
                                >
                                    <FileTextIcon className="text-textSecondary h-4 w-4 shrink-0" />
                                    <span className="max-w-60 truncate">
                                        {file.name}
                                    </span>
                                </a>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-sm whitespace-nowrap text-amber-900">
                        {t('no_files')}
                    </span>
                ),
        },
    ];
    const filters: TableFilter[] = [
        {
            type: 'check',
            key: 'missing',
            label: t('filter_missing'),
            parser: listSupervisorSearchParams.missing,
        },
        {
            type: 'check',
            key: 'expired',
            label: t('filter_expired'),
            parser: listSupervisorSearchParams.expired,
        },
    ];

    function close() {
        setEdited(null);
        // Uploads and deletions change the row as well
        router.refresh();
    }

    return (
        <>
            {mayAdd && (
                <p className="text-textSecondary col-span-2 mb-3 text-sm">
                    {t('add')}{' '}
                    <Link className="underline" href="/admin/members">
                        {t('to_members')}
                    </Link>
                </p>
            )}
            <DataTable
                data={members as any[]}
                columns={columns as any}
                resourceName={'supervisors' as ResourceName}
                sortParser={listSupervisorSearchParams.sort}
                search={t('search')}
                filters={filters}
                defaultSort={t('column.name')}
                total={total}
                totalPages={totalPages}
                canEdit={mayChange}
                onEdit={(row) => setEdited(row as unknown as Supervisor)}
            />
            <Dialog open={!!edited} onOpenChange={(open) => !open && close()}>
                <DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle asChild>
                            <Text preset="headline">{edited?.name}</Text>
                        </DialogTitle>
                        <DialogDescription className="sr-only">
                            {t('is')}
                        </DialogDescription>
                    </DialogHeader>
                    {edited && (
                        <SupervisorDetails
                            initial={edited}
                            mayChange={mayChange}
                        />
                    )}
                    <DialogFooter>
                        <Button
                            type="button"
                            onClick={close}
                            data-cy="supervisor-close"
                        >
                            {t('close')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
