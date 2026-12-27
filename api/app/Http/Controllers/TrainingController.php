<?php

namespace App\Http\Controllers;

use App\Models\ChangeLog;
use App\Models\Club;
use App\Models\Member;
use App\Models\Training;
use App\Support\AgeClass;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class TrainingController extends ClubAreaController
{
    public function index(Request $request)
    {
        $clubId = $this->clubFor($request, 'view trainings');
        $request->validate(['date' => ['nullable', 'date_format:Y-m-d']]);
        $all = Training::where('club_id', $clubId);
        $since = AgeClass::today()->subYear()->toDateString();

        return response()->json([
            'members' => $this->names($clubId),
            'disciplines' => (clone $all)->select('discipline')->groupBy('discipline')->orderByRaw('max(trained_on) desc')->limit(20)->pluck('discipline'),
            'entries' => (clone $all)->whereDate('trained_on', $request->input('date') ?: AgeClass::today()->toDateString())->with('member')->get()
                ->sortBy(fn (Training $item) => $item->member->last_name)->map($this->describe(...))->values(),
            // Days in the last twelve months
            'days' => (object) (clone $all)->where('trained_on', '>', $since)->selectRaw('member_id, count(distinct trained_on) as days')->groupBy('member_id')->pluck('days', 'member_id')->all(),
        ]);
    }

    public function store(Request $request)
    {
        $clubId = $this->clubFor($request, 'update trainings');
        $data = $request->validate([
            'date' => ['required', 'date_format:Y-m-d', 'after:1999-12-31', 'before_or_equal:' . AgeClass::today()->toDateString()],
            'discipline' => ['required', 'string', 'max:60'],
            'weapon' => ['required', Rule::in(array_keys(Training::WEAPONS))],
            'kind' => ['required', Rule::in(array_keys(Training::KINDS))],
            'members' => ['required', 'array', 'max:500'],
            'members.*' => ['integer', Rule::exists('members', 'id')->where('club_id', $clubId)],
        ], ['date.*' => 'Bitte ein Datum eintragen, das nicht in der Zukunft liegt.', 'discipline.*' => 'Bitte eine Disziplin eintragen.', 'members.*' => 'Bitte mindestens ein Mitglied ankreuzen.']);

        $rows = collect($data['members'])->unique()->map(fn ($id) => [
            'club_id' => $clubId, 'member_id' => $id, 'trained_on' => $data['date'], 'discipline' => trim($data['discipline']), 'weapon' => $data['weapon'],
            'kind' => $data['kind'], 'entered_by' => $request->user()->name, 'created_at' => now(), 'updated_at' => now(),
        ]);

        return response()->json(['added' => Training::insertOrIgnore($rows->all()), 'chosen' => $rows->count()], 201);
    }

    public function destroy(Request $request, int $id)
    {
        $training = Training::where('club_id', $this->clubFor($request, 'update trainings'))->with('member')->findOrFail($id);
        ChangeLog::add($training->club_id, $training->member, 'training', $training->trained_on->format('d.m.Y') . ', ' . $training->discipline, null);
        $training->delete();

        return response()->json(['ok' => true]);
    }

    /** Everything for the record of one member. */
    public function show(Request $request, int $id)
    {
        $clubId = $this->clubFor($request, 'view trainings');
        $request->validate(['from' => ['nullable', 'date_format:Y-m-d'], 'to' => ['nullable', 'date_format:Y-m-d']]);
        $member = Member::withoutGlobalScopes()->where('club_id', $clubId)->findOrFail($id);
        $to = $request->input('to') ?: AgeClass::today()->toDateString();
        $from = $request->input('from') ?: AgeClass::today()->subYear()->addDay()->toDateString();
        $list = Training::where('member_id', $member->id)->whereDate('trained_on', '>=', $from)->whereDate('trained_on', '<=', $to)
            ->orderByDesc('trained_on')->orderBy('discipline')->with('member')->get();
        $club = Club::withoutGlobalScopes()->find($clubId);

        return response()->json([
            'id' => (string) $member->id,
            'name' => $member->full_name,
            'number' => $member->member_number,
            'birthday' => $member->birthday?->format('Y-m-d'),
            'hunter' => (bool) $member->has_hunting_license,
            'from' => $from,
            'to' => $to,
            'entries' => $list->map($this->describe(...)),
            'summary' => collect(['all' => $list, ...$list->groupBy('weapon')])->map(fn ($items) => [
                'days' => $items->unique(fn ($item) => $item->trained_on->format('Y-m-d'))->count(),
                'months' => $items->unique(fn ($item) => $item->trained_on->format('Y-m'))->count(),
            ]),
            'club' => ['name' => $club->extended_title ?: $club->title, 'address' => $club->address, 'city' => trim("{$club->zip_code} {$club->city}")],
        ]);
    }

    private function describe(Training $item): array
    {
        return [
            'id' => (string) $item->id,
            'memberId' => (string) $item->member_id,
            'name' => $item->member->full_name,
            'date' => $item->trained_on->format('Y-m-d'),
            'discipline' => $item->discipline,
            'weapon' => $item->weapon,
            'kind' => $item->kind,
            'enteredBy' => $item->entered_by,
        ];
    }
}
