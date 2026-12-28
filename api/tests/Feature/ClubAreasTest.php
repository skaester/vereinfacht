<?php

namespace Tests\Feature;

use App\Filament\Resources\Roles\RoleResource;
use App\Models\ChangeLog;
use App\Models\Club;
use App\Models\Member;
use App\Models\Membership;
use App\Models\MembershipType;
use App\Models\User;
use App\Models\WeaponLicense;
use Tests\TestCase;

class ClubAreasTest extends TestCase
{
    private Club $club;

    private Member $member;

    private Member $foreign;

    protected function setUp(): void
    {
        parent::setUp();
        $this->club = Club::factory()->create();
        setPermissionsTeamId($this->club);
        $this->member = Member::factory()->create(['club_id' => $this->club->id, 'birthday' => '1980-05-01']);
        $this->foreign = Member::factory()->create(['club_id' => Club::factory()->create()->id]);
    }

    private function user(array $areas): User
    {
        $user = User::factory()->create();
        $user->assignRole(RoleResource::saveRole(['display_name' => 'Rolle' . $user->id, 'areas' => $areas]));

        return $user;
    }

    private function membership(array $values = []): Membership
    {
        $membership = Membership::factory()->create(['club_id' => $this->club->id, 'owner_member_id' => $this->member->id, 'membership_type_id' => MembershipType::factory()->create(['club_id' => $this->club->id])->id, 'status' => 'active', 'started_at' => '2020-01-01', 'ended_at' => null, ...$values]);
        $this->member->forceFill(['membership_id' => $membership->id])->save();

        return $membership->fresh();
    }

    public function test_tournament_results_are_added_to_the_members(): void
    {
        $this->actingAs($this->user(['trainings' => 'edit']));
        $this->member->update(['first_name' => 'Jörg Peter', 'last_name' => 'Müller']);
        $match = fn (...$row) => $this->postJson('/api/v1/trainings/tournament/match', ['rows' => [array_combine(['first', 'last', 'birthYear'], $row)]])->assertOk()->json('matches.0');
        $id = (string) $this->member->id;
        $this->assertSame(['memberId' => $id, 'sure' => true], $match('Joerg Peter', 'MUELLER', 1980));
        $this->assertSame(['memberId' => $id, 'sure' => false], $match('Jörg', 'Müller', 1980));
        $this->assertSame(['memberId' => $id, 'sure' => false], $match('Jörg Peter', 'Müller', null));
        $this->assertNull($match('Hans', 'Müller', 1980));
        $this->assertNull($match($this->foreign->first_name, $this->foreign->last_name, $this->foreign->birthday?->year));

        $day = now()->subDays(3)->toDateString();
        $row = ['member' => $this->member->id, 'score' => 69, 'scoreMax' => 75, 'series' => '23, 24, 22', 'place' => 2, 'shots' => 75];
        $file = ['date' => $day, 'event' => 'Vereinspokal', 'discipline' => 'Trap', 'starters' => 18, 'rows' => [$row]];
        $url = '/api/v1/trainings/tournament';
        $this->postJson($url, $file)->assertCreated()->assertJson(['saved' => 1, 'conflicts' => []]);
        $this->postJson($url, ['rows' => [['score' => 70] + $row]] + $file)->assertCreated();
        $this->getJson("/api/v1/trainings?date=$day")->assertJsonCount(1, 'entries')->assertJsonPath('entries.0.kind', 'competition')
            ->assertJsonPath('entries.0.shots', 75)->assertJsonPath('entries.0.result', 'Vereinspokal: 70 von 75 (23, 24, 22), Platz 2 von 18');
        $this->postJson($url, ['event' => 'Anderes Turnier'] + $file)->assertCreated()->assertJson(['saved' => 0, 'conflicts' => [$this->member->fresh()->full_name]]);
        $this->postJson($url, ['rows' => [$row, $row]] + $file)->assertUnprocessable();
        $this->postJson($url, ['rows' => [['member' => $this->foreign->id] + $row]] + $file)->assertUnprocessable();

        $this->actingAs($this->user(['trainings' => 'view']));
        $this->postJson($url, $file)->assertForbidden();
        $this->postJson("$url/match", ['rows' => []])->assertForbidden();
    }

    public function test_trainings_are_counted_once_and_stay_within_the_club(): void
    {
        $this->actingAs($this->user(['trainings' => 'edit']));
        $day = now()->subDays(3)->toDateString();
        $entry = ['date' => $day, 'discipline' => 'Trap', 'weapon' => 'long', 'kind' => 'training', 'members' => [$this->member->id]];

        $this->postJson('/api/v1/trainings', $entry)->assertCreated()->assertJson(['added' => 1]);
        $this->postJson('/api/v1/trainings', $entry)->assertCreated()->assertJson(['added' => 0]);
        $this->postJson('/api/v1/trainings', ['discipline' => 'Skeet'] + $entry)->assertCreated();
        $this->postJson('/api/v1/trainings', ['members' => [$this->foreign->id]] + $entry)->assertUnprocessable();
        $this->postJson('/api/v1/trainings', ['date' => now()->addDays(2)->toDateString()] + $entry)->assertUnprocessable();

        $this->getJson("/api/v1/trainings?date=$day")->assertOk()->assertJsonCount(2, 'entries')->assertJsonCount(1, 'members')->assertJsonPath('members.0.hunter', false)->assertJsonPath("days.{$this->member->id}", 1);
        $this->getJson("/api/v1/trainings/members/{$this->member->id}")->assertOk()
            ->assertJsonPath('summary.all.days', 1)->assertJsonPath('summary.long.months', 1)->assertJsonCount(2, 'entries');
        $this->getJson("/api/v1/trainings/members/{$this->member->id}?from=2001-01-01&to=2001-12-31")->assertOk()->assertJsonCount(0, 'entries');
        $this->getJson("/api/v1/trainings/members/{$this->foreign->id}")->assertNotFound();

        $this->actingAs($this->user(['trainings' => 'view']));
        $this->postJson('/api/v1/trainings', $entry)->assertForbidden();
    }

    public function test_each_area_needs_its_own_permission(): void
    {
        foreach (['trainings', 'weapon-licenses', 'change-log'] as $path) {
            $this->actingAs($this->user(['members' => 'edit', 'memberships' => 'edit', 'tools' => 'edit']));
            $this->getJson("/api/v1/$path")->assertForbidden();
        }
        $this->actingAs($this->user(['weapons' => 'view']));
        $this->getJson('/api/v1/weapon-licenses')->assertOk();
        $this->postJson('/api/v1/weapon-licenses', ['member' => $this->member->id])->assertForbidden();
    }

    public function test_a_departure_has_to_be_reported_even_after_the_member_was_deleted(): void
    {
        $membership = $this->membership();
        $this->actingAs($this->user(['weapons' => 'edit']));
        $this->postJson('/api/v1/weapon-licenses', ['member' => $this->foreign->id])->assertNotFound();
        $id = $this->postJson('/api/v1/weapon-licenses', ['member' => $this->member->id])->assertCreated()->assertJson(['hasLeft' => false])->json('id');

        $membership->update(['status' => 'cancelled', 'ended_at' => now()->addMonth()]);
        $this->getJson("/api/v1/weapon-licenses/$id")->assertJson(['hasLeft' => false, 'leftOn' => now()->addMonth()->toDateString()]);
        $membership->update(['ended_at' => now()->subDays(3)]);
        $this->getJson("/api/v1/weapon-licenses/$id")->assertJson(['hasLeft' => true, 'informedOn' => null]);

        $this->postJson("/api/v1/weapon-licenses/$id", ['authority' => "Kreispolizei\nMusterstadt", 'informedOn' => now()->toDateString()])->assertOk()->assertJson(['informedOn' => now()->toDateString()]);
        $membership->fresh()->update(['status' => 'active', 'ended_at' => null]);
        $this->getJson("/api/v1/weapon-licenses/$id")->assertJson(['hasLeft' => false, 'informedOn' => null, 'authority' => "Kreispolizei\nMusterstadt"]);

        $name = $this->member->full_name;
        $this->member->fresh()->delete();
        $this->assertStringNotContainsString($this->member->last_name, (string) WeaponLicense::find($id)->getRawOriginal('former'));
        $this->getJson("/api/v1/weapon-licenses/$id")->assertOk()->assertJson(['hasLeft' => true, 'memberId' => null, 'name' => $name, 'birthday' => '1980-05-01']);
    }

    public function test_shots_are_added_up_per_year_and_discipline(): void
    {
        $this->actingAs($this->user(['trainings' => 'edit']));
        $id = $this->member->id;
        $entry = ['date' => '2025-03-01', 'discipline' => 'Trap', 'weapon' => 'long', 'kind' => 'training', 'shots' => 25, 'members' => [$id]];
        $this->postJson('/api/v1/trainings', $entry)->assertCreated();
        $this->postJson('/api/v1/trainings', ['date' => '2025-04-01', 'memberShots' => [$id => 75]] + $entry)->assertCreated();
        $this->postJson('/api/v1/trainings', ['date' => '2025-04-01', 'discipline' => 'Skeet', 'shots' => null] + $entry)->assertCreated();
        $this->postJson('/api/v1/trainings', ['date' => '2024-12-31'] + $entry)->assertCreated();
        $this->postJson('/api/v1/trainings', ['shots' => 0] + $entry)->assertUnprocessable();

        $year = $this->getJson('/api/v1/trainings/years/2025')->assertOk()->assertJsonCount(1, 'shooters')
            ->assertJsonPath('total', ['days' => 2, 'months' => 2, 'shots' => 100, 'missing' => 1])
            ->assertJsonPath('shooters.0.disciplines.0', ['name' => 'Trap', 'days' => 2, 'months' => 2, 'shots' => 100, 'missing' => 0]);
        $this->assertContains(2024, $year->json('years'));

        $skeet = collect($year->json('shooters.0.entries'))->firstWhere('discipline', 'Skeet')['id'];
        $this->patchJson("/api/v1/trainings/$skeet", ['shots' => 50])->assertOk()->assertJson(['shots' => 50]);
        $this->getJson("/api/v1/trainings/members/$id?from=2025-01-01&to=2025-12-31")->assertOk()->assertJsonPath('summary.all.shots', 150)->assertJsonPath('summary.all.missing', 0);

        $this->actingAs($this->user(['trainings' => 'view']));
        $this->patchJson("/api/v1/trainings/$skeet", ['shots' => 1])->assertForbidden();
    }

    public function test_a_departure_can_be_reported_by_email(): void
    {
        $this->membership(['status' => 'cancelled', 'ended_at' => now()->subDays(3)]);
        $this->actingAs($this->user(['weapons' => 'edit', 'changeLog' => 'view']));
        $id = $this->postJson('/api/v1/weapon-licenses', ['member' => $this->member->id])->json('id');
        $mail = ['email' => 'waffen@behoerde.test', 'text' => $this->getJson('/api/v1/weapon-licenses')->json('licenses.0.report')];
        $this->assertStringContainsString($this->member->last_name, $mail['text']);
        $this->assertStringContainsString('01.05.1980', $mail['text']);

        config(['mail.default' => 'log']);
        $this->postJson("/api/v1/weapon-licenses/$id/mail", $mail)->assertUnprocessable();
        $this->getJson("/api/v1/weapon-licenses/$id")->assertJson(['informedOn' => null]);

        config(['mail.default' => 'probe', 'mail.mailers.probe' => ['transport' => 'array']]);
        $this->postJson("/api/v1/weapon-licenses/$id/mail", ['email' => 'keine'] + $mail)->assertUnprocessable();
        $this->postJson("/api/v1/weapon-licenses/$id/mail", $mail)->assertOk()->assertJson(['informedOn' => \App\Support\AgeClass::today()->toDateString(), 'authorityEmail' => 'waffen@behoerde.test']);
        $this->postJson("/api/v1/weapon-licenses/$id/mail", $mail)->assertUnprocessable();
        $sent = app('mail.manager')->mailer('probe')->getSymfonyTransport()->messages();
        $this->assertCount(1, $sent);
        $this->assertStringContainsString($this->member->last_name, $sent[0]->getOriginalMessage()->getTextBody());
        $this->assertSame('waffen@behoerde.test', $sent[0]->getOriginalMessage()->getTo()[0]->getAddress());
        $this->getJson('/api/v1/change-log')->assertJsonPath('entries.0.field', 'weapon_mail');

        $this->actingAs($this->user(['weapons' => 'view']));
        $this->postJson("/api/v1/weapon-licenses/$id/mail", $mail)->assertForbidden();
    }

    public function test_changes_are_logged_with_the_user_and_without_the_full_iban(): void
    {
        $membership = $this->membership(['bank_iban' => 'DE02120300000000202051']);
        $user = $this->user(['changeLog' => 'view', 'tools' => 'edit']);
        $this->actingAs($user);
        ChangeLog::query()->delete();

        $membership->update(['bank_iban' => 'DE02120300000000202051']);
        $this->assertSame(0, ChangeLog::count());
        $membership->update(['bank_iban' => 'DE75512108001245126199', 'status' => 'inactive']);
        $this->member->fresh()->update(['city' => 'Neustadt', 'birthday' => '1980-05-01']);
        $this->postJson('/api/v1/tools/mandate-changes', ['changes' => [['membership' => $membership->id, 'field' => 'mandate_signed_at', 'old' => '', 'new' => '2026-03-01'], ['membership' => 999999, 'field' => 'mandate_reference', 'new' => 'X']]])->assertOk();

        $log = collect($this->getJson('/api/v1/change-log')->assertOk()->assertJsonPath('total', 4)->json('entries'))->keyBy('field');
        $this->assertSame(['DE… 2051', 'DE… 6199', $user->name], [$log['bank_iban']['old'], $log['bank_iban']['new'], $log['bank_iban']['by']]);
        $this->assertSame(['Aktiv', 'Inaktiv'], [$log['status']['old'], $log['status']['new']]);
        $this->assertSame('Neustadt', $log['city']['new']);
        $this->assertSame('01.03.2026', $log['mandate_signed_at']['new']);
        $this->getJson('/api/v1/change-log?search=gibtesnicht')->assertJsonPath('total', 0);
        $this->getJson("/api/v1/change-log?member={$this->member->id}")->assertJsonPath('total', 4);

        $this->member->fresh()->delete();
        $this->assertSame(0, ChangeLog::where('subject', 'like', "%{$this->member->last_name}%")->orWhere('new', 'Neustadt')->count());
        $this->assertSame(1, ChangeLog::where('field', 'deleted')->count());

        ChangeLog::query()->update(['created_at' => now()->subYears(4)]);
        ChangeLog::prune();
        $this->assertSame(0, ChangeLog::count());
    }
}
