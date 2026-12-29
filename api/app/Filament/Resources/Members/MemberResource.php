<?php

namespace App\Filament\Resources\Members;

use App\Models\Member;
use Filament\Tables\Table;
use Filament\Schemas\Schema;
use Illuminate\Support\Carbon;
use App\Enums\GenderOptionEnum;
use Filament\Actions\EditAction;
use Filament\Resources\Resource;
use Filament\Forms\Components\Select;
use Filament\Tables\Columns\IconColumn;
use Filament\Tables\Columns\TextColumn;
use Illuminate\Database\Eloquent\Model;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\Radio;
use Filament\Forms\Components\Toggle;
use Filament\Forms\Components\DatePicker;
use Filament\Schemas\Components\Fieldset;
use Filament\Forms\Components\DateTimePicker;
use App\Filament\Resources\Members\Pages\EditMember;
use App\Filament\Resources\Members\Pages\ListMembers;
use App\Filament\Resources\Members\Pages\CreateMember;
use App\Filament\Resources\Clubs\RelationManagers\DivisionsRelationManager;

class MemberResource extends Resource
{
    protected static ?string $model = Member::class;

    protected static string | \BackedEnum | null $navigationIcon = 'heroicon-o-user-group';

    public static function getNavigationGroup(): ?string
    {
        return trans_choice('club.label', 1);
    }

    public static function getModelLabel(): string
    {
        return trans_choice('member.label', 1);
    }

    public static function getPluralModelLabel(): string
    {
        return trans_choice('member.label', 2);
    }

    public static function form(Schema $schema): Schema
    {
        return $schema
            ->components([
                // Changed with an action of the page, which asks for confirmation
                TextInput::make('member_number')
                    ->label(__('member.member_number'))
                    ->disabled()
                    ->visibleOn('edit'),
                TextInput::make('title')
                    ->label(__('member.title'))
                    ->maxLength(255),
                TextInput::make('first_name')
                    ->label(__('member.first_name'))
                    ->required(),
                TextInput::make('last_name')
                    ->label(__('member.last_name'))
                    ->required(),
                TextInput::make('email')
                    ->label(__('member.email'))
                    ->email()
                    ->rules(['nullable']),
                Select::make('membership_id')
                    ->label(trans_choice('membership.label', 1))
                    ->relationship(name: 'membership', titleAttribute: 'title')
                    ->getOptionLabelFromRecordUsing(fn(Model $record) => $record->title)
                    ->required(),
                Select::make('gender')
                    ->label(__('member.gender'))
                    ->options([
                        GenderOptionEnum::MALE->value => __('member.gender_options.' . GenderOptionEnum::MALE->value),
                        GenderOptionEnum::FEMALE->value => __('member.gender_options.' . GenderOptionEnum::FEMALE->value),
                        GenderOptionEnum::OTHER->value => __('member.gender_options.' . GenderOptionEnum::OTHER->value),
                    ])
                    ->rules(['nullable']),
                DatePicker::make('birthday')
                    ->label(__('validation.attributes.birthday')),
                DateTimePicker::make('updated_at')
                    ->label(__('validation.attributes.updated_at'))
                    ->disabled(),
                DateTimePicker::make('created_at')
                    ->label(__('validation.attributes.created_at'))
                    ->disabled(),
                Fieldset::make(__('validation.attributes.address'))->schema(
                    self::addressFields()
                ),
                Fieldset::make(__('member.more'))->schema([
                    ...collect(['mobile_number', 'work_phone_number', 'fax_number', 'company', 'nationality', 'functions'])
                        ->map(fn(string $name) => TextInput::make($name)->label(__("member.$name"))->maxLength(255)),
                    // Asked for everybody who joins, there is no default answer
                    Radio::make('has_yellow_weapon_license')->label(__('member.has_yellow_weapon_license'))->boolean(__('member.yes'), __('member.no'))->inline()->required()->dehydrated(false)->visibleOn('create'),
                    Radio::make('has_hunting_license')->label(__('member.has_hunting_license'))->boolean(__('member.yes'), __('member.no'))->inline()->required(),
                    TextInput::make('weapon_authority_email')->label(__('member.weapon_authority_email'))->email()->maxLength(255)->dehydrated(false)->visibleOn('create'),
                    DatePicker::make('hunting_license_valid_until')->label(__('member.hunting_license_valid_until')),
                    Toggle::make('is_range_supervisor')->label(__('member.is_range_supervisor')),
                ]),
                Fieldset::make(__('member.association'))->schema([
                    TextInput::make('association_number')->label(__('member.association_number'))->maxLength(255),
                    TextInput::make('association_card_number')->label(__('member.association_card_number'))->maxLength(255),
                    DatePicker::make('association_joined_at')->label(__('member.association_joined_at')),
                    DatePicker::make('state_association_joined_at')->label(__('member.state_association_joined_at')),
                ]),
            ]);
    }

    public static function addressFields()
    {
        return [
            TextInput::make('address')
                ->label(__('validation.attributes.address')),
            TextInput::make('zip_code')
                ->label(__('validation.attributes.postal_code')),
            TextInput::make('city')
                ->label(__('validation.attributes.city')),
            TextInput::make('country')
                ->label(__('validation.attributes.country')),
            TextInput::make('phone_number')
                ->label(__('validation.attributes.phone'))
                ->rules(['nullable']),
        ];
    }

    public static function table(Table $table): Table
    {
        return $table
            ->columns([
                TextColumn::make('member_number')
                    ->label(__('member.member_number_short'))
                    ->searchable()
                    ->sortable(),
                TextColumn::make('first_name')
                    ->label(__('member.first_name'))
                    ->searchable()
                    ->sortable(),
                TextColumn::make('last_name')
                    ->label(__('member.last_name'))
                    ->searchable()
                    ->sortable(),
                TextColumn::make('age')
                    ->label(__('member.age')),
                TextColumn::make('age_class')
                    ->label(__('member.age_class'))
                    ->formatStateUsing(fn (string $state, Member $record) => $record->starts_up ? "$state · Hochstarter" : $state),
                TextColumn::make('membership.title')
                    ->label(trans_choice('membership.label', 1)),
                TextColumn::make('membership.started_at')
                    ->label(__('membership.started_at'))
                    ->date('d.m.Y')
                    ->sortable(),
                IconColumn::make('consented_media_publication_at')
                    ->label(__('member.has_consented_media_publication'))
                    ->state(fn($record): string => $record->consented_media_publication_at?->isPast() ? 'ja' : '')
                    ->icon(fn(string $state): string => $state ? 'heroicon-o-check' : ''),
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
        ];
    }

    public static function getPages(): array
    {
        return [
            'index' => ListMembers::route('/'),
            'create' => CreateMember::route('/create'),
            'edit' => EditMember::route('/{record}/edit'),
        ];
    }
}
