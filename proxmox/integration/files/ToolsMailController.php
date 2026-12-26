<?php

namespace App\Http\Controllers;

use App\Models\Club;
use App\Models\Member;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;

/**
 * Sends the serial emails of the tools add-on. Recipients are member
 * IDs, never addresses, so only members of the own club can be written to.
 */
class ToolsMailController extends Controller
{
    public function show(Request $request)
    {
        abort_unless($request->user()->can('viewAny', Member::class), 403);

        return response()->json(['ready' => $this->ready(), 'from' => config('mail.from.address')]);
    }

    /** Keeps an attachment for a day. It is addressed by its content. */
    public function upload(Request $request)
    {
        abort_unless($request->user()->can('viewAny', Member::class), 403);

        $input = $request->validate(['data' => ['required', 'string', 'max:11500000']]);
        $data = base64_decode($input['data'], true);
        abort_if($data === false || $data === '', 422);

        $folder = $this->folder();
        if (!is_dir($folder)) {
            mkdir($folder, 0700, true);
        }
        foreach (glob($folder . '/*') ?: [] as $file) {
            if (filemtime($file) < time() - 86400) {
                @unlink($file);
            }
        }
        $id = hash('sha256', $data);
        file_put_contents("$folder/$id", $data, LOCK_EX);

        return response()->json(['id' => $id]);
    }

    private function folder(): string
    {
        return storage_path('framework/tools-mail/' . (int) getPermissionsTeamId());
    }

    public function send(Request $request)
    {
        abort_unless($request->user()->can('viewAny', Member::class), 403);
        abort_unless($this->ready(), 409);

        $input = $request->validate([
            'test' => ['boolean'],
            'logo' => ['nullable', 'string', 'max:1500000', 'regex:#^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$#D'],
            'files' => ['array', 'max:10'],
            'files.*.id' => ['required', 'string', 'regex:/^[0-9a-f]{64}$/D'],
            'files.*.name' => ['required', 'string', 'max:150', 'regex:#^[^\x00-\x1f/\\\\"]+\.(pdf|docx?|xlsx?|pptx?|odt|ods|png|jpe?g|txt|csv|ics)$#iuD'],
            'messages' => ['required', 'array', 'min:1', 'max:10'],
            'messages.*.member' => ['required', 'integer'],
            'messages.*.subject' => ['required', 'string', 'max:300', 'not_regex:/[\r\n]/'],
            'messages.*.html' => ['required', 'string', 'max:60000', function ($attribute, $value, $fail) {
                // Text is escaped by the tool, only these tags may remain
                if (str_contains(preg_replace('#</?(?:p|b|ul|li)>|<br>#', '', $value), '<')) {
                    $fail('Unexpected markup.');
                }
            }],
        ]);

        $files = $input['files'] ?? [];
        $size = 0;
        foreach ($files as $file) {
            $path = $this->folder() . '/' . $file['id'];
            if (!is_file($path)) {
                return response()->json(['message' => 'Ein Anhang ist abgelaufen. Bitte noch einmal auswählen.'], 410);
            }
            touch($path);
            $size += filesize($path);
        }
        abort_if($size > 8_400_000, 413);
        $extra = ['logo' => $input['logo'] ?? '', 'files' => $files];

        $clubId = getPermissionsTeamId();
        $club = Club::withoutGlobalScopes()->findOrFail($clubId);
        $members = Member::withoutGlobalScopes()->where('club_id', $clubId)
            ->whereIn('id', array_column($input['messages'], 'member'))->get()->keyBy('id');

        // An unreachable mail server must not block the request for minutes
        config(['mail.mailers.smtp.timeout' => 15]);
        $results = [];
        $stop = null;

        foreach ($input['messages'] as $message) {
            $id = $message['member'];
            $member = $members->get($id);

            if ($stop) {
                $results[] = ['member' => $id, 'status' => 'skipped'];

                continue;
            }

            $test = $input['test'] ?? false;
            $to = trim((string) ($test ? $request->user()->email : $member?->email));

            if (!$member || !filter_var($to, FILTER_VALIDATE_EMAIL)) {
                $results[] = ['member' => $id, 'status' => 'failed', 'message' => 'Keine gültige E-Mail-Adresse'];

                continue;
            }

            // The same message goes to a member only once a day, even after a
            // reload, a second click or by a second person
            $key = 'tools-mail:' . sha1(json_encode([$clubId, $id, $to, $message['subject'], $message['html'], ...($files || $extra['logo'] ? [$extra] : [])]));

            if (!$test && !Cache::add($key, 'open', now()->addDay())) {
                $results[] = ['member' => $id, 'status' => Cache::get($key) === 'sent' ? 'already' : 'unclear'];

                continue;
            }

            try {
                $this->deliver($club, $to, $test ? '' : $member->full_name, $message, $extra);
            } catch (\Throwable $error) {
                if (!$test) {
                    Cache::forget($key);
                }
                Log::warning('Tools mail failed: ' . $error::class . ' ' . $error->getCode());
                $rejected = $error instanceof TransportExceptionInterface && in_array($error->getCode(), [501, 550, 551, 552, 553], true);

                if ($rejected) {
                    $results[] = ['member' => $id, 'status' => 'failed', 'message' => 'Vom Mailserver abgelehnt: ' . $this->reason($error)];
                } else {
                    // Login or connection problem: the others would fail as well
                    $stop = $this->reason($error);
                    $results[] = ['member' => $id, 'status' => 'skipped'];
                }

                continue;
            }

            if (!$test) {
                Cache::put($key, 'sent', now()->addDay());
            }
            $results[] = ['member' => $id, 'status' => 'sent'];
        }

        return response()->json(['results' => $results, 'error' => $stop]);
    }

    private function deliver(Club $club, string $to, string $name, array $message, array $extra): void
    {
        $html = '<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"></head>'
            . '<body style="font:16px/1.5 Arial,Helvetica,sans-serif;color:#1b2733;max-width:640px">'
            . ($extra['logo'] ? '<p><img src="cid:vereinslogo" alt="" style="max-height:90px;max-width:300px"></p>' : '')
            . $message['html'] . '</body></html>';
        $text = preg_replace(['#<br>#', '#<li>#', '#</li>#', '#</p>|</ul>#'], ["\n", '- ', "\n", "\n\n"], $message['html']);
        $text = trim(html_entity_decode(strip_tags($text), ENT_QUOTES | ENT_HTML5, 'UTF-8')) . "\n";

        Mail::send(['html' => new \Illuminate\Support\HtmlString($html), 'raw' => $text], [], function ($mail) use ($club, $to, $name, $message, $extra) {
            $mail->to($to, $name)->subject($message['subject'])
                ->from(config('mail.from.address'), $club->title);

            if (filter_var($club->email, FILTER_VALIDATE_EMAIL)) {
                $mail->replyTo($club->email, $club->title);
            }
            if ($extra['logo']) {
                [$type, $logo] = explode(';base64,', substr($extra['logo'], 5), 2);
                $mail->embedData(base64_decode($logo), 'vereinslogo', $type);
            }
            foreach ($extra['files'] as $file) {
                $mail->attach($this->folder() . '/' . $file['id'], ['as' => $file['name'], 'mime' => $this->type($file['name'])]);
            }
        });
    }

    private function type(string $name): string
    {
        return \Symfony\Component\Mime\MimeTypes::getDefault()
            ->getMimeTypes(strtolower(pathinfo($name, PATHINFO_EXTENSION)))[0] ?? 'application/octet-stream';
    }

    private function ready(): bool
    {
        $mailer = config('mail.default');

        return !in_array($mailer, ['log', 'array'], true)
            && !($mailer === 'smtp' && config('mail.mailers.smtp.host') === 'smtp.example.org');
    }

    /** One line of the server's answer, without control characters. */
    private function reason(\Throwable $error): string
    {
        $text = $error->getMessage();
        if (preg_match('/with message "([^"]+)"/', $text, $match)) {
            $text = $match[1];
        }

        return mb_substr(trim(preg_replace('/\s+/u', ' ', $text) ?? ''), 0, 250);
    }
}
