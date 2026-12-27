<?php

namespace App\JsonApi\Filters;

use LaravelJsonApi\Eloquent\Contracts\Filter;
use LaravelJsonApi\Eloquent\Filters\Concerns\IsSingular;

/** Members who supervise the shooting range. */
class MemberSupervisorFilter implements Filter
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

        return $query->where($query->getModel()->qualifyColumn('is_range_supervisor'), true);
    }
}
