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
use Illuminate\Database\Eloquent\Relations\MorphMany;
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

    /** Media collection of the certificates for range supervisors */
    public const SUPERVISOR_PROOFS = 'supervisor_proofs';

    /** Media collection of the scanned papers, such as the application */
    public const DOCUMENTS = 'documents';

    /** Only open through their own controllers, which check who may see them */
    public const PRIVATE_COLLECTIONS = [self::SUPERVISOR_PROOFS, self::DOCUMENTS];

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
        'hunting_license_valid_until',
        'is_range_supervisor',
        'supervisor_issued_at',
        'supervisor_valid_until',
        'association_number',
        'association_card_number',
        'association_joined_at',
        'state_association_joined_at',
        'chosen_age_class',
    ];

    protected $casts = [
        'has_hunting_license' => 'boolean',
        'hunting_license_valid_until' => 'date',
        'work_hours_exempt' => 'boolean',
        'is_range_supervisor' => 'boolean',
        'supervisor_issued_at' => 'date',
        'supervisor_valid_until' => 'date',
        'member_number' => 'integer',
        'birthday' => 'date',
        'consented_media_publication_at' => 'datetime',
        'member_number' => 'integer',
        'association_joined_at' => 'date',
        'state_association_joined_at' => 'date',
    ];

    /** Only looked up for those who need one. */
    public function getHasSupervisorProofAttribute(): bool
    {
        return $this->is_range_supervisor && $this->media()->where('collection_name', self::SUPERVISOR_PROOFS)->exists();
    }

    public function registerMediaConversions(?Media $media = null): void
    {
        // Nobody sees a preview of these, and a protected PDF would fail here
        if (!in_array($media?->collection_name, self::PRIVATE_COLLECTIONS, true)) {
            $this->registerPreviewConversion($media);
        }
    }

    /**
     * Relationships
     * ------------------------------------------------------------------------
     */
    public function club(): BelongsTo
    {
        return $this->belongsTo(Club::class);
    }

    /** Without the papers that need a further permission. */
    public function files(): MorphMany
    {
        return $this->media()->whereNotIn('collection_name', self::PRIVATE_COLLECTIONS);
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

    /** Key of the class by year of birth, for all current members whatever their type of membership is. */
    protected function naturalAgeClass(): Attribute
    {
        return Attribute::make(get: function () {
            $isCurrent = $this->status !== MemberStatusEnum::INACTIVE->value
                && in_array($this->membership?->status, [null, MembershipStatusEnum::ACTIVE->value], true);

            return $isCurrent ? AgeClass::natural($this->birthday) : null;
        });
    }

    /** Key of the class the member starts in. */
    protected function startAgeClass(): Attribute
    {
        return Attribute::make(get: function () {
            $natural = $this->natural_age_class;

            return $natural ? AgeClass::start($natural, $this->chosen_age_class, Club::disabledAgeClasses((int) $this->club_id)) : null;
        });
    }

    /** Name of the class the member starts in. */
    protected function ageClass(): Attribute
    {
        return Attribute::make(get: fn () => ($key = $this->start_age_class) ? AgeClass::name($key, $this->gender) : null);
    }

    /** Name of the class by year of birth. */
    protected function ageClassByBirth(): Attribute
    {
        return Attribute::make(get: fn () => ($key = $this->natural_age_class) ? AgeClass::name($key, $this->gender) : null);
    }

    /** "Hochstarter": starts in another class than that of the year of birth. */
    protected function startsUp(): Attribute
    {
        return Attribute::make(get: fn () => $this->start_age_class !== $this->natural_age_class);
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
