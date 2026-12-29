'use client';

import {
    deleteFormerMembers,
    getCleanup,
    keepFormerMember,
    saveCleanupYears,
    type Cleanup,
    type FormerMember,
} from '@/actions/cleanup';
import MessageBox from '@/app/components/MessageBox';
import Text from '@/app/components/Text/Text';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState, useTransition, type ReactNode } from 'react';
import FormerTable from './former-table';

const card = 'shadow-card rounded-3xl bg-white p-6';
const linkButton =
    'cursor-pointer text-sm text-blue-600 underline disabled:opacity-50';
const NAMES = 10;

export default function CleanupLists({
    initial,
    links,
}: {
    initial: Cleanup;
    links: { claim: string; weapon: string };
}) {
    const t = useTranslations('cleanup');
    const [cleanup, setCleanup] = useState(initial);
    const [years, setYears] = useState(String(initial.years));
    const [selected, setSelected] = useState<string[]>([]);
    const [error, setError] = useState('');
    const [done, setDone] = useState('');
    const [isSaved, setIsSaved] = useState(false);
    const [isBusy, start] = useTransition();
    const { due, kept, undated, later } = cleanup;
    // Whoever is no longer suggested cannot stay chosen
    const chosen = due.filter(
        ({ id, blocks }) => selected.includes(id) && !blocks.length,
    );
    const thisYear = new Date().getFullYear();

    function run(action: () => Promise<Cleanup | { error: string }>) {
        setError('');
        setDone('');
        setIsSaved(false);

        return new Promise<Cleanup | null>((resolve) =>
            start(async () => {
                const result = await action();
                if ('error' in result) {
                    setError(result.error);
                    resolve(null);
                } else {
                    setCleanup(result);
                    resolve(result);
                }
            }),
        );
    }

    async function saveYears() {
        const result = await run(() => saveCleanupYears(Number(years)));
        if (result) {
            setYears(String(result.years));
            setIsSaved(true);
        }
    }

    function remove() {
        const names = chosen
            .slice(0, NAMES)
            .map(
                ({ name, number }) =>
                    `• ${name}${number ? ` (${number})` : ''}`,
            );
        if (chosen.length > NAMES) {
            names.push(t('confirm_more', { count: chosen.length - NAMES }));
        }
        const question = [
            t('confirm', { count: chosen.length }),
            names.join('\n'),
            t('confirm_end'),
        ].join('\n\n');
        if (!window.confirm(question)) return;

        setError('');
        setDone('');
        setIsSaved(false);
        start(async () => {
            const result = await deleteFormerMembers(
                chosen.map(({ id }) => id),
            );
            if ('error' in result) {
                setError(result.error);
                return;
            }
            const next = await getCleanup();
            if (!('error' in next)) setCleanup(next);
            setSelected([]);
            setDone(
                [
                    t('deleted', { count: result.count }),
                    result.skipped
                        ? t('skipped', { count: result.skipped })
                        : '',
                ]
                    .filter(Boolean)
                    .join(' '),
            );
            setError(
                [
                    result.partialError
                        ? t('partly', { error: result.partialError })
                        : '',
                    result.hasLeftovers ? t('leftovers') : '',
                ]
                    .filter(Boolean)
                    .join(' '),
            );
        });
    }

    const bold = (chunks: string) =>
        chunks
            .split('**')
            .map((part, index): ReactNode =>
                index % 2 ? <strong key={index}>{part}</strong> : part,
            );
    const keepButton = (item: FormerMember, keep: boolean) => (
        <button
            type="button"
            className={linkButton}
            disabled={isBusy}
            data-cy={keep ? 'cleanup-keep' : 'cleanup-unkeep'}
            onClick={() => run(() => keepFormerMember(item.id, keep))}
        >
            {t(keep ? 'keep' : 'unkeep')}
        </button>
    );

    return (
        <div className="col-span-2 flex max-w-6xl flex-col gap-6">
            <section className={card}>
                <Text preset="headline" tag="h2">
                    {t('period')}
                </Text>
                <form
                    className="mt-4 flex flex-wrap items-center gap-3"
                    onSubmit={(event) => {
                        event.preventDefault();
                        saveYears();
                    }}
                >
                    <span>{t('years_before')}</span>
                    <input
                        type="number"
                        min={1}
                        max={99}
                        step={1}
                        required
                        value={years}
                        aria-label={t('years_label')}
                        data-cy="cleanup-years"
                        className="h-10 w-20 rounded-lg border border-slate-500 bg-white px-3"
                        onChange={({ target }) => {
                            setYears(target.value);
                            setIsSaved(false);
                        }}
                    />
                    <span>{t('years_after')}</span>
                    <button
                        type="submit"
                        className="h-10 cursor-pointer rounded-lg bg-blue-600 px-4 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                        disabled={isBusy || Number(years) === cleanup.years}
                        data-cy="cleanup-years-save"
                    >
                        {t('save')}
                    </button>
                    <span role="status" className="text-sm text-green-700">
                        {isSaved ? t('saved') : ''}
                    </span>
                </form>
                <Text preset="body-sm" className="mt-3">
                    {t('years_help', {
                        left: String(thisYear),
                        from: String(thisYear + cleanup.years + 1),
                    })}
                </Text>
            </section>

            {error && <MessageBox preset="error" message={error} />}

            <section className={card} data-cy="cleanup-due">
                <Text preset="headline" tag="h2">
                    {t('due', {
                        count: due.filter(({ blocks }) => !blocks.length)
                            .length,
                    })}
                </Text>
                <Text className="mt-2">{t('due_help')}</Text>
                <p
                    role="status"
                    className={done ? 'mt-3 text-green-700' : ''}
                    data-cy="cleanup-done"
                >
                    {done}
                </p>
                {due.length > 0 && (
                    <>
                        <FormerTable
                            items={due}
                            links={links}
                            isBusy={isBusy}
                            selection={{
                                chosen: chosen.map(({ id }) => id),
                                onChange: setSelected,
                            }}
                            action={(item) => keepButton(item, true)}
                        />
                        <button
                            type="button"
                            className="mt-4 h-10 cursor-pointer rounded-lg border border-red-600 bg-white px-4 font-medium text-red-600 hover:bg-red-50 disabled:cursor-default disabled:opacity-50"
                            disabled={isBusy || !chosen.length}
                            data-cy="cleanup-delete"
                            onClick={remove}
                        >
                            {t('delete', { count: chosen.length })}
                        </button>
                    </>
                )}
            </section>

            {later.length > 0 && (
                <section className={card} data-cy="cleanup-later">
                    <Text preset="headline" tag="h2">
                        {t('later', { count: later.length })}
                    </Text>
                    <Text className="mt-2">{t('later_help')}</Text>
                    <FormerTable
                        items={later}
                        links={links}
                        keys={['name', 'number', 'left', 'dueFrom', 'state']}
                        action={(item) => keepButton(item, true)}
                    />
                </section>
            )}

            {undated.length > 0 && (
                <section className={card} data-cy="cleanup-undated">
                    <Text preset="headline" tag="h2">
                        {t('undated')}
                    </Text>
                    <Text className="mt-2">{t('undated_help')}</Text>
                    <FormerTable
                        items={undated}
                        links={links}
                        keys={['name', 'number']}
                        action={({ id }) => (
                            <Link
                                className={linkButton}
                                href={`/admin/members/edit/${id}`}
                            >
                                {t('add_date')}
                            </Link>
                        )}
                    />
                </section>
            )}

            {kept.length > 0 && (
                <section className={card} data-cy="cleanup-kept">
                    <Text preset="headline" tag="h2">
                        {t('kept')}
                    </Text>
                    <Text className="mt-2">{t('kept_help')}</Text>
                    <FormerTable
                        items={kept}
                        links={links}
                        keys={['name', 'number', 'left']}
                        action={(item) => keepButton(item, false)}
                    />
                </section>
            )}

            <section className={card}>
                <Text preset="headline" tag="h2">
                    {t('what')}
                </Text>
                <ul className="mt-3 list-disc space-y-2 pl-5">
                    {(['gone', 'stays', 'backups'] as const).map((key) => (
                        <li key={key}>{bold(t(key))}</li>
                    ))}
                </ul>
            </section>
        </div>
    );
}
