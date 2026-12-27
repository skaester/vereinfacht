import type { DisciplineSum, TrainingSum } from '@/actions/club-areas';
import { useTranslations } from 'next-intl';

export default function DisciplineTable({
    disciplines,
    total,
}: {
    disciplines: DisciplineSum[];
    total: TrainingSum;
}) {
    const t = useTranslations('training');
    const rows = [...disciplines, { ...total, name: t('all') }];

    return (
        <table className="w-full max-w-xl" data-cy="disciplines-table">
            <thead>
                <tr className="border-b border-slate-300 text-sm">
                    <th className="py-1.5 text-left font-medium">
                        {t('discipline')}
                    </th>
                    <th className="px-3 text-right font-medium">
                        {t('days_head')}
                    </th>
                    <th className="text-right font-medium">{t('shots')}</th>
                </tr>
            </thead>
            <tbody>
                {rows.map(({ name, days, shots, missing }, index) => (
                    <tr
                        key={index}
                        className={
                            index === disciplines.length
                                ? 'border-t border-slate-300 font-medium'
                                : ''
                        }
                    >
                        <td className="py-1.5">{name}</td>
                        <td className="px-3 text-right tabular-nums">{days}</td>
                        <td className="text-right tabular-nums">
                            {shots ? shots.toLocaleString('de-DE') : '–'}
                            {missing > 0 && (
                                <span className="text-textSecondary block text-sm font-normal">
                                    {t('missing', { count: missing })}
                                </span>
                            )}
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}
