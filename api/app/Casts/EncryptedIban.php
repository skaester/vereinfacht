<?php

namespace App\Casts;

use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Contracts\Database\Eloquent\ComparesCastableAttributes;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Crypt;

/**
 * Stores IBANs encrypted with the APP_KEY. The prefix tells encrypted values
 * from plain ones, so records from an older backup stay readable.
 */
class EncryptedIban implements CastsAttributes, ComparesCastableAttributes
{
    public const PREFIX = 'enc:';

    public static function encrypt(?string $value): ?string
    {
        return $value === null || $value === '' || str_starts_with($value, self::PREFIX)
            ? $value
            : self::PREFIX . Crypt::encryptString($value);
    }

    public static function decrypt(?string $value): ?string
    {
        return $value !== null && str_starts_with($value, self::PREFIX)
            ? Crypt::decryptString(substr($value, strlen(self::PREFIX)))
            : $value;
    }

    public function get(Model $model, string $key, mixed $value, array $attributes): ?string
    {
        return self::decrypt($value);
    }

    public function set(Model $model, string $key, mixed $value, array $attributes): ?string
    {
        return self::encrypt($value === null ? null : (string) $value);
    }

    /** The same IBAN looks different each time it is encrypted. */
    public function compare(Model $model, string $key, mixed $firstValue, mixed $secondValue): bool
    {
        return self::decrypt($firstValue) === self::decrypt($secondValue);
    }
}
