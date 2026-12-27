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
    private const SHOTS = ['nullable', 'integer', 'min:1', 'max:5000'];

    private const SHOTS_HINT = 'Bitte bei den Schüssen eine Zahl von 1 bis 5000 eintragen.';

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
            'shots' => self::SHOTS,
            'memberShots' => ['array'],
            'memberShots.*' => self::SHOTS,
            'members' => ['required', 'array', 'max:500'],
            'members.*' => ['integer', Rule::exists('members', 'id')->where('club_id', $clubId)],
        ], ['date.*' => 'Bitte ein Datum eintragen, das nicht in der Zukunft liegt.', 'discipline.*' => 'Bitte eine Disziplin eintragen.', 'shots.*' => self::SHOTS_HINT, 'memberShots.*' => self::SHOTS_HINT, 'members.*' => 'Bitte mindestens ein Mitglied ankreuzen.']);

        $rows = collect($data['members'])->unique()->map(fn ($id) => [
            'club_id' => $clubId, 'member_id' => $id, 'trained_on' => $data['date'], 'discipline' => trim($data['discipline']), 'weapon' => $data['weapon'],
            'kind' => $data['kind'], 'shots' => $data['memberShots'][$id] ?? $data['shots'] ?? null, 'entered_by' => $request->user()->name, 'created_at' => now(), 'updated_at' => now(),
        ]);

        return response()->json(['added' => Training::insertOrIgnore($rows->all()), 'chosen' => $rows->count()], 201);
    }

    /** Only the number of shots changes, for example when it was forgotten. */
    public function update(Request $request, int $id)
    {
        $training = Training::where('club_id', $this->clubFor($request, 'update trainings'))->with('member')->findOrFail($id);
        $data = $request->validate(['shots' => ['present', ...self::SHOTS]], ['shots.*' => self::SHOTS_HINT]);
        $training->update(['shots' => $data['shots']]);

        return response()->json($this->describe($training));
    }

    public function destroy(Request $request, int $id)
    {
        $training = Training::where('club_id', $this->clubFor($request, 'update trainings'))->with('member')->findOrFail($id);
        ChangeLog::add($training->club_id, $training->member, 'training', $training->trained_on->format('d.m.Y') . ', ' . $training->discipline, null);
        $training->delete();

        return response()->json(['ok' => true]);
    }

    /** What everyone shot in one calendar year. */
    public function year(Request $request, int $year)
    {
        $clubId = $this->clubFor($request, 'view trainings');
        $list = Training::where('club_id', $clubId)->whereDate('trained_on', '>=', "$year-01-01")->whereDate('trained_on', '<=', "$year-12-31")
            ->orderBy('trained_on')->orderBy('discipline')->with('member')->get();

        return response()->json([
            'years' => $this->years(Training::where('club_id', $clubId)),
            'club' => $this->address($clubId),
            'total' => $this->sum($list),
            'shooters' => $list->groupBy('member_id')->map(fn ($items) => [
                'id' => (string) $items[0]->member_id,
                'name' => $items[0]->member->full_name,
                'number' => $items[0]->member->member_number,
                'total' => $this->sum($items),
                'disciplines' => $this->disciplines($items),
                'entries' => $items->map($this->describe(...)),
            ])->sortBy(fn ($item) => $list->firstWhere('member_id', (int) $item['id'])->member->last_name, SORT_NATURAL | SORT_FLAG_CASE)->values(),
        ]);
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

        return response()->json([
            'id' => (string) $member->id,
            'name' => $member->full_name,
            'number' => $member->member_number,
            'birthday' => $member->birthday?->format('Y-m-d'),
            'hunter' => (bool) $member->has_hunting_license,
            'from' => $from,
            'to' => $to,
            'entries' => $list->map($this->describe(...)),
            'summary' => collect(['all' => $list, ...$list->groupBy('weapon')])->map($this->sum(...)),
            'disciplines' => $this->disciplines($list),
            'years' => $this->years(Training::where('member_id', $member->id)),
            'club' => $this->address($clubId),
        ]);
    }

    /** Entries without a number are counted, so that nobody trusts an incomplete sum. */
    private function sum($items): array
    {
        return [
            'days' => $items->unique(fn ($item) => $item->trained_on->format('Y-m-d'))->count(),
            'months' => $items->unique(fn ($item) => $item->trained_on->format('Y-m'))->count(),
            'shots' => (int) $items->sum('shots'),
            'missing' => $items->whereNull('shots')->count(),
        ];
    }

    private function disciplines($items)
    {
        return $items->groupBy(fn ($item) => mb_strtolower($item->discipline))
            ->map(fn ($group) => ['name' => $group[0]->discipline] + $this->sum($group))->sortByDesc('days')->values();
    }

    private function years($query): array
    {
        return $query->selectRaw('substr(trained_on, 1, 4) as y')->distinct()->pluck('y')->push((int) AgeClass::today()->year)
            ->map(fn ($year) => (int) $year)->unique()->sortDesc()->values()->all();
    }

    private function address(int $clubId): array
    {
        $club = Club::withoutGlobalScopes()->find($clubId);

        return ['name' => $club->extended_title ?: $club->title, 'address' => $club->address, 'city' => trim("{$club->zip_code} {$club->city}")];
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
            'shots' => $item->shots,
            'enteredBy' => $item->entered_by,
        ];
    }
}
