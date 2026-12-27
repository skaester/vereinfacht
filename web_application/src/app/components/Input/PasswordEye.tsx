'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface Props {
    isVisible: boolean;
    onToggle: () => void;
    controls: string;
}

/** Shows what is being typed. Stored passwords are never known here. */
export default function PasswordEye({ isVisible, onToggle, controls }: Props) {
    const t = useTranslations('general');
    const label = t(isVisible ? 'hide_password' : 'show_password');

    return (
        <button
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={isVisible}
            aria-controls={controls}
            data-cy={`${controls}-eye`}
            onClick={onToggle}
            className="absolute inset-y-0 right-0 flex w-12 cursor-pointer items-center justify-center rounded-md text-slate-600 outline-hidden hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-slate-600"
        >
            {isVisible ? (
                <EyeOff className="h-5 w-5" />
            ) : (
                <Eye className="h-5 w-5" />
            )}
        </button>
    );
}
