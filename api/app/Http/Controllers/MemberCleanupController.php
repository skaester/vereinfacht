<?php

namespace App\Http\Controllers;

use App\Models\ChangeLog;
use App\Models\Member;
use App\Models\Membership;
use App\Models\WeaponLicense;
use App\Support\AgeClass;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Former members whose data the club no longer needs. They are only suggested,
 * somebody has to choose and delete them. Unpaid fees and recent debits are
 * known to the web application alone, which checks them before it gets here.
 */
class MemberCleanupController extends ClubAreaController
{
    private const PERMISSION = 'delete members';

    public function index(Request $request)
    {
        return response()->json($this->overview($request, $this->clubFor($request, self::PERMISSION)));
    }

    public function years(Request $request)
    {
        $clubId = $this->clubFor($request, self::PERMISSION);
        $years = (int) $request->validate(
            ['years' => ['required', 'integer', 'min:1', 'max:99']],
            ['years.*' => 'Bitte eine ganze Zahl von 1 bis 99 eintragen.'],
        )['years'];
        $old = $this->yearsOf($clubId);
        if ($old !== $years) {
            DB::table('clubs')->where('id', $clubId)->update(['cleanup_years' => $years]);
            ChangeLog::add($clubId, null, 'cleanup_years', $old, $years, 'Mitglieder aufräumen');
        }

        return response()->json($this->overview($request, $clubId));
    }

    public function keep(Request $request, int $id)
    {
        $clubId = $this->clubFor($request, self::PERMISSION);
        $keep = $request->validate(['keep' => ['required', 'boolean']])['keep'];
        Member::withoutGlobalScopes()->where('club_id', $clubId)->findOrFail($id)->forceFill(['keep_data' => $keep])->save();

        return response()->json($this->overview($request, $clubId));
    }

    /** Checks everybody again, the list may have been open for a while. */
    public function destroy(Request $request)
    {
        $clubId = $this->clubFor($request, self::PERMISSION);
        $ids = $request->validate(['ids' => ['required', 'array', 'max:500'], 'ids.*' => ['integer']])['ids'];
        $chosen = $this->former($request, $clubId)
            ->filter(fn ($item) => in_array((int) $item['id'], $ids, true) && $item['isDue'] && !$item['isKept'] && !$item['blocks']);

        foreach ($chosen as $item) {
            DB::transaction(function () use ($item) {
                // Nobody had to be told, so there is no proof to keep either
                WeaponLicense::where('member_id', $item['id'])->where('is_dismissed', true)->update(['is_hidden' => true]);
                Member::withoutGlobalScopes()->findOrFail($item['id'])->delete();
            });
        }

        return response()->json([
            'deleted' => $chosen->map(fn ($item) => ['id' => $item['id'], 'membershipId' => $item['membershipId']])->values(),
        ]);
    }

    private function yearsOf(int $clubId): int
    {
        return (int) DB::table('clubs')->where('id', $clubId)->value('cleanup_years');
    }

    private function overview(Request $request, int $clubId): array
    {
        Membership::followDates($clubId);
        $list = $this->former($request, $clubId);
        $later = $list->filter(fn ($item) => $item['dueFrom'] && !$item['isDue'] && !$item['isKept']);

        return [
            'years' => $this->yearsOf($clubId),
            'due' => $list->filter(fn ($item) => $item['isDue'] && !$item['isKept'])->values(),
            'kept' => $list->filter(fn ($item) => $item['isKept'])->values(),
            'undated' => $list->filter(fn ($item) => !$item['dueFrom'] && !$item['isKept'])->values(),
            'later' => ['count' => $later->count(), 'from' => $later->min('dueFrom')],
        ];
    }

    /** Everybody who has left or died, those without a date as well. */
    private function former(Request $request, int $clubId): Collection
    {
        $today = AgeClass::today()->toDateString();
        $years = $this->yearsOf($clubId);
        $licenses = WeaponLicense::where('club_id', $clubId)->whereNotNull('member_id')->get()->keyBy('member_id');
        $shared = Member::withoutGlobalScopes()->where('club_id', $clubId)->whereNotNull('membership_id')
            ->groupBy('membership_id')->havingRaw('count(*) > 1')->pluck('membership_id')->flip();

        return Member::withoutGlobalScopes()->where('club_id', $clubId)
            ->with(['membership' => fn ($query) => $query->withoutGlobalScopes()])->get()
            ->filter(fn (Member $member) => $member->membership
                ? in_array($member->membership->status, ['cancelled', 'deceased'], true)
                : $member->status === 'inactive')
            ->map(function (Member $member) use ($today, $years, $licenses, $shared) {
                $left = $member->membership?->ended_at;
                // The period starts at the end of the year
                $dueFrom = $left ? ($left->year + $years + 1) . '-01-01' : null;
                $license = $licenses->get($member->id);
                $isReported = $license && ($license->informed_on || $license->is_dismissed);

                return [
                    'id' => (string) $member->id,
                    'membershipId' => $member->membership ? (string) $member->membership_id : null,
                    'name' => $member->full_name,
                    'number' => $member->member_number,
                    'leftOn' => $left?->format('Y-m-d'),
                    'isDeceased' => $member->membership?->status === 'deceased',
                    'dueFrom' => $dueFrom,
                    'isDue' => $dueFrom && $dueFrom <= $today,
                    'isKept' => (bool) $member->keep_data,
                    'blocks' => array_values(array_filter([
                        ($license?->has_card || $member->has_hunting_license) && !$isReported ? 'weapon' : null,
                        // Somebody else would lose the membership
                        $member->membership_id && $shared->has($member->membership_id) ? 'shared' : null,
                    ])),
                ];
            })
            ->sortBy(fn ($item) => mb_strtolower($item['name']))->values();
    }
}
