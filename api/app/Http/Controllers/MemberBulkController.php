<?php

namespace App\Http\Controllers;

use App\Enums\GenderOptionEnum;
use App\Enums\MembershipStatusEnum;
use App\JsonApi\Filters\MemberNotesFilter;
use App\JsonApi\Filters\MemberSearchFilter;
use App\JsonApi\Filters\MembershipQueryFilter;
use App\JsonApi\Filters\MembershipStatusFilter;
use App\JsonApi\Filters\MemberStartsUpFilter;
use App\JsonApi\Filters\MemberSupervisorFilter;
use App\JsonApi\Filters\PaymentPeriodFilter;
use App\Models\Member;
use App\Models\Membership;
use App\Models\WeaponLicense;
use App\Support\AgeClass;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Changes the same details of several members or memberships at once. Each one
 * succeeds or fails on its own. Only what is part of "changes" is written.
 */
class MemberBulkController extends Controller
{
    private const MEMBER = ['gender', 'zipCode', 'city', 'country', 'nationality', 'functions', 'hasHuntingLicense', 'isRangeSupervisor', 'associationJoinedAt', 'stateAssociationJoinedAt'];

    private const MEMBERSHIP = [
        'membershipType' => 'membership_type_id',
        'membershipStatus' => 'status',
        'startedAt' => 'started_at',
        'endedAt' => 'ended_at',
        'paymentPeriod' => 'payment_period_id',
        'feeWaivedYear' => 'fee_waived_year',
    ];

    private const SELECTION = [
        'ids' => ['required_without:filter', 'array', 'max:20000'],
        'ids.*' => ['integer'],
        'filter' => ['array'],
        'filter.query' => ['nullable', 'string', 'max:200'],
        'filter.notes' => ['nullable', 'boolean'],
        'filter.startsUp' => ['nullable', 'boolean'],
        'filter.supervisor' => ['nullable', 'boolean'],
        'filter.status' => ['nullable', 'array'],
        'filter.status.*' => ['string'],
        'filter.paymentPeriod' => ['nullable', 'array'],
        'filter.paymentPeriod.*' => ['string'],
    ];

    public function __invoke(Request $request)
    {
        $clubId = (int) getPermissionsTeamId();
        $user = $request->user();
        $input = $request->validate([
            'area' => ['required', Rule::in(['members', 'memberships'])],
            ...self::SELECTION,
            'changes' => ['present', 'array'],
            // The web application stores the mandates, it only needs to know whose they are
            'mandates' => ['boolean'],
            'confirm' => ['boolean'],
        ]);
        $isMembers = $input['area'] === 'members';
        abort_unless($clubId && $user->can('view ' . $input['area']) && $user->can('update ' . $input['area']), 403);

        $withMandates = $input['mandates'] ?? false;
        abort_if($withMandates && !$user->can('update memberships'), 403);
        $changes = $withMandates && !$input['changes'] ? [] : $this->check($clubId, $input['changes'], $isMembers);
        abort_if(Arr::hasAny($changes, ['waiveAdmissionFee', ...array_keys(self::MEMBERSHIP)]) && !$user->can('update memberships'), 403);

        abort_if(Arr::hasAny($changes, ['weaponCard', 'weaponAuthorityEmail']) && !$user->can('update weapons'), 403);

        $query = $this->select($clubId, $isMembers, $input);
        $memberships = $withMandates ? ['memberships' => $this->memberships($query, $isMembers)] : [];
        if (!($input['confirm'] ?? false)) {
            return response()->json(['count' => $query->count(), ...$memberships]);
        }
        if (!$changes) {
            return response()->json(['count' => $count = $query->count(), 'saved' => $count, 'failed' => [], ...$memberships]);
        }

        set_time_limit(300);
        $saved = 0;
        $failed = [];
        foreach ($query->pluck('id') as $id) {
            try {
                DB::transaction(fn () => $isMembers ? $this->changeMember($clubId, $id, $changes) : $this->changeMembership($clubId, $id, $changes));
                $saved++;
            } catch (\Throwable $error) {
                if (!$error instanceof ValidationException) {
                    report($error);
                }
                $member = $isMembers
                    ? Member::withoutGlobalScopes()->find($id)
                    : Member::withoutGlobalScopes()->find(Membership::withoutGlobalScopes()->find($id)?->owner_member_id);
                $failed[] = [
                    'id' => (string) $id,
                    'name' => $member?->full_name ?? '–',
                    'message' => $error instanceof ValidationException ? implode(' ', Arr::flatten($error->errors())) : 'Unerwarteter Fehler beim Speichern.',
                ];
            }
        }

        return response()->json(['count' => $saved + count($failed), 'saved' => $saved, 'failed' => $failed, ...$memberships]);
    }

    /**
     * Without "confirm" tells who would be deleted and what speaks against it.
     * With it, only the given members are deleted, not whoever a filter finds by then.
     */
    public function destroy(Request $request)
    {
        $clubId = (int) getPermissionsTeamId();
        abort_unless($clubId && $request->user()->can('view members') && $request->user()->can('delete members'), 403);
        $isConfirmed = $request->boolean('confirm');
        $input = $request->validate($isConfirmed ? ['ids' => ['required', 'array', 'max:500'], 'ids.*' => ['integer']] : self::SELECTION);
        $members = $this->select($clubId, true, $input)->with(['membership' => fn ($query) => $query->withoutGlobalScopes()])->get();

        if (!$isConfirmed) {
            $licenses = WeaponLicense::where('club_id', $clubId)->whereNotNull('member_id')->get()->keyBy('member_id');

            return response()->json(['members' => $members->map(function (Member $member) use ($licenses) {
                $license = $licenses->get($member->id);
                $status = $member->membership?->status;

                return [
                    'id' => (string) $member->id,
                    'membershipId' => $member->membership ? (string) $member->membership_id : null,
                    'name' => $member->full_name,
                    'isActive' => $status === 'active' || $status === 'inactive' || (!$status && $member->status === 'active'),
                    // An application never was a membership, nobody has to be told
                    'mustReport' => $status !== 'applied' && ($license?->has_card || $member->has_hunting_license) && !($license?->informed_on || $license?->is_dismissed),
                ];
            })->values()]);
        }

        $deleted = [];
        $failed = [];
        foreach ($members as $member) {
            [$id, $name, $membershipId] = [(string) $member->id, $member->full_name, $member->membership_id];
            try {
                DB::transaction(fn () => $member->delete());
                // Shared ones stay with the others
                $isGone = $membershipId && !Membership::withoutGlobalScopes()->whereKey($membershipId)->exists();
                $deleted[] = ['id' => $id, 'membershipId' => $isGone ? (string) $membershipId : null];
            } catch (\Throwable $error) {
                report($error);
                $failed[] = $name;
            }
        }

        return response()->json(['deleted' => $deleted, 'failed' => $failed]);
    }

    /** Those who can have a mandate: everybody still in the club, once per membership. */
    private function memberships($query, bool $isMembers): array
    {
        $ids = (clone $query)->pluck($isMembers ? 'membership_id' : 'id')->filter()->unique();
        $today = AgeClass::today()->toDateString();

        return $ids->chunk(1000)->flatMap(fn ($chunk) => Membership::withoutGlobalScopes()->whereIn('id', $chunk)
            ->with(['owner' => fn ($owner) => $owner->withoutGlobalScopes()])->get())
            ->filter(fn (Membership $item) => $item->owner && $item->status !== 'deceased'
                && !($item->status === 'cancelled' && (!$item->ended_at || $item->ended_at->toDateString() < $today)))
            ->map(fn (Membership $item) => ['id' => (string) $item->id, 'number' => $item->owner->member_number ?: $item->owner->id, 'name' => $item->owner->full_name,
                // Given online, the web application may not have taken it over yet
                'online' => $item->mandate_reference && $item->mandate_accepted_at ? ['ref' => $item->mandate_reference, 'signed' => $item->mandate_accepted_at->timezone('Europe/Berlin')->toDateString()] : null])
            ->values()->all();
    }

    private function check(int $clubId, array $changes, bool $isMembers): array
    {
        $date = ['date_format:Y-m-d', 'after:1899-12-31'];
        $rules = [
            'membershipType' => ['sometimes', 'required', Rule::exists('membership_types', 'id')->where('club_id', $clubId)],
            // The date of death belongs to one person
            'membershipStatus' => ['sometimes', 'required', Rule::in(array_diff(MembershipStatusEnum::getAllValues(), ['deceased']))],
            ...$isMembers ? [
                'gender' => ['nullable', Rule::in(GenderOptionEnum::getAllValues())],
                ...array_fill_keys(['zipCode', 'city', 'country', 'nationality'], ['nullable', 'string', 'max:255']),
                'functions' => ['nullable', 'string', 'max:2000'],
                'hasHuntingLicense' => ['sometimes', 'required', 'boolean'],
                'weaponCard' => ['sometimes', 'required', Rule::in(['no', 'yes', 'yellow'])],
                'weaponAuthorityEmail' => ['nullable', 'email:rfc', 'max:255'],
                'isRangeSupervisor' => ['sometimes', 'required', 'boolean'],
                'associationJoinedAt' => ['nullable', ...$date],
                'stateAssociationJoinedAt' => ['nullable', ...$date],
            ] : [
                'startedAt' => ['sometimes', 'required', ...$date],
                'endedAt' => ['nullable', ...$date],
                'paymentPeriod' => ['nullable', Rule::exists('club_payment_period', 'payment_period_id')->where('club_id', $clubId)],
                'waiveAdmissionFee' => ['sometimes', 'required', 'boolean'],
                'feeWaivedYear' => ['nullable', 'integer', 'min:2000', 'max:2100'],
            ],
        ];
        $data = Validator::make($changes, $rules, [], __('member.record'))->validate();
        if (!$data) {
            throw ValidationException::withMessages(['changes' => 'Bitte mindestens eine Angabe zum Ändern auswählen.']);
        }

        return $data;
    }

    private function select(int $clubId, bool $isMembers, array $input)
    {
        $query = ($isMembers ? Member::withoutGlobalScopes() : Membership::withoutGlobalScopes())->where('club_id', $clubId)->orderBy('id');
        if (Arr::has($input, 'ids')) {
            return $query->whereIn('id', $input['ids']);
        }

        // The same filters as those of the lists
        $filter = $input['filter'] ?? [];
        if ($text = trim($filter['query'] ?? '')) {
            $isMembers ? MemberSearchFilter::make()->apply($query, $text) : MembershipQueryFilter::make()->apply($query, $text);
        }
        if ($status = $filter['status'] ?? []) {
            $isMembers ? MembershipStatusFilter::make('status')->apply($query, $status) : $query->whereIn('status', $status);
        }
        if ($isMembers && ($filter['notes'] ?? false)) {
            MemberNotesFilter::make('hasNotes')->apply($query, true);
        }
        if ($isMembers && ($filter['startsUp'] ?? false)) {
            MemberStartsUpFilter::make('startsUp')->apply($query, true);
        }
        if ($isMembers && ($filter['supervisor'] ?? false)) {
            MemberSupervisorFilter::make('supervisor')->apply($query, true);
        }
        if (!$isMembers && $periods = $filter['paymentPeriod'] ?? []) {
            PaymentPeriodFilter::make('paymentPeriod')->apply($query, $periods);
        }

        return $query;
    }

    private function changeMember(int $clubId, int $id, array $changes): void
    {
        $member = Member::withoutGlobalScopes()->where('club_id', $clubId)->lockForUpdate()->findOrFail($id);
        $member->fill(collect(Arr::only($changes, self::MEMBER))->mapWithKeys(fn ($value, $name) => [str($name)->snake()->value() => $value])->all())->save();

        if (Arr::has($changes, 'weaponCard')) {
            WeaponLicense::setCard($member, $changes['weaponCard']);
        }
        if (Arr::has($changes, 'weaponAuthorityEmail')) {
            WeaponLicense::setAuthorityEmail($member, $changes['weaponAuthorityEmail']);
        }
        if ($rest = Arr::only($changes, ['membershipType', 'membershipStatus'])) {
            $membership = $member->membership_id ? Membership::withoutGlobalScopes()->where('club_id', $clubId)->find($member->membership_id) : null;
            if (!$membership) {
                $this->fail('Es gibt noch keine Mitgliedschaft. Bitte einzeln bearbeiten.');
            }
            if ($membership->owner_member_id !== $member->id) {
                $this->fail('Die Mitgliedschaft läuft über ein anderes Mitglied.');
            }
            $this->changeMembership($clubId, $membership->id, $rest);
        }
    }

    private function changeMembership(int $clubId, int $id, array $changes): void
    {
        $membership = Membership::withoutGlobalScopes()->where('club_id', $clubId)->lockForUpdate()->findOrFail($id);
        if ($membership->status === 'deceased' && Arr::hasAny($changes, ['membershipStatus', 'endedAt'])) {
            $this->fail('Ist als verstorben eingetragen. Bitte einzeln bearbeiten.');
        }
        foreach (Arr::only($changes, array_keys(self::MEMBERSHIP)) as $name => $value) {
            $membership->forceFill([self::MEMBERSHIP[$name] => $value]);
        }
        if ($membership->ended_at && $membership->started_at && $membership->ended_at->lt($membership->started_at)) {
            $this->fail('Das Ende liegt vor dem Beginn.');
        }
        if (Arr::has($changes, 'waiveAdmissionFee')) {
            $waive = (bool) $changes['waiveAdmissionFee'];
            if (!in_array($membership->admission_fee_state, ['open', 'waived'], true)) {
                $this->fail('Die Aufnahmegebühr ist schon erledigt.');
            }
            if ($waive !== ($membership->admission_fee_state === 'waived')) {
                $membership->waiveAdmissionFee($waive);
            }
        }
        $membership->save();
    }

    private function fail(string $message): never
    {
        throw ValidationException::withMessages(['row' => $message]);
    }
}
