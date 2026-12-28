<?php

namespace App\Models;

use BackedEnum;
use DateTimeInterface;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

/** Who changed what and when. Entries are only added, never edited. */
class ChangeLog extends Model
{
    public const UPDATED_AT = null;

    /** After this time the entries are deleted. */
    public const KEEP_YEARS = 3;

    protected $guarded = [];

    /** The end of the IBAN is enough to recognise an account. */
    public static function maskIban(?string $iban): ?string
    {
        return $iban ? substr($iban, 0, 2) . '… ' . substr($iban, -4) : null;
    }

    public static function text(mixed $value): ?string
    {
        return match (true) {
            $value === null, $value === '' => null,
            is_bool($value) => $value ? 'ja' : 'nein',
            $value instanceof BackedEnum => (string) $value->value,
            $value instanceof DateTimeInterface => $value->format('d.m.Y'),
            default => mb_substr((string) $value, 0, 500),
        };
    }

    public static function add(int $clubId, ?Member $member, string $field, mixed $old, mixed $new, ?string $subject = null): void
    {
        $user = auth()->user();
        self::create([
            'club_id' => $clubId,
            'member_id' => $member?->id,
            'subject' => mb_substr($subject ?? self::nameOf($member), 0, 250),
            'field' => $field,
            'old' => self::text($old),
            'new' => self::text($new),
            'changed_by' => mb_substr(match (true) {
                $user instanceof User => $user->name ?: $user->email,
                $user instanceof Club => 'Online-Antrag',
                default => 'Automatisch',
            }, 0, 250),
        ]);
    }

    public static function nameOf(?Member $member): string
    {
        return $member ? trim($member->full_name . ($member->member_number ? " (Nr. {$member->member_number})" : '')) : '–';
    }

    /** The personal details go with the member. That something was changed stays. */
    public static function forget(Member $member): void
    {
        self::where('member_id', $member->id)->update([
            'subject' => 'Gelöschtes Mitglied' . ($member->member_number ? " (Nr. {$member->member_number})" : ''), 'old' => null, 'new' => null, 'member_id' => null,
        ]);
    }

    public static function prune(): void
    {
        $limit = now()->subYears(self::KEEP_YEARS);
        self::where('created_at', '<', $limit)->delete();
        DB::table('weapon_licenses')->whereNull('member_id')->where(fn ($query) => $query->where('informed_on', '<', $limit->toDateString())->orWhere(fn ($query) => $query->where('is_dismissed', true)->where('updated_at', '<', $limit)))->delete();
    }
}
