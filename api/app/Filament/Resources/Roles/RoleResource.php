<?php

namespace App\Filament\Resources\Roles;

use Filament\Tables\Table;
use Filament\Schemas\Schema;
use Filament\Resources\Resource;
use Spatie\Permission\Models\Role;
use App\Support\RoleAreas;
use Filament\Actions\EditAction;
use Filament\Actions\DeleteAction;
use Illuminate\Support\Facades\DB;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Notifications\Notification;
use Filament\Tables\Columns\TextColumn;
use App\Filament\Resources\Roles\Pages\ListRoles;

class RoleResource extends Resource
{
    protected static ?string $model = Role::class;

    protected static string | \BackedEnum | null $navigationIcon = 'heroicon-o-lock-closed';

    protected static bool $isScopedToTenant = false;

    public static function getModelLabel(): string
    {
        return trans_choice('role.label', 1);
    }

    public static function getPluralModelLabel(): string
    {
        return trans_choice('role.label', 2);
    }

    public static function form(Schema $schema): Schema
    {
        return $schema
            ->components([
                TextInput::make('name')
                    ->label(__('validation.attributes.name'))
                    ->helperText(__('role.name_help'))
                    ->required()
                    ->maxLength(60)
                    // "|" separates roles in the permission package, "." and "," break translations
                    ->regex('/^[^|.,]+$/u')
                    ->unique(ignoreRecord: true)
                    ->disabled(fn(?Role $record): bool => self::isBuiltIn($record))
                    ->columnSpanFull(),
                ...collect(RoleAreas::options())->map(
                    fn(array $levels, string $area) => Select::make("areas.$area")
                        ->label(__("role.areas.$area"))
                        ->helperText(__("role.areas_help.$area"))
                        ->placeholder(__('role.levels.none'))
                        ->options(collect($levels)->mapWithKeys(fn(string $level) => [
                            $level => __('role.levels.' . (count($levels) === 1 ? 'allowed' : $level)),
                        ])->all())
                )->values()->all(),
            ])
            ->columns(2);
    }

    public static function isBuiltIn(?Role $role): bool
    {
        return $role && in_array($role->name, RoleAreas::BUILT_IN, true);
    }

    /** Creates or changes a role together with its permissions. */
    public static function saveRole(array $data, ?Role $role = null): Role
    {
        return DB::transaction(function () use ($data, $role) {
            $role ??= new Role(['guard_name' => 'web']);
            if (!self::isBuiltIn($role)) {
                $role->name = trim($data['name']);
            }
            $role->save();
            $role->syncPermissions(RoleAreas::toPermissions($data['areas'] ?? []));

            return $role;
        });
    }

    private static function usersCount(Role $role): int
    {
        return DB::table('model_has_roles')->where('role_id', $role->id)->distinct()->count('model_id');
    }

    public static function table(Table $table): Table
    {
        return $table
            ->columns([
                TextColumn::make('name')
                    ->formatStateUsing(fn(string $state): string => __('role.names')[$state] ?? $state)
                    ->searchable()
                    ->sortable(),
                TextColumn::make('users_count')
                    ->label(__('role.users_count'))
                    ->state(fn(Role $record): int => self::usersCount($record)),
            ])
            ->filters([
                //
            ])
            ->recordActions([
                EditAction::make()
                    ->hidden(fn(Role $record): bool => $record->name === RoleAreas::ADMIN)
                    ->mutateRecordDataUsing(fn(array $data, Role $record): array => [
                        ...$data,
                        'areas' => RoleAreas::fromPermissions($record->permissions->pluck('name')->all()),
                    ])
                    ->using(fn(array $data, Role $record): Role => self::saveRole($data, $record)),
                DeleteAction::make()
                    ->hidden(fn(Role $record): bool => self::isBuiltIn($record))
                    ->before(function (Role $record, DeleteAction $action): void {
                        // Users without a role would silently lose access to their club
                        if ($count = self::usersCount($record)) {
                            Notification::make()
                                ->title(__('role.in_use'))
                                ->body(trans_choice('role.in_use_help', $count, ['count' => $count]))
                                ->danger()
                                ->send();
                            $action->cancel();
                        }
                    }),
            ])
            ->toolbarActions([
                // ,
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
            'index' => ListRoles::route('/'),
        ];
    }
}
