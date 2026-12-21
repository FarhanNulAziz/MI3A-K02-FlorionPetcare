<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Jobs\RunDatabaseBackupJob;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Illuminate\Filesystem\FilesystemAdapter;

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

    public function index(): JsonResponse
    {
        $disk = Storage::disk($this->diskName());
        $prefix = $this->backupPrefix();

        $files = collect($disk->allFiles($prefix))
            ->filter(fn(string $path) => str_ends_with(strtolower($path), '.zip'))
            ->map(fn(string $path) => [
                'filename' => basename($path),
                'path' => $path,
                'size_bytes' => $disk->size($path),
                'last_modified' => date(DATE_ATOM, $disk->lastModified($path)),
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
        $path = $this->backupPrefix() . '/' . $filename;

        if (! $disk->exists($path)) {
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
}
