<?php

namespace App\Filament\Resources\Members\Pages;

use App\Filament\Resources\Members\MemberResource;
use App\Models\WeaponLicense;
use Filament\Facades\Filament;
use Filament\Resources\Pages\CreateRecord;

class CreateMember extends CreateRecord
{
    protected static string $resource = MemberResource::class;

    protected function mutateFormDataBeforeCreate(array $data): array
    {
        // Needed for the member number, before the panel itself sets the club
        return [...$data, 'club_id' => Filament::getTenant()->getKey()];
    }

    protected function afterCreate(): void
    {
        if ($this->data['has_yellow_weapon_license'] ?? false) {
            WeaponLicense::addYellow($this->record);
        }
        if (filled($this->data['weapon_authority_email'] ?? null)) {
            WeaponLicense::setAuthorityEmail($this->record, $this->data['weapon_authority_email']);
        }
    }
}
