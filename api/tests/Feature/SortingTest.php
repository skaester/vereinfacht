<?php

namespace Tests\Feature;

use App\Models\ChangeLog;
use App\Models\Club;
use App\Models\Division;
use App\Models\FinanceContact;
use App\Models\Member;
use App\Models\Membership;
use App\Models\MembershipType;
use App\Models\Receipt;
use App\Models\Statement;
use App\Models\Transaction;
use App\Models\FinanceAccount;
use App\Models\User;
use App\Support\AgeClass;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class SortingTest extends TestCase
{
    private Club $club;

    protected function setUp(): void
    {
        parent::setUp();
        $this->club = Club::factory()->create();
        setPermissionsTeamId($this->club);
        $this->actingAs(User::factory()->create()->assignRole('club admin'));
    }

    /** @return list<int> */
    private function ids(string $resource, string $sort): array
    {
        return array_map('intval', array_column($this->jsonApi()->expects($resource)->sort($sort)->get("/api/v1/$resource")->assertOk()->json('data'), 'id'));
    }

    private function type(string $title, float $fee, int $months): MembershipType
    {
        $type = MembershipType::factory()->create(['club_id' => $this->club->id, 'monthly_fee' => $fee, 'fee_months' => $months]);
        $type->setTranslations('title', ['de' => $title])->save();

        return $type;
    }

    private function member(string $name, ?MembershipType $type, array $data = [], array $membership = []): Member
    {
        $member = Member::factory()->create(['club_id' => $this->club->id, 'first_name' => $name, 'last_name' => 'Muster', 'gender' => 'male', ...$data]);
        if ($type) {
            $own = Membership::factory()->create(['club_id' => $this->club->id, 'membership_type_id' => $type->id, 'owner_member_id' => $member->id, 'status' => 'active', 'voluntary_contribution' => null, ...$membership]);
            $member->forceFill(['membership_id' => $own->id])->save();
        }

        return $member;
    }

    public function test_every_column_works_in_both_directions(): void
    {
        $columns = [
            'members' => ['fullName', 'memberNumber', 'startedAt', 'type', 'status', 'ageClass', 'huntingLicense', 'weaponLicense', 'divisions'],
            'memberships' => ['fullName', 'memberNumber', 'membershipType', 'startedAt', 'fee', 'email', 'status'],
            'receipts' => ['receiptType', 'referenceNumber', 'bookingDate', 'status', 'media', 'financeContact', 'transactions', 'amount'],
            'statements' => ['title', 'statementType', 'date', 'status', 'financeAccount', 'amount'],
            'finance-contacts' => ['contactType', 'fullName', 'companyName', 'city', 'email'],
            'divisions' => ['title', 'membershipTypes'],
            'membership-types' => ['title', 'description', 'monthlyFee', 'sortOrder'],
            'tax-accounts' => ['accountNumber', 'description'],
        ];
        $this->member('Anna', $this->type('Aktiv', 10, 1));
        foreach ($columns as $resource => $names) {
            foreach ($names as $name) {
                $this->assertSame(count($this->ids($resource, $name)), count($this->ids($resource, "-$name")), "$resource $name");
            }
        }
    }

    public function test_members_and_memberships_by_their_columns(): void
    {
        $year = AgeClass::today()->year;
        $yearly = $this->type('passiv', 60, 12);
        $monthly = $this->type('Aktiv', 10, 1);
        $a = $this->member('Anna', $yearly, ['birthday' => ($year - 55) . '-03-01', 'email' => 'z@example.org'], ['status' => 'cancelled']);
        $b = $this->member('Bernd', $monthly, ['birthday' => ($year - 16) . '-03-01', 'email' => null], ['status' => 'applied']);
        $c = $this->member('Carla', $yearly, ['birthday' => null, 'email' => 'B@example.org'], ['status' => 'active']);
        [$archery, $trap] = [Division::create(['title' => ['de' => 'Bogen'], 'club_id' => $this->club->id]), Division::create(['title' => ['de' => 'Trap'], 'club_id' => $this->club->id])];
        $a->divisions()->sync([$trap->id]);
        $c->divisions()->sync([$trap->id, $archery->id]);

        $this->assertSame([$b->id, $a->id, $c->id], $this->ids('members', 'type'));
        $this->assertSame([$a->id, $c->id, $b->id], $this->ids('members', '-type'));
        $this->assertSame([$c->id, $b->id, $a->id], $this->ids('members', 'status'));
        // Without a birthday or a division somebody always comes last
        $this->assertSame([$b->id, $a->id, $c->id], $this->ids('members', 'ageClass'));
        $this->assertSame([$a->id, $b->id, $c->id], $this->ids('members', '-ageClass'));
        $this->assertSame([$c->id, $a->id, $b->id], $this->ids('members', 'divisions'));
        $this->assertSame([$a->id, $c->id, $b->id], $this->ids('members', '-divisions'));

        [$first, $second, $third] = [$a->fresh()->membership_id, $b->fresh()->membership_id, $c->fresh()->membership_id];
        // 10 € a month are more than 60 € a year
        $this->assertSame([$first, $third, $second], $this->ids('memberships', 'fee'));
        $this->assertSame([$second, $first, $third], $this->ids('memberships', '-fee'));
        $this->assertSame([$third, $first, $second], $this->ids('memberships', 'email'));
        $this->assertSame([$first, $third, $second], $this->ids('memberships', '-email'));
        $this->assertSame([$third, $second, $first], $this->ids('memberships', 'status'));
        $this->assertSame([$second, $first, $third], $this->ids('memberships', 'membershipType'));
    }

    public function test_the_order_does_not_reveal_what_somebody_must_not_see(): void
    {
        $this->member('Anna', $this->type('Passiv', 10, 1), [], ['status' => 'cancelled']);
        $this->member('Bernd', $this->type('Aktiv', 10, 1), [], ['status' => 'active']);
        $names = $this->ids('members', 'fullName');
        Role::create(['name' => 'leser', 'guard_name' => 'web'])->givePermissionTo(['view clubs', 'view members']);
        $this->actingAs(User::factory()->create()->assignRole('leser'));

        foreach (['type', '-type', 'status', '-status', 'weaponLicense', '-weaponLicense'] as $sort) {
            $this->assertSame($names, $this->ids('members', $sort), $sort);
        }
    }

    public function test_finances_by_their_columns(): void
    {
        $account = FinanceAccount::factory()->create(['club_id' => $this->club->id]);
        $make = fn () => Statement::factory()->create(['club_id' => $this->club->id, 'finance_account_id' => $account->id]);
        [$one, $two] = [$make(), $make()];
        $receipt = Receipt::factory()->create(['club_id' => $this->club->id, 'reference_number' => 'b']);
        $other = Receipt::factory()->create(['club_id' => $this->club->id, 'reference_number' => 'A']);
        Transaction::factory()->create(['statement_id' => $one->id, 'receipt_id' => $receipt->id, 'title' => 'zuletzt', 'bank_account_holder' => null, 'amount' => 5]);
        Transaction::factory()->create(['statement_id' => $two->id, 'receipt_id' => null, 'title' => 'x', 'bank_account_holder' => 'Anfang', 'amount' => 20]);

        $this->assertSame([$two->id, $one->id], $this->ids('statements', 'title'));
        $this->assertSame([$two->id, $one->id], $this->ids('statements', 'status'));
        $this->assertSame([$one->id, $two->id], $this->ids('statements', 'amount'));
        $this->assertSame([$other->id, $receipt->id], $this->ids('receipts', 'referenceNumber'));
        $this->assertSame([$other->id, $receipt->id], $this->ids('receipts', 'transactions'));
        $this->assertSame([$receipt->id, $other->id], $this->ids('receipts', '-status'));

        $company = FinanceContact::factory()->create(['club_id' => $this->club->id, 'company_name' => 'Zoo', 'first_name' => '', 'last_name' => '']);
        $person = FinanceContact::factory()->create(['club_id' => $this->club->id, 'company_name' => null, 'first_name' => 'Max', 'last_name' => 'Muster']);
        foreach (['fullName', '-fullName'] as $sort) {
            $this->assertSame([$person->id, $company->id], $this->ids('finance-contacts', $sort));
        }
        $this->assertSame([$company->id, $person->id], $this->ids('finance-contacts', '-companyName'));
    }

    public function test_change_log_by_its_columns(): void
    {
        foreach ([['city', 'b', 'x'], ['birthday', null, 'y'], ['email', 'A', 'z']] as [$field, $old, $new]) {
            ChangeLog::add($this->club->id, null, $field, $old, $new);
        }
        $fields = fn (string $query) => array_column($this->getJson("/api/v1/change-log?$query")->assertOk()->json('entries'), 'field');

        $this->assertSame(['email', 'birthday', 'city'], $fields(''));
        $this->assertSame(['city', 'birthday', 'email'], $fields('sort=when'));
        $this->assertSame(['email', 'city', 'birthday'], $fields('sort=old'));
        $this->assertSame(['city', 'email', 'birthday'], $fields('sort=-old'));
        $this->assertSame(['email', 'birthday', 'city'], $fields('sort=-new'));
        // The order of the German names: E-Mail, Geburtstag, Ort
        $this->assertSame(['city', 'birthday', 'email'], $fields('sort=-field&fields=email,birthday,city'));
        $this->assertSame(['email', 'birthday', 'city'], $fields('sort=who'));
        $this->getJson('/api/v1/change-log?sort=id')->assertStatus(422);
        $this->getJson("/api/v1/change-log?sort=field&fields=a'b")->assertStatus(422);
    }
}
