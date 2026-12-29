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
use Illuminate\Support\Carbon;
use Tests\TestCase;

class MemberCleanupTest extends TestCase
{
    private Club $club;

    private MembershipType $type;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2027-01-01 10:00:00');
        $this->club = Club::factory()->create();
        setPermissionsTeamId($this->club);
        $this->type = MembershipType::factory()->create(['club_id' => $this->club->id]);
        $this->actingAs($this->user(['members' => 'edit']));
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function user(array $areas): User
    {
        $user = User::factory()->create();
        $user->assignRole(RoleResource::saveRole(['display_name' => 'Rolle' . $user->id, 'areas' => $areas]));

        return $user;
    }

    private function member(string $name, ?string $end, string $status = 'cancelled', array $more = [], ?Club $club = null): Member
    {
        $clubId = ($club ?? $this->club)->id;
        $member = Member::factory()->create(['club_id' => $clubId, 'first_name' => $name, 'last_name' => 'Muster', 'has_hunting_license' => false, ...$more]);
        $membership = Membership::factory()->create(['club_id' => $clubId, 'owner_member_id' => $member->id, 'membership_type_id' => $this->type->id, 'status' => $status, 'started_at' => '2000-01-01', 'ended_at' => $end]);
        $member->forceFill(['membership_id' => $membership->id])->save();

        return $member->fresh();
    }

    private function names(string $list): array
    {
        return array_map(fn ($item) => explode(' ', $item['name'])[0], $this->getJson('/api/v1/member-cleanup')->assertOk()->json($list));
    }

    private function delete_(Member ...$members)
    {
        return $this->postJson('/api/v1/member-cleanup/delete', ['ids' => array_map(fn ($member) => $member->id, $members)])->assertOk()->json('deleted');
    }

    public function test_the_period_starts_at_the_end_of_the_year_and_can_be_changed(): void
    {
        $this->member('Anna', '2023-12-31');
        $this->member('Bert', '2023-01-01', 'deceased');
        $this->member('Carl', '2024-01-01');
        $this->member('Dora', '2010-01-01', 'active');
        $this->member('Emil', null, 'deceased');
        $this->member('Fremd', '2010-01-01', club: Club::factory()->create());

        $this->assertSame(['Anna', 'Bert'], $this->names('due'));
        $this->assertSame(['Emil'], $this->names('undated'));
        $this->getJson('/api/v1/member-cleanup')->assertJsonPath('years', 3)->assertJsonCount(1, 'later')->assertJsonPath('later.0.name', 'Carl Muster')->assertJsonPath('later.0.dueFrom', '2028-01-01');

        foreach ([0, 100, 'x', 2.5, null] as $wrong) {
            $this->postJson('/api/v1/member-cleanup/years', ['years' => $wrong])->assertUnprocessable();
        }
        $this->postJson('/api/v1/member-cleanup/years', ['years' => 2])->assertOk()->assertJsonPath('years', 2);
        $this->assertSame(['Anna', 'Bert', 'Carl'], $this->names('due'));
        $this->assertDatabaseHas('change_logs', ['field' => 'cleanup_years', 'old' => '3', 'new' => '2']);

        Carbon::setTestNow('2026-12-31 10:00:00');
        $this->postJson('/api/v1/member-cleanup/years', ['years' => 3]);
        $this->assertSame([], $this->names('due'));
    }

    public function test_only_those_with_nothing_left_to_do_are_deleted(): void
    {
        $free = $this->member('Frei', '2015-05-01');
        $recent = $this->member('Neu', '2026-05-01');
        $active = $this->member('Aktiv', null, 'active');
        $kept = $this->member('Ehre', '2015-05-01');
        $hunter = $this->member('Jan', '2015-05-01', more: ['has_hunting_license' => true]);
        $foreign = $this->member('Fremd', '2015-05-01', club: Club::factory()->create());
        $shared = $this->member('Paar', '2015-05-01');
        Member::factory()->create(['club_id' => $this->club->id, 'membership_id' => $shared->membership_id]);

        $this->postJson("/api/v1/member-cleanup/{$kept->id}/keep", ['keep' => true])->assertOk()->assertJsonPath('kept.0.id', (string) $kept->id);
        $this->postJson("/api/v1/member-cleanup/{$foreign->id}/keep", ['keep' => true])->assertNotFound();
        $due = collect($this->getJson('/api/v1/member-cleanup')->json('due'))->pluck('blocks', 'id');
        $this->assertSame(['weapon'], $due[$hunter->id]);
        $this->assertSame(['shared'], $due[$shared->id]);

        $deleted = $this->delete_($free, $recent, $active, $kept, $hunter, $foreign, $shared);
        $this->assertSame([['id' => (string) $free->id, 'membershipId' => (string) $free->membership_id]], $deleted);
        $this->assertNull(Member::withoutGlobalScopes()->find($free->id));
        $this->assertNull(Membership::withoutGlobalScopes()->find($free->membership_id));
        $this->assertSame(6, Member::withoutGlobalScopes()->whereKey([$recent->id, $active->id, $kept->id, $hunter->id, $foreign->id, $shared->id])->count());
        $this->assertSame(0, ChangeLog::where('subject', 'like', '%Frei%')->count());

        $this->postJson("/api/v1/member-cleanup/{$kept->id}/keep", ['keep' => false])->assertOk();
        $this->assertCount(1, $this->delete_($kept));
    }

    public function test_the_proof_of_a_report_outlives_the_member_but_a_needless_one_does_not(): void
    {
        $told = $this->member('Tom', '2015-05-01', more: ['has_hunting_license' => true]);
        $needless = $this->member('Nora', '2015-05-01', more: ['has_hunting_license' => true]);
        WeaponLicense::create(['club_id' => $this->club->id, 'member_id' => $told->id, 'has_card' => false, 'informed_on' => '2026-06-01']);
        WeaponLicense::create(['club_id' => $this->club->id, 'member_id' => $needless->id, 'has_card' => false, 'is_dismissed' => true]);

        $this->assertCount(2, $this->delete_($told, $needless));
        $this->assertSame('Tom Muster', WeaponLicense::sole()->former['name']);
    }

    public function test_it_needs_the_permission_to_delete_members(): void
    {
        $member = $this->member('Anna', '2015-05-01');
        foreach ([['members' => 'view', 'memberships' => 'edit', 'tools' => 'edit'], ['weapons' => 'edit']] as $areas) {
            $this->actingAs($this->user($areas));
            $this->getJson('/api/v1/member-cleanup')->assertForbidden();
            $this->postJson('/api/v1/member-cleanup/years', ['years' => 1])->assertForbidden();
            $this->postJson("/api/v1/member-cleanup/{$member->id}/keep", ['keep' => true])->assertForbidden();
            $this->postJson('/api/v1/member-cleanup/delete', ['ids' => [$member->id]])->assertForbidden();
        }
        $this->assertNotNull(Member::withoutGlobalScopes()->find($member->id));
    }
}
