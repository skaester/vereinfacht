<?php

namespace App\Models;

use App\Support\AgeClass;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Collection;

/**
 * What the weapon authority has to know about a member: whether there is a weapon
 * possession card and, after a departure, whether it has been reported. Members with
 * only a hunting license get their entry when they leave.
 */
class WeaponLicense extends Model
{
    protected $guarded = [];

    protected $casts = ['has_card' => 'boolean', 'is_dismissed' => 'boolean', 'is_hidden' => 'boolean', 'is_yellow' => 'boolean', 'informed_on' => 'date', 'left_on' => 'date', 'former' => 'encrypted:array'];

    public function member(): BelongsTo
    {
        return $this->belongsTo(Member::class)->withoutGlobalScopes();
    }

    /** The answer "yes" when somebody joins. */
    public static function addYellow(Member $member): void
    {
        self::setCard($member, 'yellow');
    }

    /** "no", "yes" or "yellow", the card for sport shooters. */
    public static function setCard(Member $member, string $card): void
    {
        $license = self::firstOrNew(['member_id' => $member->id], ['club_id' => $member->club_id, 'has_card' => false]);
        $old = $license->card();
        if ($old === $card) {
            return;
        }
        $license->fill(['has_card' => $card !== 'no', 'is_yellow' => $card === 'yellow'])->save();
        $text = ['no' => 'nein', 'yes' => 'ja', 'yellow' => 'ja, gelbe WBK'];
        ChangeLog::add($member->club_id, $member, 'weapon_license', $text[$old], $text[$card]);
    }

    public function card(): string
    {
        return $this->has_card ? ($this->is_yellow ? 'yellow' : 'yes') : 'no';
    }

    /** Everybody with a weapon card or a hunting license who has left or is about to. */
    public static function departures(int $clubId): Collection
    {
        Member::withoutGlobalScopes()->where('club_id', $clubId)->where('has_hunting_license', true)
            ->whereIn('membership_id', Membership::withoutGlobalScopes()->where('club_id', $clubId)->whereIn('status', ['cancelled', 'deceased'])->select('id'))
            ->whereNotIn('id', self::where('club_id', $clubId)->whereNotNull('member_id')->select('member_id'))
            ->pluck('id')->each(fn ($id) => self::firstOrCreate(['member_id' => $id], ['club_id' => $clubId, 'has_card' => false]));

        $list = self::where('club_id', $clubId)->with('member')->latest('updated_at')->get()->map->describe();
        // Members from the same town usually have the same authority
        $known = $list->filter(fn ($item) => $item['city'] && ($item['authority'] || $item['authorityEmail']))->unique('city')->keyBy('city');

        return $list->filter(fn ($item) => $item['leftOn'] && ($item['hasCard'] || $item['hunter']))
            ->map(fn ($item) => !$item['authority'] && !$item['authorityEmail'] && ($same = $known->get($item['city']))
                ? ['authority' => $same['authority'], 'authorityEmail' => $same['authorityEmail'], 'isSuggested' => true] + $item
                : $item + ['isSuggested' => false])
            ->sortBy(fn ($item) => mb_strtolower($item['name']))->values();
    }

    /** What the person has, as part of a sentence. */
    public static function permits(array $item): string
    {
        return implode(' und ', array_filter([$item['hasCard'] ? 'eine Waffenbesitzkarte' : null, $item['hunter'] ? 'einen Jagdschein' : null]));
    }

    /** The duty to report only exists for sport shooters with a weapon card. */
    public static function reason(array $item): string
    {
        return 'Nach unserer Kenntnis besitzt die genannte Person ' . self::permits($item) . '. '
            . ($item['hasCard'] ? 'Wir teilen Ihnen das Ausscheiden nach § 15 Absatz 5 des Waffengesetzes mit.' : 'Wir informieren Sie hiermit über das Ausscheiden.');
    }

    public static function subject(array $item): string
    {
        return 'Ausscheiden eines Mitglieds mit ' . ($item['hasCard'] ? 'Waffenbesitzkarte' : 'Jagdschein');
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
            self::reason($item),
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
            'hunter' => (bool) ($this->member ? $this->member->has_hunting_license : ($this->former['hunter'] ?? false)),
            'hasCard' => (bool) $this->has_card,
            'isDismissed' => (bool) $this->is_dismissed,
            // Cleared from the list, the member keeps the date of the report
            'isHidden' => (bool) $this->is_hidden,
            'isYellow' => (bool) $this->is_yellow,
            'authority' => $this->authority,
            'authorityEmail' => $this->authority_email,
            'leftOn' => $end,
            'deceased' => $membership?->status === 'deceased',
            'hasLeft' => $hasLeft,
            'informedOn' => $this->informed_on?->format('Y-m-d'),
        ];
    }
}
