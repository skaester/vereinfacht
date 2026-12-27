<?php

namespace Tests\Feature;

use App\Models\Club;
use App\Models\MembershipType;
use App\Models\User;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class MembershipTypeOrderTest extends TestCase
{
    private function user(Club $club, string $role = 'club admin'): User
    {
        setPermissionsTeamId($club);

        return User::factory()->create()->assignRole($role);
    }

    public function test_order_is_saved_and_others_keep_their_place(): void
    {
        $club = Club::factory()->create();
        [$a, $b, $c, $d] = MembershipType::factory()->count(4)->create(['club_id' => $club->id])->pluck('id')->all();
        $user = $this->user($club);
        $order = fn () => MembershipType::withoutGlobalScopes()->where('club_id', $club->id)->orderBy('sort_order')->pluck('id')->all();

        $this->actingAs($user)->postJson('/api/v1/member-records/type-order', ['ids' => [$d, $a, $c, $b]])->assertOk();
        $this->assertSame([$d, $a, $c, $b], $order());

        // Only a part of the list
        $this->actingAs($user)->postJson('/api/v1/member-records/type-order', ['ids' => [$b, $a]])->assertOk();
        $this->assertSame([$d, $b, $c, $a], $order());
    }

    public function test_other_clubs_and_roles_are_refused(): void
    {
        $club = Club::factory()->create();
        $own = MembershipType::factory()->create(['club_id' => $club->id]);
        $foreign = MembershipType::factory()->create(['club_id' => Club::factory()->create()->id]);

        $this->actingAs($this->user($club))->postJson('/api/v1/member-records/type-order', ['ids' => [$own->id, $foreign->id]])->assertStatus(422);

        setPermissionsTeamId($club);
        Role::create(['name' => 'leser', 'guard_name' => 'web'])->givePermissionTo(['view clubs', 'view membershipTypes']);
        $this->actingAs($this->user($club, 'leser'))->postJson('/api/v1/member-records/type-order', ['ids' => [$own->id]])->assertForbidden();
    }
}
