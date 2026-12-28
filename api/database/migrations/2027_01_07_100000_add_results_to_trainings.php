<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Results of a tournament, read from a file of the tournament program. */
return new class extends Migration
{
    private const COLUMNS = ['event', 'score', 'score_max', 'series', 'place', 'starters'];

    public function up(): void
    {
        Schema::table('trainings', function (Blueprint $table) {
            $table->string('event', 120)->nullable();
            $table->unsignedSmallInteger('score')->nullable();
            $table->unsignedSmallInteger('score_max')->nullable();
            $table->string('series', 120)->nullable();
            $table->unsignedSmallInteger('place')->nullable();
            $table->unsignedSmallInteger('starters')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('trainings', fn (Blueprint $table) => $table->dropColumn(self::COLUMNS));
    }
};
