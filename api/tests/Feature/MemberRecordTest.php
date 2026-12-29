<?php

namespace Tests\Feature;

use App\Models\Club;
use App\Models\Member;
use App\Models\Membership;
use App\Models\MembershipType;
use App\Models\PaymentPeriod;
use App\Models\User;
use App\Support\AgeClass;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class MemberRecordTest extends TestCase
{
    private Club $club;

    private MembershipType $type;

    private PaymentPeriod $period;

    protected function setUp(): void
    {
        parent::setUp();
        $this->club = Club::factory()->create();
        $this->type = MembershipType::factory()->create(['club_id' => $this->club->id, 'admission_fee' => 20, 'monthly_fee' => 75, 'fee_months' => 12]);
        $this->type->setTranslations('title', ['de' => 'Aktiv'])->save();
        $this->period = PaymentPeriod::create(['rrule' => 'FREQ=YEARLY;INTERVAL=1', 'first_date' => '2027-01-15']);
        $this->club->paymentPeriods()->sync([$this->period->id]);
    }

    private function user(string $role = 'club admin'): User
    {
        setPermissionsTeamId($this->club);

        return User::factory()->create()->assignRole($role);
    }

    private function data(array $more = []): array
    {
        return [
            'firstName' => 'Erika', 'lastName' => 'Muster', 'gender' => 'female', 'birthday' => '1980-05-01', 'hasHuntingLicense' => true, 'hasYellowWeaponLicense' => false,
            'membershipType' => $this->type->id, 'paymentPeriod' => $this->period->id, 'membershipStatus' => 'active', 'startedAt' => '2026-12-01',
            'endedAt' => null, 'bankAccountHolder' => '', 'bankIban' => 'DE02 1203 0000 0000 2020 51', ...$more,
        ];
    }

    private function store(array $more = [], string $path = '')
    {
        return $this->actingAs($this->user())->postJson("/api/v1/member-records$path", $this->data($more));
    }

    private function member(int $id): Member
    {
        return Member::withoutGlobalScopes()->findOrFail($id);
    }

    public function test_weapon_card_and_hunting_license_must_be_answered(): void
    {
        $this->store(['hasHuntingLicense' => null, 'hasYellowWeaponLicense' => null])->assertUnprocessable()->assertJsonValidationErrors(['hasHuntingLicense', 'hasYellowWeaponLicense']);
        $id = $this->store(['hasYellowWeaponLicense' => true])->assertOk()->json('id');
        $this->assertTrue(\App\Models\WeaponLicense::where('member_id', $id)->sole()->is_yellow);
        $user = $this->user();
        $user->assignRole(\Spatie\Permission\Models\Role::findOrCreate('super admin', 'web'));
        $this->actingAs($user);
        \Filament\Facades\Filament::setCurrentPanel('admin');
        \Filament\Facades\Filament::setTenant($this->club);
        \Filament\Facades\Filament::bootCurrentPanel();
        $form = ['first_name' => 'Pia', 'last_name' => 'Panel', 'membership_id' => $this->member($id)->membership_id];
        $page = fn (array $data) => \Livewire\Livewire::test(\App\Filament\Resources\Members\Pages\CreateMember::class)->fillForm($data)->call('create');
        $page($form)->assertHasFormErrors(['has_hunting_license', 'has_yellow_weapon_license']);
        $page([...$form, 'has_hunting_license' => 0, 'has_yellow_weapon_license' => 1])->assertHasNoFormErrors();
        $pia = Member::withoutGlobalScopes()->where('last_name', 'Panel')->sole();
        $this->assertGreaterThan($this->member($id)->member_number, $pia->member_number);
        $this->assertSame([false, 1], [$pia->has_hunting_license, \App\Models\WeaponLicense::where('member_id', $pia->id)->where('club_id', $this->club->id)->count()]);

        // Later changes have their own page
        $this->store(['hasYellowWeaponLicense' => null], "/$id")->assertOk();
        $card = fn () => \App\Models\WeaponLicense::where('member_id', $id)->sole()->card();
        $this->assertSame('yellow', $card());
        $this->store(['weaponCard' => 'yes'], "/$id")->assertOk();
        $this->assertSame('yes', $card());
        $this->store(['weaponCard' => 'no'], "/$id")->assertOk();
        $this->assertSame('no', $card());
        $this->store()->assertOk();
        $this->assertSame(2, \App\Models\WeaponLicense::where('club_id', $this->club->id)->count());
    }

    public function test_supervisors_are_kept_with_their_dates(): void
    {
        $id = $this->store(['isRangeSupervisor' => true, 'supervisorIssuedAt' => '2024-03-01', 'supervisorValidUntil' => '2029-03-01'])->assertOk()->json('id');
        $this->assertSame([true, '2024-03-01', '2029-03-01'], [$this->member($id)->is_range_supervisor, $this->member($id)->supervisor_issued_at->format('Y-m-d'), $this->member($id)->supervisor_valid_until->format('Y-m-d')]);
        $this->store(['supervisorIssuedAt' => '2024-03-01', 'supervisorValidUntil' => '2023-03-01'], "/$id")->assertUnprocessable()->assertJsonValidationErrors('supervisorValidUntil');
        // Turned off by mistake nothing is lost
        $this->store(['isRangeSupervisor' => false], "/$id")->assertOk();
        $this->assertSame([false, '2024-03-01'], [$this->member($id)->is_range_supervisor, $this->member($id)->supervisor_issued_at->format('Y-m-d')]);
    }

    public function test_options_tell_whether_the_club_uses_divisions(): void
    {
        $member = $this->member($this->store()->json('id'));
        $uses = fn () => $this->actingAs($this->user())->getJson('/api/v1/member-records/options')->assertOk()->json('usesDivisions');
        $this->assertFalse($uses());
        $division = \App\Models\Division::withoutGlobalScopes()->forceCreate(['title' => 'Trap', 'club_id' => $this->club->id]);
        $this->assertFalse($uses());
        $member->divisions()->withoutGlobalScopes()->attach($division->id);
        $this->assertTrue($uses());
    }

    public function test_member_and_membership_are_saved_together(): void
    {
        $id = $this->store()->assertOk()->json('id');
        $member = $this->member($id);
        $this->assertTrue($member->has_hunting_license);
        $this->assertSame([$id, 'Erika Muster', 'DE02120300000000202051', 'active', 'open'], [
            $member->membership->owner_member_id, $member->membership->bank_account_holder, $member->membership->bank_iban,
            $member->membership->status, $member->membership->admission_fee_state,
        ]);

        $this->store(['firstName' => 'Eva', 'bankAccountHolder' => 'Karl Muster', 'waiveAdmissionFee' => true, 'admissionFeeNote' => 'Aktion'], "/$id")->assertOk();
        $member = $this->member($id);
        $this->assertSame(['Eva', 'Karl Muster', 'waived', 'Aktion'], [$member->first_name, $member->membership->bank_account_holder, $member->membership->admission_fee_state, $member->membership->admission_fee_note]);
        $this->assertSame(1, Membership::withoutGlobalScopes()->count());

        // A fee that has been collected cannot be waived any more
        DB::table('memberships')->update(['admission_fee_state' => 'collected']);
        $this->store(['waiveAdmissionFee' => true], "/$id")->assertOk();
        $this->assertSame('collected', $this->member($id)->membership->admission_fee_state);

        $this->store(['lastName' => '', 'bankIban' => 'DE02120300000000202052', 'membershipStatus' => 'x'])->assertUnprocessable()
            ->assertJsonValidationErrors(['lastName', 'bankIban', 'membershipStatus']);
        $this->store(['membershipStatus' => 'deceased'], "/$id")->assertUnprocessable()->assertJsonValidationErrors(['endedAt']);
    }

    public function test_status_of_the_membership_decides_about_the_member(): void
    {
        $id = $this->store()->json('id');
        foreach ([['inactive', null, 'active'], ['applied', null, 'inactive'], ['cancelled', '2099-12-31', 'active'], ['cancelled', '2026-12-01', 'inactive'], ['deceased', '2026-12-05', 'inactive'], ['active', null, 'active']] as [$status, $end, $expected]) {
            $this->store(['membershipStatus' => $status, 'endedAt' => $end], "/$id")->assertOk();
            $this->assertSame($expected, $this->member($id)->status, "$status $end");
            $this->assertSame($status === 'active', $this->member($id)->age_class !== null, $status);
        }
    }

    public function test_applications_become_active_on_the_day_of_the_debit(): void
    {
        $id = $this->store(['membershipStatus' => 'applied'])->json('id');
        $membership = $this->member($id)->membership_id;
        $user = $this->user();
        $today = AgeClass::today();
        $send = fn (array $item) => $this->actingAs($user)->postJson('/api/v1/tools/memberships', ['items' => [['id' => $membership, ...$item]]])->assertOk();

        $send(['admission' => 'collected', 'activate_on' => $today->copy()->addDays(5)->toDateString()]);
        $this->assertSame(['applied', 'collected'], [$this->member($id)->membership->status, $this->member($id)->membership->admission_fee_state]);
        $send(['admission' => 'open', 'activate_on' => null]);
        Carbon::setTestNow(now()->addDays(6));
        $this->actingAs($user)->getJson('/api/v1/tools/access')->assertOk();
        $this->assertSame('applied', $this->member($id)->membership->status);

        Carbon::setTestNow();
        $send(['activate_on' => $today->copy()->addDays(5)->toDateString()]);
        Carbon::setTestNow(now()->addDays(6));
        $this->actingAs($user)->getJson('/api/v1/tools/access')->assertOk();
        $this->assertSame(['active', 'active'], [$this->member($id)->membership->status, $this->member($id)->status]);
        Carbon::setTestNow();
    }

    public function test_numbers_are_never_given_twice(): void
    {
        [$first, $second, $third] = [$this->store()->json('id'), $this->store()->json('id'), $this->store()->json('id')];
        $this->assertSame([1, 2, 3], array_map(fn ($id) => $this->member($id)->member_number, [$first, $second, $third]));

        $user = $this->user();
        $this->actingAs($user)->jsonApi()->delete("/api/v1/members/$third")->assertNoContent();
        $this->assertSame(2, Membership::withoutGlobalScopes()->count());
        $this->assertSame(4, $this->member($fourth = $this->store()->json('id'))->member_number);

        $number = fn (array $data) => $this->actingAs($user)->postJson("/api/v1/member-records/$fourth/number", $data);
        $number(['number' => 3])->assertOk()->assertJson(['number' => 4, 'former' => true, 'other' => null]);
        $number(['number' => 1])->assertOk()->assertJson(['number' => 4, 'former' => false, 'other' => ['id' => $first, 'name' => 'Erika Muster']]);
        $number(['number' => 1, 'confirm' => true])->assertUnprocessable();
        $number(['number' => 1, 'confirm' => true, 'from' => $first])->assertOk()->assertJson(['number' => 1]);
        $this->assertSame([5, 2, 1], array_map(fn ($id) => $this->member($id)->member_number, [$first, $second, $fourth]));

        $this->expectException(\Illuminate\Database\QueryException::class);
        DB::table('members')->where('id', $second)->update(['member_number' => 1]);
    }

    public function test_statistics_count_everybody_once(): void
    {
        $year = AgeClass::today()->year;
        $passive = MembershipType::factory()->create(['club_id' => $this->club->id]);
        $this->store();
        $this->store(['gender' => 'male', 'membershipType' => $passive->id, 'hasHuntingLicense' => false]);
        $this->store(['birthday' => ($year - 20) . '-12-31']);
        $this->store(['birthday' => ($year - 21) . '-01-01', 'gender' => 'other']);
        $this->store(['membershipStatus' => 'inactive']);

        $result = $this->actingAs($this->user())->getJson('/api/v1/member-records/statistics')->assertOk()->json('rows');
        $this->assertSame(['men' => 1, 'women' => 1, 'juniors' => 1, 'other' => 1, 'total' => 4, 'license' => 3], array_map(fn ($row) => $row['total'], $result));
        $this->assertSame(['active' => 4, 'passive' => 0, 'total' => 4], $result['total']);
    }

    public function test_search_and_status_filter(): void
    {
        $this->store(['firstName' => 'Jürgen', 'lastName' => 'Müller']);
        $this->store(['firstName' => 'Anna', 'lastName' => 'Schmidt', 'membershipStatus' => 'inactive']);
        $user = $this->user();
        $find = fn (string $resource, array $filter) => $this->actingAs($user)->jsonApi()->expects($resource)->filter($filter)->get("/api/v1/$resource")->assertOk()->json('data');

        foreach (['mül' => 1, 'müller jür' => 1, '2' => 1, '0002' => 1, 'anna müller' => 0, '%' => 0, '' => 2] as $text => $count) {
            $this->assertCount($count, $find('members', $text === '' ? [] : ['query' => (string) $text]), "members $text");
            $this->assertCount($count, $find('memberships', $text === '' ? [] : ['query' => (string) $text]), "memberships $text");
        }
        $this->assertCount(1, $find('members', ['membershipStatus' => 'inactive,deceased']));
    }

    public function test_permissions_and_other_clubs(): void
    {
        $id = $this->store()->json('id');
        $treasurer = $this->user('club treasurer');
        $this->actingAs($treasurer)->getJson('/api/v1/member-records/statistics')->assertOk();
        $this->actingAs($treasurer)->getJson('/api/v1/tools/finances?from=2026-01-01&to=2026-12-31')->assertOk()->assertJson(['receipts' => [], 'transactions' => []]);

        $other = Club::factory()->create();
        setPermissionsTeamId($other);
        $stranger = User::factory()->create()->assignRole('club admin');
        $this->actingAs($stranger)->postJson("/api/v1/member-records/$id", $this->data())->assertNotFound();
        $this->actingAs($stranger)->postJson('/api/v1/member-records', $this->data())->assertUnprocessable();
        $this->actingAs($stranger)->postJson("/api/v1/member-records/$id/number", ['number' => 9, 'confirm' => true])->assertNotFound();
        $this->actingAs($stranger)->postJson('/api/v1/tools/memberships', ['items' => [['id' => $this->member($id)->membership_id, 'admission' => 'waived']]])->assertOk();
        $this->assertSame('open', $this->member($id)->membership->admission_fee_state);
        $this->actingAs($this->club)->postJson('/api/v1/member-records', $this->data())->assertForbidden();
    }

    public function test_recently_imported_members_may_still_pay_the_admission_fee(): void
    {
        $id = $this->store()->json('id');
        $membership = $this->member($id)->membership_id;
        $user = $this->user();
        $send = fn (string $state) => $this->actingAs($user)->postJson('/api/v1/tools/memberships', ['items' => [['id' => $membership, 'admission' => $state]]])->assertOk()->json("admission.$membership");
        $import = fn (string $start) => DB::table('memberships')->update(['admission_fee_state' => 'done', 'started_at' => $start]);
        $today = AgeClass::today();

        $import($today->copy()->subYears(3)->toDateString());
        $this->assertSame('done', $send('open'));

        $import($today->copy()->subMonths(2)->toDateString());
        $this->assertSame('done', $send('collected'));
        $this->assertSame('open', $send('open'));
        $this->assertSame('collected', $send('collected'));

        // Juniors never pay it
        $import($today->copy()->subMonths(2)->toDateString());
        DB::table('members')->where('id', $id)->update(['birthday' => $today->copy()->subYears(15)->toDateString()]);
        $this->assertSame('exempt', $send('open'));
    }

    public function test_blank_rich_texts_count_as_empty(): void
    {
        $this->club->replaceTranslations('apply_title', ['de' => '<p></p>'])->save();
        $this->assertEmpty($this->club->fresh()->apply_title);
        $this->club->setTranslation('apply_title', 'de', '<p>Mach mit</p>')->save();
        $this->assertSame('<p>Mach mit</p>', $this->club->fresh()->apply_title);
    }
}
