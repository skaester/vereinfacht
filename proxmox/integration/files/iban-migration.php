<?php

use App\Casts\EncryptedIban;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const COLUMNS = [
        'memberships' => ['bank_iban', false],
        'transactions' => ['bank_iban', true],
        'finance_accounts' => ['iban', true],
    ];

    public function up(): void
    {
        // Encrypted values do not fit into 255 characters
        foreach (self::COLUMNS as $table => [$column, $nullable]) {
            Schema::table($table, fn (Blueprint $t) => $t->text($column)->nullable($nullable)->change());
        }
        $this->convert(EncryptedIban::encrypt(...));
    }

    public function down(): void
    {
        $this->convert(EncryptedIban::decrypt(...));
        foreach (self::COLUMNS as $table => [$column, $nullable]) {
            Schema::table($table, fn (Blueprint $t) => $t->string($column)->nullable($nullable)->change());
        }
    }

    /** Safe to repeat after an interruption: finished rows stay as they are. */
    private function convert(callable $convert): void
    {
        foreach (self::COLUMNS as $table => [$column]) {
            DB::table($table)->select('id', $column)->whereNotNull($column)->chunkById(500, function ($rows) use ($table, $column, $convert) {
                foreach ($rows as $row) {
                    $value = $convert($row->$column);
                    if ($value !== $row->$column) {
                        DB::table($table)->where('id', $row->id)->update([$column => $value]);
                    }
                }
            });
        }
    }
};
