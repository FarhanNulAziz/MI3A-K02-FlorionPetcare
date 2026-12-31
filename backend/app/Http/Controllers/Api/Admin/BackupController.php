<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Jobs\RunDatabaseBackupJob;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Symfony\Component\Process\Process;
use Throwable;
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

    private function listCacheKey(): string
    {
        return 'backup_list:' . $this->diskName();
    }

    private function findPathByFilename(Filesystem $disk, string $filename): ?string
    {
        // spatie selalu menyimpan di folder APP_NAME; jangan pernah scan seluruh Drive.
        $path = $this->backupPrefix() . '/' . $filename;

        return $disk->exists($path) ? $path : null;
    }

    public function index(Request $request): JsonResponse
    {
        if ($request->boolean('refresh')) {
            Cache::forget($this->listCacheKey());
        }

        try {
            $files = Cache::remember($this->listCacheKey(), 60, function () {
                // Satu kali listing sudah membawa ukuran & tanggal (tanpa request per file).
                return collect(Storage::disk($this->diskName())->getDriver()->listContents($this->backupPrefix(), false))
                    ->filter(fn ($item) => $item->isFile() && str_ends_with(strtolower($item->path()), '.zip'))
                    ->map(fn ($item) => [
                        'filename' => basename($item->path()),
                        'path' => $item->path(),
                        'size_bytes' => $item->fileSize() ?? 0,
                        'last_modified' => date(DATE_ATOM, $item->lastModified() ?? time()),
                    ])
                    ->sortByDesc(fn (array $file) => strtotime($file['last_modified']))
                    ->values()
                    ->all();
            });
        } catch (Throwable $e) {
            Log::error('US-5002 Gagal memuat daftar backup', ['error' => $e->getMessage()]);

            return response()->json(['message' => 'Tidak dapat terhubung ke Google Drive: ' . $e->getMessage()], 502);
        }

        return response()->json(['disk' => $this->diskName(), 'data' => $files]);
    }

    public function store(): JsonResponse
    {
        if (config('queue.default') === 'sync') {
            return response()->json(['message' => 'QUEUE_CONNECTION=sync akan memblokir server. Ubah ke "database".'], 422);
        }

        // Jangan menumpuk job jika masih ada backup yang berjalan.
        $latestId = Cache::get('backup_job_latest_id');
        $latest = $latestId ? Cache::get('backup_job_status:' . $latestId) : null;
        if ($latest
            && in_array($latest['status'], ['queued', 'running'], true)
            && strtotime($latest['updated_at']) > time() - 900) {
            return response()->json(['message' => 'Backup sebelumnya masih diproses.'] + $latest, 202);
        }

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
        set_time_limit(660);

        if (! $this->isValidFilename($filename)) {
            return response()->json(['message' => 'Nama file backup tidak valid.'], 422);
        }

        $tempDir = storage_path('app/backup-temp/restore-' . Str::random(10));
        $restored = [];

        try {
            $disk = Storage::disk($this->diskName());
            $remotePath = $this->findPathByFilename($disk, $filename);
            if (! $remotePath) {
                return response()->json(['message' => 'File backup tidak ditemukan di penyimpanan.'], 404);
            }

            File::ensureDirectoryExists($tempDir);
            $zipPath = $tempDir . '/' . $filename;

            $source = $disk->readStream($remotePath);
            $target = fopen($zipPath, 'w');
            stream_copy_to_stream($source, $target);
            fclose($target);
            fclose($source);

            $zip = new ZipArchive();
            if ($zip->open($zipPath) !== true) {
                return response()->json(['message' => 'File ZIP backup rusak.'], 500);
            }
            if ($password = config('backup.backup.password')) {
                $zip->setPassword($password);
            }

            // Semua file SQL diekstrak dan dicocokkan dulu, baru database disentuh.
            $jobs = [];
            foreach (config('backup.backup.source.databases', []) as $connection) {
                $db = (array) config("database.connections.{$connection}");

                for ($i = 0; $i < $zip->numFiles; $i++) {
                    $entry = $zip->getNameIndex($i);
                    // Nama dari spatie: db-dumps/mysql-<nama_database>.sql
                    if (! str_ends_with($entry, "-{$db['database']}.sql")) {
                        continue;
                    }

                    $sqlPath = "{$tempDir}/{$connection}.sql";
                    $in = $zip->getStream($entry);
                    if ($in === false || ! file_put_contents($sqlPath, $in)) {
                        $zip->close();

                        return response()->json(['message' => "File SQL {$db['database']} tidak dapat dibaca (cek BACKUP_ARCHIVE_PASSWORD)."], 422);
                    }
                    fclose($in);
                    $jobs[$db['database']] = [$db, $sqlPath];
                    break;
                }
            }
            $zip->close();

            if ($jobs === []) {
                return response()->json(['message' => 'Tidak ada file SQL yang cocok di dalam arsip.'], 422);
            }

            foreach ($jobs as $name => [$db, $sqlPath]) {
                $error = $this->importSql($db, $sqlPath);
                if ($error !== null) {
                    throw new \RuntimeException("Gagal di database {$name}: {$error}");
                }
                $restored[] = $name;
            }

            return response()->json([
                'message' => 'Berhasil dipulihkan: ' . implode(', ', $restored) . '.',
            ]);
        } catch (Throwable $e) {
            Log::error('US-5002 Restore database gagal', ['filename' => $filename, 'error' => $e->getMessage(), 'restored' => $restored]);

            return response()->json([
                'message' => 'Gagal melakukan restore database.',
                'error' => $e->getMessage() . ($restored ? ' (sudah terlanjur dipulihkan: ' . implode(', ', $restored) . ')' : ''),
            ], 500);
        } finally {
            File::deleteDirectory($tempDir);
        }
    }

    // Mengembalikan null jika sukses, atau pesan error dari mysql.
    private function importSql(array $db, string $sqlPath): ?string
    {
        $binary = PHP_OS_FAMILY === 'Windows' ? 'mysql.exe' : 'mysql';
        $dumpPath = rtrim((string) config('florion.db_dump_path'), '\\/');
        $mysql = $dumpPath !== '' && file_exists($dumpPath . '/' . $binary) ? $dumpPath . '/' . $binary : $binary;

        $env = ['MYSQL_PWD' => (string) ($db['password'] ?? '')];
        if (PHP_OS_FAMILY === 'Windows') {
            $env['SystemRoot'] = getenv('SystemRoot') ?: 'C:\\Windows';
        }

        $input = fopen($sqlPath, 'r');
        // Password lewat env, bukan argumen command line.
        $process = new Process([
            $mysql,
            '--host=' . ($db['host'] ?? '127.0.0.1'),
            '--port=' . ($db['port'] ?? '3306'),
            '--user=' . ($db['username'] ?? 'root'),
            (string) $db['database'],
        ], null, $env, $input, 600);
        $process->run();
        if (is_resource($input)) {
            fclose($input);
        }

        return $process->isSuccessful() ? null : trim($process->getErrorOutput());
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
        Cache::forget($this->listCacheKey());

        return response()->json([
            'message' => "File backup {$filename} berhasil dihapus.",
        ], 200);
    }
}

