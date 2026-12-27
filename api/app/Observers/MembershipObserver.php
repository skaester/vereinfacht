<?php

namespace App\Observers;

use App\Models\Member;
use App\Models\Membership;

class MembershipObserver
{
    public function saving(Membership $membership): void
    {
        if ($membership->status !== 'applied') {
            $membership->activate_on = null;
        }
    }

    /** The status of the members follows the one of their membership. */
    public function saved(Membership $membership): void
    {
        if ($status = $membership->memberStatus()) {
            Member::withoutGlobalScopes()->where('membership_id', $membership->id)->where('status', '!=', $status)
                ->update(['status' => $status]);
        }
    }
}
