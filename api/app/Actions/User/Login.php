<?php

namespace App\Actions\User;

use App\Models\Scopes\ClubScope;
use App\Models\User;
use App\Support\TwoFactor;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class LoginActionResult
{
    public function __construct(public string $token, public User $user, public int $clubId)
    {
    }
}

class Login
{
    public function execute(Request $request): LoginActionResult
    {
        $credentials = $request->validate([
            'email' => 'required|email',
            'password' => 'required',
            'code' => ['nullable', 'string', 'max:50'],
        ]);

        $user = User::withoutGlobalScope(ClubScope::class)->where('email', $credentials['email'])->first();

        if (!$user || !Hash::check($credentials['password'], $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['The provided credentials are incorrect.'],
            ]);
        }

        $club = $user->getDefaultClub();

        if (!$club) {
            throw new AuthorizationException('The user has no association to any club.');
        }

        setPermissionsTeamId($club);

        if (!$user->can('view clubs')) {
            throw new AuthorizationException('Your role does not allow to login.');
        }

        // Last, so that a code is not used up by a login that fails anyway
        if (TwoFactor::isOn($user) && $problem = TwoFactor::check($user, $credentials['code'] ?? null)) {
            throw ValidationException::withMessages(['code' => [$problem]]);
        }

        $user->noteLogin();

        return new LoginActionResult(
            $user->createToken('Club Admin Auth Token', ['*'], now()->addWeek())->plainTextToken,
            $user,
            $club->id,
        );
    }
}
