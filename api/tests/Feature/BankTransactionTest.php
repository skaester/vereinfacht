<?php

namespace Tests\Feature;

use App\Models\Club;
use App\Models\FinanceAccount;
use App\Models\Statement;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class BankTransactionTest extends TestCase
{
    use DatabaseTransactions;

    private const URL = '/api/v1/tools/bank-transactions';

    private Club $club;

    private FinanceAccount $account;

    protected function setUp(): void
    {
        parent::setUp();
        $this->club = Club::factory()->create();
        setPermissionsTeamId($this->club);
        $this->account = $this->account($this->club);
        $user = User::factory()->create();
        $user->assignRole('club admin');
        $this->actingAs($user);
    }

    private function account(Club $club): FinanceAccount
    {
        return FinanceAccount::factory()->create(['club_id' => $club->id, 'iban' => 'DE89 3704 0044 0532 0130 00', 'account_type' => 'bank_account', 'starts_at' => '2026-01-01', 'initial_balance' => 100]);
    }

    private function row(array $values = []): array
    {
        return $values + ['date' => '2026-03-02', 'valued' => '2026-03-02', 'cents' => 7500, 'iban' => 'DE02120300000000202051', 'name' => 'Erika Muster', 'kind' => 'GUTSCHRIFT', 'text' => 'Beitrag 2026 Nr. 12', 'gvc' => '166'];
    }

    private function send(array ...$rows)
    {
        return $this->postJson(self::URL, ['account' => $this->account->id, 'rows' => $rows])->assertCreated();
    }

    public function test_transactions_are_added_once(): void
    {
        $this->getJson(self::URL)->assertOk()->assertJsonCount(1)->assertJsonPath('0.iban', 'DE89370400440532013000');
        $twin = $this->row(['text' => 'Beitrag 2026 Nr. 13']);
        // Two equal payments of one day are two payments
        $rows = [$this->row(), $this->row(), $twin, $this->row(['cents' => -1250, 'iban' => null, 'text' => null]), $this->row(['date' => '2025-12-30', 'valued' => '2025-12-30'])];
        $this->send(...$rows)->assertExactJson(['added' => 4, 'known' => 0, 'before' => 1]);
        $this->send(...$rows)->assertExactJson(['added' => 0, 'known' => 4, 'before' => 1]);
        $this->send(...[...$rows, $this->row()])->assertExactJson(['added' => 1, 'known' => 4, 'before' => 1]);
        $this->assertEquals(100 + 4 * 75 - 12.5, $this->account->fresh()->getCurrentBalance());

        $item = Transaction::withoutGlobalScopes()->where('description', 'Beitrag 2026 Nr. 13')->sole();
        $this->assertSame(['DE02120300000000202051', 'Erika Muster', 166, '2026-03-02'], [$item->bank_iban, $item->bank_account_holder, $item->gvc, $item->booked_at->format('Y-m-d')]);
        $this->assertStringStartsWith('enc:', $item->getRawOriginal('bank_iban'));
        $this->getJson('/api/v1/tools/transactions')->assertOk();
    }

    public function test_transactions_from_a_file_are_recognized(): void
    {
        $statement = fn (string $type) => Statement::create(['finance_account_id' => $this->account->id, 'club_id' => $this->club->id, 'identifier' => uniqid(), 'date' => '2026-03-02', 'statement_type' => $type]);
        $add = fn (Statement $to, array $values) => Transaction::create($values + ['statement_id' => $to->id, 'title' => 'X', 'currency' => 'EUR', 'booked_at' => '2026-03-02', 'valued_at' => '2026-03-02']);
        $add($statement('individual'), ['amount' => 75, 'description' => 'SVWZ+Beitrag 2026', 'bank_iban' => 'DE02120300000000202051']);
        $add($statement('individual'), ['amount' => 20, 'description' => 'Spende', 'booked_at' => null]);
        $collective = $statement('collective');
        $add($collective, ['amount' => 30, 'description' => 'A']);
        $add($collective, ['amount' => 40, 'description' => 'B']);

        $this->send($this->row(), $this->row(['cents' => 2000, 'iban' => null, 'text' => 'SPENDE für die Jugend']), $this->row(['cents' => 7000, 'text' => 'Sammler']), $this->row(['date' => '2026-03-03', 'valued' => '2026-03-03']))
            ->assertExactJson(['added' => 1, 'known' => 3, 'before' => 0]);
    }

    public function test_only_the_own_club_and_enough_rights(): void
    {
        $foreign = $this->account(Club::factory()->create());
        $this->postJson(self::URL, ['account' => $foreign->id, 'rows' => [$this->row()]])->assertNotFound();
        $this->postJson(self::URL, ['account' => $this->account->id, 'rows' => [$this->row(['date' => 'x'])]])->assertUnprocessable();
        $user = User::factory()->create();
        $this->actingAs($user)->getJson(self::URL)->assertForbidden();
        $this->postJson(self::URL, ['account' => $this->account->id, 'rows' => []])->assertForbidden();
        $this->assertSame(0, Statement::withoutGlobalScopes()->where('finance_account_id', $this->account->id)->count());
    }
}
