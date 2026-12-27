<?php

namespace App\Http\Controllers;

use App\Models\Member;
use App\Models\User;
use Illuminate\Http\Request;

/**
 * Members who supervise the shooting range, with their certificates. This is
 * open to users who may see nothing else about the members. So an answer holds
 * no more than the name, the number and the details of the certificate.
 */
class SupervisorController extends Controller
{
    public function index(Request $request)
    {
        $members = Member::withoutGlobalScopes()->where('club_id', $this->authorizeFor($request, 'view'))
            ->where('is_range_supervisor', true)
            ->with(['media', 'membership' => fn ($query) => $query->withoutGlobalScopes()])
            ->orderBy('last_name')->orderBy('first_name')->get()
            ->reject(fn (Member $member) => $member->membership?->status === 'deceased'
                || ($member->membership?->status === 'cancelled' && $member->membership->ended_at?->isPast()));

        return response()->json(['members' => $members->map($this->describe(...))->values()]);
    }

    public function show(Request $request, int $id)
    {
        return response()->json($this->describe($this->find($request, 'view', $id)));
    }

    public function update(Request $request, int $id)
    {
        $member = $this->find($request, 'update', $id);
        $date = ['nullable', 'date_format:Y-m-d', 'after:1899-12-31'];
        $data = $request->validate([
            'isSupervisor' => ['required', 'boolean'],
            'issuedAt' => $date,
            'validUntil' => [...$date, ...$request->input('issuedAt') ? ['after_or_equal:issuedAt'] : []],
        ], ['validUntil.after_or_equal' => '„Gültig bis“ liegt vor dem Ausstellungsdatum.', '*' => 'Bitte ein gültiges Datum eintragen.']);
        $member->update([
            'is_range_supervisor' => $data['isSupervisor'],
            'supervisor_issued_at' => $data['issuedAt'] ?? null,
            'supervisor_valid_until' => $data['validUntil'] ?? null,
        ]);

        return response()->json($this->describe($member));
    }

    public function upload(Request $request, int $id)
    {
        $member = $this->find($request, 'update', $id);
        $request->validate(
            ['file' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240']],
            ['file.mimes' => 'Bitte eine PDF-Datei oder ein Bild (JPG, PNG) auswählen.', 'file.max' => 'Die Datei darf höchstens 10 MB groß sein.', '*' => 'Die Datei konnte nicht gelesen werden.'],
        );
        abort_if($this->proofs($member)->count() >= 20, 422, 'Mehr als 20 Dateien sind nicht möglich.');

        $file = $request->file('file');
        $member->addMediaFromRequest('file')
            ->usingFileName((pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME) ?: 'bescheinigung') . '.' . $file->guessExtension())
            ->withProperties(['club_id' => $member->club_id])
            ->toMediaCollection(Member::SUPERVISOR_PROOFS);
        $member->update(['is_range_supervisor' => true]);

        return response()->json($this->describe($member->unsetRelation('media')), 201);
    }

    public function download(Request $request, int $id, int $media)
    {
        $proof = $this->proofs($this->find($request, 'view', $id))->findOrFail($media);

        return response()->file($proof->getPath(), ['X-Content-Type-Options' => 'nosniff']);
    }

    public function destroy(Request $request, int $id, int $media)
    {
        $member = $this->find($request, 'update', $id);
        $this->proofs($member)->findOrFail($media)->delete();

        return response()->json($this->describe($member->unsetRelation('media')));
    }

    private function proofs(Member $member)
    {
        return $member->media()->where('collection_name', Member::SUPERVISOR_PROOFS);
    }

    private function describe(Member $member): array
    {
        return [
            'id' => (string) $member->id,
            'name' => $member->full_name,
            'number' => $member->member_number,
            'isSupervisor' => (bool) $member->is_range_supervisor,
            'issuedAt' => $member->supervisor_issued_at?->format('Y-m-d'),
            'validUntil' => $member->supervisor_valid_until?->format('Y-m-d'),
            'files' => $member->media->where('collection_name', Member::SUPERVISOR_PROOFS)
                ->map(fn ($media) => ['id' => (string) $media->id, 'name' => $media->file_name, 'size' => $media->size])->values(),
        ];
    }

    /** Who may see or change the members may do the same here. */
    private function authorizeFor(Request $request, string $action): int
    {
        $user = $request->user();
        abort_unless($user instanceof User && ($user->can("$action supervisors") || $user->can("$action members")), 403);

        return (int) getPermissionsTeamId() ?: abort(403);
    }

    /** With no right to see the members, only the supervisors exist. */
    private function find(Request $request, string $action, int $id): Member
    {
        return Member::withoutGlobalScopes()->where('club_id', $this->authorizeFor($request, $action))
            ->unless($request->user()->can('view members'), fn ($query) => $query->where('is_range_supervisor', true))
            ->findOrFail($id);
    }
}
