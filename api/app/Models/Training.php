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

    /** For example "Vereinspokal: 69 von 75 (23, 24, 22), Platz 2 von 18". */
    public function result(): ?string
    {
        return $this->event === null ? null : "{$this->event}: {$this->score} von {$this->score_max}"
            . ($this->series ? " ({$this->series})" : '') . ($this->place ? ", Platz {$this->place} von {$this->starters}" : '');
    }

    public function member(): BelongsTo
    {
        return $this->belongsTo(Member::class)->withoutGlobalScopes();
    }
}
