import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import { getToken } from "../utils/storage";
import api from "../config/api";

export interface BackupItem {
  filename: string;
  path: string;
  size_bytes: number;
  last_modified: string;
}

export interface BackupStatusResponse {
  run_id?: string;
  status: "idle" | "queued" | "running" | "completed" | "failed" | "unknown";
  output?: string;
  error?: string;
  updated_at?: string;
}

const RAW_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ??
  (api?.defaults?.baseURL as string | undefined) ??
  "http://127.0.0.1:8000/api";

const BASE_URL = RAW_BASE_URL.replace(/\/+$/, "");

async function resolveToken(token?: string | null): Promise<string> {
  const candidate = (token && token.trim()) || (await getToken()) || "";
  return candidate.replace(/^Bearer\s+/i, "").trim();
}

async function authHeaders(token?: string | null, accept = "application/json") {
  const cleanToken = await resolveToken(token);
  if (!cleanToken) {
    throw new Error("Sesi login tidak ditemukan. Silakan login ulang.");
  }
  return {
    Accept: accept,
    Authorization: `Bearer ${cleanToken}`,
  };
}

export async function fetchBackups(
  token: string,
): Promise<{ disk: string; data: BackupItem[] }> {
  const res = await fetch(`${BASE_URL}/admin/backups`, {
    headers: await authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`Gagal memuat riwayat backup (${res.status})`);
  }
  return res.json();
}

export async function triggerManualBackup(
  token: string,
): Promise<{ run_id: string; status: string; message: string }> {
  const res = await fetch(`${BASE_URL}/admin/backups`, {
    method: "POST",
    headers: await authHeaders(token),
  });
  if (res.status !== 202 && !res.ok) {
    throw new Error(`Gagal menjadwalkan backup (${res.status})`);
  }
  return res.json();
}

export async function fetchBackupStatus(
  token: string,
  runId: string,
): Promise<BackupStatusResponse> {
  const res = await fetch(
    `${BASE_URL}/admin/backups/status/${encodeURIComponent(runId)}`,
    {
      headers: await authHeaders(token),
    },
  );
  if (!res.ok) {
    throw new Error(`Gagal mengecek status backup (${res.status})`);
  }
  return res.json();
}

export async function downloadBackupFile(
  token: string,
  filename: string,
): Promise<string | null> {
  const safeName = encodeURIComponent(filename);
  const url = `${BASE_URL}/admin/backups/${safeName}/download`;
  const headers = await authHeaders(token, "application/octet-stream");

  if (Platform.OS === "web") {
    const res = await fetch(url, { headers });

    if (!res.ok) {
      throw new Error(`Gagal mengunduh file backup (${res.status})`);
    }

    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

    return null;
  }

  const baseDir = FileSystem.documentDirectory ?? FileSystem.cacheDirectory;
  if (!baseDir) {
    throw new Error("Direktori penyimpanan lokal tidak tersedia.");
  }

  const targetUri = `${baseDir}${filename}`;

  const result = await FileSystem.downloadAsync(url, targetUri, {
    headers: {
      Authorization: headers.Authorization,
    },
  });

  if (result.status !== 200) {
    throw new Error(`Gagal mengunduh file backup (${result.status})`);
  }

  return result.uri;
}

export async function restoreBackupFile(
  token: string,
  filename: string,
): Promise<{ message: string }> {
  const safeName = encodeURIComponent(filename);
  const res = await fetch(`${BASE_URL}/admin/backups/${safeName}/restore`, {
    method: "POST",
    headers: await authHeaders(token),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data?.error ||
        data?.message ||
        `Gagal memulihkan database (${res.status})`,
    );
  }
  return data;
}

export async function deleteBackupFile(
  token: string,
  filename: string,
): Promise<{ message: string }> {
  const safeName = encodeURIComponent(filename);
  const res = await fetch(`${BASE_URL}/admin/backups/${safeName}`, {
    method: "DELETE",
    headers: await authHeaders(token),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || `Gagal menghapus backup (${res.status})`);
  }
  return data;
}
