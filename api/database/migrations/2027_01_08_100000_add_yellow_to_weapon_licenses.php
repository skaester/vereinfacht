<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The yellow card is the one for sport shooters
        Schema::table('weapon_licenses', fn (Blueprint $table) => $table->boolean('is_yellow')->default(false));
    }

    public function down(): void
    {
        Schema::table('weapon_licenses', fn (Blueprint $table) => $table->dropColumn('is_yellow'));
    }
};
