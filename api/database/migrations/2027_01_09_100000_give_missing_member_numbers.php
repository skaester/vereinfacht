<?php

use App\Models\Member;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /** Members that were added in the admin panel had none. */
    public function up(): void
    {
        foreach (DB::table('members')->whereNull('member_number')->whereNotNull('club_id')->orderBy('id')->get(['id', 'club_id']) as $member) {
            DB::table('members')->where('id', $member->id)->update(['member_number' => $number = Member::takeNumber($member->club_id)]);
            DB::table('clubs')->where('id', $member->club_id)->where('last_member_number', '<', $number)->update(['last_member_number' => $number]);
        }
    }

    public function down(): void {}
};
