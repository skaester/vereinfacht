<?php

namespace App\Http\Controllers;

use App\Actions\Media\ClaimUploadedMedia;
use App\Enums\GenderOptionEnum;
use App\Enums\MembershipStatusEnum;
use App\Models\Club;
use App\Models\Division;
use App\Models\Member;
use App\Models\Membership;
use App\Models\MembershipType;
use App\Models\PaymentPeriod;
use App\Models\User;
use App\Models\WeaponLicense;
use App\Support\AgeClass;
use App\Support\Iban;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use App\Console\Commands\ToolsRemind;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * A member and the membership as one record, as the club sees them: it only has
 * memberships of single persons. In the database they stay separate.
 */
class MemberRecordController extends Controller
{
    private const TEXTS = [
        'title', 'address', 'zipCode', 'city', 'country', 'phoneNumber', 'mobileNumber', 'workPhoneNumber',
        'faxNumber', 'company', 'nationality', 'associationNumber', 'associationCardNumber',
    ];

    private const DATES = ['birthday', 'huntingLicenseValidUntil', 'associationJoinedAt', 'stateAssociationJoinedAt', 'supervisorIssuedAt', 'supervisorValidUntil'];

    private function authorizeFor(Request $request, string ...$permissions): int
    {
        abort_unless($request->user() instanceof User, 403);
        foreach ($permissions as $permission) {
            abort_unless($request->user()->can($permission), 403);
        }

        return (int) getPermissionsTeamId() ?: abort(403);
    }

    private function find(int $clubId, int $id): Member
    {
        return Member::withoutGlobalScopes()->where('club_id', $clubId)->findOrFail($id);
    }

    public function options(Request $request)
    {
        $clubId = $this->authorizeFor($request, 'view members');

        return response()->json([
            'types' => MembershipType::withoutGlobalScopes()->where('club_id', $clubId)->orderBy('sort_order')->get()
                ->map(fn (MembershipType $type) => [
                    'id' => (string) $type->id,
                    'title' => (string) $type->title,
                    'fee' => $type->monthly_fee,
                    'feeMonths' => $type->fee_months,
                    'admissionFee' => $type->admission_fee,
                    'divisions' => $type->divisions()->withoutGlobalScopes()->get()
                        ->map(fn (Division $division) => ['id' => (string) $division->id, 'title' => (string) $division->title]),
                ]),
            // The list shows the column when anybody in the club has one, not only on the current page
            'usesDivisions' => Member::withoutGlobalScopes()->where('club_id', $clubId)->whereHas('divisions', fn ($query) => $query->withoutGlobalScopes())->exists(),
            'ageClasses' => [
                'year' => AgeClass::today()->year,
                'disabled' => Club::disabledAgeClasses($clubId),
                'classes' => collect(AgeClass::keys())->map(fn (string $key) => ['key' => $key, 'from' => AgeClass::ages($key)[0], 'men' => AgeClass::name($key, 'male'), 'women' => AgeClass::name($key, 'female')]),
            ],
            'periods' => Club::withoutGlobalScopes()->findOrFail($clubId)->paymentPeriods()->withoutGlobalScopes()->get()
                ->map(fn (PaymentPeriod $period) => ['id' => (string) $period->id, 'title' => $period->title]),
        ]);
    }

    /** For the dashboard: the birthdays of this month and the anniversaries of this and the next year. */
    public function occasions(Request $request)
    {
        $clubId = $this->authorizeFor($request, 'view members');
        $today = ToolsRemind::today();
        $years = array_values(array_map('intval', ToolsRemind::settings($clubId)['years'] ?? ToolsRemind::YEARS));
        $list = fn (array $wanted, $from, $until) => collect(ToolsRemind::events($clubId, $wanted, $from, $until))
            ->reject(function (array $event) use ($today) {
                $membership = $event['membership'];

                return $membership?->status === 'deceased' || $membership?->status === 'applied'
                    || ($membership?->status === 'cancelled' && (!$membership->ended_at || $membership->ended_at->toDateString() < $today->toDateString()));
            })
            ->map(fn (array $event) => ['id' => (string) $event['member']->id, 'name' => $event['name'], 'number' => $event['number'], 'date' => $event['date']->format('Y-m-d'), 'since' => $event['day']]);

        return response()->json([
            'month' => $today->format('Y-m'),
            'birthdays' => $list(['every' => true, 'birthdays' => [], 'years' => []], $today->startOfMonth(), $today->endOfMonth())
                ->map(fn (array $item) => Arr::except($item, 'since') + ['round' => $item['number'] === 18 || $item['number'] % 10 === 0 || ($item['number'] >= 65 && $item['number'] % 5 === 0)])->values(),
            // The date of entry is part of the membership
            'jubilees' => !$request->user()->can('view memberships') ? null : [
                'year' => $today->year,
                'members' => $list(['every' => false, 'birthdays' => [], 'years' => $years], $today->startOfYear(), $today->endOfYear())
                    ->sortBy([['number', 'desc'], ['since', 'asc'], ['name', 'asc']])->values(),
            ],
        ]);
    }

    public function store(Request $request)
    {
        $clubId = $this->authorizeFor($request, 'create members');

        return $this->save($request, new Member(['club_id' => $clubId, 'status' => 'active']), 'create memberships');
    }

    public function update(Request $request, int $id)
    {
        return $this->save($request, $this->find($this->authorizeFor($request, 'update members'), $id), 'update memberships');
    }

    private function save(Request $request, Member $member, string $permission)
    {
        $clubId = $member->club_id;
        $membership = $member->membership_id
            ? Membership::withoutGlobalScopes()->where('club_id', $clubId)->find($member->membership_id)
            : null;
        // A shared membership is edited at its owner
        $withMembership = $request->has('membershipType') && $request->user()->can($permission)
            && (!$membership || $membership->owner_member_id === $member->id);

        $data = $this->check($request, $clubId, $membership, $withMembership, !$member->exists);

        DB::transaction(function () use ($request, $member, $membership, $withMembership, $data, $clubId) {
            $member->fill([
                ...collect(Arr::only($data, ['firstName', 'lastName', 'gender', 'email', 'functions', 'chosenAgeClass', ...self::TEXTS, ...self::DATES]))
                    ->mapWithKeys(fn ($value, $name) => [str($name)->snake()->value() => $value]),
                ...Arr::has($data, 'hasHuntingLicense') ? ['has_hunting_license' => (bool) $data['hasHuntingLicense']] : [],
                ...Arr::has($data, 'isRangeSupervisor') ? ['is_range_supervisor' => (bool) $data['isRangeSupervisor']] : [],
            ]);
            if (Arr::has($data, 'hasConsentedMediaPublication')) {
                $consents = (bool) $data['hasConsentedMediaPublication'];
                if ($consents !== (bool) $member->consented_media_publication_at) {
                    $member->forceFill(['consented_media_publication_at' => $consents ? now() : null]);
                }
            }
            $member->save();
            if ($data['hasYellowWeaponLicense'] ?? false) {
                WeaponLicense::addYellow($member);
            }
            if (isset($data['weaponCard']) && $request->user()->can('update weapons')) {
                WeaponLicense::setCard($member, $data['weaponCard']);
            }

            // Whoever adds a member is asked for it, later it belongs to the weapon permits
            if (Arr::has($data, 'weaponAuthorityEmail') && ($member->wasRecentlyCreated || $request->user()->can('update weapons'))) {
                WeaponLicense::setAuthorityEmail($member, $data['weaponAuthorityEmail']);
            }

            if ($withMembership) {
                $this->saveMembership($member, $membership, $data);
            }
            if (Arr::has($data, 'divisions')) {
                $member->divisions()->withoutGlobalScopes()->sync($data['divisions'] ?? []);
            }
            if (!empty($data['media'])) {
                ClaimUploadedMedia::execute($data['media'], $member, $clubId, $request->user());
            }
        });

        return response()->json(['id' => $member->id, 'number' => $member->member_number, 'membershipId' => $member->membership_id ? (string) $member->membership_id : null]);
    }

    private function check(Request $request, int $clubId, ?Membership $membership, bool $withMembership, bool $isNew): array
    {
        $date = ['nullable', 'date_format:Y-m-d', 'after:1899-12-31'];
        $typeId = $withMembership ? $request->input('membershipType') : $membership?->membership_type_id;
        $divisions = MembershipType::withoutGlobalScopes()->where('club_id', $clubId)->find($typeId)
            ?->divisions()->withoutGlobalScopes()->pluck('divisions.id')->all() ?? [];
        $iban = Iban::clean($request->input('bankIban'));

        return Validator::make($request->all(), [
            'firstName' => ['required', 'string', 'max:255'],
            'lastName' => ['required', 'string', 'max:255'],
            'gender' => ['nullable', Rule::in(GenderOptionEnum::getAllValues())],
            'email' => ['nullable', 'email:rfc', 'max:255'],
            'functions' => ['nullable', 'string', 'max:2000'],
            ...array_fill_keys(self::TEXTS, ['nullable', 'string', 'max:255']),
            ...array_fill_keys(self::DATES, $date),
            // Asked for everybody who joins, there is no default answer
            ...$isNew ? ['hasHuntingLicense' => ['required', 'boolean'], 'hasYellowWeaponLicense' => ['required', 'boolean']] : ['hasHuntingLicense' => ['nullable', 'boolean'], 'weaponCard' => ['nullable', Rule::in(['no', 'yes', 'yellow'])]],
            'weaponAuthorityEmail' => ['nullable', 'email:rfc', 'max:255'],
            'supervisorValidUntil' => [...$date, ...$request->input('supervisorIssuedAt') ? ['after_or_equal:supervisorIssuedAt'] : []],
            'isRangeSupervisor' => ['nullable', 'boolean'],
            'chosenAgeClass' => ['nullable', Rule::in(AgeClass::keys())],
            'hasConsentedMediaPublication' => ['nullable', 'boolean'],
            'divisions' => ['nullable', 'array'],
            'divisions.*' => [Rule::in($divisions)],
            'media' => ['nullable', 'array', 'max:50'],
            'media.*' => ['integer'],
            ...!$withMembership ? [] : [
                'membershipType' => ['required', Rule::exists('membership_types', 'id')->where('club_id', $clubId)],
                'paymentPeriod' => ['nullable', Rule::exists('club_payment_period', 'payment_period_id')->where('club_id', $clubId)],
                'membershipStatus' => ['required', Rule::in(MembershipStatusEnum::getAllValues())],
                'startedAt' => ['required', ...array_slice($date, 1)],
                'endedAt' => [Rule::requiredIf($request->input('membershipStatus') === 'deceased'), ...$date, 'after_or_equal:startedAt'],
                'bankAccountHolder' => ['nullable', 'string', 'max:255'],
                // Imported records may hold a wrong one, that must not block other changes
                'bankIban' => ['nullable', 'string', ...$iban === $membership?->bank_iban ? [] : [Iban::rule(...)]],
                'voluntaryContribution' => ['nullable', 'numeric', 'min:0', 'max:1000000'],
                'notes' => ['nullable', 'string', 'max:1500'],
                'waiveAdmissionFee' => ['nullable', 'boolean'],
                'feeWaivedYear' => ['nullable', 'integer', 'min:2000', 'max:2100'],
                'admissionFeeNote' => ['nullable', 'string', 'max:255'],
            ],
        ], ['supervisorValidUntil.after_or_equal' => '„Gültig bis“ liegt vor dem Ausstellungsdatum.', 'endedAt.required' => 'Bitte das Sterbedatum eintragen.', 'hasHuntingLicense.required' => 'Bitte Ja oder Nein auswählen.', 'hasYellowWeaponLicense.required' => 'Bitte Ja oder Nein auswählen.'], __('member.record'))->validate();
    }

    private function saveMembership(Member $member, ?Membership $membership, array $data): void
    {
        $membership ??= (new Membership)->forceFill(['club_id' => $member->club_id, 'owner_member_id' => $member->id]);
        $membership->forceFill([
            'membership_type_id' => $data['membershipType'],
            'payment_period_id' => $data['paymentPeriod'] ?? null,
            'status' => $data['membershipStatus'],
            'started_at' => $data['startedAt'],
            'ended_at' => $data['endedAt'] ?? null,
            'bank_account_holder' => ($data['bankAccountHolder'] ?? null) ?: $member->full_name,
            'bank_iban' => Iban::clean($data['bankIban'] ?? ''),
            'notes' => $data['notes'] ?? null,
        ]);
        if (Arr::has($data, 'voluntaryContribution')) {
            $membership->voluntary_contribution = $data['voluntaryContribution'];
        }
        if (Arr::has($data, 'feeWaivedYear')) {
            $membership->fee_waived_year = $data['feeWaivedYear'];
        }
        if (Arr::has($data, 'waiveAdmissionFee')) {
            $membership->waiveAdmissionFee((bool) $data['waiveAdmissionFee'], $data['admissionFeeNote'] ?? null);
        }
        $membership->save();

        if ($member->membership_id !== $membership->id) {
            $member->membership()->associate($membership)->save();
        }
    }

    /**
     * Without "confirm" only tells what the change means. "from" is the member
     * the number is taken from, so nobody else loses it in the meantime.
     */
    public function number(Request $request, int $id)
    {
        $clubId = $this->authorizeFor($request, 'update members');
        $member = $this->find($clubId, $id);
        $input = $request->validate([
            'number' => ['required', 'integer', 'min:1', 'max:999999999'],
            'confirm' => ['boolean'],
            'from' => ['nullable', 'integer'],
        ], [], ['number' => __('member.member_number')]);
        $number = (int) $input['number'];
        $other = Member::withoutGlobalScopes()->where('club_id', $clubId)->where('member_number', $number)->first();

        if ($input['confirm'] ?? false) {
            if ($other && !$other->is($member) && $other->id !== (int) ($input['from'] ?? 0)) {
                throw ValidationException::withMessages(['number' => __('member.number_taken')]);
            }
            $member->changeNumber($number);
        }

        return response()->json([
            'number' => $member->member_number,
            'same' => (bool) $other?->is($member),
            'former' => !$other && Member::isFormerNumber($clubId, $number),
            'other' => $other && !$other->is($member) ? ['id' => $other->id, 'name' => $other->full_name] : null,
        ]);
    }

    /** Members with an active membership, everybody is counted once. */
    public function statistics(Request $request)
    {
        $clubId = $this->authorizeFor($request, 'view members');
        $year = AgeClass::today()->year;

        $members = Member::withoutGlobalScopes()->where('club_id', $clubId)
            ->whereHas('membership', fn ($query) => $query->withoutGlobalScopes()->where('status', MembershipStatusEnum::ACTIVE->value))
            ->with('membership:id,membership_type_id,status')->get(['id', 'club_id', 'status', 'membership_id', 'gender', 'birthday', 'has_hunting_license', 'chosen_age_class', 'first_name', 'last_name', 'hunting_license_valid_until']);

        Membership::followDates($clubId);
        $passive = MembershipType::withoutGlobalScopes()->where('club_id', $clubId)->get()->mapWithKeys(fn (MembershipType $type) => [(string) $type->id => $type->isPassive()]);
        $ages = [];
        $rows = array_fill_keys(['men', 'women', 'juniors', 'other', 'total', 'license'], ['active' => 0, 'passive' => 0, 'total' => 0]);
        foreach ($members as $member) {
            $type = (string) $member->membership->membership_type_id;
            $group = match (true) {
                !$member->birthday => 'other',
                AgeClass::ageIn($member->birthday, $year) < AgeClass::ADULT => 'juniors',
                $member->gender === 'male' => 'men',
                $member->gender === 'female' => 'women',
                default => 'other',
            };
            $side = ($passive[$type] ?? false) ? 'passive' : 'active';
            $class = $member->start_age_class;
            $key = $class && in_array($member->gender, ['male', 'female'], true) ? "$side.$member->gender" : $side;
            $class = str_contains($key, '.') ? $class : '';
            $ages[$class][$key] = ($ages[$class][$key] ?? 0) + 1;
            foreach ([$group, 'total', ...$member->has_hunting_license ? ['license'] : []] as $row) {
                $rows[$row][$side]++;
                $rows[$row]['total']++;
            }
        }

        return response()->json([
            'year' => $year,
            'rows' => $rows,
            // Those without a class (or neither male nor female) come last, without a name
            'ages' => collect([...AgeClass::keys(), ''])->filter(fn (string $key) => isset($ages[$key]))
                ->map(fn (string $key) => ['name' => $key ? AgeClass::name($key) : '', ...$ages[$key], 'total' => array_sum($ages[$key])])->values(),
            // Early enough to remind them, and for as long as nobody entered the new date
            'licenses' => $members->filter(fn (Member $member) => $member->has_hunting_license && $member->hunting_license_valid_until?->toDateString() <= AgeClass::today()->addDays(90)->toDateString() && $member->hunting_license_valid_until)
                ->map(fn (Member $member) => ['id' => (string) $member->id, 'name' => $member->full_name, 'date' => $member->hunting_license_valid_until->format('Y-m-d')])
                ->sortBy('date')->values(),
            'moved' => !$request->user()->can('view memberships') ? [] : Membership::withoutGlobalScopes()->where('club_id', $clubId)
                ->whereYear('moved_on_at', $year)->with(['owner' => fn ($query) => $query->withoutGlobalScopes(), 'membershipType'])->get()
                ->filter(fn (Membership $item) => $item->owner)
                ->map(fn (Membership $item) => ['id' => (string) $item->owner->id, 'name' => $item->owner->full_name, 'type' => (string) $item->membershipType?->title, 'date' => $item->moved_on_at->format('Y-m-d')])
                ->sortBy('name')->values(),
        ]);
    }
}
