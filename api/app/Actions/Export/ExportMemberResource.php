<?php

namespace App\Actions\Export;

use App\Models\Member;
use Illuminate\Database\Eloquent\Builder;

class ExportMemberResource extends ExportResourceCsv
{
    public function getQuery(array $ids, int $clubId): Builder
    {
        $query = Member::query()
            ->whereIn('id', $ids)
            ->where('club_id', $clubId)
            ->with(['membership.membershipType']);

        if (!empty($ids)) {
            $idsString = implode(',', array_map('intval', $ids));
            $query->orderByRaw("FIELD(id, $idsString)");
        }

        return $query;
    }

    protected function getColumns(): array
    {
        return [
            'id' => [
                'header' => 'ID',
                'attribute' => 'id',
            ],
            'first_name' => [
                'header' => 'First Name',
                'attribute' => 'first_name',
            ],
            'last_name' => [
                'header' => 'Last Name',
                'attribute' => 'last_name',
            ],
            'membership_id' => [
                'header' => 'Membership ID',
                'attribute' => 'membership_id',
            ],
            'membership_type' => [
                'header' => 'Membership Type',
                'callback' => function ($member) {
                    return $member->membership?->membershipType?->title ?? '';
                },
            ],
            'status' => [
                'header' => 'Status',
                'attribute' => 'status',
            ],
            'membership_status' => [
                'header' => 'Membership Status',
                'callback' => fn ($member) => $member->membership?->status ?? $member->status,
            ],
            'gender' => [
                'header' => 'Gender',
                'attribute' => 'gender',
            ],
            'birthday' => [
                'header' => 'Birthday',
                'attribute' => 'birthday',
            ],
            'address' => [
                'header' => 'Address',
                'attribute' => 'address',
            ],
            'zip_code' => [
                'header' => 'Zip Code',
                'attribute' => 'zip_code',
            ],
            'city' => [
                'header' => 'City',
                'attribute' => 'city',
            ],
            'country' => [
                'header' => 'Country',
                'attribute' => 'country',
            ],
            'email' => [
                'header' => 'Email',
                'attribute' => 'email',
            ],
            'phone_number' => [
                'header' => 'Phone Number',
                'attribute' => 'phone_number',
            ],
            'member_number' => [
                'header' => 'Member Number',
                'attribute' => 'member_number',
            ],
            'title' => [
                'header' => 'Title',
                'attribute' => 'title',
            ],
            'company' => [
                'header' => 'Company',
                'attribute' => 'company',
            ],
            'mobile_number' => [
                'header' => 'Mobile Number',
                'attribute' => 'mobile_number',
            ],
            'work_phone_number' => [
                'header' => 'Work Phone Number',
                'attribute' => 'work_phone_number',
            ],
            'fax_number' => [
                'header' => 'Fax Number',
                'attribute' => 'fax_number',
            ],
            'nationality' => [
                'header' => 'Nationality',
                'attribute' => 'nationality',
            ],
            'functions' => [
                'header' => 'Functions',
                'attribute' => 'functions',
            ],
            'hunting_license' => [
                'header' => 'Hunting License',
                'callback' => fn ($member) => $member->has_hunting_license ? 'ja' : 'nein',
            ],
            'hunting_license_valid_until' => [
                'header' => 'Hunting License Valid Until',
                'callback' => fn ($member) => $member->hunting_license_valid_until?->format('Y-m-d'),
            ],
            'weapon_authority_email' => [
                'header' => 'Weapon Authority Email',
                'callback' => fn ($member) => \App\Models\WeaponLicense::where('member_id', $member->id)->value('authority_email'),
            ],
            'range_supervisor' => [
                'header' => 'Range Supervisor',
                'callback' => fn ($member) => $member->is_range_supervisor ? 'ja' : 'nein',
            ],
            'supervisor_issued_at' => [
                'header' => 'Supervisor Issued At',
                'callback' => fn ($member) => $member->supervisor_issued_at?->format('Y-m-d'),
            ],
            'supervisor_valid_until' => [
                'header' => 'Supervisor Valid Until',
                'callback' => fn ($member) => $member->supervisor_valid_until?->format('Y-m-d'),
            ],
            'association_number' => [
                'header' => 'Association Number',
                'attribute' => 'association_number',
            ],
            'association_card_number' => [
                'header' => 'Association Card Number',
                'attribute' => 'association_card_number',
            ],
            'association_joined_at' => [
                'header' => 'Association Joined At',
                'attribute' => 'association_joined_at',
            ],
            'state_association_joined_at' => [
                'header' => 'State Association Joined At',
                'attribute' => 'state_association_joined_at',
            ],
            'age' => [
                'header' => 'Age',
                'attribute' => 'age',
            ],
            'age_class' => [
                'header' => 'Age Class',
                'attribute' => 'age_class',
            ],
            'age_class_by_birth' => [
                'header' => 'Age Class By Birth',
                'attribute' => 'age_class_by_birth',
            ],
            'membership_years' => [
                'header' => 'Membership Years',
                'attribute' => 'membership_years',
            ],
            'preferred_locale' => [
                'header' => 'Preferred Locale',
                'attribute' => 'preferred_locale',
            ],
            'consented_media_publication_at' => [
                'header' => 'Media Consent At',
                'attribute' => 'consented_media_publication_at',
            ],
            'created_at' => [
                'header' => 'Created At',
                'attribute' => 'created_at',
            ],
            'updated_at' => [
                'header' => 'Updated At',
                'attribute' => 'updated_at',
            ],
        ];
    }
}
