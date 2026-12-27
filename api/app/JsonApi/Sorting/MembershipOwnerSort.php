<?php

namespace App\JsonApi\Sorting;

use App\Models\Member;
use Illuminate\Support\Facades\DB;
use LaravelJsonApi\Eloquent\Contracts\SortField;

/** Sorts memberships by the name or the number of their owner. */
class MembershipOwnerSort implements SortField
{
    public function __construct(private readonly string $name)
    {
    }

    public static function make(string $name): self
    {
        return new static($name);
    }

    public function sortField(): string
    {
        return $this->name;
    }

    public function sort($query, string $direction = 'asc')
    {
        $column = $this->name === 'memberNumber' ? 'member_number' : DB::raw("CONCAT_WS(' ', first_name, last_name)");

        return $query->orderBy(
            Member::withoutGlobalScopes()->select($column)->whereColumn('members.id', 'memberships.owner_member_id')->limit(1),
            $direction,
        );
    }
}
