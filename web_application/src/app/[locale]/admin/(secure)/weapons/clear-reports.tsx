'use client';

import { clearWeaponReports, type WeaponLicense } from '@/actions/club-areas';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

/** Clears finished reports from the list, all of them or a single one. */
export default function ClearReports({
    items,
    single = false,
}: {
    items: Pick<WeaponLicense, 'id' | 'memberId'>[];
    single?: boolean;
}) {
    const t = useTranslations('weapon');
    const router = useRouter();
    const [error, setError] = useState('');
    const [isBusy, start] = useTransition();
    const former = items.filter(({ memberId }) => !memberId).length;

    function clear() {
        const question = [
            t('clear_confirm', { count: single ? 1 : items.length }),
            former ? t('clear_former', { count: former }) : '',
        ];
        if (!window.confirm(question.filter(Boolean).join('\n\n'))) return;
        start(async () => {
            const result = await clearWeaponReports(items.map(({ id }) => id));
            setError('error' in result ? result.error : '');
            router.refresh();
        });
    }

    return (
        <>
            <button
                type="button"
                className={
                    single
                        ? 'w-fit cursor-pointer text-sm text-red-600 underline disabled:opacity-50'
                        : 'h-10 cursor-pointer rounded-lg border border-red-600 bg-white px-4 font-medium text-red-600 hover:bg-red-50 disabled:opacity-50'
                }
                disabled={isBusy}
                data-cy={single ? 'weapon-clear' : 'weapons-clear'}
                onClick={clear}
            >
                {t(single ? 'clear_one' : 'clear')}
            </button>
            {error && (
                <p className="w-full text-red-600" role="alert">
                    {error}
                </p>
            )}
        </>
    );
}
