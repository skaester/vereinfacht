<?php

namespace App\Support;

use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Mail;

/**
 * Mail server entered in the admin panel. It applies to the whole installation
 * and replaces the one of the environment. The file is encrypted and part of
 * the backup.
 */
class MailSettings
{
    private static ?int $applied = null;

    private static ?array $original = null;

    public static function file(): string
    {
        return storage_path('app/tools/mail.enc');
    }

    /** @return array{host?: string, port?: int, username?: string, password?: string, address?: string, name?: string} */
    public static function get(): array
    {
        if (!is_file(self::file())) {
            return [];
        }
        try {
            return json_decode(Crypt::decryptString((string) file_get_contents(self::file())), true) ?: [];
        } catch (DecryptException) {
            return [];
        }
    }

    public static function store(array $settings): void
    {
        if (!is_dir(dirname(self::file()))) {
            mkdir(dirname(self::file()), 0700, true);
        }
        $new = self::file() . '.neu';
        file_put_contents($new, Crypt::encryptString(json_encode($settings)), LOCK_EX);
        chmod($new, 0600);
        rename($new, self::file());
        self::$applied = null;
        self::apply();
    }

    public static function forget(): void
    {
        @unlink(self::file());
        self::apply();
    }

    /** Workers run for a long time, so they look for changes before each job. */
    public static function apply(): void
    {
        clearstatcache(true, self::file());
        $changed = is_file(self::file()) ? (filemtime(self::file()) ?: 0) : 0;
        if (self::$applied === $changed) {
            return;
        }
        self::$original ??= config()->get(['mail.default', 'mail.mailers.smtp', 'mail.from']);
        self::$applied = $changed;
        if ($settings = self::get()) {
            self::use($settings);
        } else {
            config(self::$original);
            if (app()->resolved('mail.manager')) {
                Mail::purge('smtp');
            }
        }
    }

    /** Back to what is stored, after a test with other settings. */
    public static function reset(): void
    {
        self::$applied = null;
        self::apply();
    }

    /** Passwords are never sent without encryption, as with "vereinfacht mail". */
    public static function use(array $settings): void
    {
        config([
            'mail.default' => 'smtp',
            'mail.mailers.smtp' => [
                'transport' => 'smtp',
                'scheme' => (int) $settings['port'] === 465 ? 'smtps' : 'smtp',
                'require_tls' => $settings['username'] !== '',
                'host' => $settings['host'],
                'port' => (int) $settings['port'],
                'username' => $settings['username'],
                'password' => $settings['password'],
                'timeout' => 15,
                'local_domain' => config('mail.mailers.smtp.local_domain'),
            ],
            'mail.from.address' => $settings['address'],
            'mail.from.name' => $settings['name'],
        ]);
        if (app()->resolved('mail.manager')) {
            Mail::purge('smtp');
        }
    }

    /** What went wrong in words the club understands. */
    public static function explain(\Throwable $error): string
    {
        $text = $error->getMessage();
        $reason = match (true) {
            (bool) preg_match('/authenticat|\b53[45]\b/i', $text) => 'Benutzername oder Passwort stimmt nicht. Manche Anbieter verlangen ein eigenes Passwort für E-Mail-Programme.',
            (bool) preg_match('/TLS|SSL|certificate/i', $text) => 'Es kam keine sichere Verbindung zustande. Bitte Mailserver und Port prüfen. Das Passwort wurde nicht unverschlüsselt gesendet.',
            (bool) preg_match('/could not be established|timed out/i', $text) => 'Der Mailserver ist nicht erreichbar. Bitte Servername und Port prüfen.',
            (bool) preg_match('/\b55[034]\b/', $text) => 'Der Mailserver hat Absender oder Empfänger abgelehnt. Die Absenderadresse muss zum Postfach gehören.',
            default => 'Der Mailserver hat die E-Mail nicht angenommen.',
        };
        if (preg_match('/with message "([^"]+)"/', $text, $match)) {
            $reason .= ' Antwort des Servers: ' . mb_substr(trim(preg_replace('/\s+/u', ' ', $match[1]) ?? ''), 0, 200);
        }

        return $reason;
    }
}
