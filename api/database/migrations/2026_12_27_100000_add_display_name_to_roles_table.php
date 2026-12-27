<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Migrations refer to the built-in roles by name, so clubs rename them by
 * giving them a name to display.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('roles', function (Blueprint $table) {
            $table->string('display_name')->nullable();
        });

        DB::table('roles')->update(['display_name' => DB::raw('name')]);

        foreach (['club admin' => 'Admin', 'club treasurer' => 'Kassenwart'] as $name => $displayName) {
            DB::table('roles')->where('name', $name)->update(['display_name' => $displayName]);
        }

        app()->make(\Spatie\Permission\PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        Schema::table('roles', function (Blueprint $table) {
            $table->dropColumn('display_name');
        });
    }
};
