<?php

namespace App\JsonApi\Sorting;

use Closure;
use Illuminate\Support\Facades\DB;
use LaravelJsonApi\Eloquent\Contracts\SortField;

/**
 * Sorts a list by any SQL value. Rows without a value always come last,
 * those with the same value are ordered by the values given with then().
 */
class ColumnSort implements SortField
{
    /** @var list<string> */
    private array $ties = [];

    private bool $isNewestFirst = false;

    private function __construct(private string $name, private Closure|string $value, private bool $isText) {}

    /** Letters are compared the German way, no matter how they are written. */
    public static function text(string $name, Closure|string $value): self
    {
        return new self($name, $value, true);
    }

    /**
     * For numbers and dates.
     *
     * @param  Closure|string  $value  SQL. A closure gets the query and may return null if the user must not know the order.
     */
    public static function value(string $name, Closure|string $value): self
    {
        return new self($name, $value, false);
    }

    /** SQL for the German text of a translated column. */
    public static function german(string $column): string
    {
        return self::isSqlite() ? "json_extract($column, '$.de')" : "JSON_VALUE($column, '$.de')";
    }

    public function then(string ...$values): self
    {
        $this->ties = $values;

        return $this;
    }

    public function newestFirst(): self
    {
        $this->isNewestFirst = true;

        return $this;
    }

    public function sortField(): string
    {
        return $this->name;
    }

    public function sort($query, string $direction = 'asc')
    {
        $direction = strtolower($direction) === 'desc' ? 'desc' : 'asc';
        $value = $this->value instanceof Closure ? ($this->value)($query) : $this->value;

        if ($value !== null) {
            $query->orderByRaw($this->isText ? "CASE WHEN COALESCE(($value), '') = '' THEN 1 ELSE 0 END" : "CASE WHEN ($value) IS NULL THEN 1 ELSE 0 END")
                ->orderByRaw(($this->isText ? self::letters($value) : "($value)") . " $direction");
        }
        foreach ($this->ties as $tie) {
            $query->orderByRaw(self::letters($tie));
        }

        return $query->orderBy($query->getModel()->getQualifiedKeyName(), $this->isNewestFirst ? 'desc' : 'asc');
    }

    private static function letters(string $value): string
    {
        return "($value) COLLATE " . (self::isSqlite() ? 'NOCASE' : 'utf8mb4_unicode_ci');
    }

    private static function isSqlite(): bool
    {
        return DB::connection()->getDriverName() === 'sqlite';
    }
}
