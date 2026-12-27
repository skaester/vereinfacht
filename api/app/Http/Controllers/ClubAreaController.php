<?php

namespace App\Http\Controllers;

use App\Models\Member;
use App\Models\User;
use App\Support\AgeClass;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

/** Shared by the areas with a permission of their own. */
abstract class ClubAreaController extends Controller
{
    protected function clubFor(Request $request, string $permission): int
    {
        abort_unless($request->user() instanceof User && $request->user()->can($permission), 403);

        return (int) getPermissionsTeamId() ?: abort(403);
    }

    /** Only name, number and hunting licence, because the user may be allowed to see nothing else. */
    protected function names(int $clubId): Collection
    {
        return Member::withoutGlobalScopes()->where('club_id', $clubId)
            ->with(['membership' => fn ($query) => $query->withoutGlobalScopes()])
            ->orderBy('last_name')->orderBy('first_name')->get()
            ->reject(fn (Member $member) => $member->membership?->status === 'deceased'
                || ($member->membership?->status === 'cancelled' && $member->membership->ended_at?->toDateString() < AgeClass::today()->toDateString()))
            ->map(fn (Member $member) => ['id' => (string) $member->id, 'name' => $member->full_name, 'number' => $member->member_number, 'hunter' => (bool) $member->has_hunting_license])->values();
    }
}
