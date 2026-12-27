<?php

namespace App\Filament\Resources\Members\Pages;

use App\Filament\Resources\Members\MemberResource;
use App\Models\Member;
use Filament\Actions\Action;
use Filament\Actions\DeleteAction;
use Filament\Forms\Components\TextInput;
use Filament\Resources\Pages\EditRecord;

class EditMember extends EditRecord
{
    protected static string $resource = MemberResource::class;

    protected function getHeaderActions(): array
    {
        return [
            Action::make('number')
                ->label(__('member.number_change'))
                ->color('gray')
                ->authorize('update')
                ->modalDescription(__('member.number_confirm'))
                ->schema([
                    TextInput::make('number')
                        ->label(__('member.number_new'))
                        ->integer()
                        ->minValue(1)
                        ->maxValue(999999999)
                        ->required()
                        ->live(debounce: 400)
                        ->helperText(fn (?string $state): ?string => $this->describeNumber((int) $state)),
                ])
                ->action(function (array $data): void {
                    $this->getRecord()->changeNumber((int) $data['number']);
                    $this->refreshFormData(['member_number']);
                })
                ->successNotificationTitle(__('filament-panels::resources/pages/edit-record.notifications.saved.title')),
            DeleteAction::make(),
        ];
    }

    private function describeNumber(int $number): ?string
    {
        if ($number < 1 || $number === $this->getRecord()->member_number) {
            return null;
        }
        $clubId = $this->getRecord()->club_id;
        $other = Member::withoutGlobalScopes()->where('club_id', $clubId)->where('member_number', $number)->first();

        return match (true) {
            (bool) $other => __('member.number_other', ['name' => $other->full_name]),
            Member::isFormerNumber($clubId, $number) => __('member.number_former'),
            default => __('member.number_free'),
        };
    }
}
