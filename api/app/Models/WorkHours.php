<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WorkHours extends Model
{
    protected $table = 'work_hours';

    protected $guarded = [];

    protected $casts = ['worked_on' => 'date', 'hours' => 'float'];

    public function member(): BelongsTo
    {
        return $this->belongsTo(Member::class)->withoutGlobalScopes();
    }
}
