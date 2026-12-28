<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Amounts for missing hours that the club has released for the direct debit, one per member and year. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('work_charges', function (Blueprint $table) {
            $table->id();
            $table->foreignId('club_id')->constrained()->cascadeOnDelete();
            $table->foreignId('member_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('year');
            $table->unsignedInteger('cents');
            // open, billed (listed as open due), collected, paid or waived
            $table->string('state', 20)->default('open');
            $table->timestamps();
            $table->unique(['member_id', 'year']);
            $table->index(['club_id', 'year']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('work_charges');
    }
};
