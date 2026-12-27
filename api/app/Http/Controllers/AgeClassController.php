<?php

namespace App\Http\Controllers;

use App\Models\Club;
use App\Models\Member;
use App\Models\User;
use App\Support\AgeClass;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Which age classes the club uses. */
class AgeClassController extends Controller
{
    public function show(Request $request)
    {
        $clubId = $this->authorizeFor($request, 'view members');
        $disabled = Club::disabledAgeClasses($clubId);
        $members = Member::withoutGlobalScopes()->where('club_id', $clubId)->with('membership')->get()
            ->filter(fn (Member $member) => $member->natural_age_class !== null);

        return response()->json([
            'year' => AgeClass::today()->year,
            'classes' => collect(AgeClass::keys())->map(function (string $key) use ($disabled, $members) {
                $own = $members->where('natural_age_class', $key);
                [$from, $to] = AgeClass::ages($key);

                return [
                    'key' => $key,
                    'men' => AgeClass::name($key, 'male'),
                    'women' => AgeClass::name($key, 'female'),
                    'from' => $from,
                    'to' => $to,
                    'isOn' => !in_array($key, $disabled, true),
                    'members' => $own->count(),
                    'starters' => $members->where('start_age_class', $key)->count(),
                ];
            }),
        ]);
    }

    public function update(Request $request)
    {
        $clubId = $this->authorizeFor($request, 'update members');
        $input = $request->validate([
            'disabled' => ['present', 'array', 'max:' . (count(AgeClass::keys()) - 1)],
            'disabled.*' => ['distinct', Rule::in(AgeClass::keys())],
        ], ['disabled.max' => 'Mindestens eine Altersklasse muss aktiv bleiben.']);
        DB::table('clubs')->where('id', $clubId)->update(['disabled_age_classes' => json_encode(array_values($input['disabled']))]);
        Club::forgetAgeClasses($clubId);

        return $this->show($request);
    }

    private function authorizeFor(Request $request, string $permission): int
    {
        abort_unless($request->user() instanceof User && $request->user()->can('view tools') && $request->user()->can($permission), 403);

        return (int) getPermissionsTeamId() ?: abort(403);
    }
}
