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

    public int $timeout = 300;

    public function __construct(public string $runId) {}

    public function handle(): void
    {
        Cache::put($this->cacheKey(), [
            'run_id' => $this->runId,
            'status' => 'running',
            'updated_at' => now()->toIso8601String(),
        ], now()->addHours(6));

        try {
            // Pastikan binary MySQL Laragon & SystemRoot tersedia di proses CLI worker
            $mysqlBin = env('DB_DUMP_PATH', 'C:\\laragon\\bin\\mysql\\mysql-8.0.30-winx64\\bin');
            $currentPath = getenv('PATH') ?: '';
            if (! str_contains(strtolower($currentPath), strtolower($mysqlBin))) {
                putenv('PATH=' . $mysqlBin . ';' . $currentPath);
            }
            if (! getenv('SystemRoot')) {
                putenv('SystemRoot=C:\\Windows');
            }

            $exitCode = Artisan::call('backup:run', ['--only-db' => true]);
            $output = trim(Artisan::output());

            if ($exitCode !== 0) {
                throw new \RuntimeException($output !== '' ? $output : 'backup:run keluar dengan kode non-nol.');
            }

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

    private function cacheKey(): string
    {
        return 'backup_job_status:' . $this->runId;
    }
}
