<?php

namespace App\Models;

use App\Support\AgeClass;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Exists for every member who holds a weapon possession card. */
class WeaponLicense extends Model
{
    protected $guarded = [];

    protected $casts = ['is_yellow' => 'boolean', 'informed_on' => 'date', 'left_on' => 'date', 'former' => 'encrypted:array'];

    public function member(): BelongsTo
    {
        return $this->belongsTo(Member::class)->withoutGlobalScopes();
    }

    /** The answer "yes" when somebody joins. */
    public static function addYellow(Member $member): void
    {
        self::updateOrCreate(['member_id' => $member->id], ['club_id' => $member->club_id, 'is_yellow' => true]);
        ChangeLog::add($member->club_id, $member, 'weapon_license', null, 'ja');
    }

    /** What a letter needs to name the person. */
    public static function person(Member $member): array
    {
        return [
            'name' => $member->full_name,
            'number' => $member->member_number,
            'birthday' => $member->birthday?->format('Y-m-d'),
            'address' => $member->address,
            'city' => trim("{$member->zip_code} {$member->city}"),
        ];
    }

    /** The last day in the club, also when it is still to come. */
    public static function endOf(?Membership $membership): ?string
    {
        return in_array($membership?->status, ['cancelled', 'deceased'], true)
            ? ($membership->ended_at?->format('Y-m-d') ?? AgeClass::today()->toDateString())
            : null;
    }

    /** The report as an email. The user can still change it. */
    public static function report(array $item, Club $club): string
    {
        $day = fn (?string $iso) => $iso ? date('d.m.Y', strtotime($iso)) : '–';
        $sentence = match (true) {
            $item['deceased'] => "das folgende Mitglied unseres Vereins ist am {$day($item['leftOn'])} verstorben:",
            $item['hasLeft'] => "das folgende Mitglied ist am {$day($item['leftOn'])} aus unserem Verein ausgeschieden:",
            default => "das folgende Mitglied scheidet am {$day($item['leftOn'])} aus unserem Verein aus:",
        };
        $person = array_filter([$item['name'], $item['birthday'] ? "geboren am {$day($item['birthday'])}" : null, $item['address'], $item['city']]);
        $sender = array_filter([$club->extended_title ?: $club->title, $club->address, trim("{$club->zip_code} {$club->city}")]);

        return implode("\n\n", [
            'Sehr geehrte Damen und Herren,', $sentence, implode("\n", $person),
            'Nach unserer Kenntnis besitzt die genannte Person eine Waffenbesitzkarte. Wir teilen Ihnen das Ausscheiden nach § 15 Absatz 5 des Waffengesetzes mit.',
            "Mit freundlichen Grüßen\n" . implode("\n", $sender),
        ]);
    }

    public function describe(): array
    {
        $membership = $this->member ? Membership::withoutGlobalScopes()->find($this->member->membership_id) : null;
        $end = $this->member ? self::endOf($membership) : $this->left_on?->format('Y-m-d');
        $hasLeft = !$this->member || ($end && ($end < AgeClass::today()->toDateString() || $membership->status === 'deceased'));

        return [
            'id' => (string) $this->id,
            'memberId' => $this->member ? (string) $this->member_id : null,
            ...$this->member ? self::person($this->member) : $this->former,
            'hunter' => (bool) $this->member?->has_hunting_license,
            'isYellow' => (bool) $this->is_yellow,
            'applied' => $membership?->status === 'applied',
            'authority' => $this->authority,
            'authorityEmail' => $this->authority_email,
            'leftOn' => $end,
            'deceased' => $membership?->status === 'deceased',
            'hasLeft' => $hasLeft,
            'informedOn' => $this->informed_on?->format('Y-m-d'),
        ];
    }
}
