<?php

namespace App\Observers;

use App\Models\Member;
use App\Models\Membership;
use Illuminate\Support\Facades\DB;

class MemberObserver
{
    public function creating(Member $member): void
    {
        $member->preferred_locale = app()->getLocale();
    }

    public function saving(Member $member): void
    {
        // Every member has a number that is unique within the club
        if ($member->club_id && !$member->member_number) {
            $member->member_number = Member::takeNumber($member->club_id);
        }

        if ($member->membership_id && $member->isDirty(['membership_id', 'status'])) {
            $member->status = Membership::withoutGlobalScopes()->find($member->membership_id)?->memberStatus() ?? $member->status;
        }
    }

    public function saved(Member $member): void
    {
        if ($member->wasRecentlyCreated || $member->wasChanged('member_number')) {
            DB::table('clubs')->where('id', $member->club_id)->where('last_member_number', '<', $member->member_number)
                ->update(['last_member_number' => $member->member_number]);
            DB::table('former_member_numbers')->where(['club_id' => $member->club_id, 'number' => $member->member_number])->delete();
        }
    }

    /** A number that is given up stays known, so nobody gets it by accident. */
    public function updating(Member $member): void
    {
        if ($member->isDirty('member_number')) {
            $this->remember($member->club_id, $member->getOriginal('member_number'));
        }
    }

    /** With its only member the membership ends as well. */
    public function deleted(Member $member): void
    {
        $this->remember($member->club_id, $member->member_number);
        Membership::withoutGlobalScopes()->where('owner_member_id', $member->id)
            ->whereDoesntHave('members', fn ($query) => $query->withoutGlobalScopes())->get()->each->delete();
    }

    private function remember(?int $clubId, ?int $number): void
    {
        if ($clubId && $number) {
            DB::table('former_member_numbers')->insertOrIgnore(['club_id' => $clubId, 'number' => $number]);
        }
    }
}
