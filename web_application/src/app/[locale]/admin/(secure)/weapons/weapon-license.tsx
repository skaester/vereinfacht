'use client';

import {
    mailWeaponLicense,
    saveWeaponLicense,
    type WeaponLicense,
} from '@/actions/club-areas';
import DateInput from '@/app/components/Input/DateInput';
import ClearReports from './clear-reports';
import MessageBox from '@/app/components/MessageBox';
import { formatDate } from '@/utils/dates';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState, useTransition } from 'react';

const button =
    'inline-flex h-10 cursor-pointer items-center rounded-lg border border-slate-500 bg-white px-4 text-sm font-medium hover:bg-slate-50 disabled:cursor-default disabled:opacity-50';

export function WeaponLicenseItem({
    item,
    mayChange,
    mailReady,
    seesMembers,
}: {
    item: WeaponLicense;
    mayChange: boolean;
    mailReady: boolean;
    seesMembers: boolean;
}) {
    const t = useTranslations('weapon');
    const [authority, setAuthority] = useState(item.authority ?? '');
    const [email, setEmail] = useState(item.authorityEmail ?? '');
    const [text, setText] = useState(item.report ?? '');
    const [isWriting, setIsWriting] = useState(false);
    const [informedOn, setInformedOn] = useState(item.informedOn ?? '');
    const [error, setError] = useState('');
    const [isSaved, setIsSaved] = useState(false);
    const [isBusy, start] = useTransition();
    const left =
        item.leftOn &&
        t(item.deceased ? 'deceased' : item.hasLeft ? 'left' : 'leaving', {
            date: formatDate(item.leftOn, 'de'),
        });

    const values = (isDismissed = item.isDismissed) => ({
        authority: authority.trim() || null,
        authorityEmail: email.trim() || null,
        informedOn: informedOn || null,
        isDismissed,
    });
    const run = (action: () => Promise<object>) => {
        setError('');
        setIsSaved(false);
        start(async () => {
            const result = await action();
            if ('error' in result) setError(String(result.error));
            else setIsSaved(true);
        });
    };

    return (
        <details data-cy="weapon-license">
            <summary className="cursor-pointer py-3">
                <span className="ml-2 inline-flex flex-wrap items-center gap-x-4 gap-y-1 align-middle">
                    <span className="font-medium">{item.name}</span>
                    <span className="text-textSecondary text-sm">
                        {[
                            item.number && `Nr. ${item.number}`,
                            item.hasCard &&
                                t(item.isYellow ? 'has_yellow' : 'has_yes'),
                            item.hunter && t('has_hunter'),
                            !item.memberId && t('former'),
                            left,
                            item.isDismissed && t('dismissed'),
                            item.informedOn &&
                                t('informed', {
                                    date: formatDate(item.informedOn, 'de'),
                                }),
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </span>
                </span>
            </summary>
            <div className="flex flex-col gap-4 pb-5 pl-6">
                {error && <MessageBox preset="error" message={error} />}
                {!item.hasCard && !item.informedOn && !item.isDismissed && (
                    <p className="text-textSecondary max-w-2xl text-sm">
                        {t('hunter_help')}
                    </p>
                )}
                {item.isSuggested && (
                    <p className="text-textSecondary text-sm">
                        {t('suggested')}
                    </p>
                )}
                <label className="text-sm">
                    <span className="mb-1 block font-medium">
                        {t('authority')}
                    </span>
                    <textarea
                        className="w-full max-w-lg rounded-lg border border-slate-500 bg-white px-3 py-2 text-base"
                        rows={4}
                        maxLength={500}
                        readOnly={!mayChange}
                        value={authority}
                        onChange={(event) => setAuthority(event.target.value)}
                    />
                </label>
                <label className="text-sm">
                    <span className="mb-1 block font-medium">
                        {t('authority_email')}
                    </span>
                    <input
                        type="email"
                        className="h-10 w-full max-w-lg rounded-lg border border-slate-500 bg-white px-3 text-base"
                        maxLength={255}
                        readOnly={!mayChange}
                        value={email}
                        data-cy="weapon-email"
                        onChange={(event) => setEmail(event.target.value)}
                    />
                </label>
                {item.leftOn && (
                    <label className="w-fit text-sm">
                        <span className="mb-1 block font-medium">
                            {t('informed_on')}
                        </span>
                        <span className="relative block w-44">
                            <DateInput
                                id={`informed-${item.id}`}
                                value={informedOn}
                                readOnly={!mayChange}
                                className="h-10 w-full rounded-lg border border-slate-500 bg-white px-3 text-base"
                                onChange={(event) =>
                                    setInformedOn(event.target.value)
                                }
                            />
                        </span>
                    </label>
                )}
                <div className="flex flex-wrap items-center gap-3">
                    {mayChange && (
                        <button
                            type="button"
                            className={button}
                            disabled={isBusy}
                            data-cy="weapon-save"
                            onClick={() =>
                                run(() => saveWeaponLicense(item.id, values()))
                            }
                        >
                            {t('save')}
                        </button>
                    )}
                    {item.leftOn && (
                        <a
                            className={button}
                            href={`/api/print/weapons/${item.id}`}
                            target="_blank"
                            rel="noopener"
                            data-cy="weapon-letter"
                        >
                            {t('letter')}
                        </a>
                    )}
                    {item.leftOn && mayChange && (
                        <button
                            type="button"
                            className={button}
                            aria-expanded={isWriting}
                            data-cy="weapon-mail"
                            onClick={() => setIsWriting(!isWriting)}
                        >
                            {t('mail')}
                        </button>
                    )}
                    {mayChange && !item.informedOn && (
                        <button
                            type="button"
                            className="cursor-pointer text-sm underline"
                            disabled={isBusy}
                            data-cy="weapon-dismiss"
                            onClick={() =>
                                run(() =>
                                    saveWeaponLicense(
                                        item.id,
                                        values(!item.isDismissed),
                                    ),
                                )
                            }
                        >
                            {t(item.isDismissed ? 'reopen' : 'dismiss')}
                        </button>
                    )}
                    {mayChange && (item.informedOn || item.isDismissed) && (
                        <ClearReports items={[item]} single />
                    )}
                    {seesMembers && item.memberId && (
                        <Link
                            className="text-sm underline"
                            href={`/admin/members/${item.memberId}`}
                        >
                            {t('to_member')}
                        </Link>
                    )}
                    <span role="status" className="text-sm text-green-700">
                        {isSaved ? t('saved') : ''}
                    </span>
                </div>
                {isWriting && (
                    <div className="flex max-w-lg flex-col gap-3">
                        {!mailReady && (
                            <MessageBox
                                preset="hint"
                                message={t('mail_not_ready')}
                            />
                        )}
                        <label className="text-sm">
                            <span className="mb-1 block font-medium">
                                {t('mail_text')}
                            </span>
                            <textarea
                                className="w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-base"
                                rows={16}
                                maxLength={5000}
                                value={text}
                                data-cy="weapon-mail-text"
                                onChange={(event) =>
                                    setText(event.target.value)
                                }
                            />
                        </label>
                        <p className="text-textSecondary text-sm">
                            {t('mail_help')}
                        </p>
                        <button
                            type="button"
                            className={`${button} w-fit`}
                            disabled={
                                isBusy ||
                                !mailReady ||
                                !email.trim() ||
                                !text.trim()
                            }
                            data-cy="weapon-mail-send"
                            onClick={() =>
                                confirm(
                                    t(
                                        item.informedOn
                                            ? 'mail_confirm_again'
                                            : 'mail_confirm',
                                        {
                                            name: item.name,
                                            email: email.trim(),
                                        },
                                    ),
                                ) &&
                                run(() =>
                                    mailWeaponLicense(item.id, {
                                        email: email.trim(),
                                        text,
                                    }),
                                )
                            }
                        >
                            {t('mail_send')}
                        </button>
                    </div>
                )}
            </div>
        </details>
    );
}
