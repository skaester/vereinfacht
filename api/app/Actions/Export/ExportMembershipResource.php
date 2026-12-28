<?php

namespace App\Actions\Export;

use App\Models\Membership;
use Illuminate\Database\Eloquent\Builder;

class ExportMembershipResource extends ExportResourceCsv
{
    public function getQuery(array $ids, int $clubId): Builder
    {
        $query = Membership::query()
            ->whereIn('id', $ids)
            ->where('club_id', $clubId)
            ->with(['owner', 'membershipType', 'paymentPeriod', 'members']);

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
            'owner_member_id' => [
                'header' => 'Owner Member ID',
                'attribute' => 'owner_member_id',
            ],
            'owner_name' => [
                'header' => 'Owner Name',
                'callback' => function ($membership) {
                    return $membership->owner?->full_name ?? '';
                },
            ],
            'membership_type_id' => [
                'header' => 'Membership Type ID',
                'attribute' => 'membership_type_id',
            ],
            'membership_type' => [
                'header' => 'Membership Type',
                'callback' => function ($membership) {
                    return $membership->membershipType?->title ?? '';
                },
            ],
            'payment_period_id' => [
                'header' => 'Payment Period ID',
                'attribute' => 'payment_period_id',
            ],
            'payment_period' => [
                'header' => 'Payment Period',
                'callback' => function ($membership) {
                    return $membership->paymentPeriod?->title ?? '';
                },
            ],
            'payment_period_first_date' => [
                'header' => 'Payment Period First Date',
                'callback' => function ($membership) {
                    return $membership->paymentPeriod?->first_date?->format('Y-m-d') ?? '';
                },
            ],
            'status' => [
                'header' => 'Status',
                'attribute' => 'status',
            ],
            'started_at' => [
                'header' => 'Started At',
                'attribute' => 'started_at',
            ],
            'ended_at' => [
                'header' => 'Ended At',
                'attribute' => 'ended_at',
            ],
            'bank_account_holder' => [
                'header' => 'Bank Account Holder',
                'attribute' => 'bank_account_holder',
            ],
            'bank_iban' => [
                'header' => 'Bank IBAN',
                'attribute' => 'bank_iban',
            ],
            'voluntary_contribution' => [
                'header' => 'Voluntary Contribution',
                'attribute' => 'voluntary_contribution',
            ],
            'monthly_fee' => [
                'header' => 'Monthly Fee',
                'callback' => function ($membership) {
                    return $membership->getMonthlyFee();
                },
            ],
            'fee' => [
                'header' => 'Fee',
                'callback' => function ($membership) {
                    return $membership->getFee();
                },
            ],
            'fee_months' => [
                'header' => 'Fee Months',
                'callback' => function ($membership) {
                    return $membership->getFeeMonths();
                },
            ],
            'admission_fee' => [
                'header' => 'Admission Fee',
                'callback' => fn ($membership) => $membership->membershipType?->admission_fee ?? 0,
            ],
            'admission_fee_state' => [
                'header' => 'Admission Fee State',
                'attribute' => 'admission_fee_status',
            ],
            'admission_fee_note' => [
                'header' => 'Admission Fee Note',
                'attribute' => 'admission_fee_note',
            ],
            'fee_waived_year' => [
                'header' => 'Fee Waived Year',
                'attribute' => 'fee_waived_year',
            ],
            'activate_on' => [
                'header' => 'Activate On',
                'callback' => fn ($membership) => $membership->activate_on?->format('Y-m-d') ?? '',
            ],
            'mandate_reference' => [
                'header' => 'Mandate Reference',
                'attribute' => 'mandate_reference',
            ],
            'mandate_accepted_at' => [
                'header' => 'Mandate Accepted At',
                'callback' => fn ($membership) => $membership->mandate_accepted_at?->timezone('Europe/Berlin')->format('Y-m-d') ?? '',
            ],
            'members_count' => [
                'header' => 'Members Count',
                'callback' => function ($membership) {
                    return $membership->members?->count() ?? 0;
                },
            ],
            'notes' => [
                'header' => 'Notes',
                'attribute' => 'notes',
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
