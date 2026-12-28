<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('clubs', fn (Blueprint $table) => $table->unsignedTinyInteger('cleanup_years')->default(3));
        Schema::table('members', fn (Blueprint $table) => $table->boolean('keep_data')->default(false));
    }

    public function down(): void
    {
        Schema::table('clubs', fn (Blueprint $table) => $table->dropColumn('cleanup_years'));
        Schema::table('members', fn (Blueprint $table) => $table->dropColumn('keep_data'));
    }
};
