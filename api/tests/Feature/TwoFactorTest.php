<?php

namespace Tests\Feature;

use App\Models\Club;
use App\Models\User;
use App\Support\TwoFactor;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class TwoFactorTest extends TestCase
{
    use DatabaseTransactions;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $club = Club::factory()->create();
        setPermissionsTeamId($club);
        $this->user = User::factory()->create(['password' => 'geheim-123']);
        $this->user->assignRole('club admin');
    }

    private function login(array $more = [])
    {
        app('auth')->forgetGuards();

        return $this->postJson('/api/v1/users/login', ['email' => $this->user->email, 'password' => 'geheim-123'] + $more);
    }

    private function code(string $secret, int $steps = 0): string
    {
        $otp = app(\PragmaRX\Google2FAQRCode\Google2FA::class);

        return $otp->oathTotp($secret, $otp->getTimestamp() + $steps);
    }

    public function test_set_up_log_in_and_turn_off(): void
    {
        $this->login()->assertOk();
        $token = $this->user->createToken('test')->accessToken;
        $api = fn (string $method, string $path, array $data = []) => $this->actingAs($this->user->fresh()->withAccessToken($token), 'sanctum')->json($method, "/api/v1/$path", $data);

        $api('GET', 'two-factor')->assertOk()->assertExactJson(['enabled' => false, 'codesLeft' => 0]);
        $api('POST', 'two-factor', ['password' => 'falsch'])->assertUnprocessable();
        $setup = $api('POST', 'two-factor', ['password' => 'geheim-123'])->assertOk();
        $this->assertStringStartsWith('data:image/', $setup->json('qr'));
        $secret = str_replace(' ', '', $setup->json('secret'));

        // Not on before the first code
        $this->assertFalse(TwoFactor::isOn($this->user->fresh()));
        $api('POST', 'two-factor/confirm', ['code' => '000000'])->assertUnprocessable();
        $done = $api('POST', 'two-factor/confirm', ['code' => $this->code($secret, -1)])->assertOk()->assertJson(['enabled' => true, 'codesLeft' => 8]);
        $this->assertStringNotContainsString($secret, (string) DB::table('users')->where('id', $this->user->id)->value('app_authentication_secret'));
        $this->assertSame(1, $this->user->tokens()->count());

        $this->assertStringContainsString('TWO_FACTOR_REQUIRED', $this->login()->assertUnprocessable()->getContent());
        $this->assertStringContainsString('TWO_FACTOR_INVALID', $this->login(['code' => '000000'])->assertUnprocessable()->getContent());
        $answer = $this->login(['code' => $this->code($secret)])->assertOk();
        $this->assertStringNotContainsString('app_authentication', $answer->getContent());
        // A code works once
        $this->assertStringContainsString('TWO_FACTOR_INVALID', $this->login(['code' => $this->code($secret)])->assertUnprocessable()->getContent());

        $recovery = $done->json('recoveryCodes.0');
        $this->travel(2)->minutes();
        $this->login(['code' => $recovery])->assertOk();
        $this->login(['code' => $recovery])->assertUnprocessable();

        $api('GET', 'two-factor')->assertJson(['codesLeft' => 7]);
        $api('DELETE', 'two-factor', ['password' => 'geheim-123', 'code' => 'nein'])->assertUnprocessable();
        $api('DELETE', 'two-factor', ['password' => 'geheim-123', 'code' => $done->json('recoveryCodes.1')])->assertOk()->assertJson(['enabled' => false]);
        $this->login()->assertOk();
    }

    public function test_guessing_codes_is_stopped(): void
    {
        $this->user->saveAppAuthenticationSecret($secret = TwoFactor::provider()->generateSecret());
        foreach (range(1, 5) as $ignored) {
            $this->assertSame(TwoFactor::INVALID, TwoFactor::check($this->user, '000000'));
        }
        $this->assertSame(TwoFactor::LOCKED, TwoFactor::check($this->user, $this->code($secret)));

        $this->artisan('tools:two-factor-off', ['email' => 'niemand@test.de'])->assertFailed();
        $this->artisan('tools:two-factor-off', ['email' => $this->user->email])->assertSuccessful();
        $this->login()->assertOk();
    }

    public function test_a_wrong_password_does_not_reveal_the_second_step(): void
    {
        $this->user->saveAppAuthenticationSecret(TwoFactor::provider()->generateSecret());
        $answer = $this->postJson('/api/v1/users/login', ['email' => $this->user->email, 'password' => 'falsch'])->assertUnprocessable();
        $this->assertStringNotContainsString('TWO_FACTOR', $answer->getContent());
    }

    public function test_too_many_logins_are_stopped(): void
    {
        foreach (range(1, 10) as $ignored) {
            $this->postJson('/api/v1/users/login', ['email' => 'viele@test.de', 'password' => 'falsch'])->assertUnprocessable();
        }
        $this->postJson('/api/v1/users/login', ['email' => 'viele@test.de', 'password' => 'falsch'])->assertStatus(429);
    }
}
