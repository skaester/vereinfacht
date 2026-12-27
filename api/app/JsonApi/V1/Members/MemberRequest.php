<?php

namespace App\JsonApi\V1\Members;

use App\Enums\GenderOptionEnum;
use App\Enums\MemberStatusEnum;
use App\Models\Club;
use App\Models\Member;
use App\Models\Membership;
use App\Rules\ClaimableMedia;
use App\Rules\MembershipHasCapacityRule;
use Illuminate\Validation\Rule;
use LaravelJsonApi\Laravel\Http\Requests\ResourceRequest;
use LaravelJsonApi\Validation\Rule as JsonApiRule;

class MemberRequest extends ResourceRequest
{
    /**
     * Get the validation rules for the resource.
     */
    public function rules(): array
    {
        $clubId = $this->input('data.relationships.club.data.id')
            ?? $this->model()?->club?->id;
        $club = $clubId ? Club::find($clubId) : null;

        $membershipId = $this->input('data.relationships.membership.data.id')
            ?? $this->model()?->membership?->id;
        $membership = $membershipId ? Membership::find($membershipId) : null;
        $possibleDivisions = $membership
            ?->membershipType
            ?->divisions()
            ?->pluck('divisions.id')
            ->toArray() ?? [];

        // Only applicants have to decide; the club must be able to leave it open
        $consentRule = $this->user() instanceof Club && $club?->has_consented_media_publication_is_required
            ? 'required'
            : 'nullable';

        // The public application needs everything, the club may know less about its members
        $detail = $this->user() instanceof Club ? 'required' : 'nullable';
        $text = [$this->user() instanceof Club ? 'prohibited' : 'nullable', 'string', 'max:255'];

        return [
            'id' => ['nullable'],
            'firstName' => ['required'],
            'lastName' => ['required'],
            'gender' => ['nullable', Rule::in(GenderOptionEnum::getAllValues())],
            'address' => [$detail],
            'zipCode' => [$detail],
            'city' => [$detail],
            'country' => [$detail],
            'birthday' => [$detail, 'date'],
            'phoneNumber' => [],
            'email' => [$detail],
            ...$this->clubFields($clubId, $text),
            'status' => ['nullable', Rule::in(MemberStatusEnum::getAllValues())],
            'club' => ['required', JsonApiRule::toOne()],
            'membership' => ['nullable', JsonApiRule::toOne()],
            'membership.id' => ['sometimes', new MembershipHasCapacityRule($this->model()?->getKey())],
            'hasConsentedMediaPublication' => [$consentRule, JsonApiRule::boolean()],
            'divisions' => [
                'nullable',
                JsonApiRule::toMany(),
            ],
            'divisions.*.id' => [
                Rule::in($possibleDivisions),
            ],
            'media' => [JsonApiRule::toMany(), new ClaimableMedia($this->model())],
        ];
    }

    /** What only the club itself fills in. */
    private function clubFields(int|string|null $clubId, array $text): array
    {
        // Changing a number needs a confirmation, see MemberRecordController
        $number = function (string $attribute, mixed $value, \Closure $fail) use ($clubId) {
            $member = $this->model();
            if ((int) $value === $member?->member_number) {
                return;
            }
            if ($member || Member::isFormerNumber((int) $clubId, (int) $value)
                || Member::withoutGlobalScopes()->where('club_id', $clubId)->where('member_number', $value)->exists()) {
                $fail(__('member.number_taken'));
            }
        };

        return [
            'memberNumber' => [$text[0], 'integer', 'min:1', 'max:999999999999', $number],
            ...array_fill_keys([
                'title', 'company', 'mobileNumber', 'workPhoneNumber', 'faxNumber', 'nationality',
                'associationNumber', 'associationCardNumber',
            ], $text),
            'hasHuntingLicense' => [$text[0], JsonApiRule::boolean()],
            'isRangeSupervisor' => [$text[0], JsonApiRule::boolean()],
            'functions' => [$text[0], 'string', 'max:2000'],
            'huntingLicenseValidUntil' => [$text[0], 'date'],
            'associationJoinedAt' => [$text[0], 'date'],
            'stateAssociationJoinedAt' => [$text[0], 'date'],
        ];
    }
}
