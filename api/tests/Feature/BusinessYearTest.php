<?php

namespace Tests\Feature;

use App\Models\Club;
use App\Models\FinanceAccount;
use App\Models\Member;
use App\Models\Membership;
use App\Models\MembershipType;
use App\Models\PaymentPeriod;
use App\Models\Receipt;
use App\Models\Statement;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class BusinessYearTest extends TestCase
{
    use DatabaseTransactions;

    private const URL = '/api/v1/tools/business-year';

    private Club $club;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo('2027-01-15 12:00:00');
        $this->club = Club::factory()->create();
        setPermissionsTeamId($this->club);
        $user = User::factory()->create();
        $user->assignRole('club admin');
        $this->actingAs($user);
    }

    private function receipt(string $type, float $amount, string $date, ?Club $club = null): Receipt
    {
        return Receipt::factory()->create(['club_id' => ($club ?? $this->club)->id, 'receipt_type' => $type, 'amount' => $amount, 'booking_date' => $date]);
    }

    private function membership(MembershipType $type, PaymentPeriod $period, array $values): Membership
    {
        return Membership::factory()->create($values + ['club_id' => $this->club->id, 'membership_type_id' => $type->id, 'payment_period_id' => $period->id,
            'status' => 'active', 'started_at' => '2020-01-01', 'ended_at' => null, 'voluntary_contribution' => 0]);
    }

    public function test_every_year_only_has_its_own_receipts(): void
    {
        $this->receipt('income', 100, '2026-12-31 22:59:00');
        // Midnight of 1 January in Germany
        $this->receipt('income', 20, '2026-12-31 23:00:00');
        $this->receipt('expense', 7.5, '2027-01-02');
        $this->receipt('expense', 50, '2024-05-01');
        $this->receipt('income', 999, '2020-01-02', Club::factory()->create());

        $this->getJson(self::URL)->assertOk()->assertJsonPath('current', 2027)->assertJsonPath('first', 2024)
            ->assertJsonPath('sums.2027', ['income' => 2000, 'expense' => 750])->assertJsonPath('sums.2026', ['income' => 10000, 'expense' => 0]);
        $this->getJson(self::URL . '?year=2024')->assertOk()->assertJsonPath('sums.2024.expense', 5000)->assertJsonPath('fees', null);
        $this->getJson(self::URL . '?year=abc')->assertUnprocessable();
    }

    public function test_statements_can_be_limited_to_a_year(): void
    {
        $account = FinanceAccount::factory()->create(['club_id' => $this->club->id]);
        foreach (['2026-12-31 12:00:00', '2027-01-01 00:00:00'] as $date) {
            Statement::factory()->create(['club_id' => $this->club->id, 'finance_account_id' => $account->id, 'date' => $date]);
        }
        $list = fn (int $year) => $this->withHeader('Accept', 'application/vnd.api+json')
            ->get('/api/v1/statements?' . http_build_query(['filter' => ['date' => ['from' => ($year - 1) . '-12-31 23:00:00', 'to' => "$year-12-31 22:59:59"]]]))->assertOk()->json('data');
        $this->assertCount(1, $list(2026));
        $this->assertCount(1, $list(2027));
        $this->assertCount(0, $list(2025));
    }

    public function test_fees_of_everyone_who_pays_this_year(): void
    {
        $type = MembershipType::factory()->create(['club_id' => $this->club->id, 'monthly_fee' => 75, 'fee_months' => 12]);
        $yearly = PaymentPeriod::factory()->create(['rrule' => 'FREQ=YEARLY;INTERVAL=1', 'first_date' => '2025-02-01']);
        $pays = $this->membership($type, $yearly, []);
        $waived = $this->membership($type, $yearly, ['fee_waived_year' => 2027]);
        $before = $this->membership($type, $yearly, ['fee_waived_year' => 2026]);
        $this->membership($type, $yearly, ['status' => 'inactive']);
        $this->membership($type, $yearly, ['status' => 'applied']);
        $this->membership($type, $yearly, ['started_at' => '2028-01-01']);
        $leaves = $this->membership($type, $yearly, ['status' => 'cancelled', 'ended_at' => '2027-12-31']);
        $this->membership($type, $yearly, ['status' => 'cancelled', 'ended_at' => '2027-01-20']);

        $fees = $this->getJson(self::URL)->assertOk()->assertJsonPath('fees.next', '2027-02-01')->json('fees.list');
        $this->assertEquals([$pays->id => 7500, $waived->id => 0, $before->id => 7500, $leaves->id => 7500], array_column($fees, 'cents', 'id'));
        $this->assertSame([true], array_values(array_unique(array_column($fees, 'yearly'))));
    }

    public function test_only_with_access_to_the_tools(): void
    {
        $this->actingAs(User::factory()->create());
        $this->getJson(self::URL)->assertForbidden();
    }
}
