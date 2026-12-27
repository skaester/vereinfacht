<?php

namespace App\Filament\Resources\Users\Pages;

use App\Support\TwoFactor;
use Filament\Actions\Action;
use Filament\Notifications\Notification;
use Illuminate\Support\Arr;
use Filament\Actions\DeleteAction;
use Illuminate\Database\Eloquent\Model;
use Filament\Resources\Pages\EditRecord;
use App\Filament\Resources\Users\UserResource;

class EditUser extends EditRecord
{
    protected static string $resource = UserResource::class;

    protected function getHeaderActions(): array
    {
        return [
            // For a lost phone. One's own is turned off in the profile, with a code.
            Action::make('two_factor_off')
                ->label(__('user.two_factor_off'))
                ->color('gray')
                ->requiresConfirmation()
                ->modalDescription(__('user.two_factor_off_help'))
                ->visible(fn(): bool => TwoFactor::isOn($this->record) && !$this->record->is(auth()->user()))
                ->action(function () {
                    TwoFactor::turnOff($this->record);
                    Notification::make()->success()->title(__('user.two_factor_is_off'))->send();
                }),
            DeleteAction::make(),
        ];
    }

    /**
     * is_super_admin is intentionally not mass assignable, so it is set explicitly.
     * The field is absent when disabled (own account), which keeps the current value.
     */
    protected function handleRecordUpdate(Model $record, array $data): Model
    {
        $record->fill(Arr::except($data, ['is_super_admin']));

        if (array_key_exists('is_super_admin', $data)) {
            $record->forceFill(['is_super_admin' => (bool) $data['is_super_admin']]);
        }

        $record->save();

        return $record;
    }
}
