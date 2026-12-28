<?php

namespace App\Providers\Filament;

use Filament\Panel;
use App\Models\Club;
use App\Support\TwoFactor;
use Filament\PanelProvider;
use Filament\Enums\ThemeMode;
use Filament\View\PanelsRenderHook;
use Filament\Pages\Dashboard;
use Filament\Support\Colors\Color;
use Filament\Widgets\AccountWidget;
use App\Http\Middleware\ApplyTenantScopes;
use Filament\Http\Middleware\Authenticate;
use LaraZeus\SpatieTranslatable\Actions\LocaleSwitcher;
use App\Http\Middleware\UsePreferredLocale;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Filament\Http\Middleware\AuthenticateSession;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\View\Middleware\ShareErrorsFromSession;
use Filament\Http\Middleware\DisableBladeIconComponents;
use LaraZeus\SpatieTranslatable\SpatieTranslatablePlugin;
use Filament\Http\Middleware\DispatchServingFilamentEvent;
use Illuminate\Foundation\Http\Middleware\VerifyCsrfToken;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;

class AdminPanelProvider extends PanelProvider
{
    public function boot(): void
    {
        // Nothing to switch with a single language
        LocaleSwitcher::configureUsing(
            fn(LocaleSwitcher $action) => $action->hidden(count(config('app.supported_locales')) < 2)
        );
    }

    public function panel(Panel $panel): Panel
    {
        return $panel
            ->default()
            ->id('admin')
            ->path('admin')
            ->authGuard('web')
            ->viteTheme('resources/css/filament/admin/theme.css')
            ->tenant(Club::class)
            ->searchableTenantMenu()
            ->login()
            ->profile()
            ->multiFactorAuthentication([TwoFactor::provider()])
            ->defaultThemeMode(ThemeMode::Light)
            // Light, dark or system applies to the web application as well
            ->renderHook(PanelsRenderHook::HEAD_START, fn() => view('filament.admin.shared-theme'))
            ->brandLogo(fn() => view('filament.admin.logo'))
            ->brandName(__('admin.name') . ' ' . config('app.name'))
            ->colors([
                'primary' => Color::Blue,
            ])
            ->plugins([
                SpatieTranslatablePlugin::make()
                    ->defaultLocales(config('app.supported_locales')),
            ])
            ->discoverResources(in: app_path('Filament/Resources'), for: 'App\\Filament\\Resources')
            ->discoverPages(in: app_path('Filament/Pages'), for: 'App\\Filament\\Pages')
            ->pages([
                Dashboard::class,
            ])
            ->discoverWidgets(in: app_path('Filament/Widgets'), for: 'App\\Filament\\Widgets')
            ->widgets([
                AccountWidget::class,
            ])
            ->middleware([
                EncryptCookies::class,
                AddQueuedCookiesToResponse::class,
                StartSession::class,
                UsePreferredLocale::class,
                AuthenticateSession::class,
                ShareErrorsFromSession::class,
                VerifyCsrfToken::class,
                SubstituteBindings::class,
                DisableBladeIconComponents::class,
                DispatchServingFilamentEvent::class,
            ])
            ->authMiddleware([
                Authenticate::class,
            ])
            ->tenantMiddleware([
                ApplyTenantScopes::class,
            ], isPersistent: true);
    }
}
