'use client';

import {
    saveAgeClasses,
    type AgeClassSettings as Settings,
} from '@/actions/members/record';
import MessageBox from '@/app/components/MessageBox';
import ScrollFrame from '@/app/components/Table/ScrollFrame';
import Text from '@/app/components/Text/Text';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState, useTransition } from 'react';

export default function AgeClassSettings({
    initial,
    mayChange,
}: {
    initial: Settings;
    mayChange: boolean;
}) {
    const t = useTranslations('age_classes');
    const [settings, setSettings] = useState(initial);
    const [error, setError] = useState('');
    const [isSaved, setIsSaved] = useState(false);
    const [isSaving, startSaving] = useTransition();
    const { classes, year } = settings;
    const count = classes.filter(({ isOn }) => isOn).length;

    const toggle = (key: string) => {
        const previous = settings;
        const next = classes.map((item) =>
            item.key === key ? { ...item, isOn: !item.isOn } : item,
        );
        setSettings({ year, classes: next });
        setError('');
        setIsSaved(false);
        startSaving(async () => {
            const result = await saveAgeClasses(
                next.filter(({ isOn }) => !isOn).map((item) => item.key),
            );
            if ('error' in result) {
                setSettings(previous);
                setError(result.error);
            } else {
                setSettings(result);
                setIsSaved(true);
            }
        });
    };

    return (
        <section className="shadow-card col-span-2 max-w-4xl rounded-3xl bg-white p-6">
            <Text preset="headline" tag="h2">
                {t('title', { year: String(year) })}
            </Text>
            <Text className="mt-2">{t('intro')}</Text>
            {error && (
                <div className="mt-4">
                    <MessageBox preset="error" message={error} />
                </div>
            )}
            <ScrollFrame className="mt-4">
                <table className="text-textPrimary w-full border-collapse text-base">
                    <thead className="text-textSecondary border-b border-slate-300 text-sm">
                        <tr>
                            <th className="px-4 py-2.5 text-left font-medium">
                                {t('class')}
                            </th>
                            <th className="px-4 py-2.5 text-left font-medium">
                                {t('age')}
                            </th>
                            <th className="px-4 py-2.5 text-center font-medium">
                                {t('members')}
                            </th>
                            <th className="px-4 py-2.5 text-center font-medium">
                                {t('starters')}
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                        {classes.map((item) => (
                            <tr
                                key={item.key}
                                data-cy={`age-class-${item.key}`}
                                className={
                                    item.isOn ? '' : 'text-textSecondary'
                                }
                            >
                                <td className="px-4 py-2.5 md:sticky md:left-0 md:z-10 md:bg-white">
                                    <label className="flex w-fit cursor-pointer items-center gap-3">
                                        <input
                                            type="checkbox"
                                            className="accent-btnBgPrimary h-5 w-5 shrink-0"
                                            checked={item.isOn}
                                            disabled={
                                                !mayChange ||
                                                isSaving ||
                                                (item.isOn && count === 1)
                                            }
                                            onChange={() => toggle(item.key)}
                                        />
                                        {item.men === item.women
                                            ? item.men
                                            : `${item.men} / ${item.women}`}
                                    </label>
                                </td>
                                <td className="px-4 py-2.5 whitespace-nowrap">
                                    {item.to
                                        ? `${item.from}–${item.to}`
                                        : t('from', {
                                              age: String(item.from),
                                          })}
                                </td>
                                <td className="px-4 py-2.5 text-center tabular-nums">
                                    {item.members}
                                </td>
                                <td className="px-4 py-2.5 text-center tabular-nums">
                                    {item.starters}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </ScrollFrame>
            <Text preset="body-sm" className="mt-4">
                {t('hint')}{' '}
                <Link className="underline" href="/admin/members?startsUp=true">
                    {t('show')}
                </Link>
            </Text>
            <p role="status" className="mt-2 min-h-6 text-sm text-green-700">
                {isSaved && !isSaving ? t('saved') : ''}
            </p>
        </section>
    );
}
