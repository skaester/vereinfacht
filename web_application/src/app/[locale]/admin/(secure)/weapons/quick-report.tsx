'use client';

import MessageBox from '@/app/components/MessageBox';
import Text from '@/app/components/Text/Text';
import { Button } from '@/app/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/app/components/ui/dialog';
import { formatDate, today } from '@/utils/dates';
import { MailIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { sendReport } from './send-report';
import type { WeaponRow } from './weapon-table';

/** The envelope: blue as soon as there is everything a report needs. */
export function QuickReportButton({
    item,
    mailReady,
    onOpen,
}: {
    item: WeaponRow;
    mailReady: boolean;
    onOpen: () => void;
}) {
    const t = useTranslations('weapon.quick');
    const missing = [
        !item.hasLeft && t('reason.left'),
        !item.authorityEmail && t('reason.email'),
        !item.birthday && t('reason.birthday'),
        !(item.address && item.city) && t('reason.address'),
        !mailReady && t('reason.setup'),
    ].filter(Boolean);
    const label = missing.length
        ? t('missing', { reasons: missing.join(', ') })
        : t('ready', { name: item.name });

    return (
        <button
            type="button"
            title={label}
            aria-label={label}
            aria-disabled={missing.length > 0}
            data-cy="weapon-quick"
            className={
                missing.length
                    ? 'cursor-help text-slate-600 opacity-50'
                    : 'cursor-pointer text-blue-500 hover:text-blue-700'
            }
            // With something missing the click opens the row, where it can be added
            onClick={(event) => {
                if (missing.length) return;
                event.stopPropagation();
                onOpen();
            }}
        >
            <MailIcon className="h-5 w-5" />
        </button>
    );
}

/** Asks once more and shows exactly what is going to be sent. */
export function QuickReportDialog({
    item,
    onClose,
    onSent,
}: {
    item: WeaponRow;
    onClose: () => void;
    onSent: (message: string) => void;
}) {
    const t = useTranslations('weapon');
    const router = useRouter();
    const [isBusy, setIsBusy] = useState(false);
    const [error, setError] = useState('');
    const email = item.authorityEmail ?? '';

    async function send() {
        setIsBusy(true);
        setError('');
        const result = await sendReport(
            item.id,
            { email, subject: item.subject, text: item.report },
            t('mail_failed'),
        );
        setIsBusy(false);
        if (result.error) {
            setError(result.error);
            return;
        }
        onSent(t('quick.sent', { name: item.name, email }));
        onClose();
        router.refresh();
    }

    return (
        <Dialog open onOpenChange={(open) => !open && !isBusy && onClose()}>
            <DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto">
                <DialogHeader>
                    <DialogTitle asChild>
                        <Text preset="headline">{t('quick.title')}</Text>
                    </DialogTitle>
                    <DialogDescription className="text-base break-words">
                        {t.rich('quick.text', {
                            name: item.name,
                            email,
                            date: formatDate(today(), 'de'),
                            b: (chunks) => <strong>{chunks}</strong>,
                        })}
                    </DialogDescription>
                </DialogHeader>
                {error && <MessageBox preset="error" message={error} />}
                {item.isSuggested && (
                    <MessageBox preset="hint" message={t('suggested')} />
                )}
                <div
                    className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm break-words"
                    data-cy="weapon-quick-preview"
                >
                    <p className="mb-2 border-b border-slate-200 pb-2">
                        <strong>{t('mail_subject')}:</strong> {item.subject}
                    </p>
                    <p className="whitespace-pre-line">{item.report}</p>
                </div>
                <p className="text-textSecondary text-sm">{t('quick.help')}</p>
                <DialogFooter className="gap-2">
                    <button
                        type="button"
                        className="cursor-pointer rounded-lg border border-slate-500 bg-white px-4 py-2 font-medium hover:bg-slate-50 disabled:opacity-50"
                        disabled={isBusy}
                        onClick={onClose}
                    >
                        {t('quick.cancel')}
                    </button>
                    <Button
                        type="button"
                        disabled={isBusy}
                        onClick={send}
                        data-cy="weapon-quick-send"
                    >
                        {t(isBusy ? 'quick.sending' : 'quick.send')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
