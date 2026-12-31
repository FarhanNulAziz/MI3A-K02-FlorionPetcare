import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  deleteBackupFile,
  downloadBackupFile,
  fetchBackups,
  fetchBackupStatus,
  localBackupName,
  restoreBackupFile,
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
  warningBg: '#FEF3C7',
  warningBorder: '#FDE68A',
  warningText: '#B45309',
  dangerBg: '#FEE2E2',
  dangerBorder: '#FECACA',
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
  headerBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    flexWrap: 'wrap',
  },
  statBox: {
    flex: 1,
    minWidth: 140,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: THEME.muted,
    textTransform: 'uppercase',
  },
  statValue: {
    fontSize: 16,
    fontWeight: '800',
    color: THEME.text,
    marginTop: 4,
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
  listHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  listHeaderTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.text,
  },
  refreshBtn: {
    backgroundColor: THEME.card,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  refreshBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.primaryDark,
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
    flexWrap: 'wrap',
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
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  downloadBtn: {
    backgroundColor: THEME.primarySoft,
    borderWidth: 1,
    borderColor: '#CCFBF1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  downloadBtnText: {
    color: THEME.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  restoreBtn: {
    backgroundColor: THEME.warningBg,
    borderWidth: 1,
    borderColor: THEME.warningBorder,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  restoreBtnText: {
    color: THEME.warningText,
    fontSize: 13,
    fontWeight: '800',
  },
  deleteBtn: {
    backgroundColor: THEME.dangerBg,
    borderWidth: 1,
    borderColor: THEME.dangerBorder,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  deleteBtnText: {
    color: THEME.dangerText,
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
    opacity: 0.55,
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

const confirmAction = (
  title: string,
  message: string,
  onConfirm: () => void,
) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (window.confirm(`${title}\n\n${message}`)) {
      onConfirm();
    }
  } else {
    Alert.alert(title, message, [
      { text: 'Batal', style: 'cancel' },
      { text: 'Ya, Lanjutkan', style: 'destructive', onPress: onConfirm },
    ]);
  }
};

export default function BackupScreen({ token }: BackupScreenProps) {
  const [disk, setDisk] = useState('google');
  const [files, setFiles] = useState<BackupItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isTriggering, setIsTriggering] = useState(false);
  const [downloadingFile, setDownloadingFile] = useState<string | null>(null);
  const [restoringFile, setRestoringFile] = useState<string | null>(null);
  const [deletingFile, setDeletingFile] = useState<string | null>(null);
  const [statusInfo, setStatusInfo] = useState<BackupStatusResponse | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollSessionRef = useRef(0);

  const totalBytes = useMemo(
    () => files.reduce((sum, item) => sum + (item.size_bytes || 0), 0),
    [files],
  );
  const latestBackupDate = useMemo(
    () => (files.length > 0 ? formatDate(files[0].last_modified) : '-'),
    [files],
  );

  const stopPolling = useCallback(() => {
    pollSessionRef.current += 1; // batalkan request polling yang masih berjalan
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const loadBackups = useCallback(
    async (isManualRefresh = false) => {
      if (!token) return;
      if (isManualRefresh) setRefreshing(true);
      try {
        const res = await fetchBackups(token, isManualRefresh);
        if (res?.disk) setDisk(res.disk);
        setFiles(Array.isArray(res?.data) ? res.data : []);
      } catch (err: any) {
        showMessage('Gagal Memuat', err?.message ?? 'Tidak dapat memuat daftar backup.');
      } finally {
        setLoadingList(false);
        setRefreshing(false);
      }
    },
    [token],
  );

  useEffect(() => {
    loadBackups();
    return () => stopPolling();
  }, [loadBackups, stopPolling]);

  const startPolling = useCallback(
    (runId: string) => {
      stopPolling();
      const session = pollSessionRef.current;
      const startedAt = Date.now();
      let errorCount = 0;

      const finish = (title?: string, message?: string) => {
        stopPolling();
        setIsTriggering(false);
        if (title && message) showMessage(title, message);
      };

      // setTimeout berantai: request berikutnya menunggu yang sebelumnya selesai.
      const checkOnce = async () => {
        try {
          const st = await fetchBackupStatus(token, runId);
          if (session !== pollSessionRef.current) return;
          errorCount = 0;
          setStatusInfo({ ...st, run_id: st.run_id ?? runId });

          if (st.status === 'completed') {
            finish();
            await loadBackups(true);
            return;
          }
          if (st.status === 'failed') {
            return finish('Backup Gagal', st.error || 'Proses backup gagal dijalankan.');
          }
          if (st.status !== 'queued' && st.status !== 'running') {
            return finish();
          }
          if (st.status === 'queued' && Date.now() - startedAt > 60000) {
            return finish('Backup Belum Diproses', 'Pastikan "php artisan queue:work" sedang berjalan.');
          }
          if (Date.now() - startedAt > 660000) {
            return finish('Waktu Habis', 'Backup terlalu lama. Cek storage/logs/laravel.log.');
          }
        } catch (err: any) {
          if (session !== pollSessionRef.current) return;
          errorCount += 1;
          if (errorCount >= 5) {
            return finish('Gagal Memantau Backup', err?.message ?? 'Tidak dapat mengambil status backup.');
          }
        }
        pollTimerRef.current = setTimeout(checkOnce, 3000);
      };

      checkOnce();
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

      if (Platform.OS === 'web') return;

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

  const handleRestore = (filename: string) => {
    if (!token || restoringFile) return;
    confirmAction(
      'Konfirmasi Restore Database',
      `Data database saat ini akan DITIMPA dengan isi dari "${filename}". Pastikan Anda sudah membuat backup terbaru sebelum melanjutkan.`,
      async () => {
        try {
          setRestoringFile(filename);
          const res = await restoreBackupFile(token, filename);
          showMessage('Restore Berhasil', res?.message ?? `Database dipulihkan dari ${filename}.`);
        } catch (err: any) {
          showMessage('Restore Gagal', err?.message ?? 'Tidak dapat memulihkan database.');
        } finally {
          setRestoringFile(null);
        }
      },
    );
  };

  const handleDelete = (filename: string) => {
    if (!token || deletingFile) return;
    confirmAction(
      'Hapus File Backup',
      `Yakin ingin menghapus "${filename}" secara permanen dari ${disk}?`,
      async () => {
        try {
          setDeletingFile(filename);
          await deleteBackupFile(token, filename);
          setFiles((prev) => prev.filter((item) => item.filename !== filename));
        } catch (err: any) {
          showMessage('Gagal Menghapus', err?.message ?? 'Tidak dapat menghapus file backup.');
        } finally {
          setDeletingFile(null);
        }
      },
    );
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
          <View style={styles.headerBadges}>
            <View style={styles.badgeSoft}>
              <Text style={styles.badgeSoftText}>Google Drive</Text>
            </View>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Total Arsip</Text>
            <Text style={styles.statValue}>{files.length} File</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Total Ukuran</Text>
            <Text style={styles.statValue}>{formatBytes(totalBytes)}</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Backup Terakhir</Text>
            <Text style={styles.statValue}>{latestBackupDate}</Text>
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
            {statusInfo.error ? (
              <Text style={[styles.statusMeta, styles.statusTextError]}>
                {statusInfo.error}
              </Text>
            ) : null}
          </View>
        )}
      </View>

      <View style={styles.listHeaderRow}>
        <Text style={styles.listHeaderTitle}>Riwayat Arsip Backup</Text>
        <TouchableOpacity
          style={[styles.refreshBtn, refreshing && styles.btnDisabled]}
          onPress={() => loadBackups(true)}
          disabled={refreshing}
        >
          <Text style={styles.refreshBtnText}>
            {refreshing ? 'Memuat...' : 'Muat Ulang'}
          </Text>
        </TouchableOpacity>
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
          renderItem={({ item }) => {
            const isBusy =
              downloadingFile === item.filename ||
              restoringFile === item.filename ||
              deletingFile === item.filename;

            return (
              <View style={styles.itemCard}>
                <View style={{ flex: 1, minWidth: 200 }}>
                  <Text style={styles.fileName}>{localBackupName(item.filename)}</Text>
                  <Text style={styles.fileMeta}>
                    {formatBytes(item.size_bytes)} • {formatDate(item.last_modified)}
                  </Text>
                </View>

                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    style={[styles.restoreBtn, isBusy && styles.btnDisabled]}
                    onPress={() => handleRestore(item.filename)}
                    disabled={isBusy}
                  >
                    <Text style={styles.restoreBtnText}>
                      {restoringFile === item.filename ? 'Memulihkan...' : 'Restore'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.downloadBtn, isBusy && styles.btnDisabled]}
                    onPress={() => handleDownload(item.filename)}
                    disabled={isBusy}
                  >
                    <Text style={styles.downloadBtnText}>
                      {downloadingFile === item.filename ? 'Mengunduh...' : 'Unduh'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.deleteBtn, isBusy && styles.btnDisabled]}
                    onPress={() => handleDelete(item.filename)}
                    disabled={isBusy}
                  >
                    <Text style={styles.deleteBtnText}>
                      {deletingFile === item.filename ? 'Menghapus...' : 'Hapus'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}
