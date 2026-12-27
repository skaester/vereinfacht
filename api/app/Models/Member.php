<?php

namespace App\Models;

use App\Enums\MembershipStatusEnum;
use App\Enums\MemberStatusEnum;
use App\Models\Behaviors\PrefersLocale;
use App\Models\Traits\HasPreviewConversions;
use App\Support\AgeClass;
use Illuminate\Contracts\Translation\HasLocalePreference;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\DB;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

class Member extends Model implements HasLocalePreference, HasMedia
{
    use HasFactory;
    use Notifiable;
    use PrefersLocale;
    use InteractsWithMedia;
    use HasPreviewConversions;

    protected $fillable = [
        'first_name',
        'last_name',
        'gender',
        'address',
        'zip_code',
        'city',
        'country',
        'preferred_locale',
        'birthday',
        'phone_number',
        'email',
        'club_id',
        'consented_media_publication_at',
        'status',
        'member_number',
        'title',
        'company',
        'mobile_number',
        'work_phone_number',
        'fax_number',
        'nationality',
        'functions',
        'has_hunting_license',
        'association_number',
        'association_card_number',
        'association_joined_at',
        'state_association_joined_at',
    ];

    protected $casts = [
        'has_hunting_license' => 'boolean',
        'member_number' => 'integer',
        'birthday' => 'date',
        'consented_media_publication_at' => 'datetime',
        'member_number' => 'integer',
        'association_joined_at' => 'date',
        'state_association_joined_at' => 'date',
    ];

    public function registerMediaConversions(?Media $media = null): void
    {
        $this->registerPreviewConversion($media);
    }

    /**
     * Relationships
     * ------------------------------------------------------------------------
     */
    public function club(): BelongsTo
    {
        return $this->belongsTo(Club::class);
    }

    public function membership(): BelongsTo
    {
        return $this->belongsTo(Membership::class);
    }

    public function divisions(): BelongsToMany
    {
        return $this->belongsToMany(Division::class);
    }

    protected function fullName(): Attribute
    {
        return Attribute::make(
            get: fn() => "{$this->first_name} {$this->last_name}",
        );
    }

    protected function age(): Attribute
    {
        return Attribute::make(
            get: fn() => $this->birthday
                ? max(0, (int) $this->birthday->diffInYears(AgeClass::today()->format('Y-m-d')))
                : null,
        );
    }

    /** Only for active members: supporting ones do not compete. */
    protected function ageClass(): Attribute
    {
        return Attribute::make(get: function () {
            $membership = $this->membership;
            $type = (string) $membership?->membershipType?->title;
            $competes = $this->status !== MemberStatusEnum::INACTIVE->value
                && in_array($membership?->status, [null, MembershipStatusEnum::ACTIVE->value], true)
                && !preg_match('/passiv|förder/iu', $type);

            return $competes ? AgeClass::for($this->birthday, $this->gender) : null;
        });
    }

    /** Full years since the membership has started. */
    protected function membershipYears(): Attribute
    {
        return Attribute::make(get: function () {
            $start = $this->membership?->started_at;
            $today = AgeClass::today()->startOfDay();
            $end = $this->membership?->ended_at;
            $end = $end && $end->isBefore($today) ? $end : $today;

            return $start && $start->isBefore($end)
                ? (int) $start->copy()->startOfDay()->diffInYears($end->format('Y-m-d'))
                : null;
        });
    }

    /** The next number nobody has ever had, without reserving it. */
    public static function nextNumber(int $clubId): int
    {
        return 1 + max(
            (int) DB::table('clubs')->where('id', $clubId)->value('last_member_number'),
            (int) static::withoutGlobalScopes()->where('club_id', $clubId)->max('member_number'),
        );
    }

    /** Reserves the next number, also for several requests at the same time. */
    public static function takeNumber(int $clubId): int
    {
        return DB::transaction(function () use ($clubId) {
            DB::table('clubs')->where('id', $clubId)->lockForUpdate()->value('id');
            $number = self::nextNumber($clubId);
            DB::table('clubs')->where('id', $clubId)->update(['last_member_number' => $number]);

            return $number;
        });
    }

    /** Gives the member a number; whoever has it gets the next one instead. */
    public function changeNumber(int $number): void
    {
        DB::transaction(function () use ($number) {
            static::withoutGlobalScopes()->where('club_id', $this->club_id)->where('member_number', $number)
                ->whereKeyNot($this->getKey())->get()
                ->each(fn (Member $other) => $other->update(['member_number' => self::takeNumber($this->club_id)]));
            $this->fill(['member_number' => $number])->save();
        });
    }

    /** Whether the number belonged to a member that has been deleted or renumbered. */
    public static function isFormerNumber(int $clubId, int $number): bool
    {
        return DB::table('former_member_numbers')->where(['club_id' => $clubId, 'number' => $number])->exists();
    }
}
