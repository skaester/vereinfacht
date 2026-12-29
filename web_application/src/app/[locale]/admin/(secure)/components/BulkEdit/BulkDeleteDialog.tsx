'use client';

import {
    checkDeletion,
    deleteMembers,
    type BulkOrder,
    type DeletionCheck,
} from '@/actions/members/record';
import Text from '@/app/components/Text/Text';
import { Button } from '@/app/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/app/components/ui/dialog';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

const WARNINGS = ['active', 'claim', 'debit', 'weapon'] as const;

/** Asks once more and names what speaks against it, but does not forbid it. */
export default function BulkDeleteDialog({
    target,
    onDone,
}: {
    target: Pick<BulkOrder, 'ids' | 'filter'>;
    onDone: () => void;
}) {
    const t = useTranslations('bulk.delete');
    const router = useRouter();
    const [isOpen, setIsOpen] = useState(false);
    const [isBusy, setIsBusy] = useState(false);
    const [checked, setChecked] = useState<DeletionCheck | null>(null);
    const [isSure, setIsSure] = useState(false);
    const [error, setError] = useState('');
    const [done, setDone] = useState<number | null>(null);
    const members = checked?.members ?? [];
    const warnings = WARNINGS.map((name) => ({
        name,
        count: members.filter(({ warnings }) => warnings.includes(name)).length,
    })).filter(({ count }) => count);

    async function toggle(open: boolean) {
        if (isBusy) return;
        if (!open && done !== null) onDone();
        setIsOpen(open);
        setChecked(null);
        setIsSure(false);
        setError('');
        setDone(null);
        if (!open) return;

        setIsBusy(true);
        const result = await checkDeletion(target).catch(() => ({
            error: t('failed'),
        }));
        setIsBusy(false);
        if ('error' in result) setError(result.error);
        else setChecked(result);
    }

    async function remove() {
        setIsBusy(true);
        setError('');
        const result = await deleteMembers(members.map(({ id }) => id)).catch(
            () => ({ count: 0, error: t('failed') }),
        );
        setIsBusy(false);
        setError(result.error);
        setDone(result.count);
        router.refresh();
    }

    return (
        <Dialog open={isOpen} onOpenChange={toggle}>
            <DialogTrigger asChild>
                <button
                    type="button"
                    className="h-9 cursor-pointer rounded-lg border border-red-600 bg-white px-3 font-medium text-red-600 hover:bg-red-50"
                    data-cy="bulk-delete"
                >
                    {t('open')}
                </button>
            </DialogTrigger>
            <DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto">
                <DialogHeader>
                    <DialogTitle asChild>
                        <Text preset="headline">
                            {done !== null
                                ? t('done', { count: done })
                                : checked
                                  ? t('title', { count: members.length })
                                  : t('open')}
                        </Text>
                    </DialogTitle>
                    <DialogDescription asChild>
                        <Text>
                            {done !== null
                                ? ''
                                : checked
                                  ? t('description')
                                  : isBusy
                                    ? t('checking')
                                    : ''}
                        </Text>
                    </DialogDescription>
                </DialogHeader>
                {checked && done === null && (
                    <>
                        <ul
                            className="max-h-60 list-disc overflow-y-auto pl-5"
                            data-cy="bulk-delete-names"
                        >
                            {members.map(({ id, name, warnings }) => (
                                <li key={id}>
                                    {name}
                                    {warnings.length > 0 && (
                                        <span className="text-sm text-amber-900">
                                            {' '}
                                            –{' '}
                                            {warnings
                                                .map((key) => t(`short.${key}`))
                                                .join(', ')}
                                        </span>
                                    )}
                                </li>
                            ))}
                        </ul>
                        {warnings.length > 0 && (
                            <div
                                role="alert"
                                className="rounded-lg bg-amber-100 p-4 text-amber-900"
                                data-cy="bulk-delete-warnings"
                            >
                                <ul className="list-disc space-y-1 pl-5">
                                    {warnings.map(({ name, count }) => (
                                        <li key={name}>
                                            {t(`warning.${name}`, { count })}
                                        </li>
                                    ))}
                                </ul>
                                <label className="mt-3 flex cursor-pointer items-center gap-3 font-medium">
                                    <input
                                        type="checkbox"
                                        checked={isSure}
                                        data-cy="bulk-delete-sure"
                                        onChange={(event) =>
                                            setIsSure(event.target.checked)
                                        }
                                    />
                                    {t('anyway')}
                                </label>
                            </div>
                        )}
                    </>
                )}
                {error && (
                    <p className="text-red-600" role="alert">
                        {error}
                    </p>
                )}
                <DialogFooter className="gap-2">
                    <Button
                        type="button"
                        variant="tertiaryGray"
                        disabled={isBusy}
                        data-cy="bulk-delete-close"
                        onClick={() => toggle(false)}
                    >
                        {t(done !== null ? 'close' : 'cancel')}
                    </Button>
                    {checked && done === null && members.length > 0 && (
                        <button
                            type="button"
                            className="h-10 cursor-pointer rounded-lg bg-red-600 px-4 font-medium text-white hover:bg-red-700 disabled:cursor-default disabled:opacity-50"
                            disabled={
                                isBusy || (warnings.length > 0 && !isSure)
                            }
                            data-cy="bulk-delete-confirm"
                            onClick={remove}
                        >
                            {t(isBusy ? 'busy' : 'confirm')}
                        </button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
