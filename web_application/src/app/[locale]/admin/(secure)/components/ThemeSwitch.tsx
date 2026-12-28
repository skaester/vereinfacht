'use client';

import { getTheme, setTheme, Theme, themes } from '@/utils/theme';
import { MonitorIcon, MoonIcon, SunIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

const icons = { light: SunIcon, dark: MoonIcon, system: MonitorIcon };

/** Light, dark or as the device: the same choice as in the admin console. */
export default function ThemeSwitch() {
    const t = useTranslations('admin.theme');
    const [theme, setCurrent] = useState<Theme>(getTheme);

    return (
        <div
            role="radiogroup"
            aria-label={t('title')}
            className="mb-1 grid grid-cols-3 gap-1 border-b border-slate-200 p-1 pb-2"
        >
            {themes.map((name) => {
                const Icon = icons[name];

                return (
                    <button
                        key={name}
                        type="button"
                        role="radio"
                        aria-checked={theme === name}
                        data-cy={`theme-${name}`}
                        onClick={() => {
                            setTheme(name);
                            setCurrent(name);
                        }}
                        className={`focus-visible:ring-borderFocus flex cursor-pointer flex-col items-center gap-1 rounded-lg px-2 py-2 text-xs font-medium outline-hidden focus-visible:ring-2 ${
                            theme === name
                                ? 'text-textLink bg-slate-100'
                                : 'text-textSecondary hover:bg-slate-50'
                        }`}
                    >
                        <Icon className="size-5" aria-hidden="true" />
                        {t(name)}
                    </button>
                );
            })}
        </div>
    );
}
