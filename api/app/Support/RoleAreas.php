<?php

namespace App\Support;

/**
 * Groups the single permissions into areas a club can understand. An area is
 * either "view", "edit" (which includes viewing) or not granted at all.
 */
class RoleAreas
{
    /** Roles that migrations refer to by name, so only the name to display changes. */
    public const BUILT_IN = ['club admin', 'club treasurer'];

    /** The role that must always keep all permissions. */
    public const ADMIN = 'club admin';

    /** Every role needs this to be able to log in. */
    private const BASE = ['view clubs'];

    private const MEMBERSHIPS = ['view memberships', 'view members', 'view divisions', 'view membershipTypes', 'view paymentPeriods'];

    private const FINANCES = ['view statements', 'view transactions', 'view receipts', 'view financeContacts', 'view financeAccounts', 'view taxAccounts', 'view media'];

    /** The first permission of a level tells whether the level is granted. */
    private static function levels(): array
    {
        return [
            'members' => [
                'view' => ['view members', 'view divisions'],
                'edit' => ['delete members', 'create members', 'update members', ...self::MEMBERSHIPS],
            ],
            'memberships' => [
                'view' => self::MEMBERSHIPS,
                'edit' => ['delete memberships', 'create memberships', 'update memberships', 'create members', ...self::MEMBERSHIPS],
            ],
            'supervisors' => [
                'view' => ['view supervisors'],
                'edit' => ['update supervisors', 'view supervisors'],
            ],
            'trainings' => [
                'view' => ['view trainings'],
                'edit' => ['update trainings', 'view trainings'],
            ],
            'weapons' => [
                'view' => ['view weapons'],
                'edit' => ['update weapons', 'view weapons'],
            ],
            'workHours' => [
                'view' => ['view workHours'],
                'edit' => ['update workHours', 'view workHours'],
            ],
            'finances' => [
                'view' => self::FINANCES,
                'edit' => ['delete receipts', ...self::all(['statements', 'transactions', 'receipts', 'financeContacts', 'financeAccounts', 'media']), ...self::FINANCES],
            ],
            'tools' => [
                'edit' => ['view tools', 'view transactions', 'view financeAccounts', ...self::MEMBERSHIPS],
            ],
            'settings' => [
                'edit' => ['update own club', ...self::all(['divisions', 'membershipTypes', 'taxAccounts', 'paymentPeriods'])],
            ],
            'changeLog' => [
                'view' => ['view changeLog'],
            ],
            'users' => [
                'edit' => ['update users', ...self::all(['users']), 'view roles', 'view permissions'],
            ],
        ];
    }

    private static function all(array $resources): array
    {
        $names = [];
        foreach ($resources as $resource) {
            foreach (['view', 'create', 'update', 'delete'] as $action) {
                $names[] = "$action $resource";
            }
        }

        return $names;
    }

    /** @return array<string, list<string>> The levels each area offers. */
    public static function options(): array
    {
        return array_map(array_keys(...), self::levels());
    }

    /** Permission names for the levels chosen in the form. */
    public static function toPermissions(array $areas): array
    {
        $names = self::BASE;
        foreach (self::levels() as $area => $levels) {
            $names = [...$names, ...($levels[$areas[$area] ?? ''] ?? [])];
        }

        return array_values(array_unique($names));
    }

    /** The reverse of toPermissions(). */
    public static function fromPermissions(array $names): array
    {
        return array_map(function (array $levels) use ($names) {
            foreach (['edit', 'view'] as $level) {
                if (isset($levels[$level]) && in_array($levels[$level][0], $names, true)) {
                    return $level;
                }
            }

            return null;
        }, self::levels());
    }
}
