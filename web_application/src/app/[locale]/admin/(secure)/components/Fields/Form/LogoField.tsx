'use client';

import LogoImage from '@/app/components/LogoImage';
import Button from '@/app/components/Button/Button';
import HelpText from '@/app/components/HelpText';
import InputLabel from '@/app/components/Input/InputLabel';
import { useTranslations } from 'next-intl';
import { ChangeEvent, useRef, useState } from 'react';

const MAX_SIZE = 600;

interface Props {
    id: string;
    name?: string;
    label?: string;
    defaultValue?: any;
}

/** Shrinks any picture the browser can read and turns it into a PNG file. */
async function toPng(file: File) {
    const url = URL.createObjectURL(file);

    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        // SVG files without a size report 0
        const width = image.naturalWidth || MAX_SIZE;
        const height = image.naturalHeight || MAX_SIZE;
        const vector = file.type === 'image/svg+xml';
        const scale = Math.min(
            vector ? Infinity : 1,
            MAX_SIZE / Math.max(width, height),
        );
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        canvas
            .getContext('2d')!
            .drawImage(image, 0, 0, canvas.width, canvas.height);

        return await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, 'image/png'),
        );
    } finally {
        URL.revokeObjectURL(url);
    }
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
