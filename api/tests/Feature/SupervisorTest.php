<?php

namespace Tests\Feature;

use App\Filament\Resources\Roles\RoleResource;
use App\Models\Club;
use App\Models\Media;
use App\Models\Member;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SupervisorTest extends TestCase
{
    private Club $club;

    private Member $member;

    private Member $other;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake(config('media-library.disk_name'));
        $this->club = Club::factory()->create();
        setPermissionsTeamId($this->club);
        [$this->member, $this->other] = Member::factory()->count(2)->create(['club_id' => $this->club->id]);
    }

    private function pdf(): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('Aufsicht 2026.pdf', "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF");
    }

    private function user(array $areas): User
    {
        $user = User::factory()->create();
        $user->assignRole(RoleResource::saveRole(['display_name' => 'Rolle' . $user->id, 'areas' => $areas]));

        return $user;
    }

    public function test_proofs_are_stored_per_member_and_stay_within_the_club(): void
    {
        $foreign = Member::factory()->create(['club_id' => Club::factory()->create()->id]);
        $url = "/api/v1/supervisors/{$this->member->id}";
        $this->actingAs($this->user(['members' => 'edit']));

        $id = $this->postJson("$url/proofs", ['file' => $this->pdf()])->assertCreated()->json('files.0.id');
        $this->assertTrue($this->member->fresh()->is_range_supervisor);
        $this->assertTrue($this->member->fresh()->has_supervisor_proof);
        $this->assertSame($this->club->id, Media::find($id)->club_id);
        $this->get("$url/proofs/$id")->assertOk()->assertHeader('Content-Type', 'application/pdf');

        $this->postJson("$url/proofs", ['file' => UploadedFile::fake()->createWithContent('a.html', '<html></html>')])->assertUnprocessable();
        $this->postJson("/api/v1/supervisors/{$foreign->id}/proofs", ['file' => $this->pdf()])->assertNotFound();
        $this->getJson("/api/v1/supervisors/{$this->other->id}/proofs/$id")->assertNotFound();

        $this->postJson($url, ['isSupervisor' => true, 'issuedAt' => '2026-03-01', 'validUntil' => '2025-01-01'])->assertUnprocessable();
        $this->postJson($url, ['isSupervisor' => true, 'issuedAt' => '2026-03-01', 'validUntil' => null])->assertOk()->assertJson(['issuedAt' => '2026-03-01', 'validUntil' => null]);

        $found = $this->getJson('/api/v1/members?filter[supervisor]=true', ['Accept' => 'application/vnd.api+json'])->assertOk()->json('data');
        $this->assertSame([(string) $this->member->id], array_column($found, 'id'));

        $this->deleteJson("$url/proofs/$id")->assertOk()->assertJson(['files' => []]);
        $this->assertNull(Media::find($id));
    }

    public function test_a_role_can_be_limited_to_the_supervisors(): void
    {
        $this->actingAs($this->user(['members' => 'edit']));
        $url = "/api/v1/supervisors/{$this->member->id}";
        $id = $this->postJson("$url/proofs", ['file' => $this->pdf()])->json('files.0.id');

        $viewer = $this->user(['supervisors' => 'view']);
        $this->assertEqualsCanonicalizing(['view clubs', 'view supervisors'], $viewer->getAllPermissions()->pluck('name')->all());
        $this->actingAs($viewer);
        $list = $this->getJson('/api/v1/supervisors')->assertOk()->json('members');
        $this->assertCount(1, $list);
        $this->assertEqualsCanonicalizing(['id', 'name', 'number', 'isSupervisor', 'issuedAt', 'validUntil', 'files'], array_keys($list[0]));
        $this->get("$url/proofs/$id")->assertOk();
        $this->getJson("/api/v1/supervisors/{$this->other->id}")->assertNotFound();
        $this->postJson($url, ['isSupervisor' => false])->assertForbidden();
        $this->postJson("$url/proofs", ['file' => $this->pdf()])->assertForbidden();
        $this->deleteJson("$url/proofs/$id")->assertForbidden();
        $this->get("/api/v1/media/$id/download")->assertForbidden();
        $this->getJson('/api/v1/member-records/options')->assertForbidden();
        foreach (['members', "members/{$this->member->id}", 'memberships'] as $path) {
            $this->getJson("/api/v1/$path", ['Accept' => 'application/vnd.api+json'])->assertForbidden();
        }

        $this->actingAs($this->user(['supervisors' => 'edit']));
        $this->postJson($url, ['isSupervisor' => true, 'validUntil' => '2030-01-01'])->assertOk();
        $this->postJson("/api/v1/supervisors/{$this->other->id}", ['isSupervisor' => true])->assertNotFound();

        $this->actingAs($this->user(['finances' => 'edit']))->getJson('/api/v1/supervisors')->assertForbidden();
    }
}
