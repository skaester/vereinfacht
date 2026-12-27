<?php

namespace App\JsonApi\V1\MembershipTypes;

use App\Models\MembershipType;
use Illuminate\Validation\Rule;
use LaravelJsonApi\Laravel\Http\Requests\ResourceRequest;
use LaravelJsonApi\Validation\Rule as JsonApiRule;

class MembershipTypeRequest extends ResourceRequest
{
    /**
     * Get the validation rules for the resource.
     */
    public function rules(): array
    {
        $validationData = $this->validationData();
        $hasMinimumNumberOfDivisions = array_key_exists('minimumNumberOfDivisions', $validationData)
            && $validationData['minimumNumberOfDivisions'] !== null
            && $validationData['minimumNumberOfDivisions'] !== '';
        $hasMaximumNumberOfDivisions = array_key_exists('maximumNumberOfDivisions', $validationData)
            && $validationData['maximumNumberOfDivisions'] !== null
            && $validationData['maximumNumberOfDivisions'] !== '';

        return [
            'titleTranslations' => ['required', 'array'],
            'descriptionTranslations' => ['required', 'array'],
            'monthlyFee' => ['required', 'numeric', 'min:0'],
            'feeMonths' => ['sometimes', 'required', 'integer', Rule::in(MembershipType::FEE_MONTHS)],
            'admissionFee' => ['nullable', 'numeric', 'min:0'],
            'minimumNumberOfMonths' => ['required', 'integer', 'min:0', 'max:24'],
            'minimumNumberOfMembers' => ['required', 'integer', 'min:1', 'lte:maximumNumberOfMembers'],
            'maximumNumberOfMembers' => ['required', 'integer', 'gte:minimumNumberOfMembers'],
            'minimumNumberOfDivisions' => [
                'nullable',
                'integer',
                'min:0',
                Rule::when($hasMaximumNumberOfDivisions, ['lte:maximumNumberOfDivisions']),
            ],
            'maximumNumberOfDivisions' => [
                'nullable',
                'integer',
                'min:0',
                Rule::when($hasMinimumNumberOfDivisions, ['gte:minimumNumberOfDivisions']),
            ],
            'ageLimit' => ['nullable', 'integer', 'min:1', 'max:120', 'required_with:nextTypeId'],
            'nextTypeId' => [
                'nullable',
                'required_with:ageLimit',
                Rule::exists('membership_types', 'id')->where('club_id', $this->model()?->club_id ?? getPermissionsTeamId()),
                Rule::notIn([$this->model()?->id ?? 0]),
            ],
            'club' => ['required', JsonApiRule::toOne()],
        ];
    }
}
