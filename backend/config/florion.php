<?php

// Semua env() dipusatkan di sini agar tetap terbaca setelah `php artisan config:cache`.
return [
    // Jika DB_DUMP_PATH kosong, cari MySQL bawaan Laragon.
    'db_dump_path' => env('DB_DUMP_PATH') ?: collect(glob('C:/laragon/bin/mysql/*/bin') ?: [])->last(),
    'internal_token' => env('INTERNAL_SERVICE_TOKEN'),
    'whatsapp' => [
        'enabled' => filter_var(env('WHATSAPP_ENABLED', true), FILTER_VALIDATE_BOOLEAN),
        'token' => env('FONNTE_TOKEN'),
        'url' => env('FONNTE_API_URL', 'https://api.fonnte.com/send'),
    ],
];
