<?php

namespace App\JsonApi\Filters;

use LaravelJsonApi\Eloquent\Contracts\Filter;
use LaravelJsonApi\Eloquent\Filters\Concerns\IsSingular;

/** Members by the status of their membership, several separated by commas. */
class MembershipStatusFilter implements Filter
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
        $values = is_array($value) ? $value : explode(',', (string) $value);

        return $query->whereHas('membership', fn ($membership) => $membership->whereIn('status', $values));
    }
}
