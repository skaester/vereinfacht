<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\PermissionRegistrar;

/**
 * Trainings and hours of work are no longer part of the club administration.
 * What was entered is deleted, only a backup still has it.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['work_charges', 'work_hours', 'trainings'] as $table) {
            Schema::dropIfExists($table);
        }
        if (Schema::hasColumn('members', 'work_hours_exempt')) {
            Schema::table('members', fn (Blueprint $table) => $table->dropColumn('work_hours_exempt'));
        }
        if (Schema::hasColumn('clubs', 'work_hours_rules')) {
            Schema::table('clubs', fn (Blueprint $table) => $table->dropColumn('work_hours_rules'));
        }
        $ids = DB::table('permissions')->whereIn('name', ['view trainings', 'update trainings', 'view workHours', 'update workHours'])->pluck('id');
        DB::table('role_has_permissions')->whereIn('permission_id', $ids)->delete();
        DB::table('model_has_permissions')->whereIn('permission_id', $ids)->delete();
        DB::table('permissions')->whereIn('id', $ids)->delete();
        app()->make(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        // The entries are gone. The older migrations only need something to take back.
        Schema::create('trainings', function (Blueprint $table) {
            $table->id();
            foreach (['shots', 'event', 'score', 'score_max', 'series', 'place', 'starters'] as $column) {
                $table->string($column)->nullable();
            }
        });
        Schema::table('clubs', fn (Blueprint $table) => $table->text('work_hours_rules')->nullable());
        Schema::table('members', fn (Blueprint $table) => $table->boolean('work_hours_exempt')->default(false));
    }
};
