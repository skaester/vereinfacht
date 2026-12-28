<?php

namespace App\Http\Controllers;

use App\Models\FinanceAccount;
use App\Models\Statement;
use App\Models\Transaction;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Takes over the transactions that the web application fetched from the bank with Hibiscus. */
class BankTransactionController extends Controller
{
    /** Bank accounts of the club that are in use. */
    public function show(Request $request)
    {
        return response()->json($this->accounts($request)->map(fn (FinanceAccount $account) => [
            'id' => (string) $account->id,
            'title' => (string) $account->title,
            'iban' => $this->iban($account->iban),
        ])->values());
    }

    public function store(Request $request)
    {
        $account = $this->accounts($request)->firstWhere('id', (int) $request->input('account'));
        abort_unless($account, 404);
        $rows = collect($request->validate([
            'rows' => ['present', 'array', 'max:20000'],
            'rows.*.date' => ['required', 'date_format:Y-m-d'],
            'rows.*.valued' => ['required', 'date_format:Y-m-d'],
            'rows.*.cents' => ['required', 'integer', 'between:-2000000000,2000000000'],
            'rows.*.iban' => ['present', 'nullable', 'string', 'max:40'],
            'rows.*.name' => ['present', 'nullable', 'string', 'max:500'],
            'rows.*.kind' => ['present', 'nullable', 'string', 'max:500'],
            'rows.*.text' => ['present', 'nullable', 'string', 'max:5000'],
            'rows.*.gvc' => ['present', 'nullable', 'string', 'max:10'],
        ])['rows']);
        // The opening balance already contains everything before
        $start = $account->starts_at?->timezone('Europe/Berlin')->format('Y-m-d');
        $wanted = $rows->filter(fn (array $row) => !$start || $row['date'] >= $start)->sortBy('date')->values();

        $new = DB::transaction(function () use ($account, $wanted) {
            // Two people at the same time must not both add the same transactions
            FinanceAccount::withoutGlobalScopes()->whereKey($account->id)->lockForUpdate()->first();
            $new = $this->unknown($wanted, $this->known($account, $wanted->min('date')));
            foreach ($new as $row) {
                $this->add($account, $row);
            }

            return $new;
        });

        return response()->json(['added' => $new->count(), 'known' => $wanted->count() - $new->count(), 'before' => $rows->count() - $wanted->count()], 201);
    }

    private function accounts(Request $request): Collection
    {
        foreach (['view tools', 'view financeAccounts', 'create statements'] as $permission) {
            abort_unless($request->user()->can($permission), 403);
        }

        return FinanceAccount::withoutGlobalScopes()->where('club_id', getPermissionsTeamId())->whereNull('deleted_at')
            ->where('account_type', 'bank_account')->get();
    }

    /** Also from files of the online banking, which describe the same transaction a little differently. */
    private function known(FinanceAccount $account, ?string $from): Collection
    {
        if (!$from) {
            return collect();
        }
        $day = fn ($date) => $date?->timezone('Europe/Berlin')->format('Y-m-d');

        return Statement::withoutGlobalScopes()->where('finance_account_id', $account->id)
            ->where('date', '>=', Carbon::parse($from)->subMonth())->with('transactions')->get()
            ->flatMap(function (Statement $statement) use ($day) {
                $items = $statement->transactions->map(fn (Transaction $item) => [
                    'days' => array_filter([$day($item->booked_at), $day($item->valued_at)]),
                    'cents' => (int) $item->getRawOriginal('amount'),
                    'iban' => $this->iban($item->bank_iban),
                    'text' => $this->plain($item->description),
                ]);

                // A collective order may be one single transaction for the bank
                return $items->count() < 2 ? $items : $items->push(['days' => [$day($statement->date)], 'cents' => $items->sum('cents'), 'iban' => '', 'text' => '']);
            });
    }

    /** Each known transaction stands for one of the bank, so that equal payments of one day all remain. */
    private function unknown(Collection $rows, Collection $known): Collection
    {
        $known = $known->groupBy('cents')->map->all()->all();
        $drop = function (Collection $rows, callable $isSame) use (&$known) {
            return $rows->reject(function (array $row) use (&$known, $isSame) {
                foreach ($known[$row['cents']] ?? [] as $key => $item) {
                    if (array_intersect($item['days'], [$row['date'], $row['valued']]) && $isSame($item, $row)) {
                        unset($known[$row['cents']][$key]);

                        return true;
                    }
                }

                return false;
            });
        };
        $text = function (array $item, array $row) {
            $other = $this->plain($row['text']);

            // Texts are cut at different lengths
            return $item['text'] !== '' && $other !== '' && (str_starts_with($item['text'], $other) || str_starts_with($other, $item['text']));
        };
        $rows = $drop($rows, $text);

        return $drop($rows, fn (array $item, array $row) => $item['text'] === '' || $this->plain($row['text']) === ''
            || ($item['iban'] !== '' && $item['iban'] === $this->iban($row['iban'])))->values();
    }

    private function add(FinanceAccount $account, array $row): void
    {
        $statement = Statement::create([
            'finance_account_id' => $account->id,
            'club_id' => $account->club_id,
            'identifier' => md5('bank-' . Str::uuid()),
            'date' => $row['date'],
            'statement_type' => 'individual',
        ]);
        Transaction::create([
            'statement_id' => $statement->id,
            'title' => Str::limit(trim((string) $row['kind']) ?: trim((string) $row['name']) ?: 'Umsatz', 250, ''),
            'description' => Str::limit(trim((string) $row['text']), 250, ''),
            'gvc' => ctype_digit((string) $row['gvc']) && (int) $row['gvc'] < 1000 ? (int) $row['gvc'] : null,
            'bank_iban' => $this->iban($row['iban']) ?: null,
            'bank_account_holder' => Str::limit(trim((string) $row['name']), 250, '') ?: null,
            'currency' => 'EUR',
            'amount' => $row['cents'] / 100,
            'valued_at' => $row['valued'],
            'booked_at' => $row['date'],
        ]);
    }

    private function iban(?string $value): string
    {
        return strtoupper(preg_replace('/\s+/', '', (string) $value));
    }

    private function plain(?string $value): string
    {
        // Long enough to tell payments apart, short enough for the 250 characters stored
        return substr(preg_replace('/[^a-z0-9]+/', '', Str::lower(Str::ascii((string) $value, 'de'))), 0, 200);
    }
}
