<?php

namespace App\Http\Controllers;

use App\Models\ChangeLog;
use App\Models\Club;
use App\Models\Member;
use App\Models\WeaponLicense;
use App\Support\AgeClass;
use App\Support\MailSettings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;

/** Members with a weapon possession card, and whether the authority knows that they left. */
class WeaponLicenseController extends ClubAreaController
{
    public function index(Request $request)
    {
        $clubId = $this->clubFor($request, 'view weapons');
        $list = WeaponLicense::where('club_id', $clubId)->with('member')->get();
        $club = Club::withoutGlobalScopes()->find($clubId);

        return response()->json([
            'mailReady' => ToolsMailController::ready(),
            'licenses' => $list->map->describe()->map(fn ($item) => $item + ['report' => $item['leftOn'] ? WeaponLicense::report($item, $club) : null])->sortBy(fn ($item) => mb_strtolower($item['name']))->values(),
            'members' => $this->names($clubId)->whereNotIn('id', $list->pluck('member_id')->map(strval(...)))->values(),
        ]);
    }

    public function store(Request $request)
    {
        $clubId = $this->clubFor($request, 'update weapons');
        $member = Member::withoutGlobalScopes()->where('club_id', $clubId)->findOrFail((int) $request->input('member'));
        $license = WeaponLicense::firstOrCreate(['member_id' => $member->id], ['club_id' => $clubId]);
        if ($license->wasRecentlyCreated) {
            ChangeLog::add($clubId, $member, 'weapon_license', 'nein', 'ja');
        }

        return response()->json($license->describe(), 201);
    }

    public function update(Request $request, int $id)
    {
        $license = $this->find($request, 'update weapons', $id);
        $data = $request->validate([
            'isYellow' => ['sometimes', 'boolean'],
            'authority' => ['nullable', 'string', 'max:500'],
            'authorityEmail' => ['nullable', 'email', 'max:255'],
            'informedOn' => ['nullable', 'date_format:Y-m-d', 'after:1999-12-31', 'before_or_equal:' . AgeClass::today()->toDateString()],
        ], ['authorityEmail.*' => 'Bitte eine gültige E-Mail-Adresse eintragen.', 'informedOn.*' => 'Das Datum der Meldung darf nicht in der Zukunft liegen.', '*' => 'Die Angaben sind nicht gültig.']);
        $old = $license->informed_on;
        $license->update([...isset($data['isYellow']) ? ['is_yellow' => $data['isYellow']] : [], 'authority' => $data['authority'] ?? null, 'authority_email' => $data['authorityEmail'] ?? null, 'informed_on' => $data['informedOn'] ?? null]);
        if ($old?->toDateString() !== $license->informed_on?->toDateString()) {
            ChangeLog::add($license->club_id, $license->member, 'weapon_informed', $old, $license->informed_on, $license->member ? null : 'Gelöschtes Mitglied');
        }

        return response()->json($license->describe());
    }

    /** Reports the departure by email. The club gets a copy as its proof. */
    public function mail(Request $request, int $id)
    {
        $license = $this->find($request, 'update weapons', $id);
        $data = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            'text' => ['required', 'string', 'max:5000'],
        ], ['email.*' => 'Bitte die E-Mail-Adresse der Waffenbehörde eintragen.', 'text.*' => 'Der Text fehlt oder ist zu lang.']);
        $fail = fn (string $message) => response()->json(['errors' => ['mail' => [$message]]], 422);

        if (!$license->describe()['leftOn']) {
            return $fail('Dieses Mitglied ist nicht ausgetreten.');
        }
        if (!ToolsMailController::ready()) {
            return $fail('Der E-Mail-Versand ist noch nicht eingerichtet.');
        }
        // A second click must not send it twice
        $lock = "weapon-mail:{$license->id}";
        if (!Cache::add($lock, true, 60)) {
            return $fail('Die E-Mail wurde gerade erst gesendet. Bitte eine Minute warten.');
        }

        $club = Club::withoutGlobalScopes()->find($license->club_id);
        config(['mail.mailers.smtp.timeout' => 15]);
        try {
            Mail::raw($data['text'], function ($mail) use ($data, $club) {
                $mail->to($data['email'])->subject('Ausscheiden eines Mitglieds mit Waffenbesitzkarte')->from(config('mail.from.address'), $club->title);
                if (filter_var($club->email, FILTER_VALIDATE_EMAIL)) {
                    $mail->replyTo($club->email, $club->title)->bcc($club->email);
                }
            });
        } catch (\Throwable $error) {
            Cache::forget($lock);

            return $fail('Die E-Mail wurde nicht gesendet. ' . MailSettings::explain($error));
        }

        $license->update(['authority_email' => $data['email'], 'informed_on' => AgeClass::today()->toDateString()]);
        ChangeLog::add($license->club_id, $license->member, 'weapon_mail', null, $data['email'], $license->member ? null : 'Gelöschtes Mitglied');

        return response()->json($license->describe());
    }

    public function destroy(Request $request, int $id)
    {
        $license = $this->find($request, 'update weapons', $id);
        ChangeLog::add($license->club_id, $license->member, 'weapon_license', 'ja', 'nein', $license->member ? null : 'Gelöschtes Mitglied');
        $license->delete();

        return response()->json(['ok' => true]);
    }

    public function show(Request $request, int $id)
    {
        $license = $this->find($request, 'view weapons', $id);
        $club = Club::withoutGlobalScopes()->find($license->club_id);

        return response()->json([
            ...$license->describe(),
            'club' => ['name' => $club->extended_title ?: $club->title, 'address' => $club->address, 'city' => trim("{$club->zip_code} {$club->city}"), 'email' => $club->email, 'place' => $club->city],
        ]);
    }

    private function find(Request $request, string $permission, int $id): WeaponLicense
    {
        return WeaponLicense::where('club_id', $this->clubFor($request, $permission))->findOrFail($id);
    }
}
