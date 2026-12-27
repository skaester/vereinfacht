<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $this->numbers();
        $this->license();
        $this->memberships();
        $this->texts();
    }

    /** Numbers are never given twice, not even those of deleted members. */
    private function numbers(): void
    {
        if (!Schema::hasColumn('clubs', 'last_member_number')) {
            Schema::table('clubs', fn (Blueprint $table) => $table->unsignedBigInteger('last_member_number')->default(0));
        }
        if (!Schema::hasTable('former_member_numbers')) {
            Schema::create('former_member_numbers', function (Blueprint $table) {
                $table->id();
                $table->foreignId('club_id')->constrained()->cascadeOnDelete();
                $table->unsignedBigInteger('number');
                $table->unique(['club_id', 'number']);
            });
        }

        foreach (DB::table('clubs')->pluck('id') as $clubId) {
            $last = (int) DB::table('members')->where('club_id', $clubId)->max('member_number');
            $seen = [];
            foreach (DB::table('members')->where('club_id', $clubId)->orderBy('id')->get(['id', 'member_number']) as $member) {
                // The oldest member keeps a number that several have
                if (!$member->member_number || isset($seen[$member->member_number])) {
                    DB::table('members')->where('id', $member->id)->update(['member_number' => ++$last]);
                } else {
                    $seen[$member->member_number] = true;
                }
            }
            DB::table('clubs')->where('id', $clubId)->update(['last_member_number' => $last]);
        }

        if (!Schema::hasIndex('members', ['club_id', 'member_number'], 'unique')) {
            Schema::table('members', fn (Blueprint $table) => $table->unique(['club_id', 'member_number'], 'members_number_unique'));
        }
        if (Schema::hasIndex('members', 'members_club_id_member_number_index')) {
            Schema::table('members', fn (Blueprint $table) => $table->dropIndex(['club_id', 'member_number']));
        }
    }

    /** Any entry has meant yes so far. */
    private function license(): void
    {
        if (Schema::hasColumn('members', 'has_hunting_license')) {
            return;
        }
        Schema::table('members', fn (Blueprint $table) => $table->boolean('has_hunting_license')->default(false));

        $ids = DB::table('members')->whereNotNull('hunting_license')->get(['id', 'hunting_license'])
            ->reject(fn ($member) => in_array(mb_strtolower(trim($member->hunting_license)), ['', 'nein', 'n', 'no', 'kein', 'keiner', '0', 'false', '-', '–'], true))
            ->pluck('id');
        foreach ($ids->chunk(500) as $part) {
            DB::table('members')->whereIn('id', $part)->update(['has_hunting_license' => true]);
        }
        Schema::table('members', fn (Blueprint $table) => $table->dropColumn('hunting_license'));
    }

    private function memberships(): void
    {
        if (!Schema::hasColumn('memberships', 'admission_fee_state')) {
            Schema::table('memberships', function (Blueprint $table) {
                // open, collected, paid, waived or done (from before this was recorded)
                $table->string('admission_fee_state', 20)->default('open');
                $table->string('admission_fee_note')->nullable();
                // When an application becomes a membership: the day its fee is collected
                $table->date('activate_on')->nullable();
            });
            DB::table('memberships')->where(fn ($query) => $query->whereNull('status')->orWhere('status', '!=', 'applied'))
                ->update(['admission_fee_state' => 'done']);
        }

        // Only one status is left. The list of members has shown "inactive" for these.
        $paused = DB::table('members')->join('memberships', 'memberships.owner_member_id', '=', 'members.id')
            ->where('members.status', 'inactive')->where('memberships.status', 'active')->pluck('memberships.id');
        foreach ($paused->chunk(500) as $part) {
            DB::table('memberships')->whereIn('id', $part)->update(['status' => 'inactive']);
        }

        $today = now('Europe/Berlin')->toDateString();
        foreach (DB::table('memberships')->whereNotNull('status')->get(['id', 'status', 'ended_at'])->groupBy(
            fn ($item) => $item->status === 'applied' || ($item->status === 'cancelled' && $item->ended_at && substr($item->ended_at, 0, 10) < $today) ? 'inactive' : 'active'
        ) as $status => $list) {
            foreach ($list->pluck('id')->chunk(500) as $part) {
                DB::table('members')->whereIn('membership_id', $part)->update(['status' => $status]);
            }
        }
    }

    /** The editor has stored empty texts as an empty paragraph. */
    private function texts(): void
    {
        foreach (['clubs' => 'apply_title', 'membership_types' => 'description'] as $table => $column) {
            foreach (DB::table($table)->whereNotNull($column)->get(['id', $column]) as $row) {
                $texts = json_decode($row->$column, true);
                if (!is_array($texts)) {
                    continue;
                }
                $kept = array_filter($texts, fn ($text) => !\App\Classes\Sanitizer::isBlank($text));
                if (count($kept) !== count($texts)) {
                    DB::table($table)->where('id', $row->id)->update([$column => json_encode((object) $kept, JSON_UNESCAPED_UNICODE)]);
                }
            }
        }
    }

    public function down(): void
    {
        Schema::table('members', function (Blueprint $table) {
            $table->index(['club_id', 'member_number']);
            $table->string('hunting_license')->nullable();
        });
        DB::table('members')->where('has_hunting_license', true)->update(['hunting_license' => 'Jagdschein']);
        Schema::table('members', function (Blueprint $table) {
            $table->dropUnique('members_number_unique');
            $table->dropColumn('has_hunting_license');
        });
        Schema::table('memberships', fn (Blueprint $table) => $table->dropColumn(['admission_fee_state', 'admission_fee_note', 'activate_on']));
        Schema::table('clubs', fn (Blueprint $table) => $table->dropColumn('last_member_number'));
        Schema::dropIfExists('former_member_numbers');
    }
};
