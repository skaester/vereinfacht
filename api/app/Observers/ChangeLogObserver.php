<?php

namespace App\Observers;

use App\Models\ChangeLog;
use App\Models\Member;
use App\Models\Membership;
use App\Models\MembershipType;
use App\Models\PaymentPeriod;
use App\Models\WeaponLicense;
use Illuminate\Database\Eloquent\Model;

/** Notes the changes that matter for the members, their fees and accounts. */
class ChangeLogObserver
{
    private const FIELDS = [
        Member::class => [
            'first_name', 'last_name', 'gender', 'birthday', 'address', 'zip_code', 'city', 'country', 'email', 'phone_number', 'mobile_number',
            'work_phone_number', 'member_number', 'has_hunting_license', 'hunting_license_valid_until', 'is_range_supervisor', 'supervisor_issued_at', 'supervisor_valid_until',
            'association_number', 'chosen_age_class', 'keep_data',
        ],
        Membership::class => [
            'membership_type_id', 'status', 'started_at', 'ended_at', 'payment_period_id', 'bank_iban', 'bank_account_holder',
            'voluntary_contribution', 'admission_fee_state', 'fee_waived_year', 'notes',
        ],
        MembershipType::class => ['monthly_fee', 'fee_months', 'admission_fee', 'age_limit', 'next_type_id'],
    ];

    public function created(Model $model): void
    {
        if ($model instanceof Member) {
            ChangeLog::add($model->club_id, $model, 'created', null, null);
        }
    }

    public function updated(Model $model): void
    {
        if (!$model->club_id) {
            return;
        }
        $member = match (true) {
            $model instanceof Member => $model,
            $model instanceof Membership => Member::withoutGlobalScopes()->find($model->owner_member_id),
            default => null,
        };
        $subject = $model instanceof MembershipType ? 'Mitgliedschaftsart „' . $model->title . '“' : null;

        foreach (self::FIELDS[$model::class] as $field) {
            if ($model->wasChanged($field)) {
                [$old, $new] = [$this->show($field, $model->getOriginal($field)), $this->show($field, $model->{$field})];
                if ($old !== $new || $field === 'bank_iban') {
                    ChangeLog::add($model->club_id, $member, $field, $old, $new, $subject);
                }
            }
        }

        // Whoever is back in the club can leave it again
        if ($model instanceof Membership && $model->wasChanged('status') && !in_array($model->status, ['cancelled', 'deceased'], true)) {
            WeaponLicense::whereIn('member_id', $model->members()->withoutGlobalScopes()->select('id'))->update(['informed_on' => null, 'is_dismissed' => false, 'is_hidden' => false]);
        }
    }

    public function deleting(Model $model): void
    {
        if (!$model instanceof Member) {
            return;
        }
        $license = WeaponLicense::firstOrNew(['member_id' => $model->id], ['club_id' => $model->club_id, 'has_card' => false]);
        $membership = Membership::withoutGlobalScopes()->find($model->membership_id);
        // Whoever only applied never was a member, nobody has to be told
        // A report that was cleared from the list is not kept any longer than the member
        if ($membership?->status === 'applied' || $license->is_hidden || !($license->has_card || $model->has_hunting_license)) {
            $license->exists && $license->delete();

            return;
        }
        $license->fill([
            'former' => WeaponLicense::person($model) + ['hunter' => (bool) $model->has_hunting_license],
            'left_on' => WeaponLicense::endOf($membership) ?? today()->toDateString(),
        ])->save();
    }

    public function deleted(Model $model): void
    {
        if ($model instanceof Member) {
            ChangeLog::forget($model);
            ChangeLog::add($model->club_id, null, 'deleted', null, null, 'Gelöschtes Mitglied' . ($model->member_number ? " (Nr. {$model->member_number})" : ''));
        }
    }

    private function show(string $field, mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return ChangeLog::text(match ($field) {
            'bank_iban' => ChangeLog::maskIban($value),
            'membership_type_id', 'next_type_id' => MembershipType::withoutGlobalScopes()->find($value)?->title,
            'payment_period_id' => PaymentPeriod::withoutGlobalScopes()->find($value)?->title,
            'status' => __('membership.status.' . ($value->value ?? $value)),
            'admission_fee_state' => __("membership.admission_fee_state.$value"),
            'gender' => __("member.gender_options.$value"),
            'fee_months' => __("membership-type.per.$value"),
            'monthly_fee', 'admission_fee', 'voluntary_contribution' => number_format((float) $value, 2, ',', '.') . ' €',
            default => $value,
        });
    }
}
