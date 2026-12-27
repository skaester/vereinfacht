'use client';

import { changeMemberNumber, NumberResult } from '@/actions/members/record';
import TextInput from '@/app/components/Input/TextInput';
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
import { useToast } from '@/hooks/toast/use-toast';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

interface Props {
    id: string;
    current: number;
    onChanged?: (number: number) => void;
}

/** Member numbers are locked: a change is checked first and then confirmed. */
export default function NumberChange({ id, current, onChanged }: Props) {
    const t = useTranslations('member.member_number');
    const { toast } = useToast();
    const router = useRouter();
    const [isOpen, setIsOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [value, setValue] = useState('');
    const [checked, setChecked] = useState<NumberResult | null>(null);
    const number = Number(value);
    const isValid = Number.isInteger(number) && number > 0;

    function reset(open: boolean) {
        setIsOpen(open);
        setValue('');
        setChecked(null);
    }

    async function send(confirm: boolean) {
        setIsLoading(true);
        const result = await changeMemberNumber(
            id,
            number,
            confirm,
            checked?.other?.id,
        ).catch(() => ({ error: t('failed') }) as NumberResult);
        setIsLoading(false);

        if (!confirm || result.error) return setChecked(result);
        toast({ variant: 'success', description: t('changed', { number }) });
        onChanged?.(number);
        reset(false);
        router.refresh();
    }

    return (
        <Dialog open={isOpen} onOpenChange={reset}>
            <DialogTrigger asChild>
                <Button
                    type="button"
                    variant="secondary"
                    data-cy="number-change"
                >
                    {t('change')}
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle asChild>
                        <Text preset="headline">{t('change')}</Text>
                    </DialogTitle>
                    <DialogDescription asChild>
                        <Text>{t('change_hint', { current })}</Text>
                    </DialogDescription>
                </DialogHeader>
                <TextInput
                    id="newNumber"
                    type="number"
                    min="1"
                    step="1"
                    label={t('new')}
                    value={value}
                    onChange={(event) => {
                        setValue(event.target.value);
                        setChecked(null);
                    }}
                    onKeyDown={(event) => {
                        if (event.key !== 'Enter') return;
                        event.preventDefault();
                        if (isValid && !checked && !isLoading) send(false);
                    }}
                />
                {checked && (
                    <div role="alert" data-cy="number-result">
                        <Text>
                            {checked.error ??
                                (checked.same
                                    ? t('same')
                                    : checked.other
                                      ? t('other', {
                                            number,
                                            name: checked.other.name,
                                        })
                                      : checked.former
                                        ? t('former', { number })
                                        : t('free', { number }))}
                        </Text>
                        {!checked.error && !checked.same && (
                            <Text className="mt-2 font-medium">
                                {t('question', { current, number })}
                            </Text>
                        )}
                    </div>
                )}
                <DialogFooter className="gap-2">
                    <Button
                        type="button"
                        variant="tertiaryGray"
                        onClick={() => reset(false)}
                    >
                        {t('cancel')}
                    </Button>
                    {checked && !checked.error && !checked.same ? (
                        <Button
                            type="button"
                            isLoading={isLoading}
                            onClick={() => send(true)}
                            data-cy="number-confirm"
                        >
                            {t('confirm')}
                        </Button>
                    ) : (
                        <Button
                            type="button"
                            isLoading={isLoading}
                            disabled={!isValid || Boolean(checked)}
                            onClick={() => send(false)}
                            data-cy="number-check"
                        >
                            {t('check')}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
