<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Number of months the fees of a membership type cover: 1, 3, 6 or 12.
     */
    public function up(): void
    {
        Schema::table('membership_types', function (Blueprint $table) {
            $table->unsignedTinyInteger('fee_months')->default(1)->after('monthly_fee');
        });
    }

    public function down(): void
    {
        Schema::table('membership_types', function (Blueprint $table) {
            $table->dropColumn('fee_months');
        });
    }
};
