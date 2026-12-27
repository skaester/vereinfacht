<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('membership_types', 'age_limit')) {
            Schema::table('membership_types', function (Blueprint $table) {
                // Whoever reaches this age during a year moves on to the next type on 1 January
                $table->unsignedTinyInteger('age_limit')->nullable();
                $table->unsignedBigInteger('next_type_id')->nullable();
            });
            $this->findJuniors();
        }
        if (!Schema::hasColumn('memberships', 'fee_waived_year')) {
            Schema::table('memberships', function (Blueprint $table) {
                $table->unsignedSmallInteger('fee_waived_year')->nullable();
                $table->date('moved_on_at')->nullable();
            });
        }
    }

    /** Only if it is clear which type is meant, otherwise the club chooses. */
    private function findJuniors(): void
    {
        $types = DB::table('membership_types')->get(['id', 'club_id', 'title'])->each(function ($type) {
            $titles = json_decode($type->title, true);
            $type->name = is_array($titles) ? (string) (($titles['de'] ?? '') ?: reset($titles)) : (string) $type->title;
        });
        foreach ($types->groupBy('club_id') as $list) {
            $juniors = $list->filter(fn ($type) => preg_match('/junior/iu', $type->name) && preg_match('/21/', $type->name));
            $active = $list->filter(fn ($type) => preg_match('/^aktiv/iu', $type->name) && !preg_match('/junior/iu', $type->name));
            if ($juniors->count() === 1 && $active->count() === 1) {
                DB::table('membership_types')->where('id', $juniors->first()->id)
                    ->update(['age_limit' => 21, 'next_type_id' => $active->first()->id]);
            }
        }
    }

    public function down(): void
    {
        Schema::table('memberships', fn (Blueprint $table) => $table->dropColumn(['fee_waived_year', 'moved_on_at']));
        Schema::table('membership_types', fn (Blueprint $table) => $table->dropColumn(['next_type_id', 'age_limit']));
    }
};
