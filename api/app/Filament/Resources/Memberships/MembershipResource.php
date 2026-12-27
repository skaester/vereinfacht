<?php

namespace App\Filament\Resources\Memberships;

use App\Models\Membership;
use Filament\Tables\Table;
use Filament\Schemas\Components\Utilities\Get;
use Filament\Schemas\Schema;
use Filament\Actions\EditAction;
use Filament\Resources\Resource;
use App\Enums\MembershipStatusEnum;
use Filament\Actions\BulkActionGroup;
use Filament\Forms\Components\Select;
use Filament\Actions\DeleteBulkAction;
use Filament\Forms\Components\Textarea;
use Filament\Tables\Columns\TextColumn;
use Illuminate\Database\Eloquent\Model;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\DatePicker;
use Filament\Schemas\Components\Fieldset;
use Filament\Tables\Filters\SelectFilter;
use Filament\Forms\Components\DateTimePicker;
use App\Filament\Resources\Memberships\Pages\EditMembership;
use App\Filament\Resources\Memberships\Pages\ListMemberships;
use App\Filament\Resources\Memberships\Pages\CreateMembership;

class MembershipResource extends Resource
{
    protected static ?string $model = Membership::class;

    protected static string | \BackedEnum | null $navigationIcon = 'heroicon-o-credit-card';

    public static function getNavigationGroup(): ?string
    {
        return trans_choice('club.label', 1);
    }

    public static function getModelLabel(): string
    {
        return trans_choice('membership.label', 1);
    }

    public static function getPluralModelLabel(): string
    {
        return trans_choice('membership.label', 2);
    }

    public static function form(Schema $schema): Schema
    {
        return $schema
            ->components([
                Select::make('membership_type_id')
                    ->label(trans_choice('membership-type.label', 1))
                    ->preload()
                    ->relationship(name: 'membershipType', titleAttribute: 'title')
                    ->searchable()
                    ->required(),
                DatePicker::make('started_at')
                    ->label(__('membership.started_at'))
                    ->required(),
                DatePicker::make('ended_at')
                    ->label(__('membership.ended_at'))
                    ->helperText(__('membership.ended_at_help'))
                    ->required(fn (Get $get): bool => $get('status') === MembershipStatusEnum::DECEASED->value)
                    ->rules(['nullable', 'after:started_at']),
                Textarea::make('notes')
                    ->label(__('membership.notes')),
                Select::make('status')
                    ->label(__('membership.status.label'))
                    ->options(MembershipStatusEnum::options())
                    ->live(),
                TextInput::make('voluntary_contribution')
                    ->label(__('membership.voluntary_contribution'))
                    ->helperText(__('membership.voluntary_contribution_help'))
                    ->numeric()
                    ->step(0.01)
                    ->prefix('€')
                    ->rules(['nullable', 'numeric', 'min:0']),
                Select::make('admission_fee_state')
                    ->label(__('membership.admission_fee_state.label'))
                    ->options(collect(['open', 'collected', 'paid', 'waived', 'done'])->mapWithKeys(fn (string $state) => [$state => __("membership.admission_fee_state.$state")]))
                    ->default('open')
                    ->selectablePlaceholder(false)
                    ->helperText(fn (?Membership $record) => $record?->admission_fee_status === 'exempt' ? __('membership.joined_as_junior') : null)
                    ->required(),
                TextInput::make('fee_waived_year')
                    ->label(__('membership.fee_waived_year'))
                    ->helperText(__('membership.fee_waived_year_help'))
                    ->integer()
                    ->minValue(2000)
                    ->maxValue(2100),
                TextInput::make('admission_fee_note')
                    ->label(__('membership.admission_fee_note'))
                    ->maxLength(255),
                DateTimePicker::make('updated_at')
                    ->label(__('validation.attributes.updated_at'))
                    ->disabled(),
                DateTimePicker::make('created_at')
                    ->label(__('validation.attributes.created_at'))
                    ->disabled(),
                Fieldset::make(__('membership.payment'))->schema(
                    self::paymentFields()
                ),
            ]);
    }

    public static function paymentFields()
    {
        return [
            TextInput::make('bank_account_holder')
                ->label(__('membership.bank_account_holder'))
                ->helperText(__('membership.bank_account_holder_help'))
                ->required(),
            TextInput::make('bank_iban')
                ->label(__('membership.bank_iban'))
                ->required(),
            Select::make('payment_period_id')
                ->label(trans_choice('payment-period.label', 1))
                ->getOptionLabelFromRecordUsing(fn(Model $record) => $record->title)
                ->relationship(name: 'paymentPeriod')
                ->required(),
        ];
    }

    public static function table(Table $table): Table
    {
        return $table
            ->columns([
                TextColumn::make('id')
                    ->label(__('id'))
                    ->sortable(),
                TextColumn::make('club.title')
                    ->label(trans_choice('club.label', 1))
                    ->sortable(),
                TextColumn::make('membershipType.title')
                    ->label(trans_choice('membership-type.label', 1))
                    ->sortable(),
                TextColumn::make('started_at')
                    ->label(__('membership.started_at'))
                    ->sortable()
                    ->date('d.m.Y'),
                TextColumn::make('status')
                    ->label(__('membership.status.label'))
                    ->formatStateUsing(fn(string $state): string => __("membership.status.{$state}"))
                    ->sortable()
                    ->badge()
                    ->color(fn(string $state): string => MembershipStatusEnum::from($state)->color()),
                TextColumn::make('monthly_fee')
                    ->label(__('membership.sum'))
                    ->money('EUR')
                    ->description(fn (Membership $record): string => __('membership-type.per.' . $record->getFeeMonths()))
                    ->state(function (Membership $record): float {
                        return $record->getFee();
                    })
                    ->sortable(),
            ])
            ->filters([
                SelectFilter::make('status')
                    ->label(__('membership.status.label'))
                    ->options(MembershipStatusEnum::options()),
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
            'index' => ListMemberships::route('/'),
            'create' => CreateMembership::route('/create'),
            'edit' => EditMembership::route('/{record}/edit'),
        ];
    }
}
