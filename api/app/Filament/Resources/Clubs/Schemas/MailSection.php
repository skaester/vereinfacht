<?php

namespace App\Filament\Resources\Clubs\Schemas;

use App\Support\MailSettings;
use Filament\Actions\Action;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Infolists\Components\TextEntry;
use Filament\Notifications\Notification;
use Filament\Schemas\Components\Section;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

/** The mail server of the installation, only shown to super admins like the whole panel. */
class MailSection
{
    public static function make(): Section
    {
        return Section::make(__('club.mail.title'))
            ->description(__('club.mail.description'))
            ->visibleOn('edit')
            ->columnSpanFull()
            ->schema([
                TextEntry::make('mail_state')->label(__('club.mail.state'))->state(fn () => self::state()),
            ])
            ->footerActions([self::edit(), self::forget()]);
    }

    private static function state(): string
    {
        $values = ['address' => config('mail.from.address'), 'host' => config('mail.mailers.smtp.host')];

        return match (true) {
            (bool) MailSettings::get() => __('club.mail.state_panel', $values),
            config('mail.default') === 'smtp' && $values['host'] !== 'smtp.example.org' => __('club.mail.state_server', $values),
            default => __('club.mail.state_none'),
        };
    }

    private static function edit(): Action
    {
        return Action::make('mail')
            ->label(__('club.mail.edit'))
            ->modalHeading(__('club.mail.title'))
            ->modalSubmitActionLabel(__('club.mail.save'))
            ->fillForm(function ($record) {
                $old = MailSettings::get();

                return [
                    'host' => $old['host'] ?? '',
                    'port' => $old['port'] ?? 587,
                    'username' => $old['username'] ?? $record->email,
                    'address' => $old['address'] ?? $record->email,
                    'name' => $old['name'] ?? $record->title,
                    'to' => auth()->user()->email,
                ];
            })
            ->schema([
                TextInput::make('address')->label(__('club.mail.address'))->helperText(__('club.mail.address_help'))->email()->required()->maxLength(200),
                TextInput::make('name')->label(__('club.mail.name'))->required()->maxLength(200)->notRegex('/[\r\n]/'),
                TextInput::make('host')->label(__('club.mail.host'))->helperText(__('club.mail.host_help'))->required()->maxLength(200)->regex('/^[A-Za-z0-9.-]+$/'),
                Select::make('port')->label(__('club.mail.port'))->selectablePlaceholder(false)->required()
                    ->options([587 => __('club.mail.port_587'), 465 => __('club.mail.port_465'), 25 => __('club.mail.port_25')]),
                TextInput::make('username')->label(__('club.mail.username'))->helperText(__('club.mail.username_help'))->maxLength(200)->autocomplete('off'),
                TextInput::make('password')->label(__('club.mail.password'))->helperText(__('club.mail.password_help'))
                    ->placeholder(fn () => (MailSettings::get()['password'] ?? '') !== '' ? __('club.mail.password_kept') : null)
                    ->password()->revealable()->maxLength(500)->autocomplete('new-password'),
                TextInput::make('to')->label(__('club.mail.to'))->email()->required()->maxLength(200),
            ])
            ->extraModalFooterActions(fn (Action $action): array => [
                $action->makeModalSubmitAction('test', ['test' => true])->label(__('club.mail.test'))->color('gray'),
            ])
            ->action(function (array $data, array $arguments, Action $action) {
                $settings = self::settings($data, $action);
                if (!($arguments['test'] ?? false)) {
                    MailSettings::store($settings);
                    Notification::make()->success()->title(__('club.mail.saved'))->send();

                    return;
                }
                self::test($settings, $data['to']);
                $action->halt();
            });
    }

    private static function settings(array $data, Action $action): array
    {
        $old = MailSettings::get();
        $username = trim($data['username'] ?? '');
        $password = (string) ($data['password'] ?? '');
        $needsPassword = $username !== '' && $password === '';

        // A stored password must not be sent to another server
        if ($needsPassword && ($old['password'] ?? '') !== '' && $old['host'] === $data['host'] && $old['username'] === $username) {
            $password = $old['password'];
        } elseif ($needsPassword) {
            Notification::make()->danger()->title(__('club.mail.password_again'))->send();
            $action->halt();
        }
        if ($data['host'] === 'smtp.gmail.com') {
            $password = str_replace(' ', '', $password); // shown in groups by Google
        }

        return [
            'host' => $data['host'], 'port' => (int) $data['port'], 'username' => $username, 'password' => $password,
            'address' => $data['address'], 'name' => $data['name'],
        ];
    }

    private static function test(array $settings, string $to): void
    {
        try {
            MailSettings::use($settings);
            Mail::raw("Der E-Mail-Versand von vereinfacht funktioniert.\n", fn ($mail) => $mail->to($to)
                ->from($settings['address'], $settings['name'])->subject('Test von vereinfacht'));
            Notification::make()->success()->title(__('club.mail.sent'))->body(__('club.mail.sent_body', ['to' => $to]))->persistent()->send();
        } catch (\Throwable $error) {
            Log::warning('Test mail failed: ' . $error::class . ' ' . $error->getCode());
            Notification::make()->danger()->title(__('club.mail.failed'))->body(e(MailSettings::explain($error)))->persistent()->send();
        } finally {
            MailSettings::reset();
        }
    }

    private static function forget(): Action
    {
        return Action::make('forgetMail')
            ->label(__('club.mail.forget'))
            ->color('gray')
            ->visible(fn () => (bool) MailSettings::get())
            ->requiresConfirmation()
            ->modalDescription(__('club.mail.forget_help'))
            ->action(function () {
                MailSettings::forget();
                Notification::make()->success()->title(__('club.mail.forgotten'))->send();
            });
    }
}
