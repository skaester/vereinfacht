<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;

/**
 * The second step of the login: a code from an app on the phone. The admin
 * panel and the web application share the setting of an account.
 */
class TwoFactor
{
    public const REQUIRED = 'TWO_FACTOR_REQUIRED';

    public const INVALID = 'TWO_FACTOR_INVALID';

    public const LOCKED = 'TWO_FACTOR_LOCKED';

    public static function provider(): PanelTwoFactor
    {
        // One step of 30 seconds before and after, for clocks that are off
        return PanelTwoFactor::make()->recoverable()->brandName('vereinfacht')->codeWindow(1);
    }

    public static function isOn(User $user): bool
    {
        return filled($user->getAppAuthenticationSecret());
    }

    /** Null if the code is right, otherwise what is wrong. */
    public static function check(User $user, #[\SensitiveParameter] ?string $code): ?string
    {
        $code = trim((string) $code);
        if ($code === '') {
            return self::REQUIRED;
        }
        // Six digits could be guessed without this limit
        $key = "two-factor:{$user->id}";
        if (RateLimiter::tooManyAttempts($key, 5)) {
            return self::LOCKED;
        }
        RateLimiter::hit($key, 900);

        $digits = preg_replace('/\s+/', '', $code);
        $isRight = preg_match('/^\d{6}$/D', $digits)
            ? self::provider()->verifyCode($digits, $user->getAppAuthenticationSecret(), true)
            : self::useRecoveryCode($user, $code);

        if (!$isRight) {
            return self::INVALID;
        }
        RateLimiter::clear($key);

        return null;
    }

    /**
     * Each code works once. Filament's own check finds nobody here, because
     * the club scope hides all accounts before the login.
     */
    private static function useRecoveryCode(User $user, #[\SensitiveParameter] string $code): bool
    {
        return DB::transaction(function () use ($user, $code) {
            $locked = User::withoutGlobalScopes()->whereKey($user->id)->lockForUpdate()->first();
            $codes = $locked?->getAppAuthenticationRecoveryCodes() ?? [];
            $left = array_values(array_filter($codes, fn ($hash) => !Hash::check($code, $hash)));
            if (count($left) === count($codes)) {
                return false;
            }
            $locked->saveAppAuthenticationRecoveryCodes($left);

            return true;
        });
    }

    public static function turnOff(User $user): void
    {
        $user->saveAppAuthenticationSecret(null);
        $user->saveAppAuthenticationRecoveryCodes(null);
        RateLimiter::clear("two-factor:{$user->id}");
    }
}
