'use client';

import {
    deleteSupervisorProof,
    saveSupervisor,
    type Supervisor,
} from '@/actions/supervisors';
import DateInput from '@/app/components/Input/DateInput';
import MessageBox from '@/app/components/MessageBox';
import Text from '@/app/components/Text/Text';
import { formatDate, today } from '@/utils/dates';
import { FileTextIcon, Trash2Icon, UploadIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState, useTransition } from 'react';

const MAX_SIZE = 10 * 1024 * 1024;
const button =
    'inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-500 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50 disabled:cursor-default disabled:opacity-50';

function inDays(days: number) {
    const date = new Date();
    date.setDate(date.getDate() + days);

    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export const stateOf = (member: Supervisor) =>
    member.validUntil && member.validUntil < today()
        ? 'expired'
        : !member.files.length
          ? 'missing'
          : member.validUntil && member.validUntil <= inDays(60)
            ? 'ending'
            : 'fine';

/** What is missing or about to end, so nobody has to open the document. */
export function SupervisorState({ member }: { member: Supervisor }) {
    const t = useTranslations('supervisor');
    const state = stateOf(member);

    return (
        <span
            data-cy="supervisor-state"
            className={`rounded-full px-2.5 py-0.5 text-sm whitespace-nowrap ${
                state === 'fine'
                    ? 'bg-green-100 text-green-900'
                    : state === 'expired'
                      ? 'bg-red-100 text-red-900'
                      : 'bg-amber-100 text-amber-900'
            }`}
        >
            {t(`state.${state}`)}
        </span>
    );
}

export default function SupervisorDetails({
    initial,
    mayChange,
    showsSwitch = false,
}: {
    initial: Supervisor;
    mayChange: boolean;
    /** At the member it can also be turned on. */
    showsSwitch?: boolean;
}) {
    const t = useTranslations('supervisor');
    const [member, setMember] = useState(initial);
    const [known, setKnown] = useState(initial);
    const [error, setError] = useState('');
    const [isSaved, setIsSaved] = useState(false);
    const [isBusy, start] = useTransition();
    const input = useRef<HTMLInputElement>(null);

    if (known !== initial) {
        setKnown(initial);
        setMember(initial);
    }

    const run = (
        action: () => Promise<Supervisor | { error: string }>,
        previous = member,
    ) => {
        setError('');
        setIsSaved(false);
        start(async () => {
            const result = await action();
            if ('error' in result) {
                setMember(previous);
                setError(result.error);
            } else {
                setMember(result);
                setIsSaved(true);
            }
        });
    };

    const change = (values: Partial<Supervisor>) => {
        const next = { ...member, ...values };
        setMember(next);
        run(() =>
            saveSupervisor(member.id, {
                isSupervisor: next.isSupervisor,
                issuedAt: next.issuedAt || null,
                validUntil: next.validUntil || null,
            }),
        );
    };

    const upload = (file: File) => {
        if (file.size > MAX_SIZE) {
            setError(t('too_big'));
            return;
        }
        run(async () => {
            const body = new FormData();
            body.append('file', file);
            const response = await fetch(
                `/api/supervisors/${member.id}/proofs`,
                { method: 'POST', body },
            ).catch(() => null);
            const data = await response?.json().catch(() => null);

            return response?.ok
                ? data
                : {
                      error:
                          ((
                              Object.values(data?.errors ?? {}) as string[][]
                          )[0]?.[0] ??
                              (response?.status === 422 && data?.message)) ||
                          t('failed'),
                  };
        });
    };

    // Without the switch the files stay stored, but nothing is asked for
    const shows = !showsSwitch || member.isSupervisor;

    return (
        <div
            className="@container flex flex-col gap-4"
            data-cy="supervisor-details"
        >
            {error && <MessageBox preset="error" message={error} />}
            <div className="grid gap-x-8 gap-y-4 @lg:grid-cols-2">
                {showsSwitch && (
                    <div className="flex flex-col items-start gap-2">
                        <label className="flex w-fit cursor-pointer items-center gap-3">
                            <input
                                type="checkbox"
                                data-cy="is-supervisor"
                                checked={member.isSupervisor}
                                disabled={!mayChange || isBusy}
                                onChange={(event) =>
                                    change({
                                        isSupervisor: event.target.checked,
                                    })
                                }
                            />
                            {t('is')}
                        </label>
                        {member.isSupervisor &&
                            stateOf(member) !== 'missing' && (
                                <SupervisorState member={member} />
                            )}
                    </div>
                )}
                {shows && (
                    <div
                        className="flex flex-col gap-3"
                        data-cy="supervisor-files"
                    >
                        <ul className="flex flex-col gap-2">
                            {member.files.map((file) => (
                                <li
                                    key={file.id}
                                    className="flex items-center gap-3"
                                    data-cy="supervisor-file"
                                >
                                    <FileTextIcon className="text-textSecondary h-5 w-5 shrink-0" />
                                    <a
                                        className="break-all underline"
                                        href={`/api/supervisors/${member.id}/proofs/${file.id}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                    >
                                        {file.name}
                                    </a>
                                    {mayChange && (
                                        <button
                                            type="button"
                                            className="cursor-pointer text-red-600"
                                            aria-label={t('delete', {
                                                name: file.name,
                                            })}
                                            disabled={isBusy}
                                            onClick={() =>
                                                confirm(
                                                    t('delete_confirm', {
                                                        name: file.name,
                                                    }),
                                                ) &&
                                                run(() =>
                                                    deleteSupervisorProof(
                                                        member.id,
                                                        file.id,
                                                    ),
                                                )
                                            }
                                        >
                                            <Trash2Icon className="h-5 w-5" />
                                        </button>
                                    )}
                                </li>
                            ))}
                            {!member.files.length && (
                                <li className="w-fit rounded-full bg-amber-100 px-2.5 py-0.5 text-sm text-amber-900">
                                    {t('no_files')}
                                </li>
                            )}
                        </ul>
                        {mayChange && (
                            <div>
                                <input
                                    ref={input}
                                    type="file"
                                    hidden
                                    accept="application/pdf,image/jpeg,image/png"
                                    onChange={(event) => {
                                        const file = event.target.files?.[0];
                                        event.target.value = '';
                                        if (file) upload(file);
                                    }}
                                />
                                <button
                                    type="button"
                                    className={button}
                                    disabled={isBusy}
                                    onClick={() => input.current?.click()}
                                >
                                    <UploadIcon className="h-4 w-4" />
                                    {t('upload')}
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>
            {shows && (
                <div className="flex flex-wrap gap-x-8 gap-y-3">
                    {(['issuedAt', 'validUntil'] as const).map((name) => (
                        <label key={name} className="text-sm">
                            <span className="mb-1 block font-medium">
                                {t(name)}
                            </span>
                            {mayChange ? (
                                <span className="relative block w-44">
                                    <DateInput
                                        id={`${name}-${member.id}`}
                                        value={member[name] ?? ''}
                                        onChange={(event) =>
                                            event.target.value !==
                                                (member[name] ?? '') &&
                                            change({
                                                [name]: event.target.value,
                                            })
                                        }
                                        className="w-full rounded-lg border border-slate-500 bg-white px-3 py-2"
                                    />
                                </span>
                            ) : (
                                <Text>
                                    {member[name]
                                        ? formatDate(member[name], 'de')
                                        : '–'}
                                </Text>
                            )}
                        </label>
                    ))}
                </div>
            )}
            <p role="status" className="min-h-5 text-sm text-green-700">
                {isBusy ? t('saving') : isSaved ? t('saved') : ''}
            </p>
        </div>
    );
}
