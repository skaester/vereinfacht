<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WorkCharge extends Model
{
    public const STATES = ['open', 'billed', 'collected', 'paid', 'waived'];

    protected $guarded = [];

    protected $casts = ['year' => 'integer', 'cents' => 'integer'];

    public function member(): BelongsTo
    {
        return $this->belongsTo(Member::class)->withoutGlobalScopes();
    }
}
