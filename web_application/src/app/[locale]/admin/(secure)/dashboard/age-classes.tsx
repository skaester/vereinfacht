import type { MemberStatistics } from '@/actions/members/record';
import ScrollFrame from '@/app/components/Table/ScrollFrame';
import Text from '@/app/components/Text/Text';
import { toGermanDate } from '@/utils/german-date';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';

const sides = ['active', 'passive'] as const;
const sexes = ['male', 'female'] as const;

export default async function AgeClasses({
    statistics: { ages, moved, year },
}: {
    statistics: MemberStatistics;
}) {
    const t = await getTranslations('dashboard.ages');
    const cell = 'px-4 py-2.5 text-center tabular-nums';
    const edge = 'border-l border-slate-400';
    const sum = (key: Exclude<keyof (typeof ages)[number], 'name'>) =>
        ages.reduce((total, row) => total + (row[key] ?? 0), 0);

    return (
        <section
            className="shadow-card min-w-0 rounded-3xl bg-white p-6 xl:col-span-2"
            data-cy="age-classes"
        >
            <Text preset="headline" tag="h2">
                {t('title', { year: String(year) })}
            </Text>
            <ScrollFrame className="mt-3">
                <table className="text-textPrimary w-full border-collapse text-base">
                    <thead className="text-textSecondary text-sm">
                        <tr>
                            <td className="md:sticky md:left-0 md:z-10 md:bg-white" />
                            {sides.map((side) => (
                                <th
                                    key={side}
                                    scope="colgroup"
                                    colSpan={2}
                                    className={`text-textPrimary px-4 pb-1 text-center font-semibold ${edge}`}
                                >
                                    {t(side)}
                                </th>
                            ))}
                            <td className={edge} />
                        </tr>
                        <tr className="border-b border-slate-300">
                            <th
                                scope="col"
                                className="px-4 py-2.5 text-left font-medium md:sticky md:left-0 md:z-10 md:bg-white"
                            >
                                {t('class')}
                            </th>
                            {sides.map((side) =>
                                sexes.map((sex, index) => (
                                    <th
                                        key={`${side}.${sex}`}
                                        scope="col"
                                        className={`${cell} w-[15%] font-medium ${index ? '' : edge}`}
                                    >
                                        {t(sex)}
                                    </th>
                                )),
                            )}
                            <th
                                scope="col"
                                className={`${cell} w-[15%] font-medium ${edge}`}
                            >
                                {t('total')}
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                        {ages.map((row) => (
                            <tr key={row.name} data-cy="age-class">
                                <th
                                    scope="row"
                                    className="px-4 py-2.5 text-left font-[inherit] md:sticky md:left-0 md:z-10 md:bg-white"
                                >
                                    {row.name || t('none')}
                                </th>
                                {sides.map((side) =>
                                    row.name ? (
                                        sexes.map((sex, index) => (
                                            <td
                                                key={`${side}.${sex}`}
                                                className={`${cell} ${index ? '' : edge}`}
                                            >
                                                {row[`${side}.${sex}`] ?? 0}
                                            </td>
                                        ))
                                    ) : (
                                        <td
                                            key={side}
                                            colSpan={2}
                                            className={`px-4 py-2.5 text-center tabular-nums ${edge}`}
                                        >
                                            {row[side] ?? 0}
                                        </td>
                                    ),
                                )}
                                <td className={`${cell} font-semibold ${edge}`}>
                                    {row.total}
                                </td>
                            </tr>
                        ))}
                        <tr className="border-t-2 border-slate-400! font-semibold">
                            <th
                                scope="row"
                                className="px-4 py-2.5 text-left md:sticky md:left-0 md:z-10 md:bg-white"
                            >
                                {t('total')}
                            </th>
                            {sides.map((side) => (
                                <td
                                    key={side}
                                    colSpan={2}
                                    className={`px-4 py-2.5 text-center tabular-nums ${edge}`}
                                >
                                    {sum(side) +
                                        sum(`${side}.male`) +
                                        sum(`${side}.female`)}
                                </td>
                            ))}
                            <td className={`${cell} ${edge}`}>
                                {sum('total')}
                            </td>
                        </tr>
                    </tbody>
                </table>
            </ScrollFrame>
            <Text preset="body-sm" className="mt-3">
                {t('hint')}
                {ages.some(({ name }) => !name) && ` ${t('none_hint')}`}
            </Text>
            {moved.length > 0 && (
                <div className="mt-4" data-cy="moved-members">
                    <Text preset="label">
                        {t('moved', { year: String(year) })}
                    </Text>
                    <ul className="mt-1 list-disc pl-5">
                        {moved.map(({ id, name, type, date }) => (
                            <li key={id}>
                                <Link
                                    className="underline"
                                    href={`/admin/members/${id}`}
                                >
                                    {name}
                                </Link>{' '}
                                ({type}, {toGermanDate(date)})
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    );
}
