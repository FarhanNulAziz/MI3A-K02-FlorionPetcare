import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import { getToken } from "../utils/storage";
import api, { BASE_URL as API_BASE_URL } from "../config/api";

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

// Nama asli di Drive memakai UTC (mis. 2026-12-30-20-18-12.zip).
// Ubah ke waktu lokal perangkat hanya untuk tampilan & nama unduhan.
export function localBackupName(filename: string): string {
  const m = filename.match(
    /^(\d{4})-(\d{2})-(\d{2})-(\d{2})-(\d{2})-(\d{2})\.zip$/,
  );
  if (!m) return filename;
  const [, y, mo, d, h, mi, s] = m.map(Number);
  const t = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
  const p = (n: number) => String(n).padStart(2, "0");
  return `backup-florion-${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}-${p(t.getHours())}-${p(t.getMinutes())}-${p(t.getSeconds())}.zip`;
}

const getBaseUrl = (): string => {
  const raw =
    process.env.EXPO_PUBLIC_API_URL ||
    api?.defaults?.baseURL ||
    API_BASE_URL ||
    "";
  return raw.replace(/\/+$/, "");
};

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
  token?: string,
  refresh = false,
): Promise<{ disk: string; data: BackupItem[] }> {
  try {
    const headers = await authHeaders(token);
    const res = await api.get("/admin/backups", {
      headers,
      timeout: 60000,
      params: refresh ? { refresh: 1 } : undefined,
    });
    return res.data;
  } catch (err: any) {
    const status = err?.response?.status;
    const msg =
      err?.response?.data?.message ||
      err?.message ||
      `Gagal memuat riwayat backup (${status ?? "network"})`;
    throw new Error(msg);
  }
}

export async function triggerManualBackup(
  token?: string,
): Promise<{ run_id: string; status: string; message: string }> {
  try {
    const headers = await authHeaders(token);
    const res = await api.post(
      "/admin/backups",
      {},
      { headers, timeout: 30000 },
    );
    return res.data;
  } catch (err: any) {
    const status = err?.response?.status;
    const msg =
      err?.response?.data?.message ||
      err?.message ||
      `Gagal menjadwalkan backup (${status ?? "network"})`;
    throw new Error(msg);
  }
}

export async function fetchBackupStatus(
  token: string,
  runId: string,
): Promise<BackupStatusResponse> {
  try {
    const headers = await authHeaders(token);
    const res = await api.get(
      `/admin/backups/status/${encodeURIComponent(runId)}`,
      { headers, timeout: 15000 },
    );
    return res.data;
  } catch (err: any) {
    const status = err?.response?.status;
    const msg =
      err?.response?.data?.message ||
      err?.message ||
      `Gagal mengecek status backup (${status ?? "network"})`;
    throw new Error(msg);
  }
}

export async function downloadBackupFile(
  token: string,
  filename: string,
): Promise<string | null> {
  const safeName = encodeURIComponent(filename);
  const baseUrl = getBaseUrl();
  if (!baseUrl) {
    throw new Error("Base URL API tidak ditemukan.");
  }

  const url = `${baseUrl}/admin/backups/${safeName}/download`;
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
    link.download = localBackupName(filename);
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

  const targetUri = `${baseDir}${localBackupName(filename)}`;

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
  try {
    const safeName = encodeURIComponent(filename);
    const headers = await authHeaders(token);
    const res = await api.post(
      `/admin/backups/${safeName}/restore`,
      {},
      { headers, timeout: 660000 },
    );
    return res.data;
  } catch (err: any) {
    const status = err?.response?.status;
    const msg =
      err?.response?.data?.error ||
      err?.response?.data?.message ||
      err?.message ||
      `Gagal memulihkan database (${status ?? "network"})`;
    throw new Error(msg);
  }
}

export async function deleteBackupFile(
  token: string,
  filename: string,
): Promise<{ message: string }> {
  try {
    const safeName = encodeURIComponent(filename);
    const headers = await authHeaders(token);
    const res = await api.delete(`/admin/backups/${safeName}`, {
      headers,
      timeout: 60000,
    });
    return res.data;
  } catch (err: any) {
    const status = err?.response?.status;
    const msg =
      err?.response?.data?.message ||
      err?.message ||
      `Gagal menghapus backup (${status ?? "network"})`;
    throw new Error(msg);
  }
}
