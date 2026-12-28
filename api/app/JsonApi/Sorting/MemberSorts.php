<?php

namespace App\JsonApi\Sorting;

use App\Models\Member;
use App\Support\AgeClass;

/** The columns of the lists of members and memberships. */
class MemberSorts
{
    /** The same order as in the filter: from active to deceased. */
    private const STATUS = "CASE memberships.status WHEN 'active' THEN 1 WHEN 'applied' THEN 2 WHEN 'inactive' THEN 3 WHEN 'cancelled' THEN 4 WHEN 'deceased' THEN 5 END";

    /** @return list<ColumnSort> */
    public static function forMembers(): array
    {
        $name = "CONCAT_WS(' ', members.first_name, members.last_name)";
        $ties = ['members.last_name', 'members.first_name'];
        // Whoever must not see the memberships must not learn about them from the order either
        $membership = fn (string $value) => fn () => self::may('view memberships') ? "SELECT $value FROM memberships WHERE memberships.id = members.membership_id" : null;

        return array_map(fn (ColumnSort $sort) => $sort->then(...$ties), [
            ColumnSort::text('fullName', $name),
            ColumnSort::value('memberNumber', 'members.member_number'),
            ColumnSort::value('startedAt', 'SELECT memberships.started_at FROM memberships WHERE memberships.id = members.membership_id'),
            ColumnSort::text('type', fn () => self::may('view memberships') ? 'SELECT ' . ColumnSort::german('membership_types.title') . ' FROM memberships JOIN membership_types ON membership_types.id = memberships.membership_type_id WHERE memberships.id = members.membership_id' : null),
            ColumnSort::value('status', $membership(self::STATUS)),
            ColumnSort::value('ageClass', self::ageClass(...)),
            ColumnSort::value('huntingLicense', 'members.has_hunting_license'),
            // Yellow cards first, then the others
            ColumnSort::value('weaponLicense', fn () => self::may('view weapons') ? 'COALESCE((SELECT MAX(1 + weapon_licenses.is_yellow) FROM weapon_licenses WHERE weapon_licenses.has_card = 1 AND weapon_licenses.member_id = members.id), 0)' : null),
            ColumnSort::text('divisions', 'SELECT MIN(' . ColumnSort::german('divisions.title') . ') FROM divisions JOIN division_member ON division_member.division_id = divisions.id WHERE division_member.member_id = members.id'),
        ]);
    }

    /** @return list<ColumnSort> */
    public static function forMemberships(): array
    {
        $owner = fn (string $value) => "SELECT $value FROM members WHERE members.id = memberships.owner_member_id";
        $type = fn (string $value) => "SELECT $value FROM membership_types WHERE membership_types.id = memberships.membership_type_id";
        $divisions = 'SELECT SUM(division_membership_type.monthly_fee) FROM members JOIN division_member ON members.id = division_member.member_id'
            . ' JOIN division_membership_type ON division_member.division_id = division_membership_type.division_id'
            . ' WHERE division_membership_type.membership_type_id = memberships.membership_type_id AND members.membership_id = memberships.id';
        $voluntary = 'SELECT CASE WHEN clubs.allow_voluntary_contribution = 1 THEN memberships.voluntary_contribution END FROM clubs WHERE clubs.id = memberships.club_id';

        return array_map(fn (ColumnSort $sort) => $sort->then($owner('members.last_name'), $owner('members.first_name')), [
            ColumnSort::text('fullName', $owner("CONCAT_WS(' ', members.first_name, members.last_name)")),
            ColumnSort::value('memberNumber', $owner('members.member_number')),
            ColumnSort::text('membershipType', $type(ColumnSort::german('membership_types.title'))),
            ColumnSort::value('startedAt', 'memberships.started_at'),
            // For a whole year, so monthly and yearly fees can be compared
            ColumnSort::value('fee', "(COALESCE(({$type('membership_types.monthly_fee')}), 0) + COALESCE(($divisions), 0) + COALESCE(($voluntary), 0)) * 12.0 / COALESCE(({$type('NULLIF(membership_types.fee_months, 0)')}), 1)"),
            ColumnSort::text('email', fn () => self::may('view members') ? $owner('members.email') : null),
            ColumnSort::value('status', self::STATUS),
        ]);
    }

    /** The class somebody starts in depends on the settings of the club, so it is worked out here. */
    private static function ageClass($query): ?string
    {
        $members = Member::withoutGlobalScopes()->whereIn('id', $query->clone()->reorder()->select('members.id')->toBase())
            ->get(['id', 'club_id', 'birthday', 'gender', 'chosen_age_class']);
        $order = array_flip(AgeClass::keys());
        $cases = $members->filter(fn (Member $member) => $member->start_age_class)
            ->groupBy(fn (Member $member) => $order[$member->start_age_class])
            ->map(fn ($group, $rank) => 'WHEN members.id IN (' . $group->pluck('id')->map(fn ($id) => (int) $id)->implode(',') . ') THEN ' . (int) $rank);

        return $cases->isEmpty() ? null : 'CASE ' . $cases->implode(' ') . ' END';
    }

    private static function may(string $permission): bool
    {
        return (bool) auth()->user()?->can($permission);
    }
}
