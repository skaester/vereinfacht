<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** The SEPA mandate given with the online application: what was agreed to, and when. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('memberships', function (Blueprint $table) {
            $table->string('mandate_reference', 35)->nullable();
            $table->dateTime('mandate_accepted_at')->nullable();
            $table->text('mandate_text')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('memberships', fn (Blueprint $table) => $table->dropColumn(['mandate_reference', 'mandate_accepted_at', 'mandate_text']));
    }
};
