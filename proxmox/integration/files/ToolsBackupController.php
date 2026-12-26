<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;

/**
 * Backups hold the data of all clubs, so only super admins may use them.
 */
class ToolsBackupController extends Controller
{
    public function show(Request $request)
    {
        $user = $request->user();
        abort_unless($user instanceof User && $user->isSuperAdmin(), 403);

        return response()->json(['allowed' => true]);
    }
}
