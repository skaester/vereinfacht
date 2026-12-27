<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;
use Recurr\Rule;
use Recurr\Transformer\TextTransformer;
use Recurr\Transformer\Translator;

class PaymentPeriod extends Model
{
    use HasFactory;

    /** Repetitions on offer, by the number of months. */
    public const NAMES = [1 => 'monatlich', 3 => 'vierteljährlich', 6 => 'halbjährlich', 12 => 'jährlich'];

    protected $fillable = [
        'rrule',
        'first_date',
    ];

    protected $casts = [
        'first_date' => 'date',
    ];

    protected $appends = [
        'title',
    ];

    public function clubs(): BelongsToMany
    {
        return $this->belongsToMany(Club::class);
    }

    public function title(): Attribute
    {
        return Attribute::make(
            get: function () {
                return self::describe($this->rrule, $this->first_date);
            },
        );
    }

    public static function rruleFor(int $months): string
    {
        return $months % 12 ? "FREQ=MONTHLY;INTERVAL=$months" : 'FREQ=YEARLY;INTERVAL=' . $months / 12;
    }

    /** Months between two dates, or 0 for rules that are not made of months. */
    public static function monthsOf(?string $rrule): int
    {
        if (!preg_match('/^FREQ=(MONTHLY|YEARLY)(?:;INTERVAL=([1-9]\d?))?;?$/', trim((string) $rrule), $match)) {
            return 0;
        }

        return ($match[1] === 'YEARLY' ? 12 : 1) * (int) ($match[2] ?? 1);
    }

    /** @return list<Carbon> The next dates from today on. */
    public static function nextDates(string $rrule, ?Carbon $first, int $count): array
    {
        $months = self::monthsOf($rrule);
        $dates = [];

        for ($step = 0; $first && $months && count($dates) < $count && $step < 2000; $step++) {
            $date = $first->copy()->addMonthsNoOverflow($step * $months);
            if ($date->toDateString() >= now('Europe/Berlin')->toDateString()) {
                $dates[] = $date;
            }
        }

        return $dates;
    }

    /** For example "halbjährlich am 15.01. und 15.07." */
    public static function describe(string $rrule, ?Carbon $first = null): string
    {
        $months = self::monthsOf($rrule);
        $title = self::NAMES[$months] ?? self::transformRrule($rrule);
        if (!$first || !isset(self::NAMES[$months])) {
            return $title;
        }
        if ($months === 1) {
            return "$title am {$first->format('j')}.";
        }

        $days = collect(range(0, 12 / $months - 1))
            ->map(fn (int $step) => $first->copy()->addMonthsNoOverflow($step * $months)->format('m-d'))
            ->sort()->map(fn (string $day) => substr($day, 3) . '.' . substr($day, 0, 2) . '.');

        return "$title am " . $days->join(', ', ' und ');
    }

    public static function transformRrule(string $rrule): string
    {
        $rule = new Rule($rrule, now()->setDate(2024, 1, 1));
        $textTransformer = new TextTransformer(new Translator(app()->getLocale()));

        return $textTransformer->transform($rule);
    }
}
