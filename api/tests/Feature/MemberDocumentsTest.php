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

class MemberDocumentsTest extends TestCase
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
