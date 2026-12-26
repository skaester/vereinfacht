<?php

namespace Tests\Feature;

use App\Filament\Resources\Roles\RoleResource;
use App\Models\Club;
use App\Models\Member;
use App\Models\Membership;
use App\Models\MembershipType;
use App\Models\User;
use App\Support\RoleAreas;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

class RoleTest extends TestCase
{
    private function userWithAreas(Club $club, array $areas): User
    {
        $role = RoleResource::saveRole(['name' => 'Custom', 'areas' => $areas]);
        setPermissionsTeamId($club);

        return User::factory()->create(['password' => bcrypt('password')])->assignRole($role);
    }

    public function test_areas_only_use_existing_permissions_and_survive_a_round_trip(): void
    {
        $existing = Permission::pluck('name')->all();

        foreach (RoleAreas::options() as $area => $levels) {
            foreach ($levels as $level) {
                $names = RoleAreas::toPermissions([$area => $level]);
                $this->assertSame([], array_values(array_diff($names, $existing)));

                $areas = RoleAreas::fromPermissions($names);
                $this->assertSame($level, $areas[$area]);
                $this->assertEqualsCanonicalizing($names, RoleAreas::toPermissions($areas));
            }
        }
    }

    public function test_custom_role_can_log_in_and_is_limited_to_its_areas(): void
    {
        $club = Club::factory()->create();
        $user = $this->userWithAreas($club, ['members' => 'view']);

        $this->post('/api/v1/users/login', ['email' => $user->email, 'password' => 'password'])->assertOk();

        $this->actingAs($user)->getJson('/api/v1/tools/access')->assertOk()
            ->assertJson(['superAdmin' => false])->assertJsonMissing(['view tools']);
        $this->actingAs($user)->getJson('/api/v1/tools/mail')->assertForbidden();
        $this->actingAs($user)->jsonApi()->expects('memberships')->get('/api/v1/memberships')->assertForbidden();
        $this->actingAs($user)->jsonApi()->expects('users')->get('/api/v1/users')->assertForbidden();
    }

    public function test_bank_details_are_only_included_with_access_to_memberships(): void
    {
        $club = Club::factory()->create();
        $type = MembershipType::factory()->create(['club_id' => $club->id]);
        $membership = Membership::factory()->create([
            'club_id' => $club->id,
            'membership_type_id' => $type->id,
            'owner_member_id' => null,
            'bank_iban' => 'DE02120300000000202051',
        ]);
        Member::factory()->create(['club_id' => $club->id, 'membership_id' => $membership->id]);
        $url = '/api/v1/members?include=membership';

        $user = $this->userWithAreas($club, ['members' => 'view']);
        $response = $this->actingAs($user)->jsonApi()->expects('members')->get($url)->assertOk();
        $this->assertStringContainsString('"memberships"', $response->getContent());
        $this->assertStringNotContainsString('DE02120300000000202051', $response->getContent());

        RoleResource::saveRole(['name' => 'Custom', 'areas' => ['memberships' => 'view']], $user->roles->first());
        $user = User::withoutGlobalScopes()->find($user->id);
        $this->actingAs($user)->jsonApi()->expects('members')->get($url)->assertOk()
            ->assertSee('DE02120300000000202051');
    }
}
