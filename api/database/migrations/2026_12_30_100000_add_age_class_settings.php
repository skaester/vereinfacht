<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('clubs', 'disabled_age_classes')) {
            Schema::table('clubs', fn (Blueprint $table) => $table->json('disabled_age_classes')->nullable());
        }
        if (!Schema::hasColumn('members', 'chosen_age_class')) {
            // Empty: by year of birth
            Schema::table('members', fn (Blueprint $table) => $table->string('chosen_age_class', 8)->nullable());
        }
    }

    public function down(): void
    {
        Schema::table('members', fn (Blueprint $table) => $table->dropColumn('chosen_age_class'));
        Schema::table('clubs', fn (Blueprint $table) => $table->dropColumn('disabled_age_classes'));
    }
};
