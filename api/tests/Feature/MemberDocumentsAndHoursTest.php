<?php

namespace Tests\Feature;

use App\Filament\Resources\Roles\RoleResource;
use App\Models\ChangeLog;
use App\Models\Club;
use App\Models\Media;
use App\Models\Member;
use App\Models\Membership;
use App\Models\MembershipType;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class MemberDocumentsAndHoursTest extends TestCase
{
    private Club $club;

    private MembershipType $type;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake(config('media-library.disk_name'));
        $this->club = Club::factory()->create();
        setPermissionsTeamId($this->club);
        $this->type = MembershipType::factory()->create(['club_id' => $this->club->id]);
    }

    private function user(array $areas): User
    {
        $user = User::factory()->create();
        $user->assignRole(RoleResource::saveRole(['display_name' => 'Rolle' . $user->id, 'areas' => $areas]));

        return $user;
    }

    private function member(array $values = [], array $contract = []): Member
    {
        $member = Member::factory()->create(['club_id' => $this->club->id, 'birthday' => now()->subYears(40)->toDateString(), ...$values]);
        $membership = Membership::factory()->create(['club_id' => $this->club->id, 'owner_member_id' => $member->id, 'membership_type_id' => $this->type->id, 'status' => 'active', 'started_at' => '2020-01-01', 'ended_at' => null, ...$contract]);
        $member->forceFill(['membership_id' => $membership->id])->save();

        return $member->fresh();
    }

    public function test_documents_need_the_right_to_see_the_memberships(): void
    {
        $member = $this->member();
        $foreign = Member::factory()->create(['club_id' => Club::factory()->create()->id]);
        $url = "/api/v1/member-documents/{$member->id}";
        $pdf = fn () => UploadedFile::fake()->createWithContent('Antrag.pdf', "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF");

        $this->actingAs($this->user(['members' => 'edit']));
        $id = $this->postJson($url, ['file' => $pdf(), 'kind' => 'application'])->assertCreated()
            ->assertJsonPath('documents.0.kind', 'application')->json('documents.0.id');
        $this->get("$url/$id")->assertOk()->assertHeader('Content-Type', 'application/pdf');
        $this->postJson($url, ['file' => $pdf(), 'kind' => 'unknown'])->assertUnprocessable();
        $this->postJson($url, ['file' => UploadedFile::fake()->createWithContent('a.html', '<html></html>'), 'kind' => 'other'])->assertUnprocessable();
        $this->getJson("/api/v1/member-documents/{$foreign->id}")->assertNotFound();
        $this->getJson("/api/v1/member-documents/{$this->member()->id}/$id")->assertNotFound();
        $this->assertSame('Antrag.pdf', ChangeLog::where('field', 'document')->value('new'));

        // Neither the list of members nor the general files show them
        $this->actingAs($this->user(['members' => 'view', 'finances' => 'edit']));
        $this->getJson($url)->assertForbidden();
        $this->getJson("$url/$id")->assertForbidden();
        $this->assertFalse(auth()->user()->can('view', Media::find($id)));
        $this->assertSame(0, $member->files()->count());

        $this->actingAs($this->user(['memberships' => 'view']));
        $this->getJson($url)->assertOk()->assertJsonCount(1, 'documents');
        $this->deleteJson("$url/$id")->assertForbidden();

        $this->actingAs($this->user(['members' => 'edit']));
        $this->deleteJson("$url/$id")->assertOk()->assertJsonCount(0, 'documents');
        $this->assertNull(Media::find($id));
    }

    public function test_missing_hours_are_counted_for_those_who_have_to_work(): void
    {
        $this->actingAs($this->user(['workHours' => 'edit']));
        $year = now()->year;
        [$worker, $lazy, $exempt] = [$this->member(), $this->member(), $this->member()];
        $old = $this->member(['birthday' => now()->subYears(80)->toDateString()]);
        $new = $this->member([], ['started_at' => ($year + 1) . '-01-01']);
        $gone = $this->member([], ['status' => 'cancelled', 'ended_at' => "$year-01-01"]);
        $foreign = Member::factory()->create(['club_id' => Club::factory()->create()->id]);

        $rules = ['required' => 10, 'fee' => 12.5, 'fromAge' => 18, 'toAge' => 65, 'types' => [$this->type->id]];
        $this->postJson('/api/v1/work-hours/rules', ['toAge' => 10] + $rules)->assertUnprocessable();
        $this->postJson('/api/v1/work-hours/rules', $rules)->assertOk();
        $this->postJson("/api/v1/work-hours/members/{$exempt->id}", ['exempt' => true])->assertOk();
        $this->postJson("/api/v1/work-hours/members/{$foreign->id}", ['exempt' => true])->assertNotFound();

        $entry = ['date' => "$year-01-01", 'task' => 'Rasen mähen', 'hours' => 2.5, 'members' => [$worker->id]];
        $this->postJson('/api/v1/work-hours', $entry)->assertCreated();
        $this->postJson('/api/v1/work-hours', ['hours' => 0] + $entry)->assertUnprocessable();
        $this->postJson('/api/v1/work-hours', ['members' => [$foreign->id]] + $entry)->assertUnprocessable();
        $this->postJson('/api/v1/work-hours', ['date' => now()->addDays(3)->toDateString()] + $entry)->assertUnprocessable();

        $members = collect($this->getJson("/api/v1/work-hours?year=$year")->assertOk()->assertJsonPath('rules.fee', 12.5)->json('members'))->keyBy('id');
        $this->assertEquals([true, 2.5, 7.5, 93.75], array_values(collect($members[$worker->id])->only(['isDue', 'done', 'missing', 'amount'])->all()));
        $this->assertEquals(125, $members[$lazy->id]['amount']);
        foreach ([$exempt, $old, $new] as $member) {
            $this->assertSame([false, 0], [$members[$member->id]['isDue'], (int) $members[$member->id]['missing']]);
        }
        $this->assertArrayNotHasKey($gone->id, $members);

        $id = $members[$worker->id]['entries'][0]['id'];
        $this->actingAs($this->user(['workHours' => 'view']));
        $this->deleteJson("/api/v1/work-hours/$id")->assertForbidden();
        $this->actingAs($this->user(['workHours' => 'edit']));
        $this->deleteJson("/api/v1/work-hours/$id")->assertOk();
        $this->actingAs($this->user(['members' => 'edit']));
        $this->getJson('/api/v1/work-hours')->assertForbidden();
    }

    public function test_amounts_for_missing_hours_are_released_once(): void
    {
        $this->actingAs($this->user(['workHours' => 'edit', 'tools' => 'edit', 'memberships' => 'edit']));
        $year = now()->year - 1;
        [$worker, $lazy] = [$this->member(), $this->member()];
        $this->postJson('/api/v1/work-hours/rules', ['required' => 10, 'fee' => 12.5, 'fromAge' => 18, 'toAge' => 65, 'types' => [$this->type->id]])->assertOk();
        $this->postJson('/api/v1/work-hours', ['date' => "$year-05-01", 'task' => 'Aufbau', 'hours' => 8, 'members' => [$worker->id]])->assertCreated();

        $this->getJson('/api/v1/tools/work-charges')->assertOk()->assertJsonCount(0);
        $this->postJson('/api/v1/work-hours/release', ['year' => $year + 1])->assertUnprocessable();
        $this->postJson('/api/v1/work-hours/release', ['year' => $year])->assertOk()->assertJsonPath('released', 2);
        $charges = collect($this->getJson('/api/v1/tools/work-charges')->assertOk()->json())->keyBy('mid');
        $this->assertSame([2500, 12500], [$charges[$worker->membership_id]['cents'], $charges[$lazy->membership_id]['cents']]);

        // Collected once, and neither another release nor taking it back brings it up again
        $id = $charges[$lazy->membership_id]['id'];
        $this->postJson('/api/v1/tools/memberships', ['items' => [], 'work' => [['id' => $id, 'state' => 'collected']]])->assertOk();
        $this->getJson("/api/v1/work-hours?year=$year")->assertJsonPath('isOver', true)->assertJsonPath('isOutdated', false);
        $this->postJson('/api/v1/work-hours', ['date' => "$year-06-01", 'task' => 'Abbau', 'hours' => 2, 'members' => [$worker->id]])->assertCreated();
        $this->getJson("/api/v1/work-hours?year=$year")->assertJsonPath('isOutdated', true);
        $this->postJson('/api/v1/work-hours/release', ['year' => $year])->assertOk()->assertJsonPath('released', 0);
        $this->getJson('/api/v1/tools/work-charges')->assertJsonCount(0);
        $this->deleteJson('/api/v1/work-hours/release', ['year' => $year])->assertOk()->assertJsonPath('withdrawn', 0);
        $this->assertSame('collected', \App\Models\WorkCharge::sole()->state);

        // A cancelled debit makes it open again, another club cannot touch it
        $this->postJson('/api/v1/tools/memberships', ['items' => [], 'work' => [['id' => $id, 'state' => 'open']]])->assertOk();
        $this->getJson('/api/v1/tools/work-charges')->assertJsonCount(1);
        setPermissionsTeamId(Club::factory()->create());
        $this->actingAs($this->user(['tools' => 'edit', 'memberships' => 'edit']));
        $this->postJson('/api/v1/tools/memberships', ['items' => [], 'work' => [['id' => $id, 'state' => 'paid']]]);
        $this->assertSame('open', \App\Models\WorkCharge::sole()->state);

        setPermissionsTeamId($this->club);
        $this->actingAs($this->user(['workHours' => 'view']));
        $this->postJson('/api/v1/work-hours/release', ['year' => $year])->assertForbidden();
        $this->getJson('/api/v1/tools/work-charges')->assertForbidden();
    }

    public function test_hunting_licences_are_listed_before_they_end(): void
    {
        $soon = $this->member(['has_hunting_license' => true, 'hunting_license_valid_until' => now()->addDays(30)->toDateString()]);
        $this->member(['has_hunting_license' => true, 'hunting_license_valid_until' => now()->addYear()->toDateString()]);
        $this->member(['has_hunting_license' => true]);
        $this->member(['has_hunting_license' => false, 'hunting_license_valid_until' => now()->toDateString()]);

        $this->actingAs($this->user(['members' => 'view']));
        $this->getJson('/api/v1/member-records/statistics')->assertOk()->assertJsonCount(1, 'licenses')->assertJsonPath('licenses.0.id', (string) $soon->id);
    }
}
