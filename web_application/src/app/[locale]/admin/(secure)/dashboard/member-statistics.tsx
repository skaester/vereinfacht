import type { MemberStatistics } from '@/actions/members/record';
import ScrollFrame from '@/app/components/Table/ScrollFrame';
import Text from '@/app/components/Text/Text';
import { getTranslations } from 'next-intl/server';

export default async function MemberStatisticsTable({
    statistics,
}: {
    statistics: MemberStatistics;
}) {
    const t = await getTranslations('dashboard.members');
    const { rows, types } = statistics;
    const names = (['men', 'women', 'juniors', 'other'] as const).filter(
        (name) => name !== 'other' || rows.other.total > 0,
    );
    const cell = 'px-4 py-2.5 text-right tabular-nums';
    const line = (name: keyof typeof rows, className = '') => (
        <tr key={name} className={className} data-cy={`statistics-${name}`}>
            <th
                scope="row"
                className="px-4 py-2.5 text-left font-[inherit] md:sticky md:left-0 md:z-10 md:bg-white"
            >
                {t(name)}
            </th>
            {types.map(({ id }) => (
                <td key={id} className={cell}>
                    {rows[name].types[id] ?? 0}
                </td>
            ))}
            <td className={`${cell} font-semibold`}>{rows[name].total}</td>
        </tr>
    );

    return (
        <section
            className="shadow-card min-w-0 rounded-3xl bg-white p-6"
            data-cy="member-statistics"
        >
            <Text preset="headline" tag="h2">
                {t('title')}
            </Text>
            <ScrollFrame className="mt-3">
                <table className="text-textPrimary w-full border-collapse text-base">
                    <thead>
                        <tr className="text-textSecondary border-b border-slate-300 text-sm">
                            <td className="md:sticky md:left-0 md:z-10 md:bg-white" />
                            {types.map(({ id, title }) => (
                                <th
                                    key={id}
                                    scope="col"
                                    className={`${cell} font-medium`}
                                >
                                    {title}
                                </th>
                            ))}
                            <th scope="col" className={`${cell} font-medium`}>
                                {t('total')}
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                        {names.map((name) => line(name))}
                        {line(
                            'total',
                            'border-t-2 border-slate-400! font-semibold',
                        )}
                        {line('license', 'text-textSecondary')}
                    </tbody>
                </table>
            </ScrollFrame>
            <Text preset="body-sm" className="mt-3">
                {t('hint', { year: String(statistics.year) })}
            </Text>
        </section>
    );
}
