import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Sharing from 'expo-sharing';
import {
  BackupItem,
  BackupStatusResponse,
  downloadBackupFile,
  fetchBackups,
  fetchBackupStatus,
  triggerManualBackup,
} from '../../services/backupService';

type BackupScreenProps = {
  token: string;
};

const THEME = {
  primary: '#0D9488',
  primaryDark: '#0F766E',
  primarySoft: '#E6F4F1',
  bg: '#F3F4F6',
  card: '#FFFFFF',
  border: '#E5E7EB',
  text: '#111827',
  muted: '#6B7280',
  dangerBg: '#FEE2E2',
  dangerText: '#DC2626',
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.bg,
    padding: 24,
    gap: 16,
  },
  card: {
    backgroundColor: THEME.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 20,
    gap: 14,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: THEME.primary,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: THEME.muted,
    marginTop: 2,
  },
  badgeSoft: {
    backgroundColor: THEME.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  badgeSoftText: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.primary,
  },
  primaryBtn: {
    backgroundColor: THEME.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  statusBox: {
    backgroundColor: THEME.primarySoft,
    borderWidth: 1,
    borderColor: '#99F6E4',
    borderRadius: 12,
    padding: 14,
    gap: 2,
  },
  statusBoxError: {
    backgroundColor: THEME.dangerBg,
    borderColor: '#FCA5A5',
  },
  statusTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: THEME.primaryDark,
  },
  statusTextError: {
    color: THEME.dangerText,
  },
  statusMeta: {
    fontSize: 12,
    color: THEME.muted,
  },
  itemCard: {
    backgroundColor: THEME.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    paddingHorizontal: 20,
    paddingVertical: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  fileName: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.text,
  },
  fileMeta: {
    fontSize: 12,
    color: THEME.muted,
    marginTop: 4,
  },
  downloadBtn: {
    backgroundColor: THEME.primarySoft,
    borderWidth: 1,
    borderColor: '#CCFBF1',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  downloadBtnText: {
    color: THEME.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  emptyText: {
    textAlign: 'center',
    color: THEME.muted,
    fontSize: 13,
    paddingVertical: 24,
  },
  btnDisabled: {
    opacity: 0.6,
  },
});

const formatBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatDate = (value: string) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString('id-ID');
};

const showMessage = (title: string, message: string) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.alert(`${title}\n${message}`);
  } else {
    Alert.alert(title, message);
  }
};

export default function BackupScreen({ token }: BackupScreenProps) {
  const [disk, setDisk] = useState('google');
  const [files, setFiles] = useState<BackupItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [isTriggering, setIsTriggering] = useState(false);
  const [downloadingFile, setDownloadingFile] = useState<string | null>(null);
  const [statusInfo, setStatusInfo] = useState<BackupStatusResponse | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const loadBackups = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetchBackups(token);
      if (res?.disk) setDisk(res.disk);
      setFiles(Array.isArray(res?.data) ? res.data : []);
    } catch (err: any) {
      showMessage('Gagal Memuat', err?.message ?? 'Tidak dapat memuat daftar backup.');
    } finally {
      setLoadingList(false);
    }
  }, [token]);

  useEffect(() => {
    loadBackups();
    return () => stopPolling();
  }, [loadBackups, stopPolling]);

  const startPolling = useCallback(
    (runId: string) => {
      stopPolling();

      const checkOnce = async () => {
        try {
          const st = await fetchBackupStatus(token, runId);
          setStatusInfo({ ...st, run_id: st.run_id ?? runId });

          if (st.status === 'completed') {
            stopPolling();
            setIsTriggering(false);
            await loadBackups();
          } else if (st.status === 'failed') {
            stopPolling();
            setIsTriggering(false);
            showMessage('Backup Gagal', st.error || 'Proses backup gagal dijalankan.');
          }
        } catch {
          // Biarkan interval mencoba lagi kecuali user/komponen sudah unmount
        }
      };

      checkOnce();
      pollTimerRef.current = setInterval(checkOnce, 2500);
    },
    [token, stopPolling, loadBackups],
  );

  const handleTriggerBackup = async () => {
    if (!token || isTriggering) return;
    try {
      setIsTriggering(true);
      const res = await triggerManualBackup(token);
      const initialStatus: BackupStatusResponse = {
        run_id: res.run_id,
        status: (res.status as BackupStatusResponse['status']) || 'queued',
      };
      setStatusInfo(initialStatus);

      if (res.run_id) {
        startPolling(res.run_id);
      } else {
        setIsTriggering(false);
        await loadBackups();
      }
    } catch (err: any) {
      setIsTriggering(false);
      setStatusInfo({ status: 'failed', error: err?.message });
      showMessage('Gagal Memulai Backup', err?.message ?? 'Tidak dapat menjadwalkan backup.');
    }
  };

  const handleDownload = async (filename: string) => {
    if (!token || downloadingFile) return;
    try {
      setDownloadingFile(filename);
      const localUri = await downloadBackupFile(token, filename);

      if (Platform.OS === 'web') {
        return;
      }

      if (localUri && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(localUri, { mimeType: 'application/zip' });
      } else if (localUri) {
        showMessage('Berhasil', `File tersimpan di: ${localUri}`);
      }
    } catch (err: any) {
      showMessage('Gagal Unduh', err?.message ?? 'Tidak dapat mengunduh file backup.');
    } finally {
      setDownloadingFile(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View>
            <Text style={styles.sectionTitle}>Backup Database</Text>
            <Text style={styles.sectionSubtitle}>
              Penyimpanan: {disk || 'google'} • Jadwal otomatis harian aktif
            </Text>
          </View>
          <View style={styles.badgeSoft}>
            <Text style={styles.badgeSoftText}>Google Drive</Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.primaryBtn, isTriggering && styles.btnDisabled]}
          onPress={handleTriggerBackup}
          disabled={isTriggering}
        >
          {isTriggering ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>Backup Manual Sekarang</Text>
          )}
        </TouchableOpacity>

        {statusInfo && (
          <View
            style={[
              styles.statusBox,
              statusInfo.status === 'failed' && styles.statusBoxError,
            ]}
          >
            <Text
              style={[
                styles.statusTitle,
                statusInfo.status === 'failed' && styles.statusTextError,
              ]}
            >
              Status: {String(statusInfo.status).toUpperCase()}
            </Text>
            {statusInfo.run_id ? (
              <Text style={styles.statusMeta}>ID: {statusInfo.run_id}</Text>
            ) : null}
            {statusInfo.error ? (
              <Text style={[styles.statusMeta, styles.statusTextError]}>
                {statusInfo.error}
              </Text>
            ) : null}
          </View>
        )}
      </View>

      {loadingList ? (
        <ActivityIndicator style={{ marginTop: 24 }} color={THEME.primary} />
      ) : (
        <FlatList
          data={files}
          keyExtractor={(item) => item.filename}
          ListEmptyComponent={
            <Text style={styles.emptyText}>Belum ada file backup tersimpan.</Text>
          }
          renderItem={({ item }) => (
            <View style={styles.itemCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fileName}>{item.filename}</Text>
                <Text style={styles.fileMeta}>
                  {formatBytes(item.size_bytes)} • {formatDate(item.last_modified)}
                </Text>
              </View>
              <TouchableOpacity
                style={[
                  styles.downloadBtn,
                  downloadingFile === item.filename && styles.btnDisabled,
                ]}
                onPress={() => handleDownload(item.filename)}
                disabled={downloadingFile === item.filename}
              >
                <Text style={styles.downloadBtnText}>
                  {downloadingFile === item.filename ? 'Mengunduh...' : 'Unduh'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        />
      )}
    </View>
  );
}
