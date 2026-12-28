<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // "Aktiv" says nothing new about an "Aktives Mitglied". Other notes stay.
        $types = DB::table('membership_types')->pluck('title', 'id')->map(function ($title) {
            $titles = json_decode((string) $title, true);

            return array_map(fn ($text) => mb_strtolower(trim((string) $text)), is_array($titles) ? $titles : [$title]);
        });
        DB::table('memberships')->whereNotNull('notes')->where('notes', '!=', '')->orderBy('id')->get(['id', 'membership_type_id', 'notes'])->each(function ($row) use ($types) {
            $titles = $types[$row->membership_type_id] ?? [];
            $lines = preg_split('/\R/', $row->notes);
            $kept = array_filter($lines, function ($line) use ($titles) {
                $line = mb_strtolower(trim($line));

                return !in_array($line, ['aktiv', 'passiv'], true) || !array_filter($titles, fn ($title) => str_starts_with($title, $line));
            });
            if (count($kept) < count($lines)) {
                DB::table('memberships')->where('id', $row->id)->update(['notes' => trim(implode("\n", $kept)) ?: null]);
            }
        });
    }

    public function down(): void {}
};
