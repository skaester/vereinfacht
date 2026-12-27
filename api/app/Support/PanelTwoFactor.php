<?php

namespace App\Support;

use Filament\Auth\MultiFactor\App\AppAuthentication;
use Filament\Schemas\Components\Utilities\Get;
use Illuminate\Contracts\Auth\Authenticatable;

/**
 * Filament leaves the "required" of the first digit in the page after someone
 * chose a recovery code. The browser then refuses to send the form.
 */
class PanelTwoFactor extends AppAuthentication
{
    public function getChallengeFormComponents(Authenticatable $user): array
    {
        $components = parent::getChallengeFormComponents($user);
        $components[0]->required(false)
            ->rule('required', fn (Get $get): bool => !$get('useRecoveryCode') || blank($get('recoveryCode')));

        return $components;
    }
}
