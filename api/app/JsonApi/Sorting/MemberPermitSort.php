<?php

namespace App\JsonApi\Sorting;

use App\Models\WeaponLicense;
use LaravelJsonApi\Eloquent\Contracts\SortField;

/** Members with a hunting license or a weapon card together, each group by name. */
class MemberPermitSort implements SortField
{
    public function __construct(private string $name) {}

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
        if ($this->name === 'huntingLicense') {
            $query->orderBy('members.has_hunting_license', $direction);
        } elseif (auth()->user()?->can('view weapons')) {
            // Yellow cards first, then the others. The order alone would already reveal who has one
            $query->orderBy(WeaponLicense::query()->selectRaw('1 + is_yellow')->where('has_card', true)->whereColumn('weapon_licenses.member_id', 'members.id'), $direction);
        }

        return $query->orderBy('members.last_name')->orderBy('members.first_name')->orderBy('members.id');
    }
}
