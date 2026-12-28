<?php

namespace App\Console\Commands;

use App\Models\Club;
use App\Models\Member;
use App\Models\Membership;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\HtmlString;

/**
 * Tells the club by email about coming birthdays. The
 * service outside of Docker calls this once a day.
 */
class ToolsRemind extends Command
{
    /** Anniversaries of the membership, unless the club chose others. */
    public const YEARS = [10, 25, 40, 50, 60, 70, 75];

    protected $signature = 'tools:remind';

    protected $description = 'Reminds clubs of birthdays';

    public function handle(): int
    {
        $failed = false;
        Membership::followDates();
        \App\Models\ChangeLog::prune();

        foreach (glob(self::folder() . '/reminder-*.json') ?: [] as $file) {
            if (!preg_match('/reminder-(\d+)\.json$/', $file, $match)) {
                continue;
            }
            $clubId = (int) $match[1];
            $settings = self::settings($clubId);

            if (!($settings['on'] ?? false) || !Club::withoutGlobalScopes()->whereKey($clubId)->exists()) {
                continue;
            }

            // Everything since the last reminder, so days without a server are made up for
            $until = self::today()->addDays($settings['days']);
            $from = isset($settings['until']) ? CarbonImmutable::parse($settings['until'])->addDay() : self::today();
            $from = $from->max(self::today());

            if ($from->gt($until)) {
                continue;
            }

            try {
                $events = self::events($clubId, ['years' => []] + $settings, $from, $until);
                if ($events) {
                    self::send($clubId, $settings['to'], $events);
                }
                self::write($clubId, ['until' => $until->format('Y-m-d')] + $settings);
            } catch (\Throwable $error) {
                report($error);
                $failed = true;
            }
        }

        return $failed ? self::FAILURE : self::SUCCESS;
    }

    public static function settings(int $clubId): array
    {
        $file = self::folder() . "/reminder-$clubId.json";

        return is_file($file) ? (json_decode(file_get_contents($file), true) ?: []) : [];
    }

    public static function store(int $clubId, array $settings): void
    {
        $old = self::settings($clubId);

        // Only a running reminder keeps its place, otherwise the next one starts today
        if (($old['on'] ?? false) && $settings['on'] && isset($old['until'])) {
            $settings['until'] = $old['until'];
        }
        self::write($clubId, $settings);
    }

    /** Sends what the next 60 days would bring and returns the number of entries. */
    public static function test(int $clubId, array $settings): int
    {
        $events = self::events($clubId, ['years' => []] + $settings, self::today(), self::today()->addDays(60));
        self::send($clubId, $settings['to'], $events, true);

        return count($events);
    }

    /** @return array<int, array{date: CarbonImmutable, name: string, text: string, number: int, day: string, member: Member, membership: ?Membership}> */
    public static function events(int $clubId, array $settings, CarbonImmutable $from, CarbonImmutable $until): array
    {
        $members = Member::withoutGlobalScopes()->where('club_id', $clubId)->where('status', '!=', 'inactive')->get();
        $memberships = Membership::withoutGlobalScopes()->whereIn('id', $members->pluck('membership_id')->filter())->get()->keyBy('id');
        $events = [];

        foreach ($members as $member) {
            $membership = $memberships->get($member->membership_id);
            $ended = $membership?->ended_at?->timezone('Europe/Berlin')->format('Y-m-d');
            $birthday = $member->birthday?->format('Y-m-d');
            $start = $membership?->status === 'applied' ? null : $membership?->started_at?->timezone('Europe/Berlin')->format('Y-m-d');

            // Children who joined later have no start date of their own
            if ($start && $birthday && $birthday > $start) {
                $start = null;
            }

            foreach (range($from->year, $until->year) as $year) {
                foreach ([[$birthday, $settings['every'] ? null : $settings['birthdays'], 'wird %d Jahre alt'], [$start, $settings['years'], '%d Jahre Mitglied']] as [$day, $wanted, $text]) {
                    $number = $day ? $year - (int) substr($day, 0, 4) : 0;
                    if ($number < 1 || ($wanted !== null && !in_array($number, $wanted))) {
                        continue;
                    }
                    $date = self::anniversary($day, $year);
                    if ($date->gte($from) && $date->lte($until) && !($ended && $ended < $date->format('Y-m-d'))) {
                        $events[] = ['date' => $date, 'name' => $member->full_name, 'text' => sprintf($text, $number), 'number' => $number, 'day' => $day, 'member' => $member, 'membership' => $membership];
                    }
                }
            }
        }
        usort($events, fn ($a, $b) => [$a['date'], $a['name']] <=> [$b['date'], $b['name']]);

        return $events;
    }

    private static function anniversary(string $day, int $year): CarbonImmutable
    {
        [, $month, $date] = array_map('intval', explode('-', $day));
        if ($month === 2 && $date === 29 && !checkdate(2, 29, $year)) {
            $date = 28;
        }

        return CarbonImmutable::create($year, $month, $date, 0, 0, 0, 'Europe/Berlin');
    }

    private static function send(int $clubId, string $to, array $events, bool $test = false): void
    {
        $club = Club::withoutGlobalScopes()->findOrFail($clubId);
        $days = ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'];
        $lines = array_map(fn ($event) => $days[$event['date']->dayOfWeek] . ' ' . $event['date']->format('d.m.Y') . ': ' . $event['name'] . ' ' . $event['text'], $events);
        $intro = $test ? 'Das ist eine Probe-E-Mail. In den nächsten 60 Tagen stehen an:' : 'Demnächst stehen an:';
        if (!$lines) {
            $lines = ['Nichts in diesem Zeitraum.'];
        }
        $outro = 'Glückwünsche schreiben: in vereinfacht unter Kommunikation, Geburtstage & Jubiläen. Dort lässt sich diese Erinnerung auch abschalten.';
        $html = '<p>' . e($intro) . '</p><ul><li>' . implode('</li><li>', array_map('e', $lines)) . '</li></ul><p>' . e($outro) . '</p>';
        $text = $intro . "\n\n- " . implode("\n- ", $lines) . "\n\n" . $outro . "\n";

        config(['mail.mailers.smtp.timeout' => 15]);
        Mail::send(['html' => new HtmlString($html), 'raw' => $text], [], fn ($mail) => $mail->to($to)
            ->subject(($test ? 'Probe: ' : '') . 'Geburtstage')->from(config('mail.from.address'), $club->title));
    }

    public static function today(): CarbonImmutable
    {
        return CarbonImmutable::now('Europe/Berlin')->startOfDay();
    }

    private static function folder(): string
    {
        return storage_path('app/tools');
    }

    private static function write(int $clubId, array $settings): void
    {
        if (!is_dir(self::folder())) {
            mkdir(self::folder(), 0700, true);
        }
        file_put_contents(self::folder() . "/reminder-$clubId.json", json_encode($settings), LOCK_EX);
    }
}
