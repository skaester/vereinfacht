<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\PermissionRegistrar;

/** Hours worked for the club, and until when a hunting licence is valid. */
return new class extends Migration
{
    private const PERMISSIONS = ['view workHours', 'update workHours'];

    public function up(): void
    {
        Schema::table('members', function (Blueprint $table) {
            $table->date('hunting_license_valid_until')->nullable();
            $table->boolean('work_hours_exempt')->default(false);
        });
        // What the club expects, see WorkHoursController::RULES
        Schema::table('clubs', fn (Blueprint $table) => $table->text('work_hours_rules')->nullable());

        Schema::create('work_hours', function (Blueprint $table) {
            $table->id();
            $table->foreignId('club_id')->constrained()->cascadeOnDelete();
            $table->foreignId('member_id')->constrained()->cascadeOnDelete();
            $table->date('worked_on');
            $table->string('task', 120);
            $table->decimal('hours', 5, 2);
            $table->string('entered_by')->nullable();
            $table->timestamps();
            $table->index(['club_id', 'worked_on']);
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
        Schema::dropIfExists('work_hours');
        Schema::table('clubs', fn (Blueprint $table) => $table->dropColumn('work_hours_rules'));
        Schema::table('members', fn (Blueprint $table) => $table->dropColumn(['hunting_license_valid_until', 'work_hours_exempt']));
        app()->make(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
