'use client';

import {
    confirmTwoFactor,
    renewRecoveryCodes,
    startTwoFactor,
    stopTwoFactor,
    TwoFactorState,
} from '@/actions/two-factor';
import Button from '@/app/components/Button/Button';
import TextInput from '@/app/components/Input/TextInput';
import MessageBox from '@/app/components/MessageBox';
import Text from '@/app/components/Text/Text';
import { useTranslations } from 'next-intl';
import { FormEvent, useState } from 'react';

const link = 'w-fit cursor-pointer text-sm underline';

export default function TwoFactorSettings({
    initial,
}: {
    initial: TwoFactorState;
}) {
    const t = useTranslations('two_factor');
    const [state, setState] = useState(initial);
    const [setup, setSetup] = useState<{ secret: string; qr: string }>();
    const [task, setTask] = useState<'codes' | 'stop'>();
    const [error, setError] = useState('');
    const [isBusy, setIsBusy] = useState(false);

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const password = String(form.get('password') ?? '');
        const code = String(form.get('code') ?? '');
        setIsBusy(true);
        setError('');
        try {
            if (!state.enabled && !setup) {
                const result = await startTwoFactor(password);
                if ('error' in result) setError(result.error);
                else setSetup(result);

                return;
            }
            const result = setup
                ? await confirmTwoFactor(code)
                : task === 'stop'
                  ? await stopTwoFactor(password, code)
                  : await renewRecoveryCodes(password, code);
            if ('error' in result) {
                setError(result.error);

                return;
            }
            setState(result);
            setSetup(undefined);
            setTask(undefined);
        } catch {
            setError(t('failed'));
        } finally {
            setIsBusy(false);
        }
    };

    const passwordField = (
        <TextInput
            id="password"
            name="password"
            type="password"
            label={t('password')}
            autoComplete="current-password"
            required
        />
    );
    const codeField = (
        <TextInput
            id="code"
            name="code"
            label={setup ? t('code') : t('code_or_recovery')}
            autoComplete="one-time-code"
            inputMode={setup ? 'numeric' : undefined}
            maxLength={50}
            required
        />
    );
    const codes = state.recoveryCodes;

    return (
        <section className="shadow-card col-span-2 flex max-w-2xl flex-col gap-5 rounded-3xl bg-white p-6">
            <div className="flex flex-wrap items-center gap-3">
                <h2 className="font-medium">{t('title')}</h2>
                <span
                    data-cy="two-factor-state"
                    className={`rounded-full px-2.5 py-0.5 text-sm ${state.enabled ? 'bg-green-100 text-green-900' : 'bg-slate-100 text-slate-900'}`}
                >
                    {state.enabled ? t('on') : t('off')}
                </span>
            </div>
            <Text>{t('help')}</Text>
            {error && <MessageBox preset="error" message={error} />}

            {codes && (
                <div className="flex flex-col gap-3">
                    <MessageBox preset="hint" message={t('codes_help')} />
                    <ul
                        className="grid gap-x-8 gap-y-1 rounded-lg border border-slate-500 p-4 font-mono text-sm sm:grid-cols-2"
                        data-cy="recovery-codes"
                    >
                        {codes.map((code) => (
                            <li key={code}>{code}</li>
                        ))}
                    </ul>
                    <a
                        className={link}
                        download="vereinfacht-ersatzcodes.txt"
                        href={`data:text/plain;charset=utf-8,${encodeURIComponent(
                            `${t('codes_file')}\r\n\r\n${codes.join('\r\n')}\r\n`,
                        )}`}
                    >
                        {t('codes_save')}
                    </a>
                    <button
                        type="button"
                        className={link}
                        data-cy="codes-done"
                        onClick={() =>
                            setState({ ...state, recoveryCodes: undefined })
                        }
                    >
                        {t('codes_done')}
                    </button>
                </div>
            )}

            {!state.enabled && (
                <form
                    key={setup ? 'confirm' : 'start'}
                    onSubmit={submit}
                    className="flex max-w-sm flex-col gap-4"
                >
                    {setup ? (
                        <>
                            <Text>{t('scan')}</Text>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={setup.qr}
                                alt={t('qr')}
                                width={220}
                                height={220}
                                className="rounded-lg border border-slate-200 bg-white p-2"
                            />
                            <p className="text-sm">
                                {t('by_hand')}{' '}
                                <code
                                    className="font-mono"
                                    data-cy="two-factor-secret"
                                >
                                    {setup.secret}
                                </code>
                            </p>
                            {codeField}
                        </>
                    ) : (
                        passwordField
                    )}
                    <Button
                        type="submit"
                        isLoading={isBusy}
                        data-cy="two-factor-next"
                    >
                        {setup ? t('confirm') : t('start')}
                    </Button>
                </form>
            )}

            {state.enabled && !codes && (
                <>
                    <Text>{t('codes_left', { count: state.codesLeft })}</Text>
                    {task ? (
                        <form
                            onSubmit={submit}
                            className="flex max-w-sm flex-col gap-4"
                        >
                            {passwordField}
                            {codeField}
                            <Button
                                type="submit"
                                isLoading={isBusy}
                                data-cy="two-factor-next"
                            >
                                {t(task)}
                            </Button>
                            <button
                                type="button"
                                className={link}
                                onClick={() => {
                                    setTask(undefined);
                                    setError('');
                                }}
                            >
                                {t('cancel')}
                            </button>
                        </form>
                    ) : (
                        <div className="flex flex-col gap-3">
                            {(['codes', 'stop'] as const).map((name) => (
                                <button
                                    key={name}
                                    type="button"
                                    className={link}
                                    data-cy={`two-factor-${name}`}
                                    onClick={() => setTask(name)}
                                >
                                    {t(name)}
                                </button>
                            ))}
                        </div>
                    )}
                </>
            )}
        </section>
    );
}
