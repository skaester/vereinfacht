<?php

namespace App\Support;

use Illuminate\Support\Carbon;

/**
 * Age classes of the German shooting federation (DSB) for shotgun. What counts
 * is the age reached during the sports year, which is the calendar year.
 */
class AgeClass
{
    /** Juniors are those who do not reach this age during the year. */
    public const ADULT = 21;

    /** Youngest age of each class; {} becomes "Herren" or "Damen". */
    private const CLASSES = [
        71 => '{} V',
        61 => '{} IV',
        51 => '{} III',
        41 => '{} II',
        21 => '{} I',
        19 => 'Junior{en} I',
        17 => 'Junior{en} II',
        15 => 'Jugend',
        10 => 'Schüler I',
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

    /** @return list<string> Names of all classes for both sexes, youngest first. */
    public static function names(): array
    {
        return array_reverse(array_map(fn (string $name) => strtr($name, ['{}' => 'Herren/Damen', '{en}' => 'en/Juniorinnen']), array_values(self::CLASSES)));
    }

    public static function for(?Carbon $birthday, ?string $gender, ?int $year = null): ?string
    {
        if (!$birthday) {
            return null;
        }

        $age = self::ageIn($birthday, $year ?? self::today()->year);
        foreach (self::CLASSES as $from => $name) {
            if ($age >= $from) {
                return match ($gender) {
                    'male' => strtr($name, ['{}' => 'Herren', '{en}' => 'en']),
                    'female' => strtr($name, ['{}' => 'Damen', '{en}' => 'innen']),
                    default => strtr($name, ['{}' => 'Herren/Damen', '{en}' => 'en/Juniorinnen']),
                };
            }
        }

        return null;
    }
}
