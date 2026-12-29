'use client';

import type { WeaponLicense } from '@/actions/club-areas';
import { saveReportTemplate } from '@/actions/weapon-template';
import MessageBox from '@/app/components/MessageBox';
import Text from '@/app/components/Text/Text';
import {
    composeReport,
    DEFAULT_BODY,
    DEFAULT_SUBJECT,
    PLACEHOLDERS,
    SAMPLE,
    unknownFields,
    type ReportingClub,
    type ReportTemplate,
} from '@/tools/weapon-report';
import { toPng } from '@/utils/image';
import { useTranslations } from 'next-intl';
import { useRef, useState, useTransition, type ReactNode } from 'react';

// Server actions take 1 MB at most
const MAX_LOGO = 800_000;
const input =
    'w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-base read-only:bg-slate-50';
const button =
    'inline-flex h-10 w-fit cursor-pointer items-center rounded-lg border border-slate-500 bg-white px-4 text-sm font-medium hover:bg-slate-50 disabled:cursor-default disabled:opacity-50';

function Field({ label, children }: { label: string; children: ReactNode }) {
    return (
        <label className="block text-sm">
            <span className="mb-1 block font-medium">{label}</span>
            {children}
        </label>
    );
}

const readFile = (file: Blob) =>
    new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });

/** How the report looks. Sender and ending are shared with the serial emails. */
export default function ReportTemplateCard({
    initial,
    club,
    mayShare,
    members,
}: {
    initial: ReportTemplate;
    club: ReportingClub;
    mayShare: boolean;
    members: WeaponLicense[];
}) {
    const t = useTranslations('weapon.template');
    const [values, setValues] = useState(initial);
    const [newLogo, setNewLogo] = useState('');
    const [shownFor, setShownFor] = useState('');
    const [error, setError] = useState('');
    const [isSaved, setIsSaved] = useState(false);
    const [isBusy, start] = useTransition();
    const body = useRef<HTMLTextAreaElement>(null);
    const logoInput = useRef<HTMLInputElement>(null);
    const member =
        members.find(({ id }) => id === shownFor) ?? members[0] ?? SAMPLE;
    const report = composeReport(member, values, club);
    const unknown = unknownFields(`${values.subject}\n${values.body}`);
    const logo = newLogo || values.logo;

    function change(next: Partial<ReportTemplate>) {
        setValues((current) => ({ ...current, ...next }));
        setIsSaved(false);
    }

    function insert(name: string) {
        const field = body.current;
        const [from, to] = [
            field?.selectionStart ?? values.body.length,
            field?.selectionEnd ?? values.body.length,
        ];
        change({
            body: `${values.body.slice(0, from)}{${name}}${values.body.slice(to)}`,
        });
        field?.focus();
    }

    async function choose(file?: File) {
        if (!file) return;
        const png = await toPng(file).catch(() => null);
        const data = png && (await readFile(png).catch(() => ''));
        if (!data || data.length > MAX_LOGO) {
            setError(t('logo_failed'));
            return;
        }
        setError('');
        setNewLogo(data);
        change({ showsLogo: true });
    }

    const save = () =>
        start(async () => {
            const { subject, body, sender, info, sign, showsLogo } = values;
            // A suggested logo is stored too, so all letters have the same one
            const picture =
                newLogo ||
                (showsLogo && logo.length <= MAX_LOGO ? logo : undefined);
            const result = await saveReportTemplate(
                { subject, body },
                mayShare
                    ? { sender, info, sign, showsLogo, logo: picture }
                    : undefined,
            ).catch(() => ({ error: '–' }));
            setError('error' in result ? result.error : '');
            setIsSaved(!('error' in result));
        });

    return (
        <details
            className="shadow-card rounded-3xl bg-white p-6"
            data-cy="weapon-template"
            open={!initial.isStored || undefined}
        >
            <summary className="cursor-pointer text-lg font-semibold">
                {t('title')}
                <span
                    role="status"
                    className="ml-3 text-sm font-normal text-green-700"
                    data-cy="template-saved"
                >
                    {isSaved ? t('saved') : ''}
                </span>
            </summary>
            <Text className="mt-2">{t('help')}</Text>
            <div className="mt-4 grid gap-8 xl:grid-cols-2">
                <div className="flex flex-col gap-4">
                    <Field label={t('subject')}>
                        <input
                            className={input}
                            maxLength={200}
                            value={values.subject}
                            data-cy="template-subject"
                            onChange={({ target }) =>
                                change({ subject: target.value })
                            }
                        />
                    </Field>
                    <Field label={t('body')}>
                        <textarea
                            ref={body}
                            className={input}
                            rows={13}
                            maxLength={6000}
                            value={values.body}
                            data-cy="template-body"
                            onChange={({ target }) =>
                                change({ body: target.value })
                            }
                        />
                    </Field>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span>{t('fields')}:</span>
                        {PLACEHOLDERS.map((name) => (
                            <button
                                key={name}
                                type="button"
                                className="cursor-pointer rounded-md bg-slate-100 px-2 py-1 hover:bg-slate-200"
                                onClick={() => insert(name)}
                            >
                                {`{${name}}`}
                            </button>
                        ))}
                    </div>
                    {unknown.length > 0 && (
                        <p className="text-sm text-amber-900" role="alert">
                            {t('unknown', { fields: unknown.join(', ') })}
                        </p>
                    )}
                    <fieldset className="flex flex-col gap-4 border-t border-slate-200 pt-4">
                        <legend className="float-left w-full font-semibold">
                            {t('shared')}
                        </legend>
                        <p className="text-textSecondary text-sm">
                            {t(mayShare ? 'shared_help' : 'shared_locked')}
                        </p>
                        <Field label={t('sender')}>
                            <input
                                className={input}
                                maxLength={90}
                                readOnly={!mayShare}
                                placeholder={report.sender}
                                value={values.sender}
                                data-cy="template-sender"
                                onChange={({ target }) =>
                                    change({ sender: target.value })
                                }
                            />
                            <span className="text-textSecondary mt-1 block">
                                {t('sender_help')}
                            </span>
                        </Field>
                        <Field label={t('info')}>
                            <textarea
                                className={input}
                                rows={3}
                                maxLength={1000}
                                readOnly={!mayShare}
                                value={values.info}
                                onChange={({ target }) =>
                                    change({ info: target.value })
                                }
                            />
                        </Field>
                        <Field label={t('sign')}>
                            <textarea
                                className={input}
                                rows={4}
                                maxLength={1000}
                                readOnly={!mayShare}
                                value={values.sign}
                                data-cy="template-sign"
                                onChange={({ target }) =>
                                    change({ sign: target.value })
                                }
                            />
                        </Field>
                        <div className="flex flex-wrap items-center gap-4">
                            {logo ? (
                                <label className="flex cursor-pointer items-center gap-3">
                                    <input
                                        type="checkbox"
                                        checked={values.showsLogo}
                                        disabled={!mayShare}
                                        data-cy="template-logo"
                                        onChange={({ target }) =>
                                            change({
                                                showsLogo: target.checked,
                                            })
                                        }
                                    />
                                    {t('logo')}
                                    <img
                                        src={logo}
                                        alt=""
                                        className="max-h-12 max-w-32 rounded bg-white object-contain"
                                    />
                                </label>
                            ) : (
                                <span className="text-textSecondary text-sm">
                                    {t('no_logo')}
                                </span>
                            )}
                            {mayShare && (
                                <>
                                    <input
                                        ref={logoInput}
                                        type="file"
                                        hidden
                                        accept="image/*"
                                        onChange={(event) => {
                                            const file =
                                                event.target.files?.[0];
                                            event.target.value = '';
                                            choose(file);
                                        }}
                                    />
                                    <button
                                        type="button"
                                        className={button}
                                        onClick={() =>
                                            logoInput.current?.click()
                                        }
                                    >
                                        {t(logo ? 'other_logo' : 'choose_logo')}
                                    </button>
                                </>
                            )}
                        </div>
                    </fieldset>
                    {error && <MessageBox preset="error" message={error} />}
                    <div className="flex flex-wrap items-center gap-3">
                        <button
                            type="button"
                            className="h-10 cursor-pointer rounded-lg bg-blue-600 px-4 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                            disabled={
                                isBusy ||
                                !values.subject.trim() ||
                                !values.body.trim()
                            }
                            data-cy="template-save"
                            onClick={save}
                        >
                            {t('save')}
                        </button>
                        <button
                            type="button"
                            className={button}
                            data-cy="template-reset"
                            onClick={() =>
                                change({
                                    subject: DEFAULT_SUBJECT,
                                    body: DEFAULT_BODY,
                                })
                            }
                        >
                            {t('reset')}
                        </button>
                    </div>
                </div>
                <div className="flex flex-col gap-3">
                    <Field label={t('preview_for')}>
                        <select
                            className="h-10 w-full rounded-lg border border-slate-500 bg-white px-3 text-base"
                            value={member.id}
                            disabled={!members.length}
                            onChange={({ target }) => setShownFor(target.value)}
                        >
                            {(members.length ? members : [SAMPLE]).map(
                                ({ id, name }) => (
                                    <option key={id} value={id}>
                                        {id ? name : `${t('sample')}: ${name}`}
                                    </option>
                                ),
                            )}
                        </select>
                    </Field>
                    <div
                        className="rounded-xl border border-slate-200 p-5"
                        data-cy="template-preview"
                    >
                        <p className="mb-4 border-b border-slate-200 pb-3">
                            <strong>{t('subject')}:</strong> {report.subject}
                        </p>
                        {values.showsLogo && logo && (
                            <img
                                src={logo}
                                alt=""
                                className="mb-4 max-h-[90px] max-w-[300px] object-contain"
                            />
                        )}
                        <p className="wrap-anywhere whitespace-pre-line">
                            {report.text}
                        </p>
                    </div>
                </div>
            </div>
        </details>
    );
}
