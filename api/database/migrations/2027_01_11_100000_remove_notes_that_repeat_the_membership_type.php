<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /** The import has added them. Only lines that say nothing but the membership type are removed. */
    public function up(): void
    {
        $plain = fn ($text) => mb_strtolower(trim((string) $text));
        $titles = DB::table('membership_types')->pluck('title', 'id')->map(fn ($title) => array_filter(array_map($plain, (array) (json_decode((string) $title, true) ?? $title))));

        foreach (DB::table('memberships')->whereNotNull('notes')->where('notes', '!=', '')->orderBy('id')->get(['id', 'membership_type_id', 'notes']) as $membership) {
            $lines = preg_split('/\R/u', $membership->notes) ?: [];
            $kept = array_filter($lines, fn ($line) => !in_array($plain($line), $titles[$membership->membership_type_id] ?? [], true));
            if (count($kept) < count($lines)) {
                DB::table('memberships')->where('id', $membership->id)->update(['notes' => trim(implode("\n", $kept)) ?: null]);
            }
        }
    }

    public function down(): void {}
};
