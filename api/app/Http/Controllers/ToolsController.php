<?php

namespace App\Http\Controllers;

use App\Console\Commands\ToolsRemind;
use App\Models\Member;
use App\Models\Statement;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Http\Request;

/**
 * Bank transactions, letterhead conversion and reminders of the tools add-on.
 */
class ToolsController extends Controller
{
    /** What the user may do. The web application adapts its menu to it. */
    public function access(Request $request)
    {
        $user = $request->user();
        abort_unless($user instanceof User, 403);

        return response()->json([
            'superAdmin' => $user->isSuperAdmin(),
            'permissions' => $user->getAllPermissions()->pluck('name')->unique()->values(),
        ]);
    }

    /** Transactions of the club, newest first, amounts in cents. */
    public function transactions(Request $request)
    {
        abort_unless($request->user()->can('view tools') && $request->user()->can('viewAny', Transaction::class), 403);

        $statements = Statement::withoutGlobalScopes()->where('club_id', getPermissionsTeamId())->select('id');
        $list = Transaction::withoutGlobalScopes()->whereIn('statement_id', $statements)
            ->where('currency', 'EUR')->where('booked_at', '>=', now()->subMonths(14))
            ->orderByDesc('booked_at')->orderByDesc('id')->limit(5000)->get();

        return response()->json($list->map(fn ($item) => [
            'id' => $item->id,
            'date' => $item->booked_at?->timezone('Europe/Berlin')->format('Y-m-d'),
            'cents' => (int) $item->getRawOriginal('amount'),
            'title' => (string) $item->title,
            'text' => (string) $item->description,
            'gvc' => (int) $item->gvc,
            'iban' => (string) $item->bank_iban,
            'name' => (string) $item->bank_account_holder,
        ])->values());
    }

    /** Names of the divisions per member, they are missing in the export of vereinfacht. */
    public function divisions(Request $request)
    {
        abort_unless($request->user()->can('view tools'), 403);

        $members = Member::withoutGlobalScopes()->where('club_id', getPermissionsTeamId())
            ->with(['divisions' => fn ($query) => $query->withoutGlobalScopes()])->get(['id', 'club_id']);

        return response()->json($members->mapWithKeys(fn ($member) => [
            $member->id => $member->divisions->map(fn ($division) => (string) $division->title)->values(),
        ])->all() ?: new \stdClass());
    }

    /** First page of a PDF as picture, to print letters on it. */
    public function paper(Request $request)
    {
        abort_unless($request->user()->can('view tools'), 403);

        $input = $request->validate(['pdf' => ['required', 'string', 'max:11000000']]);
        $pdf = base64_decode($input['pdf'], true);
        abort_unless($pdf && str_starts_with($pdf, '%PDF-'), 422);

        $file = tempnam(sys_get_temp_dir(), 'paper');

        try {
            file_put_contents($file, $pdf);
            $image = new \Imagick();
            $image->setResolution(200, 200);
            $image->readImage('pdf:' . $file . '[0]');
            $image->setImageBackgroundColor('white');
            $image = $image->mergeImageLayers(\Imagick::LAYERMETHOD_FLATTEN);
            $ratio = $image->getImageHeight() / max(1, $image->getImageWidth());
            if ($ratio < 1.38 || $ratio > 1.45) {
                return response()->json(['message' => 'Die erste Seite ist nicht im Format DIN A4 (Hochformat).'], 422);
            }
            $image->resizeImage(1654, 2339, \Imagick::FILTER_LANCZOS, 1);
            $image->transformImageColorspace(\Imagick::COLORSPACE_SRGB);
            $image->setImageFormat('jpeg');
            $image->setImageCompressionQuality(88);
            $image->stripImage();

            return response()->json(['image' => 'data:image/jpeg;base64,' . base64_encode($image->getImageBlob())]);
        } catch (\ImagickException) {
            return response()->json(['message' => 'Die PDF-Datei konnte nicht gelesen werden. Ist sie mit einem Passwort geschützt?'], 422);
        } finally {
            @unlink($file);
        }
    }

    public function reminder(Request $request)
    {
        abort_unless($request->user()->can('view tools'), 403);

        return response()->json(ToolsRemind::settings((int) getPermissionsTeamId()) ?: new \stdClass());
    }

    public function saveReminder(Request $request)
    {
        abort_unless($request->user()->can('view tools'), 403);

        $input = $request->validate([
            'on' => ['required', 'boolean'],
            'to' => ['required_if:on,true', 'nullable', 'email:rfc', 'max:200'],
            'days' => ['required', 'integer', 'min:0', 'max:60'],
            'every' => ['required', 'boolean'],
            'birthdays' => ['present', 'array', 'max:60'],
            'birthdays.*' => ['integer', 'min:1', 'max:130'],
            'years' => ['present', 'array', 'max:60'],
            'years.*' => ['integer', 'min:1', 'max:130'],
            'test' => ['boolean'],
        ]);
        $test = $input['test'] ?? false;
        unset($input['test']);
        $clubId = (int) getPermissionsTeamId();

        if ($test) {
            try {
                return response()->json(['count' => ToolsRemind::test($clubId, $input)]);
            } catch (\Throwable $error) {
                report($error);

                return response()->json(['message' => 'Der Mailserver hat die E-Mail nicht angenommen.'], 502);
            }
        }

        ToolsRemind::store($clubId, $input);

        return response()->json(['saved' => true]);
    }
}
