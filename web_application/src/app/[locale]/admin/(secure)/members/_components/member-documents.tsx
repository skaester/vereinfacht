'use client';

import {
    deleteMemberDocument,
    type MemberDocument,
} from '@/actions/club-areas';
import MessageBox from '@/app/components/MessageBox';
import { formatDate } from '@/utils/dates';
import { FileTextIcon, Trash2Icon, UploadIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState, useTransition } from 'react';

const MAX_SIZE = 10 * 1024 * 1024;
const kinds = ['application', 'mandate', 'termination', 'other'] as const;

export default function MemberDocuments({
    member,
    initial,
    mayChange,
}: {
    member: string;
    initial: MemberDocument[];
    mayChange: boolean;
}) {
    const t = useTranslations('document');
    const [documents, setDocuments] = useState(initial);
    const [kind, setKind] = useState<MemberDocument['kind']>('application');
    const [error, setError] = useState('');
    const [isBusy, start] = useTransition();
    const input = useRef<HTMLInputElement>(null);

    const upload = (file: File) => {
        if (file.size > MAX_SIZE) {
            setError(t('too_big'));
            return;
        }
        setError('');
        start(async () => {
            const body = new FormData();
            body.append('file', file);
            body.append('kind', kind);
            const response = await fetch(`/api/member-documents/${member}`, {
                method: 'POST',
                body,
            }).catch(() => null);
            const data = await response?.json().catch(() => null);
            if (response?.ok) {
                setDocuments(data.documents);
            } else {
                setError(
                    (Object.values(data?.errors ?? {}) as string[][])[0]?.[0] ??
                        ((response?.status === 422 && data?.message) ||
                            t('failed')),
                );
            }
        });
    };
    const remove = ({ id, name }: MemberDocument) => {
        if (!confirm(t('delete_confirm', { name }))) return;
        setError('');
        start(async () => {
            const result = await deleteMemberDocument(member, id);
            if ('error' in result) setError(result.error);
            else setDocuments(result.documents);
        });
    };

    return (
        <div className="flex flex-col gap-4" data-cy="member-documents">
            {error && <MessageBox preset="error" message={error} />}
            <ul className="flex flex-col gap-2">
                {documents.map((item) => (
                    <li
                        key={item.id}
                        className="flex items-center gap-3 rounded-lg bg-white px-3 py-2"
                        data-cy="member-document"
                    >
                        <FileTextIcon className="text-textSecondary h-5 w-5 shrink-0" />
                        <span className="min-w-0 flex-1">
                            <a
                                className="break-all underline"
                                href={`/api/member-documents/${member}/${item.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                {item.name}
                            </a>
                            <span className="text-textSecondary block text-sm">
                                {t(`kinds.${item.kind}`)},{' '}
                                {t('added_on', {
                                    date: formatDate(item.date, 'de'),
                                })}
                            </span>
                        </span>
                        {mayChange && (
                            <button
                                type="button"
                                className="cursor-pointer text-red-600"
                                aria-label={t('delete', { name: item.name })}
                                disabled={isBusy}
                                onClick={() => remove(item)}
                            >
                                <Trash2Icon className="h-5 w-5" />
                            </button>
                        )}
                    </li>
                ))}
                {!documents.length && (
                    <li className="text-textSecondary px-3 text-sm">
                        {t('none')}
                    </li>
                )}
            </ul>
            {mayChange && (
                <div className="flex flex-wrap items-end gap-3">
                    <label className="text-sm">
                        <span className="mb-1 block font-medium">
                            {t('kind')}
                        </span>
                        <select
                            className="h-10 rounded-lg border border-slate-500 bg-white px-3 text-base"
                            value={kind}
                            data-cy="document-kind"
                            onChange={(event) =>
                                setKind(
                                    event.target
                                        .value as MemberDocument['kind'],
                                )
                            }
                        >
                            {kinds.map((name) => (
                                <option key={name} value={name}>
                                    {t(`kinds.${name}`)}
                                </option>
                            ))}
                        </select>
                    </label>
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
                        className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-500 bg-white px-4 font-medium hover:bg-slate-50 disabled:cursor-default disabled:opacity-50"
                        disabled={isBusy}
                        onClick={() => input.current?.click()}
                    >
                        <UploadIcon className="h-4 w-4" />
                        {isBusy ? t('saving') : t('upload')}
                    </button>
                </div>
            )}
        </div>
    );
}
