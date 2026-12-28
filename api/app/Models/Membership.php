<?php

namespace App\Models;

use App\Casts\MoneyCast;
use App\Enums\MembershipStatusEnum;
use App\Enums\MemberStatusEnum;
use App\Support\AgeClass;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Facades\DB;

class Membership extends Model
{
    use HasFactory;

    protected $fillable = [
        'bank_iban',
        'bank_account_holder',
        'started_at',
        'ended_at',
        'status',
        'voluntary_contribution',
        'membership_type_id',
        'owner_member_id',
        'notes',
        'admission_fee_state',
        'admission_fee_note',
        'fee_waived_year',
    ];

    /** Kept, because lists ask for the fee several times. */
    private ?int $divisionsFee = null;

    protected function casts(): array
    {
        return [
            'bank_iban' => \App\Casts\EncryptedIban::class,
            'started_at' => 'datetime',
            'ended_at' => 'datetime',
            'activate_on' => 'date',
            'mandate_accepted_at' => 'datetime',
            'moved_on_at' => 'date',
            'fee_waived_year' => 'integer',
            'voluntary_contribution' => MoneyCast::class,
        ];
    }

    /**
     * Relationships
     * ------------------------------------------------------------------------
     */
    public function club(): BelongsTo
    {
        return $this->belongsTo(Club::class);
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(Member::class, 'owner_member_id');
    }

    public function membershipType(): BelongsTo
    {
        return $this->belongsTo(MembershipType::class);
    }

    public function members(): HasMany
    {
        return $this->hasMany(Member::class);
    }

    public function paymentPeriod(): BelongsTo
    {
        return $this->belongsTo(PaymentPeriod::class);
    }

    public function scopeWithMembersDivisionsFee(Builder $query): void
    {
        $query->addSelect([
            'members_divisions_fee' => function (QueryBuilder $query) {
                $query->select(DB::raw('CAST(SUM(division_membership_type.monthly_fee) AS UNSIGNED INT)'))
                    ->from('members')
                    ->join('division_member', 'members.id', '=', 'division_member.member_id')
                    ->join('division_membership_type', 'division_member.division_id', '=', 'division_membership_type.division_id')
                    ->whereColumn('division_membership_type.membership_type_id', 'memberships.membership_type_id')
                    ->whereColumn('members.membership_id', 'memberships.id');
            },
        ]);
    }

    /** What the status means for the members: whether they still take part in the club. */
    public function memberStatus(): ?string
    {
        if (!$this->status) {
            return null;
        }
        $status = $this->status instanceof MembershipStatusEnum ? $this->status : MembershipStatusEnum::tryFrom($this->status);
        $left = $status === MembershipStatusEnum::CANCELLED && $this->ended_at?->toDateString() < AgeClass::today()->toDateString() && $this->ended_at;

        return $left || in_array($status, [MembershipStatusEnum::APPLIED, MembershipStatusEnum::DECEASED], true)
            ? MemberStatusEnum::INACTIVE->value
            : MemberStatusEnum::ACTIVE->value;
    }

    /** The fee can be waived until it has been collected or paid. */
    public function waiveAdmissionFee(bool $waive, ?string $note = null): void
    {
        if (in_array($this->admission_fee_state ?? 'open', ['open', 'waived'], true)) {
            $this->admission_fee_state = $waive ? 'waived' : 'open';
            $this->admission_fee_note = $waive ? $note : null;
        }
    }

    /** Whoever joins as a junior never pays the admission fee. Only the years count. */
    public function joinedAsJunior(): bool
    {
        $birthday = $this->owner?->birthday;

        return $birthday && $this->started_at && AgeClass::ageIn($birthday, $this->started_at->year) < MembershipType::juniorLimit((int) $this->club_id);
    }

    /** The state to show and to act upon: "exempt" if nothing has to be paid. */
    protected function admissionFeeStatus(): Attribute
    {
        return Attribute::make(get: fn () => ($this->admission_fee_state ?? 'open') === 'open' && $this->joinedAsJunior()
            ? 'exempt'
            : $this->admission_fee_state);
    }

    /** Moves juniors that have become too old on to the next type of membership. */
    private static function moveJuniors(?int $clubId): void
    {
        $today = AgeClass::today();
        $types = MembershipType::withoutGlobalScopes()->whereNotNull('age_limit')->whereNotNull('next_type_id')
            ->when($clubId, fn ($query) => $query->where('club_id', $clubId))->with('nextType')->get();

        foreach ($types as $type) {
            $next = $type->nextType;
            if (!$next || $next->id === $type->id || $next->club_id !== $type->club_id) {
                continue;
            }
            $ids = static::withoutGlobalScopes()->where('membership_type_id', $type->id)
                ->where('status', '!=', MembershipStatusEnum::DECEASED->value)
                ->where(fn ($query) => $query->whereNull('ended_at')->orWhereDate('ended_at', '>=', $today->toDateString()))
                ->whereHas('owner', fn ($query) => $query->withoutGlobalScopes()->whereYear('birthday', '<=', $today->year - $type->age_limit))
                ->pluck('id');

            foreach ($ids as $id) {
                // Several requests may get here at the same time
                DB::transaction(function () use ($id, $type, $next, $today) {
                    $membership = static::withoutGlobalScopes()->lockForUpdate()->find($id);
                    if ($membership?->membership_type_id !== $type->id) {
                        return;
                    }
                    $note = "Automatisch gewechselt am {$today->format('d.m.Y')}: „{$type->title}“ zu „{$next->title}“";
                    $membership->forceFill([
                        'membership_type_id' => $next->id,
                        'moved_on_at' => $today->toDateString(),
                        'notes' => trim($membership->notes . "\n" . $note),
                    ])->save();
                });
            }
        }
    }

    /**
     * What changes with the date: applications become memberships on the day
     * their first fee is collected, cancelled ones end and juniors grow up.
     */
    public static function followDates(?int $clubId = null): void
    {
        $today = AgeClass::today()->toDateString();
        Member::withoutGlobalScopes()->where('status', MemberStatusEnum::ACTIVE->value)
            ->when($clubId, fn ($query) => $query->where('club_id', $clubId))
            ->whereHas('membership', fn ($query) => $query->withoutGlobalScopes()
                ->where('status', MembershipStatusEnum::CANCELLED->value)->whereDate('ended_at', '<', $today))
            ->update(['status' => MemberStatusEnum::INACTIVE->value]);

        static::withoutGlobalScopes()->where('status', MembershipStatusEnum::APPLIED->value)
            ->whereNotNull('activate_on')->whereDate('activate_on', '<=', AgeClass::today()->toDateString())
            ->when($clubId, fn ($query) => $query->where('club_id', $clubId))->get()
            ->each(fn (Membership $membership) => $membership->update(['status' => MembershipStatusEnum::ACTIVE->value]));

        self::moveJuniors($clubId);
    }

    /**
     * Not rounded, so that e.g. twelve months of a yearly fee add up exactly.
     */
    public function getMonthlyFee(): mixed
    {
        return $this->getFee() / $this->getFeeMonths();
    }

    public function getFeeMonths(): int
    {
        return $this->membershipType?->fee_months ?: 1;
    }

    /**
     * Everything to be paid for the months given by getFeeMonths().
     */
    public function getFee(): mixed
    {
        $membershipTypeFee = $this->membershipType?->monthly_fee ?? 0;

        $selectedDivisionsFee = ($this->divisionsFee ??= (int) static::where('id', $this->id)
            ->withMembersDivisionsFee()
            ->first()
            ?->members_divisions_fee) / 100;

        $voluntaryContribution = $this->club?->allow_voluntary_contribution
            ? $this->voluntary_contribution
            : 0;

        $result = $membershipTypeFee + $selectedDivisionsFee + $voluntaryContribution;

        return $result;
    }

    public function hasCapacity(?int $ignoreMemberId = null): bool
    {
        if (! $maximumNumberOfMembers = $this->membershipType?->maximum_number_of_members) {
            return true;
        }

        $membersCount = $this->members()
            ->when($ignoreMemberId, fn ($query) => $query->whereKeyNot($ignoreMemberId))
            ->count();

        return $membersCount < $maximumNumberOfMembers;
    }

    protected function title(): Attribute
    {
        return Attribute::make(
            get: fn () => "{$this->owner?->full_name} – {$this->id}",
        );
    }
}
