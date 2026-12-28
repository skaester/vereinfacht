<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;

/** Shared by the areas with a permission of their own. */
abstract class ClubAreaController extends Controller
{
    protected function clubFor(Request $request, string $permission): int
    {
        abort_unless($request->user() instanceof User && $request->user()->can($permission), 403);

        return (int) getPermissionsTeamId() ?: abort(403);
    }
}
