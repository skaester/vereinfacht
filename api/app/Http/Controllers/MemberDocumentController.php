<?php

namespace App\Http\Controllers;

use App\Models\ChangeLog;
use App\Models\Member;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Scanned papers of a member. They often show the account, so they need the
 * right to see the memberships as well.
 */
class MemberDocumentController extends ClubAreaController
{
    private const KINDS = ['application', 'mandate', 'termination', 'other'];

    public function index(Request $request, int $id)
    {
        return $this->list($this->find($request, 'view', $id));
    }

    public function store(Request $request, int $id)
    {
        $member = $this->find($request, 'update', $id);
        $data = $request->validate(
            ['file' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'], 'kind' => ['required', Rule::in(self::KINDS)]],
            ['file.mimes' => 'Bitte eine PDF-Datei oder ein Bild (JPG, PNG) auswählen.', 'file.max' => 'Die Datei darf höchstens 10 MB groß sein.', '*' => 'Die Datei konnte nicht gelesen werden.'],
        );
        abort_if($this->documents($member)->count() >= 50, 422, 'Mehr als 50 Dokumente sind nicht möglich.');

        $file = $request->file('file');
        $media = $member->addMediaFromRequest('file')
            ->usingFileName((pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME) ?: 'dokument') . '.' . $file->guessExtension())
            ->withCustomProperties(['kind' => $data['kind']])
            ->withProperties(['club_id' => $member->club_id])
            ->toMediaCollection(Member::DOCUMENTS);
        ChangeLog::add($member->club_id, $member, 'document', null, $media->file_name);

        return $this->list($member)->setStatusCode(201);
    }

    public function download(Request $request, int $id, int $media)
    {
        $document = $this->documents($this->find($request, 'view', $id))->findOrFail($media);

        return response()->file($document->getPath(), ['X-Content-Type-Options' => 'nosniff']);
    }

    public function destroy(Request $request, int $id, int $media)
    {
        $member = $this->find($request, 'update', $id);
        $document = $this->documents($member)->findOrFail($media);
        ChangeLog::add($member->club_id, $member, 'document', $document->file_name, null);
        $document->delete();

        return $this->list($member);
    }

    private function find(Request $request, string $action, int $id): Member
    {
        $this->clubFor($request, 'view memberships');

        return Member::withoutGlobalScopes()->where('club_id', $this->clubFor($request, "$action members"))->findOrFail($id);
    }

    private function documents(Member $member)
    {
        return $member->media()->where('collection_name', Member::DOCUMENTS);
    }

    private function list(Member $member)
    {
        return response()->json(['documents' => $this->documents($member)->latest('id')->get()->map(fn ($media) => [
            'id' => (string) $media->id,
            'name' => $media->file_name,
            'kind' => $media->getCustomProperty('kind', 'other'),
            'date' => $media->created_at->setTimezone('Europe/Berlin')->format('Y-m-d'),
        ])]);
    }
}
