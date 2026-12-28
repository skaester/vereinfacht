<?php

namespace App\Http\Controllers;

use App\Console\Commands\ToolsRemind;
use App\Models\FinanceContact;
use App\Models\Member;
use App\Models\Membership;
use App\Models\Receipt;
use App\Models\Statement;
use App\Models\Transaction;
use App\Models\User;
use App\Models\WorkCharge;
use Illuminate\Support\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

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
        if ($clubId = getPermissionsTeamId()) {
            Membership::followDates((int) $clubId);
        }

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

    /** Bookings, contacts and transactions for the Excel file, amounts in cents. */
    public function finances(Request $request)
    {
        $user = $request->user();
        abort_unless($user->can('view tools'), 403);
        $input = $request->validate(['from' => ['nullable', 'date_format:Y-m-d'], 'to' => ['nullable', 'date_format:Y-m-d']]);
        $clubId = getPermissionsTeamId();
        $within = fn ($query, string $column) => $query
            ->when($input['from'] ?? null, fn ($query, $day) => $query->where($column, '>=', Carbon::parse($day, 'Europe/Berlin')->utc()))
            ->when($input['to'] ?? null, fn ($query, $day) => $query->where($column, '<', Carbon::parse($day, 'Europe/Berlin')->addDay()->utc()));
        $day = fn ($date) => $date?->timezone('Europe/Berlin')->format('Y-m-d');
        $nameOf = fn (?FinanceContact $contact) => $contact ? ($contact->company_name ?: trim("$contact->first_name $contact->last_name")) : '';

        $receipts = !$user->can('viewAny', Receipt::class) ? null
            : $within(Receipt::withoutGlobalScopes()->where('club_id', $clubId), 'booking_date')
                ->with(['financeContact' => fn ($query) => $query->withoutGlobalScopes(), 'taxAccount' => fn ($query) => $query->withoutGlobalScopes()])
                ->orderBy('booking_date')->orderBy('id')->limit(20000)->get()
                ->map(fn (Receipt $item) => [
                    'type' => $item->receipt_type,
                    'number' => (string) $item->reference_number,
                    'date' => $day($item->booking_date),
                    'cents' => (int) $item->getRawOriginal('amount'),
                    'contact' => $nameOf($item->financeContact),
                    'account' => $item->taxAccount ? $item->taxAccount->account_number . ' ' . $item->taxAccount->description : '',
                ]);

        $contacts = !$user->can('viewAny', FinanceContact::class) ? null
            : FinanceContact::withoutGlobalScopes()->where('club_id', $clubId)->orderBy('last_name')->orderBy('company_name')->get()
                ->map(fn (FinanceContact $item) => $item->only([
                    'contact_type', 'company_name', 'first_name', 'last_name', 'address', 'zip_code', 'city', 'country', 'phone_number', 'email',
                ]));

        $transactions = !$user->can('viewAny', Transaction::class) ? null
            : $within(Transaction::withoutGlobalScopes()->whereIn('statement_id', Statement::withoutGlobalScopes()->where('club_id', $clubId)->select('id')), 'booked_at')
                ->orderBy('booked_at')->orderBy('id')->limit(50000)->get()
                ->map(fn (Transaction $item) => [
                    'date' => $day($item->booked_at),
                    'name' => (string) $item->bank_account_holder,
                    'iban' => (string) $item->bank_iban,
                    'title' => (string) $item->title,
                    'text' => (string) $item->description,
                    'cents' => (int) $item->getRawOriginal('amount'),
                    'currency' => (string) $item->currency,
                ]);

        return response()->json(compact('receipts', 'contacts', 'transactions'));
    }

    /**
     * What the debit and the open dues tell about new members: the admission
     * fee is settled, and the day the application becomes a membership.
     */
    public function memberships(Request $request)
    {
        abort_unless($request->user()->can('view tools') && $request->user()->can('view memberships'), 403);
        $input = $request->validate([
            'items' => ['present', 'array', 'max:5000'],
            'items.*.id' => ['required', 'integer'],
            'items.*.admission' => ['sometimes', Rule::in(['open', 'collected', 'paid', 'waived'])],
            'items.*.note' => ['nullable', 'string', 'max:255'],
            'items.*.activate_on' => ['nullable', 'date_format:Y-m-d'],
            'items.*.activate' => ['sometimes', 'accepted'],
            'items.*.fee_waived_year' => ['nullable', 'integer', 'min:2000', 'max:2100'],
            'work' => ['sometimes', 'array', 'max:5000'],
            'work.*.id' => ['required', 'integer'],
            'work.*.state' => ['required', Rule::in(WorkCharge::STATES)],
        ]);

        DB::transaction(function () use ($input) {
            $items = collect($input['items'])->keyBy('id');
            Membership::withoutGlobalScopes()->where('club_id', getPermissionsTeamId())->whereIn('id', $items->keys())->get()
                ->each(function (Membership $membership) use ($items) {
                    $item = $items[$membership->id];
                    // "done" stands for members from before this was recorded
                    if (isset($item['admission']) && $membership->admission_fee_state !== 'done') {
                        $membership->admission_fee_state = $item['admission'];
                        $membership->admission_fee_note = $item['note'] ?? null;
                    }
                    if (array_key_exists('activate_on', $item) && $membership->status === 'applied') {
                        $membership->activate_on = $item['activate_on'];
                    }
                    // Accepted without collecting anything
                    if (!empty($item['activate']) && $membership->status === 'applied') {
                        $membership->status = 'active';
                    }
                    if (array_key_exists('fee_waived_year', $item)) {
                        $membership->fee_waived_year = $item['fee_waived_year'];
                    }
                    $membership->save();
                });
            foreach (collect($input['work'] ?? [])->groupBy('state') as $state => $list) {
                WorkCharge::where('club_id', getPermissionsTeamId())->whereIn('id', $list->pluck('id'))->update(['state' => $state]);
            }
        });
        Membership::followDates((int) getPermissionsTeamId());

        return response()->json(['ok' => true]);
    }

    /** Released amounts for missing hours that can still be collected or were waived. */
    public function workCharges(Request $request)
    {
        abort_unless($request->user()->can('view tools') && $request->user()->can('view memberships'), 403);

        return response()->json(WorkCharge::where('club_id', getPermissionsTeamId())->whereIn('state', ['open', 'waived'])
            ->with('member:id,membership_id')->orderBy('year')->orderBy('id')->get()
            ->filter(fn (WorkCharge $item) => $item->member?->membership_id)
            ->map(fn (WorkCharge $item) => ['id' => $item->id, 'mid' => (string) $item->member->membership_id, 'year' => $item->year, 'cents' => $item->cents, 'state' => $item->state])->values());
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
