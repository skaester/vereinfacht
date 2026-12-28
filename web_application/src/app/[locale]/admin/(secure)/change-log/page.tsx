import { getChangeLog } from '@/actions/club-areas';
import MessageBox from '@/app/components/MessageBox';
import ScrollFrame from '@/app/components/Table/ScrollFrame';
import Text from '@/app/components/Text/Text';
import { getPermissions } from '@/tools/access';
import { may } from '@/utils/may';
import { sortBy } from '@/utils/sort';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import ClearButton from './clear-button';
import SortColumn from './sort-column';

export default async function Page({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const { search, member, page, sort: wanted = '' } = await searchParams;
    const t = await getTranslations('change_log');
    const sort = /^-?(when|who|what|field|old|new)$/.test(wanted)
        ? wanted
        : undefined;
    const names = t.raw('fields') as Record<string, string>;
    const fields = sort?.endsWith('field')
        ? sortBy(Object.keys(names), (key) => names[key]).join(',')
        : undefined;
    const [result, access] = await Promise.all([
        getChangeLog({ search, member, page, sort, fields }),
        getPermissions(),
    ]);

    if ('error' in result) {
        return <MessageBox preset="error" message={result.error} />;
    }

    const to = (next: number) =>
        `/admin/change-log?${new URLSearchParams({
            ...(search ? { search } : {}),
            ...(member ? { member } : {}),
            ...(sort ? { sort } : {}),
            page: String(next),
        })}`;
    const when = new Intl.DateTimeFormat('de-DE', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Europe/Berlin',
    });
    const cell = 'px-3 py-2.5 text-left align-top';
    const sticky = 'md:sticky md:left-0 md:z-10 md:bg-white';

    return (
        <section className="shadow-card col-span-2 min-w-0 rounded-3xl bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <Text className="min-w-60 flex-1">{t('help')}</Text>
                {result.mayClear && <ClearButton />}
            </div>
            <form className="mt-4 flex flex-wrap items-center gap-3">
                <input
                    type="search"
                    name="search"
                    defaultValue={search}
                    placeholder={t('search')}
                    aria-label={t('search')}
                    className="h-10 w-80 max-w-full rounded-lg border border-slate-500 bg-white px-3"
                />
                <button className="h-10 cursor-pointer rounded-lg border border-slate-500 bg-white px-4 font-medium hover:bg-slate-50">
                    {t('search_button')}
                </button>
                {sort && <input type="hidden" name="sort" value={sort} />}
                {(search || member) && (
                    <Link className="underline" href="/admin/change-log">
                        {t('all')}
                    </Link>
                )}
            </form>
            <ScrollFrame className="mt-4">
                <table className="w-full min-w-[52rem] border-collapse text-base">
                    <thead className="text-textSecondary border-b border-slate-300 text-sm">
                        <tr>
                            {(
                                [
                                    'when',
                                    'who',
                                    'what',
                                    'field',
                                    'old',
                                    'new',
                                ] as const
                            ).map((name) => {
                                const state =
                                    sort === name
                                        ? 'ascending'
                                        : sort === `-${name}`
                                          ? 'descending'
                                          : undefined;
                                return (
                                    <th
                                        key={name}
                                        className={`${cell} ${name === 'what' ? sticky : ''}`}
                                        scope="col"
                                        aria-sort={state}
                                    >
                                        <span className="flex items-center gap-x-1 whitespace-nowrap">
                                            {t(name)}
                                            <SortColumn
                                                name={name}
                                                label={t(name)}
                                                state={state}
                                            />
                                        </span>
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                        {result.entries.map((entry) => (
                            <tr key={entry.id} data-cy="change">
                                <td className={`${cell} whitespace-nowrap`}>
                                    {when.format(new Date(entry.at))}
                                </td>
                                <td className={cell}>{entry.by}</td>
                                <td className={`${cell} ${sticky}`}>
                                    {entry.memberId &&
                                    may(access, 'view members') ? (
                                        <Link
                                            className="underline"
                                            href={`/admin/members/${entry.memberId}`}
                                        >
                                            {entry.subject}
                                        </Link>
                                    ) : (
                                        entry.subject
                                    )}
                                </td>
                                <td className={cell}>
                                    {t.has(`fields.${entry.field}` as never)
                                        ? t(`fields.${entry.field}` as never)
                                        : entry.field}
                                </td>
                                <td className={`${cell} break-words`}>
                                    {entry.old ?? '–'}
                                </td>
                                <td className={`${cell} break-words`}>
                                    {entry.new ?? '–'}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {!result.entries.length && (
                    <Text className="py-4">{t('empty')}</Text>
                )}
            </ScrollFrame>
            {result.pages > 1 && (
                <nav className="mt-4 flex items-center gap-4">
                    {result.page > 1 && (
                        <Link className="underline" href={to(result.page - 1)}>
                            {t('previous')}
                        </Link>
                    )}
                    <span>
                        {t('page', { page: result.page, pages: result.pages })}
                    </span>
                    {result.page < result.pages && (
                        <Link className="underline" href={to(result.page + 1)}>
                            {t('next')}
                        </Link>
                    )}
                </nav>
            )}
        </section>
    );
}
