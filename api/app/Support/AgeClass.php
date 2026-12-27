<?php

namespace App\Support;

use Illuminate\Support\Carbon;

/**
 * Age classes of the German shooting federation (DSB) for shotgun. What counts
 * is the age reached during the sports year, which is the calendar year.
 */
class AgeClass
{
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

    public static function for(?Carbon $birthday, ?string $gender, ?int $year = null): ?string
    {
        if (!$birthday) {
            return null;
        }

        $age = ($year ?? self::today()->year) - $birthday->year;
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
