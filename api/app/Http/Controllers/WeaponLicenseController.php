<?php

namespace App\Http\Controllers;

use App\Models\ChangeLog;
use App\Models\Club;
use App\Models\WeaponLicense;
use App\Support\AgeClass;
use App\Support\MailSettings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\HtmlString;

/** Departures the weapon authority has to know about. */
class WeaponLicenseController extends ClubAreaController
{
    public function index(Request $request)
    {
        $clubId = $this->clubFor($request, 'view weapons');
        $licenses = WeaponLicense::where('club_id', $clubId)->whereNotNull('member_id');

        return response()->json([
            'mailReady' => ToolsMailController::ready(),
            'departures' => WeaponLicense::departures($clubId),
            // Whoever has a card, and whether it is the yellow one
            'cards' => (object) (clone $licenses)->where('has_card', true)->pluck('is_yellow', 'member_id')->all(),
            'emails' => (object) (clone $licenses)->whereNotNull('authority_email')->pluck('authority_email', 'member_id')->all(),
            'club' => $this->club($clubId),
        ]);
    }

    public function update(Request $request, int $id)
    {
        $license = $this->find($request, 'update weapons', $id);
        $data = $request->validate([
            'isDismissed' => ['sometimes', 'boolean'],
            'authority' => ['nullable', 'string', 'max:500'],
            'authorityEmail' => ['nullable', 'email', 'max:255'],
            'informedOn' => ['nullable', 'date_format:Y-m-d', 'after:1999-12-31', 'before_or_equal:' . AgeClass::today()->toDateString()],
        ], ['authorityEmail.*' => 'Bitte eine gültige E-Mail-Adresse eintragen.', 'informedOn.*' => 'Das Datum der Meldung darf nicht in der Zukunft liegen.', '*' => 'Die Angaben sind nicht gültig.']);
        $old = $license->informed_on;
        $license->update(['authority' => $data['authority'] ?? null, 'authority_email' => $data['authorityEmail'] ?? null, 'informed_on' => $data['informedOn'] ?? null]);
        if ($old?->toDateString() !== $license->informed_on?->toDateString()) {
            ChangeLog::add($license->club_id, $license->member, 'weapon_informed', $old, $license->informed_on, $license->member ? null : 'Gelöschtes Mitglied');
        }

        if (isset($data['isDismissed']) && $data['isDismissed'] !== $license->is_dismissed) {
            $license->update(['is_dismissed' => $data['isDismissed']]);
            ChangeLog::add($license->club_id, $license->member, 'weapon_informed', null, $data['isDismissed'] ? 'keine Meldung nötig' : 'Meldung doch nötig', $license->member ? null : 'Gelöschtes Mitglied');
        }

        return response()->json($license->describe());
    }

    /** Reports the departure by email. The club gets a copy as its proof. */
    public function mail(Request $request, int $id)
    {
        $license = $this->find($request, 'update weapons', $id);
        $data = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            'subject' => ['required', 'string', 'max:300', 'not_regex:/[\r\n]/'],
            'text' => ['required', 'string', 'max:10000'],
            'logo' => ['nullable', 'string', 'max:1500000', 'regex:#^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$#D'],
            'files' => ['array', 'max:10'],
            'files.*' => ['file', 'max:8192', 'extensions:pdf,doc,docx,odt,xls,xlsx,ods,png,jpg,jpeg,txt'],
        ], [
            'email.*' => 'Bitte die E-Mail-Adresse der Waffenbehörde eintragen.',
            'subject.*' => 'Der Betreff fehlt oder ist zu lang.',
            'text.*' => 'Der Text fehlt oder ist zu lang.',
            'files.*' => 'Als Anhang gehen PDF, Word, Excel, Text und Bilder bis 8 MB, höchstens 10 Dateien.',
            'files.*.*' => 'Als Anhang gehen PDF, Word, Excel, Text und Bilder bis 8 MB, höchstens 10 Dateien.',
        ]);
        $fail = fn (string $message) => response()->json(['errors' => ['mail' => [$message]]], 422);

        $item = $license->describe();
        if (!$item['leftOn'] || !($item['hasCard'] || $item['hunter'])) {
            return $fail('Dieses Mitglied ist nicht ausgetreten.');
        }
        if (!ToolsMailController::ready()) {
            return $fail('Der E-Mail-Versand ist noch nicht eingerichtet.');
        }
        $files = $request->file('files', []);
        if (array_sum(array_map(fn ($file) => $file->getSize(), $files)) > 8_400_000) {
            return $fail('Die Anhänge sind zusammen größer als 8 MB.');
        }
        // A second click must not send it twice
        $lock = "weapon-mail:{$license->id}";
        if (!Cache::add($lock, true, 60)) {
            return $fail('Die E-Mail wurde gerade erst gesendet. Bitte eine Minute warten.');
        }

        $club = Club::withoutGlobalScopes()->find($license->club_id);
        config(['mail.mailers.smtp.timeout' => 15]);
        try {
            $html = '<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"></head><body style="font:16px/1.5 Arial,Helvetica,sans-serif;color:#1b2733;max-width:640px">'
                . (($data['logo'] ?? '') ? '<p><img src="cid:vereinslogo" alt="" style="max-height:90px;max-width:300px"></p>' : '')
                . '<p>' . nl2br(e($data['text']), false) . '</p></body></html>';
            Mail::send(['html' => new HtmlString($html), 'raw' => $data['text']], [], function ($mail) use ($data, $club, $files) {
                $mail->to($data['email'])->subject($data['subject'])->from(config('mail.from.address'), $club->title);
                if (filter_var($club->email, FILTER_VALIDATE_EMAIL)) {
                    $mail->replyTo($club->email, $club->title)->bcc($club->email);
                }
                if ($data['logo'] ?? '') {
                    [$type, $logo] = explode(';base64,', substr($data['logo'], 5), 2);
                    $mail->embedData(base64_decode($logo), 'vereinslogo', $type);
                }
                foreach ($files as $file) {
                    $mail->attach($file->getRealPath(), ['as' => $file->getClientOriginalName(), 'mime' => $file->getMimeType()]);
                }
            });
        } catch (\Throwable $error) {
            Cache::forget($lock);

            return $fail('Die E-Mail wurde nicht gesendet. ' . MailSettings::explain($error));
        }

        $license->update(['authority_email' => $data['email'], 'informed_on' => AgeClass::today()->toDateString(), 'is_dismissed' => false]);
        ChangeLog::add($license->club_id, $license->member, 'weapon_mail', null, $data['email'], $license->member ? null : 'Gelöschtes Mitglied');

        return response()->json($license->describe());
    }

    public function show(Request $request, int $id)
    {
        $license = $this->find($request, 'view weapons', $id);

        return response()->json([...$license->describe(), 'club' => $this->club($license->club_id)]);
    }

    /** The sender of a report. */
    private function club(int $id): array
    {
        $club = Club::withoutGlobalScopes()->find($id);

        return ['name' => $club->extended_title ?: $club->title, 'address' => $club->address, 'city' => trim("{$club->zip_code} {$club->city}"), 'email' => $club->email, 'place' => $club->city, 'logoUrl' => $club->logo_url];
    }

    /**
     * Clears one or all of the finished reports from the list. Members keep the
     * date, so they do not turn up again. Of deleted ones there is nothing else.
     */
    public function clear(Request $request)
    {
        $clubId = $this->clubFor($request, 'update weapons');
        $ids = $request->validate(['ids' => ['required', 'array', 'max:20000'], 'ids.*' => ['integer']])['ids'];
        $done = WeaponLicense::where('club_id', $clubId)->whereIn('id', $ids)
            ->where(fn ($query) => $query->whereNotNull('informed_on')->orWhere('is_dismissed', true))->get();
        $done->each(fn (WeaponLicense $license) => $license->member ? $license->update(['is_hidden' => true]) : $license->delete());

        return response()->json(['count' => $done->count()]);
    }

    private function find(Request $request, string $permission, int $id): WeaponLicense
    {
        return WeaponLicense::where('club_id', $this->clubFor($request, $permission))->findOrFail($id);
    }
}
