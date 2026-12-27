<?php

namespace App\Observers;

use App\Models\Member;

class MemberObserver
{
    public function creating(Member $member): void
    {
        $member->preferred_locale = app()->getLocale();
    }

    /** Every member has a number that is unique within the club. */
    public function saving(Member $member): void
    {
        if (!$member->member_number && $member->club_id) {
            $member->member_number = Member::nextNumber($member->club_id);
        }
    }

    /**
     * Handle the Member "created" event.
     */
    public function created(Member $member): void
    {
        // Two applications in the same moment may have got the same number
        $taken = $member->member_number && Member::withoutGlobalScopes()->where('club_id', $member->club_id)
            ->where('member_number', $member->member_number)->where('id', '<', $member->id)->exists();

        if ($taken) {
            $member->update(['member_number' => Member::nextNumber($member->club_id)]);
        }
    }

    /**
     * Handle the Member "updated" event.
     */
    public function updated(Member $member): void
    {
        //
    }

    /**
     * Handle the Member "deleted" event.
     */
    public function deleted(Member $member): void
    {
        //
    }

    /**
     * Handle the Member "restored" event.
     */
    public function restored(Member $member): void
    {
        //
    }

    /**
     * Handle the Member "force deleted" event.
     */
    public function forceDeleted(Member $member): void
    {
        //
    }
}
