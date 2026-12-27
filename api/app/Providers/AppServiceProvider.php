<?php

namespace App\Providers;

use App\Support\MailSettings;
use Filament\Forms\Components\DatePicker;
use Filament\Forms\Components\DateTimePicker;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Support\Facades\App;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Number;
use Illuminate\Support\ServiceProvider;
use Spatie\Translatable\Facades\Translatable;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        Translatable::fallback(
            fallbackAny: true,
        );
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        MailSettings::apply();
        Queue::before(static fn () => MailSettings::apply());

        // Not the picker of the browser: that one follows the language of the browser
        DateTimePicker::configureUsing(static fn (DateTimePicker $picker) => $picker
            ->native(false)
            ->firstDayOfWeek(1)
            ->seconds(false)
            ->displayFormat($picker instanceof DatePicker ? 'd.m.Y' : 'd.m.Y, H:i')
            ->timezone($picker instanceof DatePicker ? null : 'Europe/Berlin'));

        // Amounts are always written the German way, e.g. 75,00 €
        Number::useLocale(config('app.locale'));

        /**
         * this is needed for laravel to generate correct urls and
         * to report the right protocol from the request() helper in a reverse proxy docker setup
         * otherwiese the request() helper will report the wrong protocol in vendor dependencies
         */
        if (App::environment('production')) {
            URL::forceScheme('https');
            $this->app['request']->server->set('HTTPS', true);
        }

        ResetPassword::createUrlUsing(function (object $notifiable, string $token) {
            $url = config('app.web_application_url');

            $locale = app()->getLocale();
            $email = urlencode($notifiable->getEmailForPasswordReset());

            return "{$url}/{$locale}/admin/auth/reset-password?token={$token}";
        });
    }
}
