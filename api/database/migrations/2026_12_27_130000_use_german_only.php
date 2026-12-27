<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * This edition is German only: texts entered as English ones become the German
 * text where there is none, and everybody gets German pages and e-mails.
 */
return new class extends Migration
{
    private array $translatable = [
        'clubs' => ['apply_title'],
        'divisions' => ['title'],
        'membership_types' => ['title', 'description'],
    ];

    public function up(): void
    {
        foreach ($this->translatable as $table => $columns) {
            foreach (DB::table($table)->get(['id', ...$columns]) as $row) {
                $changes = [];
                foreach ($columns as $column) {
                    $texts = json_decode((string) $row->$column, true);
                    if (!is_array($texts) || filled($texts['de'] ?? null)) {
                        continue;
                    }
                    $text = collect($texts)->first(fn ($text) => filled($text));
                    if ($text !== null) {
                        $changes[$column] = json_encode([...$texts, 'de' => $text], JSON_UNESCAPED_UNICODE);
                    }
                }
                if ($changes) {
                    DB::table($table)->where('id', $row->id)->update($changes);
                }
            }
        }

        foreach (['users', 'members', 'clubs'] as $table) {
            DB::table($table)->where('preferred_locale', '!=', 'de')->update(['preferred_locale' => 'de']);
        }
    }

    public function down(): void
    {
        //
    }
};
