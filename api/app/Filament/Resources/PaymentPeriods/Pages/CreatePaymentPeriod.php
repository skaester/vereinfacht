<?php

namespace App\Filament\Resources\PaymentPeriods\Pages;

use Filament\Facades\Filament;
use Filament\Resources\Pages\CreateRecord;
use App\Filament\Resources\PaymentPeriods\PaymentPeriodResource;

class CreatePaymentPeriod extends CreateRecord
{
    protected static string $resource = PaymentPeriodResource::class;

    /** Without this step nobody could choose the new period. */
    protected function afterCreate(): void
    {
        Filament::getTenant()?->paymentPeriods()->syncWithoutDetaching([$this->record->getKey()]);
    }
}
