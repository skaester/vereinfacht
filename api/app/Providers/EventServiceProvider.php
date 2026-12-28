<?php

namespace App\Providers;

use App\Events\AppliedForMembership;
use App\Listeners\SendApplicationNotifications;
use App\Models\Member;
use App\Models\Membership;
use App\Models\MembershipType;
use App\Observers\ChangeLogObserver;
use App\Observers\MemberObserver;
use App\Observers\MembershipObserver;
use App\Models\User;
use Illuminate\Auth\Events\Login;
use Illuminate\Auth\Events\Registered;
use Illuminate\Auth\Listeners\SendEmailVerificationNotification;
use Illuminate\Foundation\Support\Providers\EventServiceProvider as ServiceProvider;
use Illuminate\Support\Facades\Event;

class EventServiceProvider extends ServiceProvider
{
    /**
     * The event to listener mappings for the application.
     *
     * @var array<class-string, array<int, class-string>>
     */
    protected $listen = [
        Registered::class => [
            SendEmailVerificationNotification::class,
        ],
        AppliedForMembership::class => [
            SendApplicationNotifications::class,
        ],
    ];

    /**
     * The model observers for your application.
     *
     * @var array
     */
    protected $observers = [
        Member::class => [MemberObserver::class, ChangeLogObserver::class],
        Membership::class => [MembershipObserver::class, ChangeLogObserver::class],
        MembershipType::class => [ChangeLogObserver::class],
    ];

    /**
     * Register any events for your application.
     */
    public function boot(): void
    {
        // The admin panel, only fired once the code of the second factor was right
        Event::listen(fn (Login $event) => $event->user instanceof User && $event->user->noteLogin());
    }

    /**
     * Determine if events and listeners should be automatically discovered.
     */
    public function shouldDiscoverEvents(): bool
    {
        return false;
    }
}
