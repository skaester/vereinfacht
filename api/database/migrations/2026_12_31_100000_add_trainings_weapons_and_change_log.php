<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\PermissionRegistrar;

/** Three areas with permissions of their own, because the data is sensitive. */
return new class extends Migration
{
    private const PERMISSIONS = ['view trainings', 'update trainings', 'view weapons', 'update weapons', 'view changeLog'];

    public function up(): void
    {
        Schema::create('trainings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('club_id')->constrained()->cascadeOnDelete();
            $table->foreignId('member_id')->constrained()->cascadeOnDelete();
            $table->date('trained_on');
            $table->string('discipline', 60);
            $table->string('weapon', 10);
            $table->string('kind', 12);
            $table->string('entered_by')->nullable();
            $table->timestamps();
            $table->unique(['member_id', 'trained_on', 'discipline', 'weapon', 'kind'], 'trainings_once');
            $table->index(['club_id', 'trained_on']);
        });

        // Outlives the member, because the authority has to be informed after a departure
        Schema::create('weapon_licenses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('club_id')->constrained()->cascadeOnDelete();
            $table->foreignId('member_id')->nullable()->unique()->constrained()->nullOnDelete();
            $table->text('authority')->nullable();
            $table->string('authority_email')->nullable();
            $table->date('informed_on')->nullable();
            // Details of a member who has been deleted, encrypted
            $table->text('former')->nullable();
            $table->date('left_on')->nullable();
            $table->timestamps();
        });

        Schema::create('change_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('club_id')->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('member_id')->nullable()->index();
            $table->string('subject');
            $table->string('field', 60);
            $table->text('old')->nullable();
            $table->text('new')->nullable();
            $table->string('changed_by');
            $table->timestamp('created_at')->index();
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
        Schema::dropIfExists('change_logs');
        Schema::dropIfExists('weapon_licenses');
        Schema::dropIfExists('trainings');
        app()->make(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
