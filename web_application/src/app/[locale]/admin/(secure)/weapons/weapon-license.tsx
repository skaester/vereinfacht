'use client';

import {
    addWeaponLicense,
    deleteWeaponLicense,
    mailWeaponLicense,
    saveWeaponLicense,
    type WeaponLicense,
} from '@/actions/club-areas';
import DateInput from '@/app/components/Input/DateInput';
import MessageBox from '@/app/components/MessageBox';
import { formatDate } from '@/utils/dates';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState, useTransition } from 'react';

const button =
    'inline-flex h-10 cursor-pointer items-center rounded-lg border border-slate-500 bg-white px-4 text-sm font-medium hover:bg-slate-50 disabled:cursor-default disabled:opacity-50';

export function AddWeaponLicense({
    members,
}: {
    members: { id: string; name: string; number: number | null }[];
}) {
    const t = useTranslations('weapon');
    const [id, setId] = useState('');
    const [error, setError] = useState('');
    const [isBusy, start] = useTransition();

    return (
        <div className="mt-4">
            {error && <MessageBox preset="error" message={error} />}
            <label className="text-sm font-medium" htmlFor="weapon-member">
                {t('add')}
            </label>
            <div className="mt-1 flex flex-wrap gap-3">
                <select
                    id="weapon-member"
                    className="h-10 min-w-0 flex-1 rounded-lg border border-slate-500 bg-white px-3"
                    value={id}
                    onChange={(event) => setId(event.target.value)}
                >
                    <option value="">{t('choose')}</option>
                    {members.map(({ id, name, number }) => (
                        <option key={id} value={id}>
                            {name}
                            {number ? ` (Nr. ${number})` : ''}
                        </option>
                    ))}
                </select>
                <button
                    type="button"
                    className={button}
                    disabled={!id || isBusy}
                    data-cy="weapon-add"
                    onClick={() =>
                        start(async () => {
                            const result = await addWeaponLicense(id);
                            setError('error' in result ? result.error : '');
                            setId('');
                        })
                    }
                >
                    {t('add_button')}
                </button>
            </div>
        </div>
    );
}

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
    const [isYellow, setIsYellow] = useState(item.isYellow);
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
                            item.isYellow && t('yellow'),
                            item.applied && t('applied'),
                            !item.memberId && t('former'),
                            left,
                            item.hasLeft &&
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
                <label className="flex w-fit items-center gap-2 text-sm font-medium">
                    <input
                        type="checkbox"
                        className="h-5 w-5"
                        checked={isYellow}
                        disabled={!mayChange}
                        data-cy="weapon-yellow"
                        onChange={(event) => setIsYellow(event.target.checked)}
                    />
                    {t('yellow_long')}
                </label>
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
                                run(() =>
                                    saveWeaponLicense(item.id, {
                                        authority: authority.trim() || null,
                                        authorityEmail: email.trim() || null,
                                        informedOn: informedOn || null,
                                        isYellow,
                                    }),
                                )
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
                    {mayChange && (
                        <button
                            type="button"
                            className="cursor-pointer text-sm text-red-600 underline"
                            disabled={isBusy}
                            onClick={() =>
                                confirm(
                                    t('remove_confirm', { name: item.name }),
                                ) && run(() => deleteWeaponLicense(item.id))
                            }
                        >
                            {t('remove')}
                        </button>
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
