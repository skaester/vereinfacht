<?php

namespace App\Http\Controllers;

use App\Enums\MembershipStatusEnum;
use App\Models\Membership;
use App\Models\PaymentPeriod;
use App\Models\Receipt;
use App\Models\Statement;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

/**
 * What a business year is made of. It is the calendar year in Germany.
 * Nothing is reset: every year only looks at its own entries.
 */
class BusinessYearController extends Controller
{
    private const ZONE = 'Europe/Berlin';

    public function show(Request $request)
    {
        $user = $request->user();
        abort_unless($user->can('view tools'), 403);
        $current = now(self::ZONE)->year;
        $year = (int) ($request->validate(['year' => ['nullable', 'integer', 'between:1970,2100']])['year'] ?? $current);
        $clubId = getPermissionsTeamId();

        $receipts = $user->can('viewAny', Receipt::class) ? Receipt::withoutGlobalScopes()->where('club_id', $clubId) : null;
        $statements = $user->can('viewAny', Statement::class) ? Statement::withoutGlobalScopes()->where('club_id', $clubId) : null;
        $first = collect([$receipts?->clone()->min('booking_date'), $statements?->clone()->min('date')])->filter()
            ->map(fn ($date) => Carbon::parse($date)->timezone(self::ZONE)->year)->push($current)->min();

        return response()->json([
            'current' => $current,
            'year' => $year,
            'first' => max($first, $current - 30),
            'sums' => $receipts ? [$year => $this->sums($receipts, $year), $year - 1 => $this->sums($receipts, $year - 1)] : null,
            'fees' => $year === $current && $user->can('viewAny', Membership::class) ? $this->fees($clubId, $year) : null,
        ]);
    }

    /** Income and expenses in cents, whatever sign they were entered with. */
    private function sums($receipts, int $year): array
    {
        $sums = $receipts->clone()
            ->where('booking_date', '>=', Carbon::create($year, 1, 1, 0, 0, 0, self::ZONE)->utc())
            ->where('booking_date', '<', Carbon::create($year + 1, 1, 1, 0, 0, 0, self::ZONE)->utc())
            ->selectRaw('receipt_type, SUM(amount) as cents')->groupBy('receipt_type')->toBase()->pluck('cents', 'receipt_type');

        return ['income' => abs((int) ($sums['income'] ?? 0)), 'expense' => abs((int) ($sums['expense'] ?? 0))];
    }

    /** The fee of the whole year of everyone who has to pay in it, and the next date. */
    private function fees(int|string $clubId, int $year): array
    {
        Membership::followDates((int) $clubId);
        $from = "$year-01-01";
        $list = Membership::withoutGlobalScopes()->where('club_id', $clubId)
            ->where(fn ($query) => $query->where('status', MembershipStatusEnum::ACTIVE->value)
                ->orWhere(fn ($query) => $query->where('status', MembershipStatusEnum::CANCELLED->value)->whereNotNull('ended_at')))
            ->with(['membershipType' => fn ($query) => $query->withoutGlobalScopes(), 'paymentPeriod'])->get()
            ->filter(fn (Membership $item) => (!$item->started_at || $item->started_at->timezone(self::ZONE)->format('Y-m-d') <= "$year-12-31")
                && (!$item->ended_at || $item->ended_at->timezone(self::ZONE)->format('Y-m-d') >= $this->firstDue($item->paymentPeriod, $from)));

        return [
            'next' => $list->pluck('paymentPeriod')->filter()->unique('id')
                ->map(fn (PaymentPeriod $period) => (PaymentPeriod::nextDates($period->rrule, $period->first_date, 1)[0] ?? null)?->format('Y-m-d'))
                ->filter()->min(),
            'list' => $list->map(fn (Membership $item) => [
                'id' => (string) $item->id,
                'cents' => $item->fee_waived_year === $year ? 0 : (int) round($item->getFee() * 100 * 12 / $item->getFeeMonths()),
                'yearly' => PaymentPeriod::monthsOf($item->paymentPeriod?->rrule) >= 12,
            ])->values(),
        ];
    }

    /** Whoever left before the first date of the year does not pay for it any more. */
    private function firstDue(?PaymentPeriod $period, string $from): string
    {
        $months = PaymentPeriod::monthsOf($period?->rrule);
        if (!$months || !$period->first_date) {
            return $from;
        }
        for ($step = 0; $step < 2000; $step++) {
            $date = $period->first_date->copy()->addMonthsNoOverflow($step * $months)->format('Y-m-d');
            if ($date >= $from) {
                return $date;
            }
        }

        return $from;
    }
}
