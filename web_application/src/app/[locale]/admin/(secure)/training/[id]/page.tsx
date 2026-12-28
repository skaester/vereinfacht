import { getTrainingRecord } from '@/actions/club-areas';
import DateInput from '@/app/components/Input/DateInput';
import MessageBox from '@/app/components/MessageBox';
import Text from '@/app/components/Text/Text';
import { formatDate } from '@/utils/dates';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import DisciplineTable from '../discipline-table';

const button =
    'inline-flex h-10 cursor-pointer items-center rounded-lg border border-slate-500 bg-white px-4 font-medium hover:bg-slate-50';

export default async function Page({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const [{ id }, { from, to }, t] = await Promise.all([
        params,
        searchParams,
        getTranslations('training'),
    ]);
    const record = await getTrainingRecord(id, from, to);

    if ('error' in record) {
        return <MessageBox preset="error" message={record.error} />;
    }

    const { summary } = record;

    return (
        <section className="shadow-card col-span-2 max-w-4xl rounded-3xl bg-white p-6">
            <Text preset="headline" tag="h2">
                {record.name}
                {record.number
                    ? `, ${t('number', { number: String(record.number) })}`
                    : ''}
            </Text>
            {record.hunter && (
                <MessageBox
                    className="mt-3"
                    preset="hint"
                    message={t('no_proof')}
                />
            )}
            <div className="mt-4 flex flex-wrap gap-4 text-sm">
                {record.years.map((year) => (
                    <Link
                        key={year}
                        className="underline"
                        data-cy="record-year"
                        href={`/admin/training/${record.id}?from=${year}-01-01&to=${year}-12-31`}
                    >
                        {t('whole_year', { year: String(year) })}
                    </Link>
                ))}
            </div>
            <form className="mt-4 flex flex-wrap items-end gap-4">
                {(['from', 'to'] as const).map((name) => (
                    <label key={name} className="text-sm">
                        <span className="mb-1 block font-medium">
                            {t(name)}
                        </span>
                        <span className="relative block w-44">
                            <DateInput
                                key={record[name]}
                                id={name}
                                name={name}
                                defaultValue={record[name]}
                                className="h-10 w-full rounded-lg border border-slate-500 bg-white px-3"
                            />
                        </span>
                    </label>
                ))}
                <button className={button}>{t('show')}</button>
                <a
                    className={button}
                    href={`/api/print/training/${record.id}?from=${record.from}&to=${record.to}`}
                    target="_blank"
                    rel="noopener"
                    data-cy="training-print"
                >
                    {t('print')}
                </a>
            </form>
            <dl className="mt-5 grid w-fit grid-cols-[auto_1fr] gap-x-6 gap-y-1">
                {(['long', 'short', 'all'] as const).map(
                    (name) =>
                        summary[name] && (
                            <div key={name} className="contents">
                                <dt className="font-medium">
                                    {name === 'all'
                                        ? t('all')
                                        : t(`weapons.${name}`)}
                                </dt>
                                <dd data-cy={`training-${name}`}>
                                    {summary[name].days
                                        ? t('summary', summary[name])
                                        : t('no_day')}
                                </dd>
                            </div>
                        ),
                )}
            </dl>
            {record.entries.length > 0 && summary.all && (
                <div className="mt-5">
                    <DisciplineTable
                        disciplines={record.disciplines}
                        total={summary.all}
                    />
                </div>
            )}
            <ul className="mt-4 divide-y divide-slate-200 border-t border-slate-200">
                {record.entries.map((entry) => (
                    <li key={entry.id} className="flex gap-6 py-2">
                        <span className="w-28 tabular-nums">
                            {formatDate(entry.date, 'de')}
                        </span>
                        <span className="flex-1">
                            {entry.discipline}, {t(`weapons.${entry.weapon}`)},{' '}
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
                                : t('shots_count', { count: entry.shots })}
                        </span>
                    </li>
                ))}
                {!record.entries.length && (
                    <li className="text-textSecondary py-2">{t('empty')}</li>
                )}
            </ul>
            <Link
                className="mt-4 inline-block underline"
                href="/admin/training"
            >
                {t('back')}
            </Link>
        </section>
    );
}
