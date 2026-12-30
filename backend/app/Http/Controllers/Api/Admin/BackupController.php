<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Jobs\RunDatabaseBackupJob;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;
use ZipArchive;

class BackupController extends Controller
{
    private function diskName(): string
    {
        return (string) config('backup.backup.destination.disks.0', 'google');
    }

    private function backupPrefix(): string
    {
        $name = trim((string) config('backup.backup.name', 'Laravel'), '/');
        return $name !== '' ? $name : 'Laravel';
    }

    private function isValidFilename(string $filename): bool
    {
        if ($filename === '' || str_contains($filename, '/') || str_contains($filename, '\\') || str_contains($filename, '..')) {
            return false;
        }

        return (bool) preg_match('/^[A-Za-z0-9._-]+\.zip$/', $filename);
    }

    private function findPathByFilename(Filesystem $disk, string $filename): ?string
    {
        $prefixedPath = $this->backupPrefix() . '/' . $filename;
        if ($disk->exists($prefixedPath)) {
            return $prefixedPath;
        }

        if ($disk->exists($filename)) {
            return $filename;
        }

        // Cari di seluruh folder disk berdasarkan basename
        return collect($disk->allFiles())
            ->first(fn (string $path) => basename($path) === $filename);
    }

    public function index(): JsonResponse
    {
        set_time_limit(120);

        $disk = Storage::disk($this->diskName());

        $files = collect($disk->allFiles())
            ->filter(fn (string $path) => str_ends_with(strtolower($path), '.zip'))
            ->map(fn (string $path) => [
                'filename' => basename($path),
                'path' => $path,
                'size_bytes' => $disk->size($path) ?? 0,
                'last_modified' => $disk->lastModified($path)
                    ? date(DATE_ATOM, $disk->lastModified($path))
                    : now()->toIso8601String(),
            ])
            ->sortByDesc('last_modified')
            ->values();

        return response()->json([
            'disk' => $this->diskName(),
            'data' => $files,
        ]);
    }

    public function store(): JsonResponse
    {
        $runId = (string) Str::uuid();

        Cache::put('backup_job_status:' . $runId, [
            'run_id' => $runId,
            'status' => 'queued',
            'updated_at' => now()->toIso8601String(),
        ], now()->addHours(6));

        Cache::put('backup_job_latest_id', $runId, now()->addHours(6));

        RunDatabaseBackupJob::dispatch($runId);

        return response()->json([
            'message' => 'Proses backup dijadwalkan.',
            'run_id' => $runId,
            'status' => 'queued',
        ], 202);
    }

    public function status(?string $runId = null): JsonResponse
    {
        $id = $runId ?: Cache::get('backup_job_latest_id');

        if (! $id) {
            return response()->json(['status' => 'idle'], 200);
        }

        $state = Cache::get('backup_job_status:' . $id);

        if (! $state) {
            return response()->json(['run_id' => $id, 'status' => 'unknown'], 404);
        }

        return response()->json($state, 200);
    }

    public function download(string $filename): StreamedResponse|JsonResponse
    {
        if (! $this->isValidFilename($filename)) {
            return response()->json(['message' => 'Nama file backup tidak valid.'], 422);
        }

        $disk = Storage::disk($this->diskName());
        $path = $this->findPathByFilename($disk, $filename);

        if (! $path) {
            return response()->json(['message' => 'File backup tidak ditemukan.'], 404);
        }

        if ($disk instanceof FilesystemAdapter) {
            return $disk->download($path, $filename, [
                'Content-Type' => 'application/zip',
            ]);
        }

        $stream = $disk->readStream($path);
        if ($stream === false) {
            return response()->json(['message' => 'Gagal membaca stream file backup.'], 500);
        }

        return response()->streamDownload(function () use ($stream) {
            fpassthru($stream);
            if (is_resource($stream)) {
                fclose($stream);
            }
        }, $filename, [
            'Content-Type' => 'application/zip',
        ]);
    }

    public function restore(string $filename): JsonResponse
    {
        set_time_limit(120);

        if (! $this->isValidFilename($filename)) {
            return response()->json(['message' => 'Nama file backup tidak valid.'], 422);
        }

        $disk = Storage::disk($this->diskName());
        $remotePath = $this->findPathByFilename($disk, $filename);

        if (! $remotePath) {
            return response()->json(['message' => 'File backup tidak ditemukan di penyimpanan.'], 404);
        }

        $tempDir = storage_path('app/backup-temp/restore-' . Str::random(10));
        $zipPath = $tempDir . DIRECTORY_SEPARATOR . $filename;

        try {
            File::ensureDirectoryExists($tempDir);

            $stream = $disk->readStream($remotePath);
            if ($stream === false) {
                return response()->json(['message' => 'Gagal mengunduh file backup dari penyimpanan.'], 500);
            }

            $localFile = fopen($zipPath, 'w');
            stream_copy_to_stream($stream, $localFile);
            fclose($localFile);
            if (is_resource($stream)) {
                fclose($stream);
            }

            $zip = new ZipArchive();
            if ($zip->open($zipPath) !== true) {
                return response()->json(['message' => 'File ZIP backup tidak dapat dibuka atau rusak.'], 500);
            }

            $zip->extractTo($tempDir);
            $zip->close();

            // Cari file .sql hasil spatie/laravel-backup (biasanya di db-dumps/*.sql)
            $sqlFiles = File::glob($tempDir . '/db-dumps/*.sql');
            if (empty($sqlFiles)) {
                $sqlFiles = File::allFiles($tempDir);
                $sqlFiles = collect($sqlFiles)
                    ->filter(fn ($f) => strtolower($f->getExtension()) === 'sql')
                    ->map(fn ($f) => $f->getRealPath())
                    ->values()
                    ->all();
            }

            if (empty($sqlFiles)) {
                return response()->json(['message' => 'File SQL tidak ditemukan di dalam arsip backup.'], 422);
            }

            $sqlPath = $sqlFiles[0];

            $mysqlBin = rtrim((string) env('DB_DUMP_PATH', 'C:\\laragon\\bin\\mysql\\mysql-8.0.30-winx64\\bin'), '\\/');
            $mysqlExe = $mysqlBin . DIRECTORY_SEPARATOR . (PHP_OS_FAMILY === 'Windows' ? 'mysql.exe' : 'mysql');
            if (! file_exists($mysqlExe)) {
                $mysqlExe = 'mysql';
            }

            $dbHost = (string) config('database.connections.mysql.host', '127.0.0.1');
            $dbPort = (string) config('database.connections.mysql.port', '3306');
            $dbName = (string) config('database.connections.mysql.database');
            $dbUser = (string) config('database.connections.mysql.username');
            $dbPass = (string) config('database.connections.mysql.password', '');

            $passArg = $dbPass !== '' ? '-p' . escapeshellarg($dbPass) : '';
            $command = sprintf(
                '"%s" -h %s -P %s -u %s %s %s < %s 2>&1',
                $mysqlExe,
                escapeshellarg($dbHost),
                escapeshellarg($dbPort),
                escapeshellarg($dbUser),
                $passArg,
                escapeshellarg($dbName),
                escapeshellarg($sqlPath)
            );

            $output = [];
            $exitCode = 0;
            exec($command, $output, $exitCode);

            if ($exitCode !== 0) {
                $errorMsg = trim(implode("\n", $output));
                Log::error('US-5002 Restore database gagal', ['filename' => $filename, 'error' => $errorMsg]);
                return response()->json([
                    'message' => 'Gagal melakukan restore database.',
                    'error' => $errorMsg !== '' ? $errorMsg : 'Perintah mysql keluar dengan kode error ' . $exitCode,
                ], 500);
            }

            return response()->json([
                'message' => "Database berhasil dipulihkan dari {$filename}.",
            ], 200);
        } finally {
            if (File::exists($tempDir)) {
                File::deleteDirectory($tempDir);
            }
        }
    }

    public function destroy(string $filename): JsonResponse
    {
        if (! $this->isValidFilename($filename)) {
            return response()->json(['message' => 'Nama file backup tidak valid.'], 422);
        }

        $disk = Storage::disk($this->diskName());
        $path = $this->findPathByFilename($disk, $filename);

        if (! $path) {
            return response()->json(['message' => 'File backup tidak ditemukan.'], 404);
        }

        $disk->delete($path);

        return response()->json([
            'message' => "File backup {$filename} berhasil dihapus.",
        ], 200);
    }
}

