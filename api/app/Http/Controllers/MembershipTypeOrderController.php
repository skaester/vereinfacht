<?php

namespace App\Http\Controllers;

use App\Models\MembershipType;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Saves the order in which membership types are listed, also in the application form. */
class MembershipTypeOrderController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('update membershipTypes'), 403);
        $ids = array_map('intval', $request->validate([
            'ids' => ['required', 'array', 'max:1000'],
            'ids.*' => ['required', 'integer', 'distinct'],
        ])['ids']);

        DB::transaction(function () use ($ids) {
            $all = MembershipType::withoutGlobalScopes()->where('club_id', getPermissionsTeamId())
                ->orderBy('sort_order')->orderBy('id')->lockForUpdate()->pluck('id')->all();
            abort_if(array_diff($ids, $all), 422);

            // The list may show one page only: the others keep their places
            $moved = $ids;
            foreach ($all as $place => $id) {
                $next = in_array($id, $moved, true) ? array_shift($ids) : $id;
                MembershipType::withoutGlobalScopes()->whereKey($next)->update(['sort_order' => $place + 1]);
            }
        });

        return response()->json(['ok' => true]);
    }
}
