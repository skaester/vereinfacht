<?php

namespace App\JsonApi\Filters;

use Illuminate\Database\Eloquent\Builder;
use LaravelJsonApi\Eloquent\Contracts\Filter;
use LaravelJsonApi\Eloquent\Filters\Concerns\DeserializesValue;
use LaravelJsonApi\Eloquent\Filters\Concerns\IsSingular;

/** Finds members by parts of their names and by the start of their number. */
class MemberSearchFilter implements Filter
{
    use DeserializesValue;
    use IsSingular;

    public function __construct(private readonly string $name)
    {
    }

    public static function make(string $name = 'query'): self
    {
        return new static($name);
    }

    public function key(): string
    {
        return $this->name;
    }

    public function apply($query, $value)
    {
        return self::search($query, (string) $value);
    }

    public static function search(Builder $query, string $value): Builder
    {
        // Every word has to match, in any order
        foreach (array_slice(preg_split('/[\s,]+/u', $value, -1, PREG_SPLIT_NO_EMPTY), 0, 6) as $word) {
            $like = addcslashes($word, '\\%_');
            $query->where(function (Builder $query) use ($word, $like) {
                $query->where('first_name', 'like', "%$like%")->orWhere('last_name', 'like', "%$like%");
                if (ctype_digit($word) && $number = ltrim($word, '0')) {
                    $query->orWhere('member_number', 'like', "$number%");
                }
            });
        }

        return $query;
    }
}
