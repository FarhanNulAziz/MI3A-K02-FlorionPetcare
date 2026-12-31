<?php

namespace App\Providers;

use App\Filesystem\GoogleDriveAdapter;
use Google\Client;
use Google\Service\Drive;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Contracts\Foundation\Application;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\ServiceProvider;
use League\Flysystem\Filesystem;
class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Batasi percobaan login: 5x per menit per kombinasi email + IP (anti brute force)
        RateLimiter::for('login', function (Request $request) {
            return Limit::perMinute(5)
                ->by(strtolower((string) $request->input('email')) . '|' . $request->ip())
                ->response(fn() => response()->json([
                    'success' => false,
                    'message' => 'Terlalu banyak percobaan login. Coba lagi dalam satu menit.',
                ], 429));
        });

        // Berlaku untuk backup manual (queue) maupun terjadwal.
        $dumpPath = config('florion.db_dump_path');
        if ($dumpPath) {
            foreach (config('backup.backup.source.databases', []) as $connection) {
                config(["database.connections.{$connection}.dump.dump_binary_path" => rtrim($dumpPath, '\\/')]);
            }
        }

        // Closure ini baru dijalankan saat disk 'google' benar-benar dipakai.
        Storage::extend('google', function (Application $app, array $config) {
            foreach (['client_id', 'client_secret', 'refresh_token'] as $key) {
                if (empty($config[$key])) {
                    throw new \RuntimeException('Konfigurasi Google Drive belum lengkap: GOOGLE_DRIVE_' . strtoupper($key) . ' kosong.');
                }
            }

            $client = new Client();
            $client->setClientId($config['client_id']);
            $client->setClientSecret($config['client_secret']);
            $client->setHttpClient(new \GuzzleHttp\Client([
                'base_uri' => 'https://www.googleapis.com/',
                'connect_timeout' => 10,
                'timeout' => 120,
                'http_errors' => false,
            ]));

            // Access token di-cache agar tidak meminta token baru di setiap request.
            $cacheKey = 'gdrive_token:' . sha1($config['client_id'] . $config['refresh_token']);
            $token = Cache::get($cacheKey);

            if (! $token) {
                $token = $client->fetchAccessTokenWithRefreshToken($config['refresh_token']);
                if (isset($token['error']) || empty($token['access_token'])) {
                    throw new \RuntimeException('Otentikasi Google Drive gagal: ' . ($token['error_description'] ?? $token['error'] ?? 'tidak diketahui'));
                }
                Cache::put($cacheKey, $token, max(60, (int) ($token['expires_in'] ?? 3600) - 600));
            }
            $client->setAccessToken($token);

            $adapter = new GoogleDriveAdapter(new Drive($client), ($config['folder_id'] ?? null) ?: 'root');

            return new FilesystemAdapter(new Filesystem($adapter, $config), $adapter, $config);
        });
    }
}
