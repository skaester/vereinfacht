'use client';
import { useTranslations, useLocale } from 'next-intl';

import { statementTypeOptions } from '@/actions/statements/list.schema';
import BadgeCount from '@/app/components/Table/BadgeCount';
import CurrencyCell from '@/app/components/Table/CurrencyCell';
import { DataTable } from '@/app/components/Table/DataTable';
import TextCell from '@/app/components/Table/TextCell';
import { Badge } from '@/app/components/ui/badge';
import { ResourceName } from '@/resources/resource';
import { TStatementDeserialized } from '@/types/resources';
import { formatDate } from '@/utils/dates';
import { listStatementSearchParams } from '@/utils/search-params';
import { ColumnDef } from '@tanstack/react-table';
import { useQueryState } from 'nuqs';
import { AssignmentBadge } from '@/app/components/AssignmentsBadge';
import LinkCell from '@/app/components/Table/LinkCell';

interface StatementsListProps {
    statements: TStatementDeserialized[];
    totalPages: number;
    total?: number;
}

export default function StatementsTable({
    statements,
    totalPages,
    total,
}: StatementsListProps) {
    const [accountId] = useQueryState('accountId');
    const t = useTranslations();
    const locale = useLocale();

    const columns: ColumnDef<TStatementDeserialized>[] = [
        {
            accessorKey: 'title',
            header: t('statement.title.label'),
            meta: {
                mobileLabel: t('statement.title.label'),
            } as any,
            cell: ({ row }) => {
                const statement = row.original as TStatementDeserialized;

                return (
                    <LinkCell
                        href={`/admin/finances/statements/${statement.id}`}
                        title={statement.title}
                    />
                );
            },
        },
        {
            accessorKey: 'transactions',
            meta: {
                mobileLabel: t('statement.type.label'),
                sortKey: 'statementType',
            } as any,
            header: t('statement.type.label'),
            cell: ({ row }) => {
                const transactionCount =
                    (row.getValue('transactions') as any[])?.length || 0;
                return (
                    <div className="relative block w-fit">
                        {row.original.statementType === 'collective' ? (
                            <>
                                <Badge
                                    variant="primary"
                                    className="bg-blue-50 text-blue-700 hover:bg-blue-50"
                                >
                                    {t('statement.type.collective')}
                                </Badge>
                                <BadgeCount count={transactionCount} />
                            </>
                        ) : (
                            <Badge variant="muted">
                                {t('statement.type.individual')}
                            </Badge>
                        )}
                    </div>
                );
            },
        },
        {
            accessorKey: 'date',
            meta: {
                mobileLabel: t('statement.date.label'),
            } as any,
            header: t('statement.date.label'),
            cell: ({ row }) => (
                <TextCell>
                    {formatDate(row.getValue('date'), locale, 'dd.MM.yyyy')}
                </TextCell>
            ),
        },
        {
            accessorKey: 'status',
            meta: {
                mobileLabel: t('transaction.status.label'),
            } as any,
            header: t('transaction.status.label'),
            cell: ({ row }) => {
                const status = row.getValue<string | null>('status');

                if (!status) return <TextCell>–</TextCell>;

                return (
                    <AssignmentBadge
                        status={status}
                        label={t(`transaction.status.${status}`)}
                    />
                );
            },
        },
        {
            accessorKey: 'financeAccount.title',
            meta: {
                mobileLabel: t('finance_account.title.one'),
                sortKey: 'financeAccount',
            } as any,
            header: () => (
                <span className={accountId !== null ? 'text-slate-900' : ''}>
                    {t('finance_account.title.one')}
                </span>
            ),
            cell: ({ row }) => (
                <TextCell>{row.getValue('financeAccount_title')}</TextCell>
            ),
        },
        {
            accessorKey: 'amount',
            meta: {
                mobileLabel: t('statement.amount.label'),
            } as any,
            header: t('statement.amount.label'),
            cell: ({ row }) => <CurrencyCell value={row.getValue('amount')} />,
        },
    ];

    return (
        <DataTable
            sortParser={listStatementSearchParams.sort}
            className="min-w-0 flex-1"
            data={statements}
            columns={columns}
            resourceName={'finances/statements' as ResourceName}
            totalPages={totalPages}
            total={total}
            filters={[
                {
                    type: 'select',
                    key: 'statementType',
                    label: t('statement.type.label'),
                    parser: listStatementSearchParams.statementType,
                    options: statementTypeOptions.map((value) => ({
                        value,
                        label: t(`statement.type.${value}`),
                    })),
                },
            ]}
            canEdit={(statement) =>
                statement.financeAccount?.accountType === 'cash_box'
            }
            canView={true}
            defaultColumn={{
                size: 150,
                enableResizing: false,
            }}
        />
    );
}
