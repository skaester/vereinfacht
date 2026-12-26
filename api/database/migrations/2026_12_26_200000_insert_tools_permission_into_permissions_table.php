<?php

use Illuminate\Support\Facades\DB;
use Illuminate\Database\Migrations\Migration;

/**
 * Adds a permission for the tools and lets treasurers log in: "view clubs" is
 * needed by every page, the other ones by the finance pages they may open.
 */
return new class extends Migration
{
    protected $permissions = [
        'club admin' => ['view tools'],
        'club treasurer' => ['view tools', 'view clubs', 'view members', 'view statements', 'view receipts', 'view taxAccounts', 'view media'],
    ];

    public function up(): void
    {
        DB::table('permissions')->insertOrIgnore([
            'name' => 'view tools',
            'guard_name' => 'web',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        foreach ($this->permissions as $role => $names) {
            $roleId = DB::table('roles')->where('name', $role)->value('id');
            if (!$roleId) {
                continue;
            }
            foreach (DB::table('permissions')->whereIn('name', $names)->pluck('id') as $permissionId) {
                DB::table('role_has_permissions')->insertOrIgnore(['permission_id' => $permissionId, 'role_id' => $roleId]);
            }
        }

        app()->make(\Spatie\Permission\PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        DB::table('permissions')->where('name', 'view tools')->delete();

        app()->make(\Spatie\Permission\PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
