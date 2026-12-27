<?php

namespace Tests\Feature;

use App\Models\Club;
use App\Models\Member;
use App\Models\Membership;
use App\Models\MembershipType;
use App\Models\PaymentPeriod;
use App\Models\User;
use App\Support\MailSettings;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class JuniorMembersTest extends TestCase
{
    private Club $club;

    private PaymentPeriod $period;

    /** @var array<string, MembershipType> */
    private array $types = [];

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-31 12:00:00');
        $this->club = Club::factory()->create();
        foreach (['Aktives Mitglied', 'Junioren - U21', 'Passives Mitglied'] as $title) {
            $this->types[$title[0]] = MembershipType::factory()->create(['club_id' => $this->club->id, 'admission_fee' => 20]);
            $this->types[$title[0]]->setTranslations('title', ['de' => $title])->save();
        }
        $this->types['J']->update(['age_limit' => 21, 'next_type_id' => $this->types['A']->id]);
        $this->period = PaymentPeriod::create(['rrule' => 'FREQ=YEARLY;INTERVAL=1', 'first_date' => '2027-02-01']);
        $this->club->paymentPeriods()->sync([$this->period->id]);
    }

    protected function tearDown(): void
    {
        MailSettings::forget();
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function admin(): User
    {
        setPermissionsTeamId($this->club);

        return User::factory()->create()->assignRole('club admin');
    }

    private function add(string $type, int $born, string $start = '2024-05-01', array $more = []): Membership
    {
        $id = $this->actingAs($this->admin())->postJson('/api/v1/member-records', [
            'firstName' => 'Kim', 'lastName' => "Muster$born", 'gender' => 'male', 'birthday' => "$born-12-30", 'hasHuntingLicense' => false,
            'membershipType' => $this->types[$type]->id, 'paymentPeriod' => $this->period->id, 'membershipStatus' => 'active', 'startedAt' => $start, ...$more,
        ])->assertOk()->json('id');

        return Member::withoutGlobalScopes()->findOrFail($id)->membership;
    }

    public function test_juniors_move_on_first_of_january(): void
    {
        $grown = $this->add('J', 2006, more: ['notes' => 'Trainer']);
        $junior = $this->add('J', 2007);
        $passive = $this->add('P', 2006);
        $left = $this->add('J', 2000, more: ['membershipStatus' => 'cancelled', 'endedAt' => '2026-06-30']);

        Membership::followDates();
        $this->assertSame($this->types['J']->id, $grown->fresh()->membership_type_id);

        Carbon::setTestNow('2027-01-01 00:30:00');
        Membership::followDates();
        Membership::followDates();
        $this->assertSame([$this->types['A']->id, $this->types['J']->id, $this->types['P']->id, $this->types['J']->id],
            [$grown->fresh()->membership_type_id, $junior->fresh()->membership_type_id, $passive->fresh()->membership_type_id, $left->fresh()->membership_type_id]);
        $this->assertSame("Trainer\nAutomatisch gewechselt am 01.01.2027: „Junioren - U21“ zu „Aktives Mitglied“", $grown->fresh()->notes);
        $this->assertSame('exempt', $grown->fresh()->admission_fee_status);

        $this->actingAs($this->admin())->getJson('/api/v1/member-records/statistics')->assertOk()
            ->assertJsonCount(1, 'moved')->assertJsonPath('moved.0.name', 'Kim Muster2006');
    }

    public function test_only_adults_pay_the_admission_fee(): void
    {
        $state = fn (Membership $membership) => $membership->fresh()->admission_fee_status;
        $this->assertSame('exempt', $state($this->add('A', 2007, '2027-03-01')));
        $this->assertSame('open', $state($this->add('A', 2006, '2027-03-01')));
        $this->assertSame('exempt', $state($this->add('P', 2010)));
        $this->assertSame('waived', $state($this->add('A', 2010, more: ['waiveAdmissionFee' => true])));
    }

    public function test_dashboard_shows_age_classes_for_active_and_passive(): void
    {
        Carbon::setTestNow('2027-03-01 12:00:00');
        $this->add('A', 1980);
        $this->add('J', 2010);
        $this->add('P', 1980, more: ['gender' => 'female']);
        $this->add('P', 1980, more: ['gender' => 'other']);
        $this->add('A', 1950, more: ['membershipStatus' => 'inactive']);

        $answer = $this->actingAs($this->admin())->getJson('/api/v1/member-records/statistics')->assertOk();
        $this->assertSame([
            ['name' => 'Junioren/Juniorinnen II', 'active.male' => 1, 'total' => 1],
            ['name' => 'Herren/Damen II', 'active.male' => 1, 'passive.female' => 1, 'total' => 2],
            ['name' => '', 'passive' => 1, 'total' => 1],
        ], $answer->json('ages'));
        $this->assertSame(4, $answer->json('rows.total.total'));
    }

    public function test_fee_can_be_waived_for_a_year_and_notes_are_found(): void
    {
        $one = $this->add('A', 1980, more: ['notes' => 'IBAN unbekannt']);
        $this->add('A', 1981);
        $admin = $this->admin();
        $this->actingAs($admin)->postJson('/api/v1/tools/memberships', ['items' => [['id' => $one->id, 'fee_waived_year' => 2027]]])->assertOk();
        $this->assertSame(2027, $one->fresh()->fee_waived_year);
        $this->actingAs($admin)->jsonApi()->expects('members')->get('/api/v1/members?filter[hasNotes]=true')->assertOk()->assertJsonCount(1, 'data');

        $this->actingAs($admin)->postJson('/api/v1/member-records/bulk', [
            'area' => 'memberships', 'ids' => [$one->id], 'changes' => ['feeWaivedYear' => null], 'confirm' => true,
        ])->assertOk()->assertJsonPath('saved', 1);
        $this->assertNull($one->fresh()->fee_waived_year);

        $applied = $this->add('A', 1982, more: ['membershipStatus' => 'applied']);
        $this->actingAs($admin)->postJson('/api/v1/tools/memberships', ['items' => [['id' => $applied->id, 'activate' => true]]])->assertOk();
        $this->assertSame('active', $applied->fresh()->status);
    }

    public function test_update_finds_the_junior_type(): void
    {
        DB::table('membership_types')->update(['age_limit' => null, 'next_type_id' => null]);
        $migration = require database_path('migrations/2026_12_29_100000_add_juniors_and_fee_waivers.php');
        (new \ReflectionMethod($migration, 'findJuniors'))->invoke($migration);
        $this->assertSame([21, $this->types['A']->id], [$this->types['J']->fresh()->age_limit, (int) $this->types['J']->fresh()->next_type_id]);
        $this->assertNull($this->types['P']->fresh()->age_limit);

        $this->types['A']->delete();
        $this->assertNull($this->types['J']->fresh()->next_type_id);
    }

    public function test_mail_server_is_stored_encrypted_and_replaces_the_environment(): void
    {
        $before = config('mail.default');
        MailSettings::store(['host' => 'smtp.example.org', 'port' => 465, 'username' => 'verein', 'password' => 'streng-geheim', 'address' => 'verein@example.org', 'name' => 'TSV Muster']);
        $this->assertStringNotContainsString('geheim', file_get_contents(MailSettings::file()));
        $this->assertSame(['smtp', 'smtps', 'verein@example.org'], [config('mail.default'), config('mail.mailers.smtp.scheme'), config('mail.from.address')]);
        MailSettings::forget();
        $this->assertSame($before, config('mail.default'));
    }
}
