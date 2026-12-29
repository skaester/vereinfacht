import Text from '@/app/components/Text/Text';
import type { YearSummary as Summary } from '@/tools/business-year';
import { formatDate } from '@/utils/dates';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';

const euro = (cents: number) =>
    new Intl.NumberFormat('de-DE', {
        style: 'currency',
        currency: 'EUR',
    }).format(cents / 100);

export default async function YearSummary({ summary }: { summary: Summary }) {
    const t = await getTranslations('dashboard.year');
    const { year, fees, collected, open, donations, sums } = summary;
    const people = (count: number) => t('members', { count });
    const before = (cents: number) =>
        t('before', { year: year - 1, amount: euro(cents) });
    const tiles: [string, number, string, string][] = [
        ...(fees
            ? ([['due', fees.cents, people(fees.members), 'memberships']] as [
                  string,
                  number,
                  string,
                  string,
              ][])
            : []),
        [
            'collected',
            collected.cents,
            fees?.next && collected.cents === 0
                ? t('next', { date: formatDate(fees.next, 'de') })
                : people(collected.members),
            'tools/debit',
        ],
        ...(open
            ? ([['open', open.cents, people(open.members), 'tools/open']] as [
                  string,
                  number,
                  string,
                  string,
              ][])
            : []),
        [
            'donations',
            donations.cents,
            before(donations.before),
            'tools/donation',
        ],
        ...(sums
            ? ([
                  [
                      'income',
                      sums.now.income,
                      before(sums.before.income),
                      'finances/receipts?receiptType=income',
                  ],
                  [
                      'expense',
                      sums.now.expense,
                      before(sums.before.expense),
                      'finances/receipts?receiptType=expense',
                  ],
              ] as [string, number, string, string][])
            : []),
    ];

    return (
        <section
            className="shadow-card min-w-0 rounded-3xl bg-white p-6 xl:col-span-2"
            data-cy="year-summary"
        >
            <Text preset="headline" tag="h2">
                {t('title', { year })}
            </Text>
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]">
                {tiles.map(([name, cents, hint, href]) => (
                    <li key={name} className="min-w-0">
                        <Link
                            href={`/admin/${href}`}
                            className="block h-full rounded-2xl border border-slate-200 px-3 py-3 hover:border-slate-400 sm:px-4"
                            data-cy={`year-${name}`}
                        >
                            <span className="text-textSecondary block text-sm">
                                {t(name as 'due')}
                            </span>
                            <span className="text-textPrimary block text-xl font-semibold tabular-nums sm:text-2xl">
                                {euro(cents)}
                            </span>
                            <span className="text-textSecondary block text-sm">
                                {hint}
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
            <p className="text-textSecondary mt-3 text-sm">
                {t(fees ? 'hint' : 'hint_before')}
            </p>
        </section>
    );
}
