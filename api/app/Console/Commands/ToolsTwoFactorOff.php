<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Support\TwoFactor;
use Illuminate\Console\Command;

/** The way back in for someone who lost the phone and the recovery codes. */
class ToolsTwoFactorOff extends Command
{
    protected $signature = 'tools:two-factor-off {email}';

    protected $description = 'Turns off the second step of the login for one account';

    public function handle(): int
    {
        $user = User::withoutGlobalScopes()->where('email', $this->argument('email'))->first();
        if (!$user) {
            $this->error('Es gibt keinen Benutzer mit dieser E-Mail-Adresse.');

            return self::FAILURE;
        }
        TwoFactor::turnOff($user);
        $this->info('Die Zwei-Faktor-Anmeldung ist für diesen Benutzer ausgeschaltet.');

        return self::SUCCESS;
    }
}
