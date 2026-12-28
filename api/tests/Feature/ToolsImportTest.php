<?php

namespace Tests\Feature;

use App\Filament\Resources\Roles\RoleResource;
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

class ToolsImportTest extends TestCase
{
    private Club $club;

    private MembershipType $type;

    private PaymentPeriod $period;

    protected function setUp(): void
    {
        parent::setUp();
        $this->club = Club::factory()->create();
        $this->type = MembershipType::factory()->create(['club_id' => $this->club->id]);
        $this->type->setTranslations('title', ['de' => 'Aktiv'])->save();
        $this->period = PaymentPeriod::create(['rrule' => 'FREQ=YEARLY;INTERVAL=1', 'first_date' => '2027-01-15']);
        $this->club->paymentPeriods()->sync([$this->period->id]);
    }

    private function user(string $role = 'club admin'): User
    {
        setPermissionsTeamId($this->club);

        return User::factory()->create()->assignRole($role);
    }

    private function row(array $member = [], array $membership = []): array
    {
        return [
            'member' => ['member_number' => 42, 'first_name' => 'Erika', 'last_name' => 'Muster', 'gender' => 'female', 'birthday' => '1980-05-01', ...$member],
            'membership' => ['type_id' => $this->type->id, 'period_id' => $this->period->id, 'started_at' => '2010-03-01', 'ended_at' => null, 'holder' => 'Karl Muster', 'iban' => 'DE02 1203 0000 0000 2020 51', ...$membership],
        ];
    }

    private function import(array $rows, bool $take = false, ?User $user = null)
    {
        return $this->actingAs($user ?? $this->user())->postJson('/api/v1/tools/import', ['rows' => $rows, 'take' => $take]);
    }

    public function test_new_member_is_created_with_membership_and_other_account_holder(): void
    {
        $result = $this->import([$this->row()])->assertOk()->json('results.0');
        $this->assertTrue($result['ok'], json_encode($result));

        $member = Member::withoutGlobalScopes()->findOrFail($result['id']);
        $this->assertSame(42, $member->member_number);
        $this->assertSame($member->id, $member->membership->owner_member_id);
        $this->assertSame('Karl Muster', $member->membership->bank_account_holder);
        $this->assertSame('DE02120300000000202051', $member->membership->bank_iban);
        $this->assertStringStartsWith('enc:', DB::table('memberships')->value('bank_iban'));

        // The next member without a number continues after the highest one
        $this->assertSame(43, Member::factory()->create(['club_id' => $this->club->id])->member_number);

        $data = $this->actingAs($this->user())->getJson('/api/v1/tools/import')->assertOk();
        $data->assertJsonFragment(['member_number' => 42, 'iban' => 'DE02120300000000202051'])->assertJsonPath('types.0.title', 'Aktiv')->assertJsonPath('periods.0.months', 12);
    }

    public function test_taken_numbers_and_wrong_values_only_fail_their_own_row(): void
    {
        $other = Member::factory()->create(['club_id' => $this->club->id, 'member_number' => 42]);
        $rows = [$this->row(), $this->row(['member_number' => 50]), $this->row(['member_number' => 51], ['iban' => 'DE02120300000000202052']), $this->row(['member_number' => 52], ['ended_at' => '2001-01-01'])];

        $results = $this->import($rows)->assertOk()->json('results');
        $this->assertSame([false, true, false, false], array_column($results, 'ok'));
        $this->assertSame(2, Member::withoutGlobalScopes()->where('club_id', $this->club->id)->count());

        $this->assertTrue($this->import([$this->row()], true)->json('results.0.ok'));
        $this->assertSame(51, $other->fresh()->member_number);
    }

    public function test_updates_only_touch_the_given_values(): void
    {
        $id = $this->import([$this->row()])->json('results.0.id');
        $this->import([['id' => $id, 'member' => ['city' => 'Neustadt', 'association_number' => '0815'], 'membership' => ['ended_at' => '2020-12-31']]])
            ->assertJsonPath('results.0.ok', true);

        $member = Member::withoutGlobalScopes()->find($id);
        $this->assertSame(['Neustadt', 'Muster', '0815', 'inactive'], [$member->city, $member->last_name, $member->association_number, $member->status]);
        $this->assertSame('cancelled', $member->membership->status);
        $this->assertSame('DE02120300000000202051', $member->membership->bank_iban);
        $this->assertNull($member->age_class);
    }

    public function test_notes_that_repeat_the_membership_type_are_removed(): void
    {
        $id = $this->import([$this->row([], ['note' => 'AKTIV'])])->json('results.0.id');
        $membership = fn () => Member::withoutGlobalScopes()->find($id)->membership;
        $this->assertNull($membership()->notes);

        $migration = require database_path('migrations/2027_01_11_100000_remove_notes_that_repeat_the_membership_type.php');
        foreach (['Aktiv' => null, "Aktiv\nAnschrift unbekannt" => 'Anschrift unbekannt', "Zahlt bar\r\naktiv " => 'Zahlt bar', 'Aktiv seit 2010' => 'Aktiv seit 2010', 'Passiv' => 'Passiv'] as $before => $after) {
            $membership()->forceFill(['notes' => $before])->save();
            $migration->up();
            $this->assertSame($after, $membership()->notes);
        }
    }

    public function test_aktiv_says_nothing_about_an_active_member(): void
    {
        $this->type->update(['title' => ['de' => 'Aktives Mitglied']]);
        $id = $this->import([$this->row([], ['note' => 'Aktiv'])])->json('results.0.id');
        $membership = fn () => Member::withoutGlobalScopes()->find($id)->membership;
        $this->assertNull($membership()->notes);

        $migration = require database_path('migrations/2027_01_15_120000_remove_notes_like_aktiv.php');
        foreach (['Aktiv' => null, "aktiv\nAnschrift unbekannt" => 'Anschrift unbekannt', 'Passiv' => 'Passiv', 'Aktiv seit 2010' => 'Aktiv seit 2010'] as $before => $after) {
            $membership()->forceFill(['notes' => $before])->save();
            $migration->up();
            $this->assertSame($after, $membership()->notes);
        }
    }

    public function test_a_note_is_added_once(): void
    {
        $id = $this->import([$this->row([], ['note' => 'Anschrift unbekannt'])])->json('results.0.id');
        $this->import([['id' => $id, 'member' => [], 'membership' => ['note' => 'IBAN unbekannt']]]);
        $this->import([['id' => $id, 'member' => [], 'membership' => ['note' => 'Anschrift unbekannt']]]);
        $this->assertSame("Anschrift unbekannt\nIBAN unbekannt", Member::withoutGlobalScopes()->find($id)->membership->notes);
    }

    public function test_other_clubs_and_missing_permissions_are_refused(): void
    {
        $foreign = Member::factory()->create(['club_id' => Club::factory()->create()->id]);
        $foreignType = MembershipType::factory()->create(['club_id' => $foreign->club_id]);
        $this->import([['id' => $foreign->id, 'member' => ['city' => 'X']], $this->row([], ['type_id' => $foreignType->id])])
            ->assertJsonPath('results.0.ok', false)->assertJsonPath('results.1.ok', false);
        $this->assertNotSame('X', $foreign->fresh()->city);

        RoleResource::saveRole(['display_name' => 'Nur Werkzeuge', 'areas' => ['tools' => 'edit', 'memberships' => 'edit']]);
        $this->import([$this->row()], false, $this->user('Nur Werkzeuge'))->assertForbidden();
        $this->actingAs($this->user('club treasurer'))->getJson('/api/v1/tools/import')->assertForbidden();
    }

    public function test_age_class_follows_the_sports_year(): void
    {
        $class = fn (int $born, ?string $gender = 'male') => AgeClass::for(Carbon::create($born, 12, 31), $gender, 2027);
        $this->assertSame(
            [null, 'Schüler I', 'Schüler I', 'Jugend', 'Junioren II', 'Junioren I', 'Herren I', 'Herren I', 'Herren II', 'Herren III', 'Herren IV', 'Herren V'],
            array_map($class, [2018, 2017, 2013, 2012, 2010, 2008, 2006, 1987, 1986, 1976, 1966, 1956])
        );
        $this->assertSame('Damen II', $class(1980, 'female'));
        $this->assertSame('Herren/Damen II', $class(1980, null));
    }

    public function test_computed_values_are_part_of_the_api_also_for_passive_members(): void
    {
        Carbon::setTestNow('2027-02-28 12:00:00');
        $id = $this->import([$this->row()])->json('results.0.id');
        $url = "/api/v1/members/$id";
        $this->actingAs($this->user())->jsonApi()->expects('members')->get($url)->assertOk()
            ->assertJsonPath('data.attributes.age', 46)->assertJsonPath('data.attributes.ageClass', 'Damen II')
            ->assertJsonPath('data.attributes.membershipYears', 16)->assertJsonPath('data.attributes.memberNumber', 42);

        $this->type->setTranslations('title', ['de' => 'Passiv'])->save();
        $this->actingAs($this->user())->jsonApi()->expects('members')->get($url)->assertJsonPath('data.attributes.ageClass', 'Damen II');
        Carbon::setTestNow();
    }

    public function test_payment_periods_are_described_in_german(): void
    {
        $title = fn (int $months, ?string $first) => (new PaymentPeriod(['rrule' => PaymentPeriod::rruleFor($months), 'first_date' => $first]))->title;
        $this->assertSame('monatlich', $title(1, null));
        $this->assertSame('monatlich am 5.', $title(1, '2027-01-05'));
        $this->assertSame('vierteljährlich am 15.01., 15.04., 15.07. und 15.10.', $title(3, '2027-04-15'));
        $this->assertSame('halbjährlich am 29.02. und 31.08.', $title(6, '2027-08-31'));
        $this->assertSame('jährlich am 15.01.', $title(12, '2027-01-15'));
        $this->assertSame('alle 2 Monate', $title(2, null));

        Carbon::setTestNow('2027-05-20');
        $dates = PaymentPeriod::nextDates('FREQ=MONTHLY;INTERVAL=3', Carbon::parse('2027-01-31'), 2);
        $this->assertSame(['2027-07-31', '2027-10-31'], array_map(fn ($date) => $date->toDateString(), $dates));
        Carbon::setTestNow();
    }

    public function test_english_texts_become_german_ones(): void
    {
        DB::table('membership_types')->where('id', $this->type->id)->update(['title' => '{"en":"Only here"}', 'description' => '{"en":"no","de":"ja"}']);
        DB::table('clubs')->update(['preferred_locale' => 'en']);
        (require database_path('migrations/2026_12_27_130000_use_german_only.php'))->up();

        $type = MembershipType::withoutGlobalScopes()->find($this->type->id);
        $this->assertSame(['Only here', 'ja'], [$type->title, $type->description]);
        $this->assertSame('de', $this->club->fresh()->preferred_locale);
    }

    public function test_members_without_email_can_be_edited_by_the_club(): void
    {
        $this->club->update(['has_consented_media_publication_is_required' => true]);
        $id = $this->import([$this->row()])->json('results.0.id');
        $member = ['type' => 'members', 'id' => (string) $id, 'attributes' => ['firstName' => 'Erika', 'lastName' => 'Muster', 'email' => null, 'memberNumber' => 42, 'mobileNumber' => '0171']];
        $this->actingAs($this->user())->jsonApi()->expects('members')->withData($member)->patch("/api/v1/members/$id")->assertOk();

        // Another number needs the confirmation of the record page
        $member['attributes']['memberNumber'] = 7;
        $this->actingAs($this->user())->jsonApi()->expects('members')->withData($member)->patch("/api/v1/members/$id")->assertUnprocessable();
        $this->assertSame(42, Member::withoutGlobalScopes()->find($id)->member_number);
    }
}
