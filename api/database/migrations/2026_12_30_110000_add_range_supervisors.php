<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\PermissionRegistrar;

/**
 * Members who supervise the shooting range. The permissions of their own allow
 * a role that sees nothing else about the members.
 */
return new class extends Migration
{
    private const PERMISSIONS = ['view supervisors', 'update supervisors'];

    public function up(): void
    {
        Schema::table('members', function (Blueprint $table) {
            $table->boolean('is_range_supervisor')->default(false);
            $table->date('supervisor_issued_at')->nullable();
            $table->date('supervisor_valid_until')->nullable();
        });

        foreach (self::PERMISSIONS as $name) {
            DB::table('permissions')->insertOrIgnore(['name' => $name, 'guard_name' => 'web', 'created_at' => now(), 'updated_at' => now()]);
        }
        if ($role = DB::table('roles')->where('name', 'club admin')->value('id')) {
            foreach (DB::table('permissions')->whereIn('name', self::PERMISSIONS)->pluck('id') as $id) {
                DB::table('role_has_permissions')->insertOrIgnore(['permission_id' => $id, 'role_id' => $role]);
            }
        }
        app()->make(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        DB::table('permissions')->whereIn('name', self::PERMISSIONS)->delete();
        Schema::table('members', fn (Blueprint $table) => $table->dropColumn(['is_range_supervisor', 'supervisor_issued_at', 'supervisor_valid_until']));
        app()->make(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
