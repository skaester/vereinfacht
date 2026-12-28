<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('weapon_licenses', function (Blueprint $table) {
            // Without a card the entry is only about the departure of somebody with a hunting license
            $table->boolean('has_card')->default(true);
            // No report is needed, for example when somebody never became a member
            $table->boolean('is_dismissed')->default(false);
        });
    }

    public function down(): void
    {
        Schema::table('weapon_licenses', fn (Blueprint $table) => $table->dropColumn(['has_card', 'is_dismissed']));
    }
};
