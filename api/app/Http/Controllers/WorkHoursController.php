<?php

namespace App\Http\Controllers;

use App\Models\ChangeLog;
use App\Models\Member;
use App\Models\MembershipType;
use App\Models\WorkHours;
use App\Support\AgeClass;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Hours the members worked for the club, and what is missing at the end of the year. */
class WorkHoursController extends ClubAreaController
{
    /** Hours per year, amount per missing hour, ages in the year (both included) and types of membership. */
    private const RULES = ['required' => 0, 'fee' => 0, 'fromAge' => 18, 'toAge' => 65, 'types' => []];

    public function index(Request $request)
    {
        $clubId = $this->clubFor($request, 'view workHours');
        $today = AgeClass::today();
        $year = (int) ($request->validate(['year' => ['nullable', 'integer', 'min:2000', 'max:2100']])['year'] ?? $today->year);
        $rules = $this->rules($clubId);
        $entries = WorkHours::where('club_id', $clubId)->whereDate('worked_on', '>=', "$year-01-01")->whereDate('worked_on', '<=', "$year-12-31")
            ->orderBy('worked_on')->orderBy('id')->get()->groupBy('member_id');

        $members = Member::withoutGlobalScopes()->where('club_id', $clubId)
            ->with(['membership' => fn ($query) => $query->withoutGlobalScopes()])->orderBy('last_name')->orderBy('first_name')->get()
            ->map(function (Member $member) use ($entries, $rules, $year) {
                $own = $entries->get($member->id, collect());
                $isActive = $member->membership?->status === 'active';
                if (!$isActive && $own->isEmpty()) {
                    return null;
                }
                $age = $member->birthday ? AgeClass::ageIn($member->birthday, $year) : null;
                // Without a birthday nobody is let off by accident
                $isDue = $rules['required'] > 0 && $isActive && !$member->work_hours_exempt
                    && in_array($member->membership->membership_type_id, $rules['types'], true)
                    && ($member->membership->started_at === null || $member->membership->started_at->year <= $year)
                    && ($age === null || ($age >= $rules['fromAge'] && $age <= $rules['toAge']));
                $done = round($own->sum('hours'), 2);
                $missing = $isDue ? max(0, round($rules['required'] - $done, 2)) : 0;

                return [
                    'id' => (string) $member->id,
                    'name' => $member->full_name,
                    'number' => $member->member_number,
                    'isActive' => $isActive,
                    'isExempt' => (bool) $member->work_hours_exempt,
                    'isDue' => $isDue,
                    'done' => $done,
                    'missing' => $missing,
                    'amount' => round($missing * $rules['fee'], 2),
                    'entries' => $own->map(fn (WorkHours $item) => [
                        'id' => (string) $item->id, 'date' => $item->worked_on->format('Y-m-d'), 'task' => $item->task, 'hours' => $item->hours, 'enteredBy' => $item->entered_by,
                    ])->values(),
                ];
            })->filter()->values();

        return response()->json([
            'year' => $year,
            'years' => WorkHours::where('club_id', $clubId)->selectRaw('substr(worked_on, 1, 4) as y')->distinct()->pluck('y')
                ->push($today->year, $year)->map(fn ($item) => (int) $item)->unique()->sortDesc()->values(),
            'rules' => ['types' => array_map(strval(...), $rules['types'])] + $rules,
            'types' => MembershipType::withoutGlobalScopes()->where('club_id', $clubId)->orderBy('sort_order')->get()
                ->map(fn (MembershipType $type) => ['id' => (string) $type->id, 'title' => (string) $type->title]),
            'tasks' => WorkHours::where('club_id', $clubId)->latest('id')->limit(300)->pluck('task')->unique()->take(20)->values(),
            'members' => $members,
        ]);
    }

    public function store(Request $request)
    {
        $clubId = $this->clubFor($request, 'update workHours');
        $data = $request->validate([
            'date' => ['required', 'date_format:Y-m-d', 'after:1999-12-31', 'before_or_equal:' . AgeClass::today()->toDateString()],
            'task' => ['required', 'string', 'max:120'],
            'hours' => ['required', 'numeric', 'min:0.25', 'max:100'],
            'members' => ['required', 'array', 'max:500'],
            'members.*' => ['integer', 'distinct', Rule::exists('members', 'id')->where('club_id', $clubId)],
        ], [
            'date.*' => 'Bitte ein Datum eintragen, das nicht in der Zukunft liegt.', 'task.*' => 'Bitte eintragen, was gemacht wurde (höchstens 120 Zeichen).',
            'hours.*' => 'Bitte die Stunden eintragen, von 0,25 bis 100.', 'members.*' => 'Bitte mindestens ein Mitglied ankreuzen.', '*' => 'Bitte die Auswahl prüfen.',
        ]);
        DB::transaction(function () use ($data, $clubId, $request) {
            foreach ($data['members'] as $id) {
                WorkHours::create([
                    'club_id' => $clubId, 'member_id' => $id, 'worked_on' => $data['date'], 'task' => trim($data['task']),
                    'hours' => $data['hours'], 'entered_by' => mb_substr($request->user()->name ?: $request->user()->email, 0, 250),
                ]);
            }
        });

        return response()->json(['added' => count($data['members'])], 201);
    }

    public function destroy(Request $request, int $id)
    {
        $item = WorkHours::where('club_id', $this->clubFor($request, 'update workHours'))->with('member')->findOrFail($id);
        ChangeLog::add($item->club_id, $item->member, 'work_hours', $item->worked_on->format('d.m.Y') . ', ' . $item->task . ', ' . str_replace('.', ',', (string) $item->hours) . ' Std.', null);
        $item->delete();

        return response()->json(['ok' => true]);
    }

    public function saveRules(Request $request)
    {
        $clubId = $this->clubFor($request, 'update workHours');
        $data = $request->validate([
            'required' => ['required', 'numeric', 'min:0', 'max:1000'],
            'fee' => ['required', 'numeric', 'min:0', 'max:1000'],
            'fromAge' => ['required', 'integer', 'min:0', 'max:120'],
            'toAge' => ['required', 'integer', 'max:120', 'gte:fromAge'],
            'types' => ['present', 'array'],
            'types.*' => ['integer', Rule::exists('membership_types', 'id')->where('club_id', $clubId)],
        ], ['toAge.gte' => 'Das Höchstalter liegt unter dem Mindestalter.', '*' => 'Bitte die Angaben prüfen, sie dürfen nicht leer oder negativ sein.']);
        $data['types'] = array_map(intval(...), $data['types']);
        DB::table('clubs')->where('id', $clubId)->update(['work_hours_rules' => json_encode($data)]);

        return response()->json(['ok' => true]);
    }

    public function exempt(Request $request, int $id)
    {
        $member = Member::withoutGlobalScopes()->where('club_id', $this->clubFor($request, 'update workHours'))->findOrFail($id);
        $member->forceFill(['work_hours_exempt' => $request->validate(['exempt' => ['required', 'boolean']])['exempt']])->save();

        return response()->json(['ok' => true]);
    }

    private function rules(int $clubId): array
    {
        return (json_decode((string) DB::table('clubs')->where('id', $clubId)->value('work_hours_rules'), true) ?: []) + self::RULES;
    }
}
