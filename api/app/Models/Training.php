<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One member, one day, one discipline. */
class Training extends Model
{
    public const WEAPONS = ['long' => 'Langwaffe', 'short' => 'Kurzwaffe'];

    public const KINDS = ['training' => 'Training', 'competition' => 'Wettkampf'];

    protected $guarded = [];

    protected $casts = ['trained_on' => 'date', 'shots' => 'integer'];

    public function member(): BelongsTo
    {
        return $this->belongsTo(Member::class)->withoutGlobalScopes();
    }
}
