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

    public function test_each_area_needs_its_own_permission(): void
    {
        foreach (['weapon-licenses', 'change-log'] as $path) {
            $this->actingAs($this->user(['members' => 'edit', 'memberships' => 'edit', 'tools' => 'edit']));
            $this->getJson("/api/v1/$path")->assertForbidden();
        }
        $this->actingAs($this->user(['weapons' => 'view']));
        $this->getJson('/api/v1/weapon-licenses')->assertOk();
        WeaponLicense::setCard($this->member, 'yes');
        $this->postJson('/api/v1/weapon-licenses/' . WeaponLicense::sole()->id, ['authorityEmail' => 'x@behoerde.test'])->assertForbidden();
    }

    public function test_a_departure_has_to_be_reported_even_after_the_member_was_deleted(): void
    {
        $membership = $this->membership();
        $this->actingAs($this->user(['weapons' => 'edit']));
        WeaponLicense::setCard($this->foreign, 'yes');
        $this->getJson('/api/v1/weapon-licenses/' . WeaponLicense::sole()->id)->assertNotFound();
        WeaponLicense::setCard($this->member, 'yes');
        $id = WeaponLicense::where('member_id', $this->member->id)->sole()->id;
        // Only whoever leaves is part of the list
        $this->getJson('/api/v1/weapon-licenses')->assertOk()->assertJsonCount(0, 'departures')->assertJsonPath('cards', [$this->member->id => false]);

        $membership->update(['status' => 'cancelled', 'ended_at' => now()->addMonth()]);
        $this->getJson("/api/v1/weapon-licenses/$id")->assertJson(['hasLeft' => false, 'leftOn' => now()->addMonth()->toDateString()]);
        $membership->update(['ended_at' => now()->subDays(3)]);
        $this->getJson("/api/v1/weapon-licenses/$id")->assertJson(['hasLeft' => true, 'informedOn' => null]);

        $this->postJson("/api/v1/weapon-licenses/$id", ['authorityEmail' => 'amt@behoerde.test', 'informedOn' => now()->toDateString()])->assertOk()->assertJson(['informedOn' => now()->toDateString()]);
        $membership->fresh()->update(['status' => 'active', 'ended_at' => null]);
        $this->getJson("/api/v1/weapon-licenses/$id")->assertJson(['hasLeft' => false, 'informedOn' => null, 'authorityEmail' => 'amt@behoerde.test']);

        $name = $this->member->full_name;
        $this->member->fresh()->delete();
        $this->assertStringNotContainsString($this->member->last_name, (string) WeaponLicense::find($id)->getRawOriginal('former'));
        $this->getJson("/api/v1/weapon-licenses/$id")->assertOk()->assertJson(['hasLeft' => true, 'memberId' => null, 'name' => $name, 'birthday' => '1980-05-01']);
    }

    public function test_a_departure_can_be_reported_by_email(): void
    {
        $this->membership(['status' => 'cancelled', 'ended_at' => now()->subDays(3)]);
        $this->actingAs($this->user(['weapons' => 'edit', 'changeLog' => 'view']));
        WeaponLicense::setCard($this->member, 'yes');
        Membership::withoutGlobalScopes()->find($this->member->membership_id)->update(['status' => 'cancelled', 'ended_at' => now()->subDay()]);
        $id = WeaponLicense::sole()->id;
        $mail = ['email' => 'waffen@behoerde.test', 'subject' => 'Austritt', 'text' => "Ausgetreten ist <b>\n{$this->member->full_name}"];
        $this->postJson("/api/v1/weapon-licenses/$id/mail", ['subject' => "A\nBcc: x@y.test"] + $mail)->assertUnprocessable();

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
        $this->assertStringContainsString('&lt;b&gt;', $sent[0]->getOriginalMessage()->getHtmlBody());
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

    public function test_departures_with_a_hunting_license_are_listed_by_themselves(): void
    {
        $this->actingAs($this->user(['weapons' => 'edit']));
        $list = fn () => collect($this->getJson('/api/v1/weapon-licenses')->assertOk()->json('departures'));
        $membership = $this->membership(['status' => 'cancelled', 'ended_at' => now()->subDays(3)]);
        $this->assertCount(0, $list());

        $this->member->update(['has_hunting_license' => true, 'zip_code' => '12345', 'city' => 'Musterstadt']);
        $item = $list()->sole();
        $this->assertSame([true, false, true, false], [$item['hunter'], $item['hasCard'], $item['hasLeft'], $item['isDismissed']]);
        WeaponLicense::setCard($this->member, 'yellow');
        $this->assertTrue($list()->sole()['hasCard']);

        $this->postJson("/api/v1/weapon-licenses/{$item['id']}", ['authorityEmail' => 'waffen@behoerde.test', 'isDismissed' => true])->assertOk()->assertJson(['isDismissed' => true]);
        $membership->fresh()->update(['status' => 'active', 'ended_at' => null]);
        $this->assertFalse(WeaponLicense::sole()->is_dismissed);

        // Deleted at once, and from the same town
        $other = Member::factory()->create(['club_id' => $this->member->club_id, 'has_hunting_license' => true, 'zip_code' => '12345', 'city' => 'Musterstadt', 'membership_id' => $membership->id]);
        $name = $other->full_name;
        $other->delete();
        $item = $list()->sole();
        $this->assertSame([$name, true, null, 'waffen@behoerde.test', true], [$item['name'], $item['hunter'], $item['memberId'], $item['authorityEmail'], $item['isSuggested']]);
    }

    public function test_a_report_can_have_a_logo_and_files(): void
    {
        $this->membership(['status' => 'cancelled', 'ended_at' => now()->subDays(3)]);
        $this->actingAs($this->user(['weapons' => 'edit']));
        WeaponLicense::setCard($this->member, 'yes');
        $id = WeaponLicense::sole()->id;
        config(['mail.default' => 'probe', 'mail.mailers.probe' => ['transport' => 'array']]);
        $send = fn (string $name) => $this->post("/api/v1/weapon-licenses/$id/mail", [
            'email' => 'waffen@behoerde.test', 'subject' => 'Austritt', 'text' => 'Hallo', 'logo' => 'data:image/png;base64,iVBORw0KGgo=',
            'files' => [\Illuminate\Http\UploadedFile::fake()->create($name, 5)],
        ], ['Accept' => 'application/json']);
        $send('boese.exe')->assertUnprocessable();
        $send('Austritt.pdf')->assertOk();
        $message = app('mail.manager')->mailer('probe')->getSymfonyTransport()->messages()[0]->getOriginalMessage();
        $this->assertContains('Austritt.pdf', array_map(fn ($part) => $part->getFilename(), $message->getAttachments()));
        $this->assertStringContainsString('cid:', $message->getHtmlBody());
    }

    public function test_the_address_of_the_authority_is_kept_once(): void
    {
        $this->membership();
        $this->actingAs($this->user(['weapons' => 'edit', 'members' => 'edit']));
        $url = "/api/v1/member-records/{$this->member->id}";
        $body = ['firstName' => 'A', 'lastName' => 'B', 'weaponAuthorityEmail' => 'amt@behoerde.test'];
        $this->postJson($url, ['weaponAuthorityEmail' => 'keine'] + $body)->assertUnprocessable();
        $this->postJson($url, $body)->assertOk();
        $this->getJson('/api/v1/weapon-licenses')->assertJsonPath("emails.{$this->member->id}", 'amt@behoerde.test')->assertJsonCount(0, 'departures');
        $this->assertDatabaseHas('change_logs', ['field' => 'weapon_authority_email', 'new' => 'amt@behoerde.test']);

        // Somebody without the right for weapons changes nothing
        $this->actingAs($this->user(['members' => 'edit']));
        $this->postJson($url, ['weaponAuthorityEmail' => null] + $body)->assertOk();
        $this->assertSame('amt@behoerde.test', WeaponLicense::sole()->authority_email);
        $bulk = ['area' => 'members', 'ids' => [$this->member->id], 'confirm' => true, 'changes' => ['weaponAuthorityEmail' => 'neu@behoerde.test']];
        $this->postJson('/api/v1/member-records/bulk', $bulk)->assertForbidden();
        $this->actingAs($this->user(['weapons' => 'edit', 'members' => 'edit']));
        $this->postJson('/api/v1/member-records/bulk', $bulk)->assertOk();
        $this->assertSame('neu@behoerde.test', WeaponLicense::sole()->authority_email);
    }

    public function test_rejected_applications_need_no_report(): void
    {
        $this->member->update(['has_hunting_license' => true]);
        WeaponLicense::setCard($this->member, 'yellow');
        $this->membership(['status' => 'applied']);
        $this->member->fresh()->delete();
        $this->assertSame(0, WeaponLicense::count());
    }

    public function test_only_super_admins_empty_the_change_log(): void
    {
        $foreign = ChangeLog::where('club_id', $this->foreign->club_id)->count();
        $user = $this->user(['changeLog' => 'view']);
        $this->actingAs($user);
        $this->getJson('/api/v1/change-log')->assertOk()->assertJson(['mayClear' => false]);
        $this->deleteJson('/api/v1/change-log')->assertForbidden();
        $this->member->update(['city' => 'Neustadt']);

        $user->forceFill(['is_super_admin' => true])->save();
        $this->actingAs($user->fresh());
        $this->deleteJson('/api/v1/change-log')->assertOk();
        $this->getJson('/api/v1/change-log')->assertJson(['mayClear' => true, 'total' => 1])->assertJsonPath('entries.0.field', 'log_cleared')->assertJsonPath('entries.0.by', $user->name);
        $this->assertSame([$foreign, 'Neustadt'], [ChangeLog::where('club_id', $this->foreign->club_id)->count(), $this->member->fresh()->city]);
    }

    public function test_finished_reports_can_be_cleared_from_the_list(): void
    {
        $this->actingAs($this->user(['weapons' => 'edit']));
        $membership = $this->membership(['status' => 'cancelled', 'ended_at' => now()->subDays(3)]);
        WeaponLicense::setCard($this->member, 'yellow');
        $id = WeaponLicense::sole()->id;
        $list = fn () => collect($this->getJson('/api/v1/weapon-licenses')->assertOk()->json('departures'));

        // Still to be reported
        $this->postJson('/api/v1/weapon-licenses/clear', ['ids' => [$id]])->assertOk()->assertJson(['count' => 0]);
        $day = now()->toDateString();
        $this->postJson("/api/v1/weapon-licenses/$id", ['informedOn' => $day])->assertOk();
        $this->postJson('/api/v1/weapon-licenses/clear', ['ids' => [$id]])->assertOk()->assertJson(['count' => 1]);
        $this->assertSame([true, $day], [$list()->sole()['isHidden'], $list()->sole()['informedOn']]);

        // Back in the club, and gone again
        $membership->fresh()->update(['status' => 'active', 'ended_at' => null]);
        $membership->fresh()->update(['status' => 'cancelled', 'ended_at' => now()->subDay()]);
        $this->assertSame([false, null], [$list()->sole()['isHidden'], $list()->sole()['informedOn']]);

        // Nothing is left of deleted members once their report is cleared
        $this->member->fresh()->delete();
        $this->postJson("/api/v1/weapon-licenses/$id", ['isDismissed' => true])->assertOk();
        $this->postJson('/api/v1/weapon-licenses/clear', ['ids' => [$id]])->assertJson(['count' => 1]);
        $this->assertSame(0, WeaponLicense::count());

        $this->actingAs($this->user(['weapons' => 'view']));
        $this->postJson('/api/v1/weapon-licenses/clear', ['ids' => [1]])->assertForbidden();
    }

    public function test_the_dashboard_lists_birthdays_and_anniversaries(): void
    {
        $this->travelTo('2026-12-15 12:00:00');
        $this->membership(['started_at' => '2001-03-01']);
        $this->member->forceFill(['birthday' => '1976-12-03'])->save();
        $this->foreign->forceFill(['birthday' => '1976-12-04'])->save();
        $type = $this->member->membership->membership_type_id;
        $add = function (string $birthday, array $values) use ($type) {
            $member = Member::factory()->create(['club_id' => $this->club->id, 'birthday' => $birthday]);
            $membership = Membership::factory()->create(['club_id' => $this->club->id, 'owner_member_id' => $member->id, 'membership_type_id' => $type, 'ended_at' => null, ...$values]);
            $member->forceFill(['membership_id' => $membership->id])->save();

            return (string) $member->id;
        };
        $add('1980-12-05', ['status' => 'deceased', 'started_at' => '2016-01-01', 'ended_at' => '2026-12-10']);
        $add('1980-12-06', ['status' => 'cancelled', 'started_at' => '2016-01-01', 'ended_at' => '2026-06-30']);
        // Left before the anniversary
        $leaving = $add('1980-01-06', ['status' => 'cancelled', 'started_at' => '1976-10-01', 'ended_at' => '2026-06-30']);
        $old = $add('1950-07-01', ['status' => 'active', 'started_at' => '1976-02-01']);

        $this->actingAs($this->user(['memberships' => 'view']));
        $data = $this->getJson('/api/v1/member-records/occasions')->assertOk()->assertJsonPath('month', '2026-12')->json();
        $this->assertSame([[(string) $this->member->id, 50, '2026-12-03', true]], array_map(fn ($item) => [$item['id'], $item['number'], $item['date'], $item['round']], $data['birthdays']));
        $this->assertSame([[$old, 50], [(string) $this->member->id, 25]], array_map(fn ($item) => [$item['id'], $item['number']], $data['jubilees']['members']));
        $this->assertSame(2026, $data['jubilees']['year']);
        $this->assertNotContains($leaving, array_column($data['jubilees']['members'], 'id'));

        $this->actingAs($this->user(['members' => 'view']));
        $this->getJson('/api/v1/member-records/occasions')->assertOk()->assertJsonPath('jubilees', null);
    }

    public function test_the_bulk_edit_names_the_memberships_for_the_mandates(): void
    {
        $membership = $this->membership();
        $this->actingAs($this->user(['members' => 'edit', 'memberships' => 'edit']));
        $order = ['area' => 'members', 'ids' => [$this->member->id, $this->foreign->id], 'changes' => []];
        $this->postJson('/api/v1/member-records/bulk', $order)->assertUnprocessable();
        $this->postJson('/api/v1/member-records/bulk', $order + ['mandates' => true, 'confirm' => true])->assertOk()
            ->assertJson(['count' => 1, 'saved' => 1])->assertJsonPath('memberships', [['id' => (string) $membership->id, 'number' => $this->member->member_number ?: $this->member->id, 'name' => $this->member->full_name, 'online' => null]]);
        $membership->update(['status' => 'cancelled', 'ended_at' => now()->subWeek()]);
        $this->postJson('/api/v1/member-records/bulk', $order + ['mandates' => true])->assertJsonCount(0, 'memberships');

        $this->actingAs($this->user(['members' => 'edit']));
        $this->postJson('/api/v1/member-records/bulk', $order + ['mandates' => true])->assertForbidden();
    }

    public function test_the_last_login_is_noted(): void
    {
        $user = $this->user(['members' => 'view']);
        $user->forceFill(['password' => 'geheim1234'])->save();
        $this->postJson('/api/v1/users/login', ['email' => $user->email, 'password' => 'falsch'])->assertStatus(422);
        $this->assertNull($user->fresh()->last_login_at);
        $this->postJson('/api/v1/users/login', ['email' => $user->email, 'password' => 'geheim1234'])->assertSuccessful();
        $this->assertNotNull($user->fresh()->last_login_at);

        $user->forceFill(['last_login_at' => null])->save();
        \Illuminate\Support\Facades\Auth::guard('web')->login($user);
        $this->assertNotNull($user->fresh()->last_login_at);
    }
}
