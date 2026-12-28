<?php

namespace App\Http\Controllers;

use App\Models\ChangeLog;
use App\Models\Member;
use App\Models\Membership;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ChangeLogController extends ClubAreaController
{
    public function index(Request $request)
    {
        $clubId = $this->clubFor($request, 'view changeLog');
        $input = $request->validate(['search' => ['nullable', 'string', 'max:100'], 'member' => ['nullable', 'integer'], 'page' => ['nullable', 'integer', 'min:1']]);
        ChangeLog::prune();
        $like = '%' . addcslashes($input['search'] ?? '', '%_\\') . '%';
        $page = ChangeLog::where('club_id', $clubId)
            ->when($input['member'] ?? null, fn ($query, $id) => $query->where('member_id', $id))
            ->when($input['search'] ?? null, fn ($query) => $query->where(fn ($either) => $either->where('subject', 'like', $like)->orWhere('changed_by', 'like', $like)))
            ->orderByDesc('id')->paginate(50);

        return response()->json([
            'entries' => collect($page->items())->map(fn (ChangeLog $item) => [
                'id' => (string) $item->id, 'memberId' => $item->member_id ? (string) $item->member_id : null, 'subject' => $item->subject, 'field' => $item->field,
                'old' => $item->old, 'new' => $item->new, 'by' => $item->changed_by, 'at' => $item->created_at->toIso8601String(),
            ]),
            'mayClear' => $request->user()->isSuperAdmin(),
            'page' => $page->currentPage(), 'pages' => $page->lastPage(), 'total' => $page->total(),
        ]);
    }

    /** Only for super admins. One entry stays, so nobody can empty it unnoticed. */
    public function clear(Request $request)
    {
        $clubId = $this->clubFor($request, 'view changeLog');
        abort_unless($request->user()->isSuperAdmin(), 403);
        DB::transaction(function () use ($clubId) {
            $count = ChangeLog::where('club_id', $clubId)->delete();
            ChangeLog::add($clubId, null, 'log_cleared', null, "$count Einträge gelöscht");
        });

        return response()->json(['ok' => true]);
    }

    /** The mandates are kept by the web application, so it reports their changes. */
    public function mandates(Request $request)
    {
        // Either from the direct debit or from the administration of the members
        $clubId = $this->clubFor($request, $request->user()?->can('update memberships') ? 'update memberships' : 'view tools');
        $data = $request->validate([
            'changes' => ['required', 'array', 'max:5000'],
            'changes.*.membership' => ['required', 'integer'],
            'changes.*.field' => ['required', 'in:mandate_reference,mandate_signed_at'],
            'changes.*.old' => ['nullable', 'string', 'max:100'],
            'changes.*.new' => ['nullable', 'string', 'max:100'],
        ]);
        $owners = Membership::withoutGlobalScopes()->where('club_id', $clubId)->whereIn('id', array_column($data['changes'], 'membership'))->pluck('owner_member_id', 'id');
        $members = Member::withoutGlobalScopes()->where('club_id', $clubId)->whereIn('id', $owners)->get()->keyBy('id');
        $day = fn (?string $value) => $value && preg_match('/^(\d{4})-(\d\d)-(\d\d)$/', $value, $m) ? "$m[3].$m[2].$m[1]" : $value;

        foreach ($data['changes'] as $change) {
            if ($member = $members->get($owners[$change['membership']] ?? 0)) {
                ChangeLog::add($clubId, $member, $change['field'], $day($change['old'] ?? null), $day($change['new'] ?? null));
            }
        }

        return response()->json(['ok' => true]);
    }
}
