<?php

namespace App\Filament\Resources\PaymentPeriods;

use Filament\Tables\Table;
use Filament\Schemas\Schema;
use App\Models\PaymentPeriod;
use Filament\Actions\EditAction;
use Filament\Resources\Resource;
use Filament\Actions\BulkActionGroup;
use Filament\Actions\DeleteBulkAction;
use Filament\Tables\Columns\TextColumn;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\DatePicker;
use Filament\Schemas\Components\Utilities\Get;
use Illuminate\Support\Carbon;
use App\Filament\Resources\PaymentPeriods\Pages\EditPaymentPeriod;
use App\Filament\Resources\PaymentPeriods\Pages\ListPaymentPeriods;
use App\Filament\Resources\PaymentPeriods\Pages\CreatePaymentPeriod;

class PaymentPeriodResource extends Resource
{
    protected static ?string $model = PaymentPeriod::class;

    protected static string | \BackedEnum | null $navigationIcon = 'heroicon-o-calendar';

    protected static bool $isScopedToTenant = false;

    public static function getModelLabel(): string
    {
        return trans_choice('payment-period.label', 1);
    }

    public static function getPluralModelLabel(): string
    {
        return trans_choice('payment-period.label', 2);
    }

    public static function form(Schema $schema): Schema
    {
        return $schema
            ->components([
                DatePicker::make('first_date')
                    ->label(__('payment-period.first_date'))
                    ->helperText(__('payment-period.first_date_help'))
                    ->native(false)
                    ->displayFormat('d.m.Y')
                    ->firstDayOfWeek(1)
                    ->closeOnDateSelection()
                    ->live()
                    ->required(),
                Select::make('rrule')
                    ->label(__('payment-period.repeat'))
                    ->options(fn(?PaymentPeriod $record): array => self::options($record))
                    ->live()
                    ->required()
                    ->helperText(fn(Get $get): string => self::preview($get('first_date'), $get('rrule')))
                    ->rule(fn(Get $get, ?PaymentPeriod $record) => function (string $attribute, mixed $value, \Closure $fail) use ($get, $record): void {
                        $taken = PaymentPeriod::query()
                            ->when($record, fn($query) => $query->whereKeyNot($record->getKey()))
                            ->where('rrule', $value)
                            ->whereDate('first_date', substr((string) $get('first_date'), 0, 10))
                            ->exists();
                        if ($taken) {
                            $fail(__('payment-period.taken'));
                        }
                    }),
            ]);
    }

    private static function options(?PaymentPeriod $record): array
    {
        $options = [];
        foreach (PaymentPeriod::NAMES as $months => $name) {
            $options[PaymentPeriod::rruleFor($months)] = $name;
        }
        // Other repetitions from before stay selectable
        if ($record?->rrule && !isset($options[$record->rrule])) {
            $options[$record->rrule] = PaymentPeriod::describe($record->rrule);
        }

        return $options;
    }

    private static function preview(?string $first, ?string $rrule): string
    {
        $dates = $first && $rrule ? PaymentPeriod::nextDates($rrule, Carbon::parse($first)->startOfDay(), 4) : [];

        return $dates
            ? __('payment-period.preview', ['dates' => collect($dates)->map->format('d.m.Y')->join(', ')])
            : __('payment-period.repeat_help');
    }

    public static function table(Table $table): Table
    {
        return $table
            ->columns([
                TextColumn::make('title')
                    ->label(__('payment-period.title')),
                TextColumn::make('next')
                    ->label(__('payment-period.next'))
                    ->placeholder(__('payment-period.no_date'))
                    ->state(fn(PaymentPeriod $record): ?string => (PaymentPeriod::nextDates($record->rrule, $record->first_date, 1)[0] ?? null)?->format('d.m.Y')),
            ])
            ->filters([
                //
            ])
            ->recordActions([
                EditAction::make(),
            ])
            ->toolbarActions([
                BulkActionGroup::make([
                    DeleteBulkAction::make(),
                ]),
            ]);
    }

    public static function getRelations(): array
    {
        return [
            //
        ];
    }

    public static function getPages(): array
    {
        return [
            'index' => ListPaymentPeriods::route('/'),
            'create' => CreatePaymentPeriod::route('/create'),
            'edit' => EditPaymentPeriod::route('/{record}/edit'),
        ];
    }
}
