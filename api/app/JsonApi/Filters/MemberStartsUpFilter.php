<?php

namespace App\JsonApi\Filters;

use App\Models\Member;
use LaravelJsonApi\Eloquent\Contracts\Filter;
use LaravelJsonApi\Eloquent\Filters\Concerns\IsSingular;

/** Members who do not start in the age class of their year of birth. */
class MemberStartsUpFilter implements Filter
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
        $ids = Member::withoutGlobalScopes()->where('club_id', getPermissionsTeamId())->with('membership')->get()
            ->where('starts_up', true)->modelKeys();

        return $query->whereIn($query->getModel()->getQualifiedKeyName(), $ids);
    }
}
