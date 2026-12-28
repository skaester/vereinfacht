import { getTrainingYear } from '@/actions/club-areas';
import MessageBox from '@/app/components/MessageBox';
import Text from '@/app/components/Text/Text';
import { formatDate, today } from '@/utils/dates';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import DisciplineTable from '../discipline-table';

export default async function Page({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const asked = (await searchParams).year ?? '';
    const year = Number(/^20\d\d$/.test(asked) ? asked : today().slice(0, 4));
    const [result, t] = await Promise.all([
        getTrainingYear(year),
        getTranslations('training'),
    ]);

    if ('error' in result) {
        return <MessageBox preset="error" message={result.error} />;
    }

    return (
        <section className="shadow-card col-span-2 max-w-4xl min-w-0 rounded-3xl bg-white p-6">
            <div className="flex flex-wrap items-center gap-3">
                {Array.from(new Set([...result.years, year]))
                    .sort((a, b) => b - a)
                    .map((item) => (
                        <Link
                            key={item}
                            href={`/admin/training/year?year=${item}`}
                            aria-current={item === year ? 'page' : undefined}
                            className={`rounded-lg border px-4 py-2 font-medium ${
                                item === year
                                    ? 'bg-btnBgPrimary border-transparent text-white'
                                    : 'border-slate-500'
                            }`}
                        >
                            {item}
                        </Link>
                    ))}
                {result.shooters.length > 0 && (
                    <a
                        className="rounded-lg border border-slate-500 px-4 py-2 font-medium"
                        href={`/api/print/training/year/${year}`}
                        target="_blank"
                        rel="noopener"
                        data-cy="year-print"
                    >
                        {t('year_print')}
                    </a>
                )}
            </div>
            <Text preset="headline" tag="h2" className="mt-6">
                {t('year_title', {
                    year: String(year),
                    count: result.shooters.length,
                })}
            </Text>
            {result.shooters.length ? (
                <p className="mt-2">
                    {t('shots_count', { count: result.total.shots })}
                    {result.total.missing > 0 &&
                        ` (${t('missing', { count: result.total.missing })})`}
                </p>
            ) : (
                <p className="text-textSecondary mt-3">{t('year_empty')}</p>
            )}
            <div className="mt-6 divide-y divide-slate-200 border-t border-slate-200">
                {result.shooters.map((shooter) => (
                    <details key={shooter.id} data-cy="shooter">
                        <summary className="cursor-pointer py-3">
                            <span className="ml-2 font-medium">
                                {shooter.name}
                            </span>{' '}
                            <span className="text-textSecondary text-sm">
                                {shooter.number
                                    ? `${t('number', { number: String(shooter.number) })} · `
                                    : ''}
                                {t('days_count', {
                                    count: shooter.total.days,
                                })}
                                {' · '}
                                {t('shots_count', {
                                    count: shooter.total.shots,
                                })}
                            </span>
                        </summary>
                        <div className="flex flex-col gap-5 pb-5 pl-6">
                            <DisciplineTable
                                disciplines={shooter.disciplines}
                                total={shooter.total}
                            />
                            <ul className="divide-y divide-slate-200 border-y border-slate-200">
                                {shooter.entries.map((entry) => (
                                    <li
                                        key={entry.id}
                                        className="flex gap-4 py-1.5"
                                    >
                                        <span className="w-24 shrink-0 tabular-nums">
                                            {formatDate(entry.date, 'de')}
                                        </span>
                                        <span className="flex-1">
                                            {entry.discipline},{' '}
                                            {t(`kinds.${entry.kind}`)}
                                            {entry.result && (
                                                <span className="block text-sm">
                                                    {entry.result}
                                                </span>
                                            )}
                                        </span>
                                        <span className="text-right tabular-nums">
                                            {entry.shots === null
                                                ? '–'
                                                : t('shots_count', {
                                                      count: entry.shots,
                                                  })}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                            <Link
                                className="w-fit text-sm underline"
                                href={`/admin/training/${shooter.id}?from=${year}-01-01&to=${year}-12-31`}
                            >
                                {t('to_record')}
                            </Link>
                        </div>
                    </details>
                ))}
            </div>
            <Link
                className="mt-4 inline-block underline"
                href="/admin/training"
            >
                {t('back')}
            </Link>
        </section>
    );
}
