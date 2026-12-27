<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\TwoFactor;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use PragmaRX\Google2FAQRCode\Google2FA;

/** Everyone looks after the second step of their own login. */
class TwoFactorController extends Controller
{
    public function show(Request $request)
    {
        return response()->json($this->state($request->user()));
    }

    /** A new secret. It counts only after a code from the app was entered. */
    public function start(Request $request)
    {
        $user = $request->user();
        $this->checkPassword($request);
        abort_if(TwoFactor::isOn($user), 409);

        $secret = TwoFactor::provider()->generateSecret();
        Cache::put($this->key($user), Crypt::encryptString($secret), now()->addMinutes(20));

        return response()->json([
            'secret' => trim(chunk_split($secret, 4, ' ')),
            'qr' => $this->qr($user, $secret),
        ]);
    }

    public function confirm(Request $request)
    {
        $user = $request->user();
        abort_if(TwoFactor::isOn($user), 409);
        $code = preg_replace('/\s+/', '', $request->validate(['code' => ['required', 'string', 'max:50']])['code']);
        $stored = Cache::get($this->key($user));

        if (!$stored) {
            throw ValidationException::withMessages(['code' => ['Die Einrichtung ist abgelaufen. Bitte noch einmal beginnen.']]);
        }
        $secret = Crypt::decryptString($stored);
        if (!TwoFactor::provider()->verifyCode($code, $secret, true)) {
            throw ValidationException::withMessages(['code' => ['Der Code stimmt nicht. Bitte den aktuellen Code aus der App eingeben und prüfen, ob die Uhrzeit auf dem Handy stimmt.']]);
        }

        Cache::forget($this->key($user));
        $codes = $this->newCodes($user);
        $user->saveAppAuthenticationSecret($secret);
        // Whoever is logged in elsewhere has to use the code as well
        $user->tokens()->whereKeyNot($user->currentAccessToken()->getKey())->delete();

        return response()->json(['recoveryCodes' => $codes] + $this->state($user));
    }

    public function codes(Request $request)
    {
        $this->checkPassword($request);
        $this->checkCode($request);

        return response()->json(['recoveryCodes' => $this->newCodes($request->user())] + $this->state($request->user()));
    }

    public function destroy(Request $request)
    {
        $this->checkPassword($request);
        $this->checkCode($request);
        TwoFactor::turnOff($request->user());

        return response()->json($this->state($request->user()));
    }

    /** @return array<string> */
    private function newCodes(User $user): array
    {
        $codes = TwoFactor::provider()->generateRecoveryCodes();
        TwoFactor::provider()->saveRecoveryCodes($user, $codes);

        return $codes;
    }

    private function state(User $user): array
    {
        $user = $user->fresh();

        return ['enabled' => TwoFactor::isOn($user), 'codesLeft' => count($user->getAppAuthenticationRecoveryCodes() ?? [])];
    }

    private function checkPassword(Request $request): void
    {
        $password = $request->validate(['password' => ['required', 'string', 'max:255']])['password'];
        if (!Hash::check($password, $request->user()->password)) {
            throw ValidationException::withMessages(['password' => ['Das Passwort stimmt nicht.']]);
        }
    }

    private function checkCode(Request $request): void
    {
        abort_unless(TwoFactor::isOn($request->user()), 409);
        $code = $request->validate(['code' => ['required', 'string', 'max:50']])['code'];
        if ($problem = TwoFactor::check($request->user(), $code)) {
            throw ValidationException::withMessages(['code' => [
                $problem === TwoFactor::LOCKED ? 'Zu viele falsche Codes. Bitte 15 Minuten warten.' : 'Der Code stimmt nicht oder wurde schon benutzt. Bitte den nächsten Code abwarten.',
            ]]);
        }
    }

    private function key(User $user): string
    {
        return "two-factor-setup:{$user->id}";
    }

    private function qr(User $user, string $secret): string
    {
        $image = app(Google2FA::class)->getQRCodeInline('vereinfacht', $user->email, $secret);

        return str_starts_with($image, 'data:') ? $image : 'data:image/svg+xml;base64,' . base64_encode($image);
    }
}
