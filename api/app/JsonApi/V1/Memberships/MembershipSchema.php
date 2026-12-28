<?php

namespace App\JsonApi\V1\Memberships;

use App\JsonApi\Filters\MembershipQueryFilter;
use App\JsonApi\Filters\PaymentPeriodFilter;
use App\JsonApi\Sorting\MembershipOwnerSort;
use App\Models\User;
use App\Models\Membership;
use LaravelJsonApi\Eloquent\Contracts\Paginator;
use LaravelJsonApi\Eloquent\Fields\DateTime;
use LaravelJsonApi\Eloquent\Fields\ID;
use LaravelJsonApi\Eloquent\Fields\Number;
use LaravelJsonApi\Eloquent\Fields\Relations\BelongsTo;
use LaravelJsonApi\Eloquent\Fields\Relations\HasMany;
use LaravelJsonApi\Eloquent\Fields\Str;
use LaravelJsonApi\Eloquent\Filters\WhereIdIn;
use LaravelJsonApi\Eloquent\Filters\WhereIn;
use App\JsonApi\V1\PagePagination;
use LaravelJsonApi\Eloquent\Schema;

class MembershipSchema extends Schema
{
    /**
     * The model the schema corresponds to.
     */
    public static string $model = Membership::class;

    protected $defaultSort = '-startedAt';

    /** Needed to tell whether an admission fee is due. */
    protected array $with = ['owner', 'membershipType'];

    /**
     * Get the resource fields.
     */
    public function fields(): array
    {
        // Memberships are also included with members, which more users may see
        $restricted = static fn($request) => $request?->user() instanceof User
            && !$request->user()->can('view memberships');

        return [
            ID::make(),
            Str::make('bankIban')->hidden($restricted),
            Str::make('bankAccountHolder')->hidden($restricted),
            Str::make('notes')->hidden($restricted),
            Str::make('status'),
            Str::make('monthlyFee')->extractUsing(
                static fn($model) => $model->getMonthlyFee()
            )->readOnly()->hidden($restricted),
            Number::make('fee')->extractUsing(
                static fn($model) => $model->getFee()
            )->readOnly()->hidden($restricted),
            Number::make('feeMonths')->extractUsing(
                static fn($model) => $model->getFeeMonths()
            )->readOnly()->hidden($restricted),
            Number::make('voluntaryContribution'),
            Str::make('admissionFeeState', 'admission_fee_status')->readOnly()->hidden($restricted),
            Str::make('admissionFeeNote')->readOnly()->hidden($restricted),
            Str::make('mandateReference')->readOnly()->hidden($restricted),
            DateTime::make('mandateAcceptedAt')->readOnly()->hidden($restricted),
            Str::make('mandateText')->readOnly()->hidden($restricted),
            Number::make('feeWaivedYear')->readOnly()->hidden($restricted),
            DateTime::make('startedAt')->sortable(),
            DateTime::make('endedAt')->sortable(),
            DateTime::make('createdAt')->sortable()->readOnly(),
            DateTime::make('updatedAt')->sortable()->readOnly(),
            BelongsTo::make('club')->type('clubs'),
            BelongsTo::make('membershipType')->type('membership-types'),
            BelongsTo::make('owner')->type('members'),
            BelongsTo::make('paymentPeriod')->type('payment-periods'),
            Number::make('membersCount')->extractUsing(
                static fn($model) => $model->members()->count()
            )->readOnly(),
            HasMany::make('members')->type('members'),
        ];
    }

    /**
     * Get the resource filters.
     */
    public function filters(): array
    {
        return [
            WhereIdIn::make($this),
            WhereIn::make('status')->delimiter(','),
            MembershipQueryFilter::make('query'),
            PaymentPeriodFilter::make('paymentPeriod'),
        ];
    }

    public function sortables(): iterable
    {
        return [
            MembershipOwnerSort::make('fullName'),
            MembershipOwnerSort::make('memberNumber'),
        ];
    }

    /**
     * Get the resource paginator.
     */
    public function pagination(): ?Paginator
    {
        return PagePagination::make();
    }

    public function includePaths(): array
    {
        return [
            'owner',
            'membershipType',
            'paymentPeriod',
            'members',
            'members.divisions',
            'club',
            'membershipType.divisionMembershipTypes',
            'membershipType.divisionMembershipTypes.division',
        ];
    }
}
