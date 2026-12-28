'use client';

import { useTranslations } from 'next-intl';
import { usePathname, useRouter } from 'next/navigation';

/** For lists without columns: the page reads the choice from the address. */
export default function SortParamSelect({
    value = '',
    options,
}: {
    value?: string;
    options: [value: string, label: string][];
}) {
    const t = useTranslations('general.sort');
    const router = useRouter();
    const pathname = usePathname();

    return (
        <label className="flex w-fit items-center gap-2">
            {t('label')}
            <select
                className="h-9 rounded-lg border border-slate-500 bg-white px-2"
                data-cy="sort-select"
                value={value}
                onChange={({ target }) =>
                    router.replace(
                        target.value
                            ? `${pathname}?sort=${target.value}`
                            : pathname,
                        { scroll: false },
                    )
                }
            >
                {options.map(([key, label]) => (
                    <option key={key} value={key}>
                        {label}
                    </option>
                ))}
            </select>
        </label>
    );
}
