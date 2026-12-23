<?php

namespace App\Providers;

use App\Filesystem\GoogleDriveAdapter;
use Google\Client;
use Google\Service\Drive;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Contracts\Foundation\Application;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Http\Request;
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

        Storage::extend('google', function (Application $app, array $config) {
            $client = new Client();
            $client->setClientId((string) ($config['client_id'] ?? ''));
            $client->setClientSecret((string) ($config['client_secret'] ?? ''));
            $client->refreshToken((string) ($config['refresh_token'] ?? ''));

            $service = new Drive($client);
            $folderId = (string) ($config['folder_id'] ?? 'root');

            $adapter = new GoogleDriveAdapter($service, $folderId);
            $filesystem = new Filesystem($adapter, $config);

            return new FilesystemAdapter($filesystem, $adapter, $config);
        });
    }
}
