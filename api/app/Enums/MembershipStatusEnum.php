<?php

namespace App\Enums;

enum MembershipStatusEnum: string
{
    case APPLIED = 'applied';
    case ACTIVE = 'active';
    case INACTIVE = 'inactive';
    case CANCELLED = 'cancelled';
    case DECEASED = 'deceased';

    /** @return array<string, string> e.g. ['active' => 'Aktiv'] */
    public static function options(): array
    {
        return array_combine(self::getAllValues(), array_map(fn (string $value) => __("membership.status.$value"), self::getAllValues()));
    }

    public function color(): string
    {
        return match ($this) {
            self::APPLIED => 'warning',
            self::ACTIVE => 'success',
            self::CANCELLED => 'danger',
            default => 'gray',
        };
    }

    public static function getAllValues(): array
    {
        return array_column(MembershipStatusEnum::cases(), 'value');
    }
}
