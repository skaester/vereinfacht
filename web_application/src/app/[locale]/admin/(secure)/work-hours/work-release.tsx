import type { WorkYear } from '@/actions/club-areas';
import { useTranslations } from 'next-intl';

const euro = (value: number) =>
    value.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

/** Hands the amounts of a finished year over to the direct debit. */
export default function WorkRelease({
    data: { year, members, isOver, isOutdated },
    isBusy,
    onRelease,
    onWithdraw,
}: {
    data: WorkYear;
    isBusy: boolean;
    onRelease: () => void;
    onWithdraw: () => void;
}) {
    const t = useTranslations('work.release');
    const charged = members.filter((member) => member.charge);
    const open = charged.filter((member) => member.charge?.state === 'open');
    const due = members.filter(
        ({ amount, charge }) =>
            amount > 0 && (!charge || charge.state === 'open'),
    );
    const total = (list: number[]) => euro(list.reduce((a, b) => a + b, 0));
    const button =
        'cursor-pointer rounded-lg px-4 py-2 font-medium disabled:cursor-default disabled:opacity-50';

    if (!due.length && !charged.length) return null;

    return (
        <div
            className="mt-4 rounded-xl border border-slate-300 p-4"
            data-cy="work-release"
        >
            <h3 className="font-semibold">{t('title')}</h3>
            <p className="mt-1 text-sm">
                {!isOver
                    ? t('too_early', { date: `01.01.${year + 1}` })
                    : charged.length
                      ? t('released', {
                            count: open.length,
                            amount: total(
                                open.map(({ charge }) => charge?.amount ?? 0),
                            ),
                            settled: charged.length - open.length,
                        })
                      : t('help')}
            </p>
            {isOver && isOutdated && (
                <p className="mt-1 text-sm text-amber-900">{t('outdated')}</p>
            )}
            {isOver && (
                <div className="mt-3 flex flex-wrap gap-3">
                    {(!charged.length || isOutdated) && (
                        <button
                            type="button"
                            className={`${button} bg-btnBgPrimary text-white`}
                            disabled={isBusy}
                            data-cy="work-release-go"
                            onClick={() =>
                                confirm(
                                    t('confirm', {
                                        count: due.length,
                                        amount: total(
                                            due.map(({ amount }) => amount),
                                        ),
                                        year: String(year),
                                    }),
                                ) && onRelease()
                            }
                        >
                            {t(charged.length ? 'update' : 'go')}
                        </button>
                    )}
                    {open.length > 0 && (
                        <button
                            type="button"
                            className={`${button} border border-slate-500 bg-white`}
                            disabled={isBusy}
                            data-cy="work-release-back"
                            onClick={() =>
                                confirm(t('withdraw_confirm')) && onWithdraw()
                            }
                        >
                            {t('withdraw')}
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
