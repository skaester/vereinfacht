<?php

namespace App\Filament\Resources\MembershipTypes;

use Filament\Tables\Table;
use Filament\Schemas\Schema;
use App\Models\MembershipType;
use Filament\Actions\EditAction;
use Filament\Resources\Resource;
use Illuminate\Support\Number;
use Filament\Tables\Columns\TextColumn;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Schemas\Components\Utilities\Get;
use Filament\Forms\Components\RichEditor;
use Filament\Forms\Components\DateTimePicker;
use LaraZeus\SpatieTranslatable\Resources\Concerns\Translatable;
use App\Filament\Resources\MembershipTypes\Pages\EditMembershipType;
use App\Filament\Resources\MembershipTypes\Pages\ListMembershipTypes;
use App\Filament\Resources\MembershipTypes\Pages\CreateMembershipType;
use App\Filament\Resources\MembershipTypes\RelationManagers\DivisionsRelationManager;
use App\Filament\Resources\MembershipTypes\RelationManagers\MembershipsRelationManager;

class MembershipTypeResource extends Resource
{
    use Translatable;

    protected static ?string $model = MembershipType::class;

    protected static string | \BackedEnum | null $navigationIcon = 'heroicon-o-tag';

    public static function getNavigationGroup(): ?string
    {
        return trans_choice('club.label', 1);
    }

    public static function getModelLabel(): string
    {
        return trans_choice('membership-type.label', 1);
    }

    public static function getPluralModelLabel(): string
    {
        return trans_choice('membership-type.label', 2);
    }

    public static function form(Schema $schema): Schema
    {
        return $schema
            ->components([
                TextInput::make('title')
                    ->label(__('membership-type.title'))
                    ->required()
                    ->rules(['min:2', 'max:255']),
                RichEditor::make('description')
                    ->label(__('membership-type.description'))
                    ->required(),
                TextInput::make('admission_fee')
                    ->label(__('membership-type.admission_fee'))
                    ->numeric()
                    ->step(0.01)
                    ->prefix('€')
                    ->rules(['nullable', 'numeric', 'min:0']),
                Select::make('fee_months')
                    ->label(__('membership-type.fee_months'))
                    ->options(fn (): array => MembershipType::feeMonthsOptions())
                    ->default(12)
                    ->selectablePlaceholder(false)
                    ->required()
                    ->live()
                    ->helperText(__('membership-type.fee_months_help')),
                TextInput::make('monthly_fee')
                    ->label(__('membership-type.monthly_fee'))
                    ->numeric()
                    ->step(0.01)
                    ->prefix('€')
                    ->required()
                    ->live(debounce: 500)
                    ->helperText(fn (mixed $state, Get $get): ?string => is_numeric($state) && $state > 0 && $get('fee_months') && $get('fee_months') < 12
                        ? __('membership-type.monthly_fee_year', ['year' => Number::currency($state * 12 / $get('fee_months'), 'EUR', 'de')])
                        : null)
                    ->rules(['numeric', 'min:0']),
                TextInput::make('minimum_number_of_months')
                    ->label(__('membership-type.minimum_number_of_months'))
                    ->integer()
                    ->required()
                    ->rules(['numeric', 'min:0']),
                TextInput::make('minimum_number_of_members')
                    ->label(__('membership-type.minimum_number_of_members'))
                    ->integer()
                    ->required()
                    ->lte('maximum_number_of_members')
                    ->default(1)
                    ->helperText(__('membership-type.members_help'))
                    ->rules(['numeric', 'min:1']),
                TextInput::make('maximum_number_of_members')
                    ->label(__('membership-type.maximum_number_of_members'))
                    ->integer()
                    ->required()
                    ->gte('minimum_number_of_members')
                    ->default(1)
                    ->rules(['numeric', 'min:1']),
                TextInput::make('minimum_number_of_divisions')
                    ->label(__('membership-type.minimum_number_of_divisions'))
                    ->integer()
                    ->nullable()
                    ->lte('maximum_number_of_divisions')
                    ->rules(['nullable', 'numeric', 'min:0']),
                TextInput::make('maximum_number_of_divisions')
                    ->label(__('membership-type.maximum_number_of_divisions'))
                    ->integer()
                    ->nullable()
                    ->gte('minimum_number_of_divisions')
                    ->rules(['nullable', 'numeric', 'min:0']),
                TextInput::make('age_limit')
                    ->label(__('membership-type.age_limit'))
                    ->helperText(__('membership-type.age_limit_help'))
                    ->integer()
                    ->minValue(1)
                    ->maxValue(120)
                    ->requiredWith('next_type_id'),
                Select::make('next_type_id')
                    ->label(__('membership-type.next_type'))
                    ->options(fn (?MembershipType $record): array => $record
                        ? MembershipType::withoutGlobalScopes()->where('club_id', $record->club_id)->whereKeyNot($record->id)->orderBy('sort_order')->get()->pluck('title', 'id')->all()
                        : [])
                    ->requiredWith('age_limit'),
                DateTimePicker::make('updated_at')
                    ->label(__('validation.attributes.updated_at'))
                    ->disabled(),
                DateTimePicker::make('created_at')
                    ->label(__('validation.attributes.created_at'))
                    ->disabled(),
            ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->reorderable('sort_order')
            ->columns([
                TextColumn::make('title')
                    ->label(__('membership-type.title'))
                    ->searchable()
                    ->sortable(),
                TextColumn::make('admission_fee')
                    ->label(__('membership-type.admission_fee'))
                    ->money('EUR')
                    ->sortable(),
                TextColumn::make('monthly_fee')
                    ->label(__('membership-type.monthly_fee'))
                    ->money('EUR')
                    ->description(fn (MembershipType $record): string => __('membership-type.per.' . $record->fee_months))
                    ->sortable(),
                TextColumn::make('minimum_number_of_months')
                    ->label(__('membership-type.minimum_number_of_months'))
                    ->sortable(),
                TextColumn::make('minimum_number_of_members')
                    ->label(__('membership-type.minimum_number_of_members_short'))
                    ->sortable(),
                TextColumn::make('maximum_number_of_members')
                    ->label(__('membership-type.maximum_number_of_members_short'))
                    ->sortable(),
                TextColumn::make('minimum_number_of_divisions')
                    ->label(__('membership-type.minimum_number_of_divisions'))
                    ->sortable(),
                TextColumn::make('maximum_number_of_divisions')
                    ->label(__('membership-type.maximum_number_of_divisions'))
                    ->sortable(),
            ])
            ->filters([
                //
            ])
            ->recordActions([
                EditAction::make(),
            ])
            ->toolbarActions([
                //
            ]);
    }

    public static function getRelations(): array
    {
        return [
            DivisionsRelationManager::class,
            MembershipsRelationManager::class,
        ];
    }

    public static function getPages(): array
    {
        return [
            'index' => ListMembershipTypes::route('/'),
            'create' => CreateMembershipType::route('/create'),
            'edit' => EditMembershipType::route('/{record}/edit'),
        ];
    }
}
