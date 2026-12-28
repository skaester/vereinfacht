'use client';

import MessageBox from '@/app/components/MessageBox';
import type { Fetching } from '@/tools/bank';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

type Tan = { id: number; text: string; type: string; payload: string };
type Status = { active: boolean; tan?: Tan | null; fetching?: Fetching | null };

const URL = '/api/tools/bank';
const post = (body: unknown) =>
    fetch(URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    }).catch(() => null);

/** Only there when the club connected its bank with "vereinfacht bank". */
export default function BankFetch() {
    const t = useTranslations('statement.bank');
    const router = useRouter();
    const [status, setStatus] = useState<Status | null>(null);
    const [isWaiting, setIsWaiting] = useState(false);
    const [error, setError] = useState('');
    const [code, setCode] = useState('');
    const wasRunning = useRef(false);

    const load = useCallback(async () => {
        const response = await fetch(URL, { cache: 'no-store' }).catch(
            () => null,
        );
        if (!response?.ok) return;
        const next = (await response.json()) as Status;
        const isRunning = next.fetching?.status === 'laeuft';
        setStatus(next);
        if (wasRunning.current && !isRunning) router.refresh();
        wasRunning.current = isRunning;
    }, [router]);

    const isRunning = status?.fetching?.status === 'laeuft';
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void load();
        if (!isRunning) return;
        const timer = setInterval(load, 2000);
        return () => clearInterval(timer);
    }, [isRunning, load]);

    if (!status?.active) return null;

    const start = async () => {
        setIsWaiting(true);
        setError('');
        const response = await post({ fetch: true });
        if (!response?.ok) {
            const body = await response?.json().catch(() => null);
            setError(body?.message || t('failed'));
        }
        await load();
        setIsWaiting(false);
    };
    const { tan, fetching } = status;
    const answer = async (value: string | null) => {
        if (!tan) return;
        setIsWaiting(true);
        await post({ tan: { id: tan.id, value } });
        setCode('');
        await load();
        setIsWaiting(false);
    };
    const isApp = tan?.type === 'DECOUPLED';
    const button =
        'cursor-pointer rounded-lg px-5 py-2 font-medium disabled:cursor-default disabled:opacity-50';
    const main = `${button} bg-btnBgPrimary text-white-solid`;

    return (
        <section
            className="shadow-card col-span-2 mb-6 rounded-3xl bg-white p-6"
            data-cy="bank-fetch"
        >
            <div className="flex flex-wrap items-center gap-4">
                <button
                    type="button"
                    className={main}
                    data-cy="bank-fetch-start"
                    disabled={isWaiting || isRunning}
                    onClick={start}
                >
                    {t('start')}
                </button>
                <span role="status">
                    {isRunning
                        ? t(tan ? 'approval' : 'running')
                        : fetching?.status === 'fertig' && !error
                          ? fetching.accounts
                                .map((account) =>
                                    t('done', {
                                        title: account.title,
                                        count: account.added,
                                    }),
                                )
                                .join(' · ')
                          : t('hint')}
                </span>
            </div>
            {(error || fetching?.status === 'fehler') && !isRunning && (
                <MessageBox
                    className="mt-4"
                    preset="error"
                    message={
                        error ||
                        t('error', { message: fetching?.message ?? '' })
                    }
                />
            )}
            {isRunning && tan && (
                <div
                    className="mt-4 max-w-2xl rounded-xl border-2 border-blue-700 p-4"
                    role="alertdialog"
                    aria-label={t('approval')}
                    data-cy="bank-tan"
                >
                    <h2 className="text-lg font-bold">
                        {t(isApp ? 'tan_app' : 'tan_enter')}
                    </h2>
                    <p className="mt-2 whitespace-pre-wrap">{tan.text}</p>
                    {/^data:image\/(png|jpeg|gif);base64,[A-Za-z0-9+/=]+$/.test(
                        tan.payload,
                    ) && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                            className="my-3 block max-w-64"
                            style={{ imageRendering: 'pixelated' }}
                            src={tan.payload}
                            alt={t('tan_image')}
                        />
                    )}
                    {tan.type === 'CHIPTAN' && (
                        <p className="mt-2">{t('tan_flicker')}</p>
                    )}
                    {isApp ? (
                        <p className="mt-2 font-medium">{t('tan_app_help')}</p>
                    ) : (
                        <label className="mt-3 block w-48 text-sm">
                            TAN
                            <input
                                className="mt-1 h-10 w-full rounded-lg border border-slate-500 bg-white px-3 text-base"
                                autoComplete="off"
                                value={code}
                                onChange={(event) =>
                                    setCode(event.target.value)
                                }
                            />
                        </label>
                    )}
                    <div className="mt-4 flex flex-wrap gap-3">
                        <button
                            type="button"
                            className={main}
                            data-cy="bank-tan-ok"
                            disabled={isWaiting || (!isApp && !code.trim())}
                            onClick={() => answer(code.trim())}
                        >
                            {t(isApp ? 'tan_app_done' : 'tan_send')}
                        </button>
                        <button
                            type="button"
                            className={`${button} border border-slate-500`}
                            disabled={isWaiting}
                            onClick={() => answer(null)}
                        >
                            {t('cancel')}
                        </button>
                    </div>
                </div>
            )}
        </section>
    );
}
