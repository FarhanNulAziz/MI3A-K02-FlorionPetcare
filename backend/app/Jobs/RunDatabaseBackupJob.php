<?php

namespace App\Jobs;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Throwable;

class RunDatabaseBackupJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    // DB_QUEUE_RETRY_AFTER di .env harus lebih besar dari nilai ini.
    public int $timeout = 600;

    public int $tries = 1;

    public bool $failOnTimeout = true;

    public function __construct(public string $runId) {}

    public function handle(): void
    {
        Cache::put($this->cacheKey(), [
            'run_id' => $this->runId,
            'status' => 'running',
            'updated_at' => now()->toIso8601String(),
        ], now()->addHours(6));

        try {
            if (PHP_OS_FAMILY === 'Windows' && ! getenv('SystemRoot')) {
                putenv('SystemRoot=C:\\Windows');
            }

            $exitCode = Artisan::call('backup:run', ['--only-db' => true, '--disable-notifications' => true]);
            $output = trim(Artisan::output());

            if ($exitCode !== 0) {
                throw new \RuntimeException($output !== '' ? $output : 'backup:run keluar dengan kode non-nol.');
            }

            Cache::forget('backup_list:' . config('backup.backup.destination.disks.0', 'google'));

            Cache::put($this->cacheKey(), [
                'run_id' => $this->runId,
                'status' => 'completed',
                'output' => $output,
                'updated_at' => now()->toIso8601String(),
            ], now()->addHours(6));
        } catch (Throwable $e) {
            Log::error('US-5002 RunDatabaseBackupJob gagal', [
                'run_id' => $this->runId,
                'error' => $e->getMessage(),
            ]);

            Cache::put($this->cacheKey(), [
                'run_id' => $this->runId,
                'status' => 'failed',
                'error' => $e->getMessage(),
                'updated_at' => now()->toIso8601String(),
            ], now()->addHours(6));

            throw $e;
        }
    }

    // Dipanggil Laravel saat job mati di luar handle() (timeout / max attempts).
    public function failed(?Throwable $e): void
    {
        Cache::put($this->cacheKey(), [
            'run_id' => $this->runId,
            'status' => 'failed',
            'error' => $e?->getMessage() ?? 'Job backup gagal.',
            'updated_at' => now()->toIso8601String(),
        ], now()->addHours(6));
    }

    private function cacheKey(): string
    {
        return 'backup_job_status:' . $this->runId;
    }
}
