<?php

namespace App\Models\Behaviors;

trait PrefersLocale
{
    public function preferredLocale(): string
    {
        return in_array($this->preferred_locale, config('app.supported_locales'), true)
            ? $this->preferred_locale
            : config('app.supported_locales')[0];
    }
}
