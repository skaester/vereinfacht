<?php

namespace App\Support;

use Illuminate\Support\Carbon;

/**
 * Age classes of the German shooting federation (DSB) for shotgun. What counts
 * is the age reached during the sports year, which is the calendar year.
 *
 * A club can switch classes off. Their members then start in the next class
 * that is switched on, the same way as in the tournament program of the club.
 */
class AgeClass
{
    /** Juniors are those who do not reach this age during the year. */
    public const ADULT = 21;

    /** The main class, others move towards it if theirs is switched off. */
    private const BASE = 'HD1';

    /** Youngest class first: youngest age, men, women, both. */
    private const CLASSES = [
        'S' => [10, 'Schüler I', 'Schülerinnen I', 'Schüler/Schülerinnen I'],
        'J' => [15, 'Jugend', 'Jugend', 'Jugend'],
        'JUN2' => [17, 'Junioren II', 'Juniorinnen II', 'Junioren/Juniorinnen II'],
        'JUN1' => [19, 'Junioren I', 'Juniorinnen I', 'Junioren/Juniorinnen I'],
        'HD1' => [21, 'Herren I', 'Damen I', 'Herren/Damen I'],
        'HD2' => [41, 'Herren II', 'Damen II', 'Herren/Damen II'],
        'HD3' => [51, 'Herren III', 'Damen III', 'Herren/Damen III'],
        'HD4' => [61, 'Herren IV', 'Damen IV', 'Herren/Damen IV'],
        'HD5' => [71, 'Herren V', 'Damen V', 'Herren/Damen V'],
    ];

    public static function today(): Carbon
    {
        return now('Europe/Berlin');
    }

    /** The age reached during a year: only the year of birth counts. */
    public static function ageIn(Carbon $birthday, int $year): int
    {
        return $year - $birthday->year;
    }

    /** @return list<string> Youngest class first. */
    public static function keys(): array
    {
        return array_keys(self::CLASSES);
    }

    public static function name(string $key, ?string $gender = null): string
    {
        return self::CLASSES[$key][match ($gender) {
            'male' => 1,
            'female' => 2,
            default => 3,
        }];
    }

    /** @return array{int, int|null} Youngest and oldest age of a class. */
    public static function ages(string $key): array
    {
        $next = self::keys()[array_search($key, self::keys(), true) + 1] ?? null;

        return [self::CLASSES[$key][0], $next ? self::CLASSES[$next][0] - 1 : null];
    }

    /** The class by year of birth. */
    public static function natural(?Carbon $birthday, ?int $year = null): ?string
    {
        if (!$birthday) {
            return null;
        }
        $age = self::ageIn($birthday, $year ?? self::today()->year);

        return collect(self::CLASSES)->filter(fn (array $class) => $age >= $class[0])->keys()->last();
    }

    /**
     * The class somebody starts in without a choice of their own: younger ones
     * move up and older ones down towards the main class, then beyond it.
     *
     * @param  list<string>  $disabled
     */
    public static function automatic(string $natural, array $disabled): string
    {
        $keys = self::keys();
        $start = array_search($natural, $keys, true);
        if (!in_array($natural, $disabled, true)) {
            return $natural;
        }
        $direction = $start > array_search(self::BASE, $keys, true) ? -1 : 1;
        foreach ([$direction, -$direction] as $step) {
            for ($index = $start + $step; isset($keys[$index]); $index += $step) {
                if (!in_array($keys[$index], $disabled, true)) {
                    return $keys[$index];
                }
            }
        }

        return $natural;
    }

    /** Young people grow out of a class chosen for them, it is too young for them then. */
    public static function isOutgrown(string $chosen, string $natural): bool
    {
        $keys = self::keys();
        $index = array_search($chosen, $keys, true);

        return $index === false
            || ($index < array_search(self::BASE, $keys, true) && $index < array_search($natural, $keys, true));
    }

    /** @param  list<string>  $disabled */
    public static function start(string $natural, ?string $chosen, array $disabled): string
    {
        return $chosen && !self::isOutgrown($chosen, $natural) ? $chosen : self::automatic($natural, $disabled);
    }

    /** Name of the class by year of birth. */
    public static function for(?Carbon $birthday, ?string $gender, ?int $year = null): ?string
    {
        $key = self::natural($birthday, $year);

        return $key ? self::name($key, $gender) : null;
    }
}
