<?php

namespace App\JsonApi\Filters;

use LaravelJsonApi\Eloquent\Contracts\Filter;
use LaravelJsonApi\Eloquent\Filters\Concerns\IsSingular;

/** Members with a note. Whoever may not see the notes does not learn about them. */
class MemberNotesFilter implements Filter
{
    use IsSingular;

    public function __construct(private readonly string $name)
    {
    }

    public static function make(string $name): self
    {
        return new static($name);
    }

    public function key(): string
    {
        return $this->name;
    }

    public function apply($query, $value)
    {
        if (!filter_var($value, FILTER_VALIDATE_BOOLEAN)) {
            return $query;
        }
        if (auth()->user() && !auth()->user()->can('view memberships')) {
            return $query->whereRaw('1 = 0');
        }

        return $query->whereHas('membership', fn ($membership) => $membership->whereNotNull('notes')->where('notes', '!=', ''));
    }
}
