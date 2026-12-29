<?php

namespace Tests\Feature;

use App\Models\Club;
use App\Models\Member;
use App\Models\Membership;
use App\Models\MembershipType;
use App\Models\PaymentPeriod;
use App\Models\User;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class MemberBulkTest extends TestCase
{
    private Club $club;

    private MembershipType $type;

    private PaymentPeriod $period;

    protected function setUp(): void
    {
        parent::setUp();
        $this->club = Club::factory()->create();
        $this->type = MembershipType::factory()->create(['club_id' => $this->club->id]);
        $this->period = PaymentPeriod::create(['rrule' => 'FREQ=YEARLY;INTERVAL=1', 'first_date' => '2027-01-15']);
        $this->club->paymentPeriods()->sync([$this->period->id]);
    }

    private function user(string $role = 'club admin'): User
    {
        setPermissionsTeamId($this->club);

        return User::factory()->create()->assignRole($role);
    }

    private function add(string $name, array $membership = [], ?Club $club = null): Member
    {
        $club ??= $this->club;
        $member = new Member(['club_id' => $club->id, 'first_name' => $name, 'last_name' => 'Muster', 'status' => 'active', 'city' => 'Alt']);
        $member->save();
        $record = (new Membership)->forceFill([
            'club_id' => $club->id, 'owner_member_id' => $member->id, 'membership_type_id' => $this->type->id, 'status' => 'active',
            'started_at' => '2020-01-01', 'bank_iban' => '', 'bank_account_holder' => $member->full_name, 'admission_fee_state' => 'done', ...$membership,
        ]);
        $record->save();
        $member->membership()->associate($record)->save();

        return $member->fresh();
    }

    private function bulk(array $data, ?User $user = null)
    {
        return $this->actingAs($user ?? $this->user())->postJson('/api/v1/member-records/bulk', ['area' => 'members', 'confirm' => true, ...$data]);
    }

    private function fresh(Member $member): Member
    {
        return Member::withoutGlobalScopes()->findOrFail($member->id);
    }

    public function test_only_chosen_details_of_chosen_members_change(): void
    {
        [$a, $b, $c] = [$this->add('Anna'), $this->add('Bert'), $this->add('Cora')];
        $data = ['ids' => [$a->id, $b->id], 'changes' => ['city' => 'Neustadt', 'hasHuntingLicense' => true, 'membershipStatus' => 'inactive']];

        $this->bulk([...$data, 'confirm' => false])->assertOk()->assertExactJson(['count' => 2]);
        $this->assertSame('Alt', $this->fresh($a)->city);

        $this->bulk($data)->assertOk()->assertJson(['saved' => 2, 'failed' => []]);
        foreach ([$a, $b] as $member) {
            $member = $this->fresh($member);
            $this->assertSame(['Neustadt', true, 'inactive', 'Muster'], [$member->city, $member->has_hunting_license, $member->membership->status, $member->last_name]);
        }
        $this->assertSame(['Alt', 'active'], [$this->fresh($c)->city, $this->fresh($c)->membership->status]);

        // Weapon cards need a right of their own
        $card = ['ids' => [$a->id, $b->id], 'changes' => ['weaponCard' => 'yellow']];
        $reader = $this->user();
        $reader->roles->each(fn ($role) => $role->revokePermissionTo('update weapons'));
        $this->bulk($card, $reader->fresh())->assertForbidden();
        $reader->roles->each(fn ($role) => $role->givePermissionTo('update weapons'));
        $this->bulk($card)->assertOk()->assertJson(['saved' => 2]);
        $this->bulk(['ids' => [$b->id], 'changes' => ['weaponCard' => 'no']])->assertOk();
        $this->assertSame([$a->id], \App\Models\WeaponLicense::where('has_card', true)->where('is_yellow', true)->pluck('member_id')->all());
        $this->bulk(['ids' => [$a->id], 'changes' => ['weaponCard' => 'x']])->assertUnprocessable();

        // An empty value clears the field
        $this->bulk(['ids' => [$a->id], 'changes' => ['city' => null]])->assertOk();
        $this->assertNull($this->fresh($a)->city);
    }

    public function test_filter_selects_all_matches(): void
    {
        [$a, $b, $c] = [$this->add('Anna'), $this->add('Annette', ['status' => 'inactive']), $this->add('Bert', ['payment_period_id' => $this->period->id])];
        $this->bulk(['filter' => ['query' => 'ann'], 'changes' => ['city' => 'X'], 'confirm' => false])->assertJson(['count' => 2]);
        $this->bulk(['filter' => ['query' => 'ann', 'status' => ['active']], 'changes' => ['city' => 'X']])->assertJson(['saved' => 1]);
        $this->assertSame(['X', 'Alt', 'Alt'], [$this->fresh($a)->city, $this->fresh($b)->city, $this->fresh($c)->city]);

        $this->bulk(['area' => 'memberships', 'filter' => ['paymentPeriod' => ['none']], 'changes' => ['paymentPeriod' => $this->period->id]])->assertJson(['saved' => 2]);
        $this->assertSame(0, Membership::withoutGlobalScopes()->whereNull('payment_period_id')->count());
    }

    public function test_failures_are_reported_and_leave_the_person_unchanged(): void
    {
        $a = $this->add('Anna');
        $b = $this->add('Bert', ['status' => 'deceased', 'ended_at' => '2025-05-05']);
        $result = $this->bulk(['ids' => [$a->id, $b->id], 'changes' => ['city' => 'X', 'membershipStatus' => 'active']])->assertOk()->json();
        $this->assertSame([1, 'Bert Muster'], [$result['saved'], $result['failed'][0]['name']]);
        $this->assertSame(['Alt', 'deceased'], [$this->fresh($b)->city, $this->fresh($b)->membership->status]);

        $ids = [$a->membership_id];
        $this->bulk(['area' => 'memberships', 'ids' => $ids, 'changes' => ['endedAt' => '2019-01-01']])->assertJson(['saved' => 0]);
        $this->bulk(['area' => 'memberships', 'ids' => $ids, 'changes' => ['waiveAdmissionFee' => true]])->assertJson(['saved' => 0]);
        $a->membership->forceFill(['admission_fee_state' => 'open'])->save();
        $this->bulk(['area' => 'memberships', 'ids' => $ids, 'changes' => ['waiveAdmissionFee' => true, 'endedAt' => '2027-01-01']])->assertJson(['saved' => 1]);
        $this->assertSame('waived', $this->fresh($a)->membership->admission_fee_state);

        $this->bulk(['ids' => [$a->id], 'changes' => ['membershipStatus' => 'deceased']])->assertUnprocessable();
        $this->bulk(['ids' => [$a->id], 'changes' => ['lastName' => 'Nein']])->assertUnprocessable();
        $this->bulk(['changes' => ['city' => 'X']])->assertUnprocessable();
    }

    public function test_other_clubs_and_missing_permissions_are_refused(): void
    {
        $other = $this->add('Fremd', [], Club::factory()->create());
        $this->bulk(['ids' => [$other->id], 'changes' => ['city' => 'X']])->assertJson(['count' => 0]);
        $this->bulk(['area' => 'memberships', 'ids' => [$other->membership_id], 'changes' => ['startedAt' => '2021-01-01']])->assertJson(['count' => 0]);
        $this->assertSame('Alt', $this->fresh($other)->city);

        setPermissionsTeamId($this->club);
        $user = User::factory()->create();
        $role = Role::create(['name' => 'nur mitglieder', 'guard_name' => 'web']);
        $role->givePermissionTo(['view members', 'update members']);
        $user->assignRole($role);
        $a = $this->add('Anna');
        $this->bulk(['ids' => [$a->id], 'changes' => ['city' => 'X']], $user)->assertOk();
        $this->bulk(['ids' => [$a->id], 'changes' => ['membershipStatus' => 'inactive']], $user)->assertForbidden();
        $this->bulk(['area' => 'memberships', 'ids' => [$a->membership_id], 'changes' => ['startedAt' => '2021-01-01']], $user)->assertForbidden();
    }

    public function test_memberships_are_sorted_by_owner_and_filtered_by_period(): void
    {
        $b = $this->add('Bert');
        $a = $this->add('Anna', ['payment_period_id' => $this->period->id]);
        $ids = fn (string $query) => $this->actingAs($this->user())->withHeader('Accept', 'application/vnd.api+json')
            ->get("/api/v1/memberships?$query")->assertOk()->json('data.*.id');
        $this->assertSame([(string) $a->membership_id, (string) $b->membership_id], $ids('sort=fullName'));
        $this->assertSame([(string) $a->membership_id, (string) $b->membership_id], $ids('sort=-memberNumber'));
        $this->assertSame([(string) $b->membership_id], $ids('filter[paymentPeriod]=none'));
        $this->assertSame([(string) $a->membership_id], $ids("filter[paymentPeriod]={$this->period->id}"));
        $this->assertCount(2, $ids("filter[paymentPeriod]=none,{$this->period->id}"));
    }

    public function test_several_members_are_deleted_after_a_warning(): void
    {
        [$a, $b, $c] = [$this->add('Anna'), $this->add('Bert', ['status' => 'cancelled', 'ended_at' => '2024-01-01']), $this->add('Cora')];
        $b->update(['has_hunting_license' => true]);
        $partner = new Member(['club_id' => $this->club->id, 'first_name' => 'Dora', 'last_name' => 'Muster', 'status' => 'active']);
        $partner->membership()->associate($a->membership_id)->save();
        $foreign = $this->add('Fremd', [], Club::factory()->create());
        $url = '/api/v1/member-records/bulk-delete';

        $reader = User::factory()->create();
        setPermissionsTeamId($this->club);
        Role::create(['name' => 'leser', 'guard_name' => 'web'])->givePermissionTo(['view clubs', 'view members', 'update members']);
        $this->actingAs($reader->assignRole('leser'))->postJson($url, ['ids' => [$a->id]])->assertForbidden();

        $this->actingAs($this->user());
        $list = $this->postJson($url, ['ids' => [$b->id, $partner->id, $foreign->id]])->assertOk()->json('members');
        $this->assertSame([['Bert Muster', false, true], ['Dora Muster', true, false]], array_map(fn ($item) => [$item['name'], $item['isActive'], $item['mustReport']], $list));
        $this->assertCount(4, $this->postJson($url, ['filter' => ['query' => 'Muster']])->json('members'));
        // A filter alone never deletes
        $this->postJson($url, ['filter' => ['query' => 'Muster'], 'confirm' => true])->assertUnprocessable();

        $result = $this->postJson($url, ['ids' => [$b->id, $partner->id, $foreign->id], 'confirm' => true])->assertOk()->json();
        $this->assertSame([[(string) $b->id, (string) $b->membership_id], [(string) $partner->id, null]], array_map(array_values(...), $result['deleted']));
        $this->assertSame([], $result['failed']);
        $this->assertEqualsCanonicalizing([$a->id, $c->id, $foreign->id], Member::withoutGlobalScopes()->pluck('id')->all());
        // Still has to be reported
        $this->assertSame('Bert Muster', \App\Models\WeaponLicense::sole()->former['name']);
    }
}
