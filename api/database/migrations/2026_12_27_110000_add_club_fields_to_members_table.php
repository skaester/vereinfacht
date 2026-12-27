<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('members', function (Blueprint $table) {
            $table->unsignedBigInteger('member_number')->nullable();
            $table->string('title')->nullable();
            $table->string('company')->nullable();
            $table->string('mobile_number')->nullable();
            $table->string('work_phone_number')->nullable();
            $table->string('fax_number')->nullable();
            $table->string('nationality')->nullable();
            $table->text('functions')->nullable();
            $table->string('hunting_license')->nullable();
            // Membership in the sports association
            $table->string('association_number')->nullable();
            $table->string('association_card_number')->nullable();
            $table->date('association_joined_at')->nullable();
            $table->date('state_association_joined_at')->nullable();
            $table->index(['club_id', 'member_number']);
        });

        // Paper members of small clubs sometimes come without a birthday
        Schema::table('members', function (Blueprint $table) {
            $table->date('birthday')->nullable()->change();
        });

        // Letters have used the internal number so far, so it stays the same
        DB::table('members')->update(['member_number' => DB::raw('id')]);
    }

    public function down(): void
    {
        Schema::table('members', function (Blueprint $table) {
            $table->dropIndex(['club_id', 'member_number']);
            $table->dropColumn([
                'member_number', 'title', 'company', 'mobile_number', 'work_phone_number', 'fax_number', 'nationality',
                'functions', 'hunting_license', 'association_number', 'association_card_number', 'association_joined_at',
                'state_association_joined_at',
            ]);
        });
    }
};
