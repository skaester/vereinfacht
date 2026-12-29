'use client';

import LogoImage from '@/app/components/LogoImage';
import Button from '@/app/components/Button/Button';
import HelpText from '@/app/components/HelpText';
import InputLabel from '@/app/components/Input/InputLabel';
import { toPng } from '@/utils/image';
import { useTranslations } from 'next-intl';
import { ChangeEvent, useRef, useState } from 'react';

interface Props {
    id: string;
    name?: string;
    label?: string;
    defaultValue?: any;
}

export default function LogoField({ id, name, label, defaultValue }: Props) {
    const t = useTranslations();
    const input = useRef<HTMLInputElement>(null);
    const [value, setValue] = useState<string>(defaultValue ?? '');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    async function onChange(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;

        setBusy(true);
        setError('');
        const png = await toPng(file).catch(() => null);

        if (!png) {
            setError(t('club.logo_upload.unreadable'));
        } else {
            const response = await fetch('/api/club-logo', {
                method: 'POST',
                headers: { 'Content-Type': 'image/png' },
                body: png,
            }).catch(() => null);
            const result = response?.ok
                ? await response.json().catch(() => null)
                : null;

            if (result?.url) setValue(result.url);
            else setError(t('club.logo_upload.failed'));
        }

        setBusy(false);
    }

    return (
        <div className="flex flex-col items-start gap-2">
            <InputLabel forInput={`${id}-file`} value={label ?? ''} />
            <input type="hidden" id={id} name={name ?? id} value={value} />
            <input
                ref={input}
                type="file"
                id={`${id}-file`}
                accept="image/*"
                onChange={onChange}
                className="hidden"
            />
            {value && (
                <LogoImage
                    src={value}
                    alt={label}
                    className="max-h-28 max-w-60 object-contain"
                />
            )}
            <div className="flex flex-wrap gap-2">
                <Button
                    type="button"
                    disabled={busy}
                    onClick={() => input.current?.click()}
                >
                    {t(
                        busy
                            ? 'club.logo_upload.busy'
                            : 'club.logo_upload.choose',
                    )}
                </Button>
                {value && (
                    <Button
                        type="button"
                        preset="secondary"
                        disabled={busy}
                        onClick={() => setValue('')}
                    >
                        {t('club.logo_upload.remove')}
                    </Button>
                )}
            </div>
            {error && (
                <p role="alert" className="text-sm text-red-600">
                    {error}
                </p>
            )}
            <HelpText text={t('club.logo_url.help')} />
        </div>
    );
}
