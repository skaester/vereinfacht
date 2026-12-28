'use client';

import { clearChangeLog } from '@/actions/club-areas';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

export default function ClearButton() {
    const t = useTranslations('change_log');
    const router = useRouter();
    const [error, setError] = useState('');
    const [isBusy, start] = useTransition();

    return (
        <>
            <button
                type="button"
                className="ml-auto h-10 cursor-pointer rounded-lg border border-red-600 bg-white px-4 font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                disabled={isBusy}
                data-cy="log-clear"
                onClick={() => {
                    if (!window.confirm(t('clear_confirm'))) return;
                    start(async () => {
                        const result = await clearChangeLog();
                        setError('error' in result ? result.error : '');
                        router.replace('/admin/change-log');
                        router.refresh();
                    });
                }}
            >
                {t('clear')}
            </button>
            {error && (
                <p className="w-full text-red-600" role="alert">
                    {error}
                </p>
            )}
        </>
    );
}
