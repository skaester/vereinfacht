<?php

namespace App\Support;

class Iban
{
    public static function clean(?string $value): string
    {
        return strtoupper(preg_replace('/\s/', '', (string) $value));
    }

    public static function isValid(string $iban): bool
    {
        if (!preg_match('/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/', $iban)) {
            return false;
        }
        $rest = 0;
        foreach (str_split(substr($iban, 4) . substr($iban, 0, 4)) as $char) {
            $digits = ctype_digit($char) ? $char : (string) (ord($char) - 55);
            $rest = (int) ($rest . $digits) % 97;
        }

        return $rest === 1;
    }

    /** Validation rule, an empty value is fine. */
    public static function rule(string $attribute, mixed $value, \Closure $fail): void
    {
        $iban = self::clean((string) $value);
        if ($iban !== '' && !self::isValid($iban)) {
            $fail('Die IBAN ist ungültig.');
        }
    }
}
