<?php

namespace App\Http\Controllers;

use App\Enums\GenderOptionEnum;
use App\Models\Club;
use App\Models\Member;
use App\Models\Membership;
use App\Models\MembershipType;
use App\Models\PaymentPeriod;
use App\Support\AgeClass;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Import of members from Excel and comparison with the sports association.
 * The browser reads the files and shows what would change, only confirmed
 * records arrive here. Nothing is ever deleted.
 */
class ToolsImportController extends Controller
{
    private const TEXTS = [
        'title', 'company', 'address', 'zip_code', 'city', 'country', 'phone_number', 'mobile_number', 'work_phone_number',
        'fax_number', 'nationality', 'hunting_license', 'association_number', 'association_card_number',
    ];

    private const DATES = ['birthday', 'association_joined_at', 'state_association_joined_at'];

    private function authorizeImport(Request $request): void
    {
        foreach (['view tools', 'create members', 'update members', 'create memberships', 'update memberships'] as $permission) {
            abort_unless($request->user()->can($permission), 403);
        }
    }

    /** Everything the browser needs to compare a file with the club. */
    public function show(Request $request)
    {
        $this->authorizeImport($request);
        $clubId = (int) getPermissionsTeamId();

        $members = Member::withoutGlobalScopes()->where('club_id', $clubId)->with(['membership.membershipType'])->get();

        return response()->json([
            'types' => MembershipType::withoutGlobalScopes()->where('club_id', $clubId)->orderBy('sort_order')->get()
                ->map(fn ($type) => ['id' => $type->id, 'title' => (string) $type->title]),
            'periods' => Club::findOrFail($clubId)->paymentPeriods()->get()
                ->map(fn ($period) => ['id' => $period->id, 'title' => $period->title, 'months' => PaymentPeriod::monthsOf($period->rrule)]),
            'members' => $members->map(fn (Member $member) => [
                'id' => $member->id,
                ...$member->only(['member_number', 'first_name', 'last_name', 'gender', 'email', 'functions', 'status', ...self::TEXTS]),
                ...collect(self::DATES)->mapWithKeys(fn ($name) => [$name => $member->$name?->format('Y-m-d')]),
                'membership' => $member->membership ? [
                    'id' => $member->membership->id,
                    'owner' => $member->membership->owner_member_id === $member->id,
                    'type_id' => $member->membership->membership_type_id,
                    'type' => (string) $member->membership->membershipType?->title,
                    'period_id' => $member->membership->payment_period_id,
                    'status' => $member->membership->status,
                    'started_at' => $member->membership->started_at?->format('Y-m-d'),
                    'ended_at' => $member->membership->ended_at?->format('Y-m-d'),
                    'holder' => (string) $member->membership->bank_account_holder,
                    'iban' => (string) $member->membership->bank_iban,
                ] : null,
            ])->values(),
        ]);
    }

    /** Stores up to 100 confirmed records. Each one succeeds or fails on its own. */
    public function store(Request $request)
    {
        $this->authorizeImport($request);
        $input = $request->validate([
            'take' => ['boolean'],
            'rows' => ['required', 'array', 'min:1', 'max:100'],
            'rows.*' => ['array'],
        ]);
        $clubId = (int) getPermissionsTeamId();

        $results = array_map(function (array $row) use ($clubId, $input) {
            try {
                return DB::transaction(fn () => $this->storeRow($clubId, $row, $input['take'] ?? false));
            } catch (ValidationException $error) {
                return ['ok' => false, 'message' => implode(' ', Arr::flatten($error->errors()))];
            } catch (\Throwable $error) {
                report($error);

                return ['ok' => false, 'message' => 'Unerwarteter Fehler beim Speichern.'];
            }
        }, array_values($input['rows']));

        return response()->json(['results' => $results]);
    }

    private function storeRow(int $clubId, array $row, bool $take): array
    {
        $isNew = empty($row['id']);
        $need = $isNew ? 'required' : 'sometimes';

        $row = Validator::make($row, [
            'id' => ['nullable', 'integer'],
            'member' => ['present', 'array'],
            'member.member_number' => ['nullable', 'integer', 'min:1', 'max:999999999999'],
            'member.first_name' => [$need, 'string', 'max:255'],
            'member.last_name' => [$need, 'string', 'max:255'],
            'member.gender' => ['nullable', Rule::in(GenderOptionEnum::getAllValues())],
            'member.email' => ['nullable', 'email:rfc', 'max:255'],
            'member.functions' => ['nullable', 'string', 'max:2000'],
            ...array_fill_keys(array_map(fn ($name) => "member.$name", self::TEXTS), ['nullable', 'string', 'max:255']),
            ...array_fill_keys(array_map(fn ($name) => "member.$name", self::DATES), ['nullable', 'date_format:Y-m-d', 'after:1899-12-31']),
            'membership' => [$isNew ? 'required' : 'nullable', 'array'],
            'membership.type_id' => [$isNew ? 'required' : 'sometimes', Rule::exists('membership_types', 'id')->where('club_id', $clubId)],
            'membership.period_id' => ['nullable', Rule::exists('club_payment_period', 'payment_period_id')->where('club_id', $clubId)],
            'membership.started_at' => [$isNew ? 'required' : 'sometimes', 'date_format:Y-m-d', 'after:1899-12-31'],
            'membership.ended_at' => ['nullable', 'date_format:Y-m-d'],
            'membership.holder' => ['nullable', 'string', 'max:255'],
            'membership.iban' => ['nullable', 'string', self::checkIban(...)],
        ])->validate();

        $member = $isNew
            ? new Member(['club_id' => $clubId, 'status' => 'active'])
            : Member::withoutGlobalScopes()->where('club_id', $clubId)->find($row['id']);
        if (!$member) {
            $this->fail('Das Mitglied gibt es nicht mehr.');
        }

        $data = $row['member'];
        if ($number = $data['member_number'] ?? null) {
            $this->freeNumber($clubId, (int) $number, $member->id, $take);
        } else {
            unset($data['member_number']);
        }
        $member->fill($data)->save();

        if (!empty($row['membership'])) {
            $this->storeMembership($clubId, $member, $row['membership']);
        }

        return ['ok' => true, 'id' => $member->id, 'number' => $member->member_number, 'membership' => $member->membership_id];
    }

    /** The number of the file wins if the user wants it, then the other member gets a new one. */
    private function freeNumber(int $clubId, int $number, ?int $memberId, bool $take): void
    {
        $others = Member::withoutGlobalScopes()->where('club_id', $clubId)->where('member_number', $number)
            ->when($memberId, fn ($query) => $query->whereKeyNot($memberId))->get();

        foreach ($others as $other) {
            if (!$take) {
                $this->fail("Die Mitgliedsnummer $number hat schon {$other->full_name}.");
            }
            $other->update(['member_number' => Member::nextNumber($clubId)]);
        }
    }

    private function storeMembership(int $clubId, Member $member, array $data): void
    {
        $membership = $member->membership_id
            ? Membership::withoutGlobalScopes()->where('club_id', $clubId)->find($member->membership_id)
            : null;

        if (!$membership) {
            if (empty($data['type_id']) || empty($data['started_at'])) {
                $this->fail('Für eine neue Mitgliedschaft fehlen Art oder Eintritt.');
            }
            $membership = new Membership(['bank_iban' => '', 'bank_account_holder' => $member->full_name, 'status' => 'active']);
            $membership->forceFill(['club_id' => $clubId, 'owner_member_id' => $member->id]);
        } elseif ($membership->owner_member_id !== $member->id) {
            $this->fail('Die Mitgliedschaft läuft über ein anderes Mitglied. Bitte dort ändern.');
        }

        $columns = ['type_id' => 'membership_type_id', 'period_id' => 'payment_period_id', 'started_at' => 'started_at', 'ended_at' => 'ended_at', 'holder' => 'bank_account_holder', 'iban' => 'bank_iban'];
        foreach ($columns as $name => $column) {
            if (array_key_exists($name, $data)) {
                $value = $data[$name];
                $membership->forceFill([$column => $name === 'iban' ? strtoupper(preg_replace('/\s/', '', (string) $value)) : $value]);
            }
        }
        $membership->bank_account_holder = $membership->bank_account_holder ?: $member->full_name;

        if ($membership->ended_at && $membership->started_at && $membership->ended_at->lt($membership->started_at)) {
            $this->fail('Der Austritt liegt vor dem Eintritt.');
        }
        if (array_key_exists('ended_at', $data)) {
            $membership->status = $data['ended_at'] ? 'cancelled' : 'active';
            $left = $data['ended_at'] && $data['ended_at'] < AgeClass::today()->toDateString();
            $member->status = $left ? 'inactive' : 'active';
        }
        $membership->save();
        $member->membership()->associate($membership)->save();
    }

    private static function checkIban(string $attribute, mixed $value, \Closure $fail): void
    {
        $iban = strtoupper(preg_replace('/\s/', '', (string) $value));
        if ($iban === '') {
            return;
        }

        $rest = 0;
        if ($valid = preg_match('/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/', $iban)) {
            foreach (str_split(substr($iban, 4) . substr($iban, 0, 4)) as $char) {
                $digits = ctype_digit($char) ? $char : (string) (ord($char) - 55);
                $rest = (int) ($rest . $digits) % 97;
            }
        }
        if (!$valid || $rest !== 1) {
            $fail('Die IBAN ist ungültig.');
        }
    }

    private function fail(string $message): never
    {
        throw ValidationException::withMessages(['row' => $message]);
    }
}
