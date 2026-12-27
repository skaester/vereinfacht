<?php

namespace App\JsonApi\Filters;

use LaravelJsonApi\Eloquent\Contracts\Filter;
use LaravelJsonApi\Eloquent\Filters\Concerns\IsSingular;

/** Memberships by payment period, several separated by commas. "none" finds those without one. */
class PaymentPeriodFilter implements Filter
{
    use IsSingular;

    public function __construct(private readonly string $name)
    {
    }

    public static function make(string $name): self
    {
        return new static($name);
    }

    public function key(): string
    {
        return $this->name;
    }

    public function apply($query, $value)
    {
        $values = is_array($value) ? $value : explode(',', (string) $value);
        $ids = array_filter($values, 'ctype_digit');

        return $query->where(function ($query) use ($values, $ids) {
            $query->whereIn('payment_period_id', $ids);
            if (in_array('none', $values, true)) {
                $query->orWhereNull('payment_period_id');
            }
        });
    }
}
