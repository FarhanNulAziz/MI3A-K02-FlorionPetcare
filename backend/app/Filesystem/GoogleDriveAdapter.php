<?php

namespace App\Filesystem;

use Google\Service\Drive;
use Google\Service\Drive\DriveFile;
use League\Flysystem\Config;
use League\Flysystem\DirectoryAttributes;
use League\Flysystem\FileAttributes;
use League\Flysystem\FilesystemAdapter;
use League\Flysystem\PathTraversalDetected;
use League\Flysystem\UnableToCheckExistence;
use League\Flysystem\UnableToCopyFile;
use League\Flysystem\UnableToCreateDirectory;
use League\Flysystem\UnableToDeleteDirectory;
use League\Flysystem\UnableToDeleteFile;
use League\Flysystem\UnableToMoveFile;
use League\Flysystem\UnableToReadFile;
use League\Flysystem\UnableToRetrieveMetadata;
use League\Flysystem\UnableToSetVisibility;
use League\Flysystem\UnableToWriteFile;
use League\Flysystem\WhitespacePathNormalizer;
use RuntimeException;
use Throwable;

class GoogleDriveAdapter implements FilesystemAdapter
{
    private WhitespacePathNormalizer $normalizer;

    public function __construct(
        private readonly Drive $service,
        private readonly string $rootFolderId,
    ) {
        $this->normalizer = new WhitespacePathNormalizer();
    }

    public function fileExists(string $path): bool
    {
        try {
            return $this->findItemId($path) !== null;
        } catch (Throwable $e) {
            throw UnableToCheckExistence::forLocation($path, $e);
        }
    }

    public function directoryExists(string $path): bool
    {
        return $this->fileExists($path);
    }

    public function write(string $path, string $contents, Config $config): void
    {
        $stream = fopen('php://temp', 'r+');
        if ($stream === false) {
            throw UnableToWriteFile::atLocation($path, 'Gagal membuat temporary stream.');
        }
        fwrite($stream, $contents);
        rewind($stream);

        try {
            $this->writeStream($path, $stream, $config);
        } finally {
            fclose($stream);
        }
    }

    public function writeStream(string $path, $contents, Config $config): void
    {
        $normalized = $this->normalizePath($path);
        $parts = explode('/', $normalized);
        $fileName = array_pop($parts);
        $parentId = $this->ensureFolderPath($parts, true);

        $client = $this->service->getClient();

        try {
            $size = fstat($contents)['size'] ?? 0;
            if ($size <= 0) {
                throw new RuntimeException('Stream backup kosong.');
            }

            $existingId = $this->findFileIdInFolder($fileName, $parentId);

            // Upload resumable per 5 MB: file tidak dimuat utuh ke memori.
            $client->setDefer(true);
            $params = ['supportsAllDrives' => true, 'fields' => 'id'];

            if ($existingId !== null) {
                $request = $this->service->files->update($existingId, new DriveFile(), $params);
            } else {
                $meta = new DriveFile();
                $meta->setName($fileName);
                $meta->setParents([$parentId]);
                $request = $this->service->files->create($meta, $params);
            }

            $chunkSize = 5 * 1024 * 1024;
            $upload = new \Google\Http\MediaFileUpload($client, $request, 'application/zip', null, true, $chunkSize);
            $upload->setFileSize($size);

            $result = false;
            while ($result === false && ! feof($contents)) {
                $chunk = stream_get_contents($contents, $chunkSize);
                if ($chunk === false || $chunk === '') {
                    break;
                }
                $result = $upload->nextChunk($chunk);
            }

            if ($result === false) {
                throw new RuntimeException('Upload ke Google Drive tidak selesai.');
            }
        } catch (Throwable $e) {
            throw UnableToWriteFile::atLocation($path, $e->getMessage(), $e);
        } finally {
            $client->setDefer(false);
        }
    }

    public function read(string $path): string
    {
        $stream = $this->readStream($path);
        $content = stream_get_contents($stream);
        fclose($stream);

        if ($content === false) {
            throw UnableToReadFile::fromLocation($path);
        }

        return $content;
    }

    public function readStream(string $path)
    {
        $fileId = $this->findItemId($path);
        if ($fileId === null) {
            throw UnableToReadFile::fromLocation($path, 'File tidak ditemukan di Google Drive.');
        }

        try {
            $httpClient = $this->service->getClient()->authorize();
            if (!$httpClient instanceof \GuzzleHttp\ClientInterface) {
                throw new RuntimeException('Google Drive HTTP client tidak valid.');
            }

            $url = sprintf(
                'https://www.googleapis.com/drive/v3/files/%s?alt=media&supportsAllDrives=true',
                rawurlencode($fileId)
            );
            // Diunduh bertahap ke file sementara, bukan ke memori.
            $stream = tmpfile();
            if ($stream === false) {
                throw new RuntimeException('Gagal membuka stream.');
            }
            $response = $httpClient->request('GET', $url, ['sink' => $stream, 'timeout' => 600]);

            // Tanpa cek ini, JSON error dari Google tersimpan sebagai "file backup".
            if ($response->getStatusCode() !== 200) {
                throw new RuntimeException('Google Drive membalas HTTP ' . $response->getStatusCode());
            }

            // Guzzle menutup resource sink saat objek response dibuang; lepaskan dulu.
            $response->getBody()->detach();
            rewind($stream);

            return $stream;
        } catch (Throwable $e) {
            throw UnableToReadFile::fromLocation($path, $e->getMessage(), $e);
        }
    }

    public function delete(string $path): void
    {
        $fileId = $this->findItemId($path);
        if ($fileId === null) {
            return;
        }

        try {
            $this->service->files->delete($fileId, ['supportsAllDrives' => true]);
        } catch (Throwable $e) {
            throw UnableToDeleteFile::atLocation($path, $e->getMessage(), $e);
        }
    }

    public function deleteDirectory(string $path): void
    {
        $folderId = $this->findItemId($path);
        if ($folderId === null) {
            return;
        }

        try {
            $this->service->files->delete($folderId, ['supportsAllDrives' => true]);
        } catch (Throwable $e) {
            throw UnableToDeleteDirectory::atLocation($path, $e->getMessage(), $e);
        }
    }

    public function createDirectory(string $path, Config $config): void
    {
        try {
            $normalized = $this->normalizePath($path);
            $parts = $normalized === '' ? [] : explode('/', $normalized);
            $this->ensureFolderPath($parts, true);
        } catch (Throwable $e) {
            throw UnableToCreateDirectory::atLocation($path, $e->getMessage(), $e);
        }
    }

    public function setVisibility(string $path, string $visibility): void
    {
        throw UnableToSetVisibility::atLocation($path, 'Google Drive tidak mendukung visibility POSIX.');
    }

    public function visibility(string $path): FileAttributes
    {
        throw UnableToRetrieveMetadata::visibility($path, 'Google Drive tidak mendukung visibility POSIX.');
    }

    public function mimeType(string $path): FileAttributes
    {
        $meta = $this->getMetadata($path);
        if (! $meta instanceof FileAttributes) {
            throw UnableToRetrieveMetadata::mimeType($path, 'Target adalah folder.');
        }

        return new FileAttributes(
            $this->normalizePath($path),
            $meta->fileSize(),
            null,
            $meta->lastModified(),
            $meta->mimeType()
        );
    }

    public function lastModified(string $path): FileAttributes
    {
        $meta = $this->getMetadata($path);
        if (! $meta instanceof FileAttributes) {
            throw UnableToRetrieveMetadata::lastModified($path, 'Target adalah folder.');
        }

        return $meta;
    }

    public function fileSize(string $path): FileAttributes
    {
        $meta = $this->getMetadata($path);
        if (! $meta instanceof FileAttributes) {
            throw UnableToRetrieveMetadata::fileSize($path, 'Target adalah folder.');
        }

        return $meta;
    }

    public function listContents(string $path, bool $deep): iterable
    {
        $normalized = $this->normalizePath($path);
        $parts = $normalized === '' ? [] : explode('/', $normalized);
        $folderId = $this->ensureFolderPath($parts, false);

        if ($folderId === null) {
            return [];
        }

        $items = [];
        $this->collectContents($folderId, $normalized, $deep, $items);

        return $items;
    }

    public function move(string $source, string $destination, Config $config): void
    {
        try {
            $this->copy($source, $destination, $config);
            $this->delete($source);
        } catch (Throwable $e) {
            throw UnableToMoveFile::fromLocationTo($source, $destination, $e);
        }
    }

    public function copy(string $source, string $destination, Config $config): void
    {
        try {
            $this->write($destination, $this->read($source), $config);
        } catch (Throwable $e) {
            throw UnableToCopyFile::fromLocationTo($source, $destination, $e);
        }
    }

    private function getMetadata(string $path): FileAttributes|DirectoryAttributes
    {
        $fileId = $this->findItemId($path);
        if ($fileId === null) {
            throw UnableToRetrieveMetadata::lastModified($path, 'Item tidak ditemukan.');
        }

        $file = $this->service->files->get($fileId, [
            'fields' => 'id,name,mimeType,size,modifiedTime',
            'supportsAllDrives' => true,
        ]);

        $normalized = $this->normalizePath($path);
        $isDir = $file->getMimeType() === 'application/vnd.google-apps.folder';
        $timestamp = $file->getModifiedTime() ? strtotime($file->getModifiedTime()) : null;
        $size = $file->getSize() !== null ? (int) $file->getSize() : null;

        if ($isDir) {
            return new DirectoryAttributes($normalized, null, $timestamp ?: null);
        }

        return new FileAttributes(
            $normalized,
            $size,
            null,
            $timestamp ?: null,
            $file->getMimeType()
        );
    }

    private function collectContents(string $folderId, string $prefix, bool $deep, array &$items): void
    {
        $pageToken = null;

        do {
            $result = $this->service->files->listFiles([
                'q' => sprintf("'%s' in parents and trashed = false", $folderId),
                'fields' => 'nextPageToken, files(id, name, mimeType, size, modifiedTime)',
                'pageSize' => 200,
                'pageToken' => $pageToken,
                'supportsAllDrives' => true,
                'includeItemsFromAllDrives' => true,
            ]);

            foreach ($result->getFiles() as $file) {
                $itemPath = $prefix === '' ? $file->getName() : $prefix.'/'.$file->getName();
                $isDir = $file->getMimeType() === 'application/vnd.google-apps.folder';
                $timestamp = $file->getModifiedTime() ? strtotime($file->getModifiedTime()) : null;

                if ($isDir) {
                    $items[] = new DirectoryAttributes($itemPath, null, $timestamp ?: null);
                    if ($deep) {
                        $this->collectContents($file->getId(), $itemPath, true, $items);
                    }
                } else {
                    $items[] = new FileAttributes(
                        $itemPath,
                        $file->getSize() !== null ? (int) $file->getSize() : null,
                        null,
                        $timestamp ?: null,
                        $file->getMimeType()
                    );
                }
            }

            $pageToken = $result->getNextPageToken();
        } while ($pageToken !== null);
    }

    private function findItemId(string $path): ?string
    {
        $normalized = $this->normalizePath($path);
        if ($normalized === '') {
            return $this->rootFolderId;
        }

        $parts = explode('/', $normalized);
        $currentParent = $this->rootFolderId;

        foreach ($parts as $part) {
            $found = $this->findFileIdInFolder($part, $currentParent);
            if ($found === null) {
                return null;
            }
            $currentParent = $found;
        }

        return $currentParent;
    }

    private function ensureFolderPath(array $segments, bool $createIfMissing): ?string
    {
        $currentParent = $this->rootFolderId;

        foreach ($segments as $segment) {
            if ($segment === '') {
                continue;
            }

            $existing = $this->findFolderIdInFolder($segment, $currentParent);
            if ($existing !== null) {
                $currentParent = $existing;
                continue;
            }

            if (! $createIfMissing) {
                return null;
            }

            $folderMeta = new DriveFile();
            $folderMeta->setName($segment);
            $folderMeta->setMimeType('application/vnd.google-apps.folder');
            $folderMeta->setParents([$currentParent]);

            $created = $this->service->files->create($folderMeta, [
                'fields' => 'id',
                'supportsAllDrives' => true,
            ]);

            $currentParent = $created->getId();
        }

        return $currentParent;
    }

    private function findFileIdInFolder(string $name, string $parentId): ?string
    {
        $escaped = addslashes($name);
        $result = $this->service->files->listFiles([
            'q' => sprintf("name = '%s' and '%s' in parents and trashed = false", $escaped, $parentId),
            'fields' => 'files(id)',
            'pageSize' => 1,
            'supportsAllDrives' => true,
            'includeItemsFromAllDrives' => true,
        ]);

        $files = $result->getFiles();

        return count($files) > 0 ? $files[0]->getId() : null;
    }

    private function findFolderIdInFolder(string $name, string $parentId): ?string
    {
        $escaped = addslashes($name);
        $result = $this->service->files->listFiles([
            'q' => sprintf(
                "name = '%s' and mimeType = 'application/vnd.google-apps.folder' and '%s' in parents and trashed = false",
                $escaped,
                $parentId
            ),
            'fields' => 'files(id)',
            'pageSize' => 1,
            'supportsAllDrives' => true,
            'includeItemsFromAllDrives' => true,
        ]);

        $files = $result->getFiles();

        return count($files) > 0 ? $files[0]->getId() : null;
    }

    private function normalizePath(string $path): string
    {
        try {
            return trim($this->normalizer->normalizePath($path), '/');
        } catch (PathTraversalDetected) {
            throw new RuntimeException("Path tidak valid: {$path}");
        }
    }
}
