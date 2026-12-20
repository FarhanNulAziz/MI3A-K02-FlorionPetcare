<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class WhatsappLog extends Model
{
    protected $fillable = [
        'event_key',
        'recipient_phone',
        'recipient_name',
        'message_body',
        'status',
        'response_log',
    ];
}
