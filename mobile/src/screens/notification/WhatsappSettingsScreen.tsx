import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import api from '../../config/api';
import { getToken } from '../../utils/storage';

type NotificationScreenProps = {
  token?: string;
};

interface OwnerItem {
  id: number;
  name: string;
  phone: string;
}

interface TemplateItem {
  id: number;
  event_key: string;
  title?: string;
  message_template: string;
  is_active: boolean;
}

interface LogItem {
  id: number;
  event_key: string;
  recipient_phone: string;
  recipient_name: string;
  message_body: string;
  status: 'sent' | 'failed' | 'simulated' | 'disabled' | string;
  response_log?: string;
  created_at: string;
}

const RAW_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ??
  (api?.defaults?.baseURL as string | undefined) ??
  'http://192.168.1.9:8000/api';

const BASE_URL = RAW_BASE_URL.replace(/\/+$/, '');

const THEME = {
  primary: '#0D9488',
  primaryDark: '#0F766E',
  primarySoft: '#E6F4F1',
  bg: '#F3F4F6',
  card: '#FFFFFF',
  border: '#E5E7EB',
  text: '#111827',
  muted: '#6B7280',
  successBg: '#DCFCE7',
  successText: '#15803D',
  dangerBg: '#FEE2E2',
  dangerBorder: '#FECACA',
  dangerText: '#DC2626',
  infoBg: '#DBEAFE',
  infoText: '#1D4ED8',
  warningBg: '#FEF3C7',
  warningText: '#B45309',
};

const showMessage = (title: string, message: string) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.alert(`${title}\n${message}`);
  } else {
    Alert.alert(title, message);
  }
};

const formatDate = (value: string) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString('id-ID');
};

export default function NotificationScreen({ token: propToken }: NotificationScreenProps) {
  const [owners, setOwners] = useState<OwnerItem[]>([]);
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [logs, setLogs] = useState<LogItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [retryingId, setRetryingId] = useState<number | null>(null);

  // Form kirim pesan
  const [ownerSearch, setOwnerSearch] = useState('');
  const [isManualOwner, setIsManualOwner] = useState(false);
  const [selectedOwner, setSelectedOwner] = useState<OwnerItem | null>(null);
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [patientName, setPatientName] = useState('');
  const [selectedEventKey, setSelectedEventKey] = useState<string>('');

  // Filter log
  const [logFilter, setLogFilter] = useState<'all' | 'sent' | 'failed' | 'simulated'>('all');

  const authHeaders = useCallback(async () => {
    const raw = (propToken && propToken.trim()) || (await getToken()) || '';
    const clean = raw.replace(/^Bearer\s+/i, '').trim();
    if (!clean) throw new Error('Sesi login tidak ditemukan. Silakan login ulang.');
    return {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${clean}`,
    };
  }, [propToken]);

  const loadAll = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        const headers = await authHeaders();
        const [ownersRes, tplRes, logsRes] = await Promise.all([
          fetch(`${BASE_URL}/owners`, { headers }),
          fetch(`${BASE_URL}/notifications/templates`, { headers }),
          fetch(`${BASE_URL}/notifications/logs`, { headers }),
        ]);

        const ownersJson = ownersRes.ok ? await ownersRes.json() : { data: [] };
        const tplJson = tplRes.ok ? await tplRes.json() : { data: [] };
        const logsJson = logsRes.ok ? await logsRes.json() : { data: [] };

        const ownerList: OwnerItem[] = Array.isArray(ownersJson?.data)
          ? ownersJson.data
          : Array.isArray(ownersJson)
            ? ownersJson
            : [];
        const tplList: TemplateItem[] = Array.isArray(tplJson?.data) ? tplJson.data : [];
        const logList: LogItem[] = Array.isArray(logsJson?.data) ? logsJson.data : [];

        setOwners(ownerList.filter((o) => o.phone && o.phone !== '-'));
        setTemplates(tplList);
        setLogs(logList);

        if (!selectedEventKey && tplList.length > 0) {
          setSelectedEventKey(tplList[0].event_key);
        }
      } catch (err: any) {
        showMessage('Gagal Memuat', err?.message ?? 'Tidak dapat memuat data notifikasi.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authHeaders, selectedEventKey],
  );

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredOwners = useMemo(() => {
    const q = ownerSearch.trim().toLowerCase();
    if (!q) return owners.slice(0, 12);
    return owners
      .filter(
        (o) =>
          o.name.toLowerCase().includes(q) ||
          (o.phone && o.phone.toLowerCase().includes(q)),
      )
      .slice(0, 20);
  }, [owners, ownerSearch]);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.event_key === selectedEventKey) ?? null,
    [templates, selectedEventKey],
  );

  const previewMessage = useMemo(() => {
    if (!selectedTemplate) return '';
    const targetName = isManualOwner
      ? manualName || 'Pemilik Hewan'
      : selectedOwner?.name || 'Pemilik Hewan';
    const pet = patientName.trim() || '-';
    return selectedTemplate.message_template
      .replaceAll('{owner_name}', targetName)
      .replaceAll('{patient_name}', pet);
  }, [selectedTemplate, isManualOwner, manualName, selectedOwner, patientName]);

  const stats = useMemo(() => {
    let sent = 0;
    let failed = 0;
    let simulated = 0;
    logs.forEach((l) => {
      if (l.status === 'sent') sent += 1;
      else if (l.status === 'failed') failed += 1;
      else if (l.status === 'simulated') simulated += 1;
    });
    return { sent, failed, simulated, total: logs.length };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    if (logFilter === 'all') return logs;
    return logs.filter((l) => l.status === logFilter);
  }, [logs, logFilter]);

  const handleSend = async () => {
    const phone = isManualOwner ? manualPhone.trim() : selectedOwner?.phone?.trim() ?? '';
    const ownerName = isManualOwner ? manualName.trim() : selectedOwner?.name?.trim() ?? '';

    if (!phone || !ownerName) {
      showMessage('Data Belum Lengkap', 'Pilih pemilik hewan atau isi nama & nomor WhatsApp manual.');
      return;
    }
    if (!selectedEventKey) {
      showMessage('Data Belum Lengkap', 'Pilih jenis pesan (template) terlebih dahulu.');
      return;
    }

    try {
      setSending(true);
      const headers = await authHeaders();
      const res = await fetch(`${BASE_URL}/notifications/trigger`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          event_key: selectedEventKey,
          phone,
          owner_name: ownerName,
          patient_name: patientName.trim() || '-',
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.message || `Gagal mengirim pesan (${res.status}).`);
      }
      showMessage('Status Pengiriman', json?.message || 'Pesan berhasil diproses.');
      await loadAll(true);
    } catch (err: any) {
      showMessage('Gagal Mengirim', err?.message ?? 'Terjadi kesalahan saat mengirim pesan.');
    } finally {
      setSending(false);
    }
  };

  const handleRetryLog = async (item: LogItem) => {
    try {
      setRetryingId(item.id);
      const headers = await authHeaders();
      const res = await fetch(`${BASE_URL}/notifications/trigger`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          event_key: item.event_key,
          phone: item.recipient_phone,
          owner_name: item.recipient_name,
          patient_name: '-',
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.message || `Gagal kirim ulang (${res.status}).`);
      }
      showMessage('Kirim Ulang', json?.message || 'Pesan berhasil dikirim ulang.');
      await loadAll(true);
    } catch (err: any) {
      showMessage('Gagal Kirim Ulang', err?.message ?? 'Terjadi kesalahan.');
    } finally {
      setRetryingId(null);
    }
  };

  const getBadgeStyle = (status: string) => {
    switch (status) {
      case 'sent':
        return { bg: THEME.successBg, text: THEME.successText, label: 'TERKIRIM' };
      case 'failed':
        return { bg: THEME.dangerBg, text: THEME.dangerText, label: 'GAGAL' };
      case 'simulated':
        return { bg: THEME.infoBg, text: THEME.infoText, label: 'SIMULASI' };
      case 'disabled':
        return { bg: THEME.warningBg, text: THEME.warningText, label: 'NONAKTIF' };
      default:
        return { bg: '#E5E7EB', text: THEME.text, label: status.toUpperCase() };
    }
  };

  if (loading) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator size="large" color={THEME.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Ringkasan Statistik */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Total Log</Text>
          <Text style={styles.statValue}>{stats.total}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Terkirim</Text>
          <Text style={[styles.statValue, { color: THEME.successText }]}>{stats.sent}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Gagal</Text>
          <Text style={[styles.statValue, { color: THEME.dangerText }]}>{stats.failed}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Simulasi</Text>
          <Text style={[styles.statValue, { color: THEME.infoText }]}>{stats.simulated}</Text>
        </View>
      </View>

      {/* Form Kirim Cepat */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View>
            <Text style={styles.sectionTitle}>Kirim Notifikasi WhatsApp</Text>
            <Text style={styles.sectionSubtitle}>
              Pilih pemilik hewan & jenis pesan untuk mengirim lewat gateway Fonnte.
            </Text>
          </View>
          <TouchableOpacity
            style={styles.toggleModeBtn}
            onPress={() => setIsManualOwner((prev) => !prev)}
          >
            <Text style={styles.toggleModeText}>
              {isManualOwner ? 'Pilih dari Data Pemilik' : 'Input Nomor Manual'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Pilih Pemilik atau Manual */}
        {!isManualOwner ? (
          <View style={{ gap: 10 }}>
            <Text style={styles.label}>1. Pilih Pemilik Hewan</Text>
            <TextInput
              style={styles.input}
              placeholder="Cari nama pemilik atau nomor WA..."
              value={ownerSearch}
              onChangeText={setOwnerSearch}
            />
            <View style={styles.chipWrap}>
              {filteredOwners.map((owner) => {
                const active = selectedOwner?.id === owner.id;
                return (
                  <TouchableOpacity
                    key={owner.id}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setSelectedOwner(owner)}
                  >
                    <Text style={[styles.chipTitle, active && styles.chipTextActive]}>
                      {owner.name}
                    </Text>
                    <Text style={[styles.chipSub, active && styles.chipSubActive]}>
                      {owner.phone}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              {filteredOwners.length === 0 && (
                <Text style={styles.mutedText}>Tidak ada pemilik yang cocok.</Text>
              )}
            </View>
          </View>
        ) : (
          <View style={styles.rowGap}>
            <View style={{ flex: 1, minWidth: 180 }}>
              <Text style={styles.label}>Nama Penerima</Text>
              <TextInput
                style={styles.input}
                placeholder="Contoh: Budi Santoso"
                value={manualName}
                onChangeText={setManualName}
              />
            </View>
            <View style={{ flex: 1, minWidth: 180 }}>
              <Text style={styles.label}>Nomor WhatsApp</Text>
              <TextInput
                style={styles.input}
                placeholder="08xxxxxxxxxx"
                keyboardType="phone-pad"
                value={manualPhone}
                onChangeText={setManualPhone}
              />
            </View>
          </View>
        )}

        {/* Nama Pasien (Opsional) */}
        <View>
          <Text style={styles.label}>2. Nama Hewan / Pasien (Opsional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Contoh: Milo"
            value={patientName}
            onChangeText={setPatientName}
          />
        </View>

        {/* Pilih Jenis Pesan (Template) */}
        <View style={{ gap: 10 }}>
          <Text style={styles.label}>3. Pilih Jenis Pesan</Text>
          <View style={styles.chipWrap}>
            {templates.map((tpl) => {
              const active = selectedEventKey === tpl.event_key;
              return (
                <TouchableOpacity
                  key={tpl.id}
                  style={[styles.tplBtn, active && styles.tplBtnActive]}
                  onPress={() => setSelectedEventKey(tpl.event_key)}
                >
                  <Text style={[styles.tplBtnText, active && styles.chipTextActive]}>
                    {tpl.title || tpl.event_key}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Pratinjau Pesan */}
        {previewMessage ? (
          <View style={styles.previewBox}>
            <Text style={styles.previewLabel}>Pratinjau Pesan:</Text>
            <Text style={styles.previewText}>{previewMessage}</Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={[styles.primaryBtn, sending && styles.btnDisabled]}
          onPress={handleSend}
          disabled={sending}
        >
          {sending ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>Kirim Pesan Sekarang</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Log Pengiriman */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View>
            <Text style={styles.sectionTitle}>Log Pengiriman & Error WhatsApp</Text>
            <Text style={styles.sectionSubtitle}>
              Menampilkan 50 riwayat pengiriman terbaru beserta status error jika terjadi kegagalan.
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.refreshBtn, refreshing && styles.btnDisabled]}
            onPress={() => loadAll(true)}
            disabled={refreshing}
          >
            <Text style={styles.refreshBtnText}>
              {refreshing ? 'Memuat...' : 'Muat Ulang'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Filter Status */}
        <View style={styles.chipWrap}>
          {(
            [
              { key: 'all', label: 'Semua' },
              { key: 'sent', label: 'Terkirim' },
              { key: 'failed', label: 'Gagal' },
              { key: 'simulated', label: 'Simulasi' },
            ] as const
          ).map((f) => {
            const active = logFilter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                style={[styles.filterBtn, active && styles.filterBtnActive]}
                onPress={() => setLogFilter(f.key)}
              >
                <Text style={[styles.filterBtnText, active && styles.filterBtnTextActive]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {filteredLogs.length === 0 ? (
          <Text style={styles.emptyText}>Belum ada riwayat pengiriman pada filter ini.</Text>
        ) : (
          filteredLogs.map((item) => {
            const badge = getBadgeStyle(item.status);
            return (
              <View key={item.id} style={styles.logItem}>
                <View style={styles.logTopRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.logTitle}>
                      {item.recipient_name} ({item.recipient_phone})
                    </Text>
                    <Text style={styles.logMeta}>
                      Event: {item.event_key} • {formatDate(item.created_at)}
                    </Text>
                  </View>
                  <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.badgeText, { color: badge.text }]}>{badge.label}</Text>
                  </View>
                </View>

                <View style={styles.logBodyBox}>
                  <Text style={styles.logBodyText}>{item.message_body}</Text>
                </View>

                <View style={styles.logFooterRow}>
                  <Text style={styles.gatewayText} numberOfLines={2}>
                    Catatan Gateway: {item.response_log || '-'}
                  </Text>
                  {item.status === 'failed' && (
                    <TouchableOpacity
                      style={[
                        styles.retryBtn,
                        retryingId === item.id && styles.btnDisabled,
                      ]}
                      onPress={() => handleRetryLog(item)}
                      disabled={retryingId === item.id}
                    >
                      <Text style={styles.retryBtnText}>
                        {retryingId === item.id ? 'Mengirim...' : 'Kirim Ulang'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME.bg },
  content: { padding: 24, gap: 16, paddingBottom: 40 },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  statsRow: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  statCard: {
    flex: 1,
    minWidth: 130,
    backgroundColor: THEME.card,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 14,
    padding: 14,
  },
  statLabel: { fontSize: 11, fontWeight: '700', color: THEME.muted, textTransform: 'uppercase' },
  statValue: { fontSize: 22, fontWeight: '800', color: THEME.text, marginTop: 4 },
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
    flexWrap: 'wrap',
  },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: THEME.text },
  sectionSubtitle: { fontSize: 13, color: THEME.muted, marginTop: 2 },
  label: { fontSize: 13, fontWeight: '700', color: THEME.text, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: THEME.text,
    backgroundColor: '#FFFFFF',
  },
  rowGap: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  chipActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  chipTitle: { fontSize: 13, fontWeight: '700', color: THEME.text },
  chipSub: { fontSize: 11, color: THEME.muted },
  chipTextActive: { color: '#FFFFFF' },
  chipSubActive: { color: '#CCFBF1' },
  tplBtn: {
    borderWidth: 1,
    borderColor: '#99F6E4',
    backgroundColor: THEME.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  tplBtnActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  tplBtnText: { fontSize: 13, fontWeight: '700', color: THEME.primaryDark },
  toggleModeBtn: {
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: '#F9FAFB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  toggleModeText: { fontSize: 12, fontWeight: '700', color: THEME.primaryDark },
  previewBox: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  previewLabel: { fontSize: 11, fontWeight: '700', color: THEME.muted, textTransform: 'uppercase' },
  previewText: { fontSize: 13, color: THEME.text, lineHeight: 20 },
  primaryBtn: {
    backgroundColor: THEME.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  refreshBtn: {
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  refreshBtnText: { fontSize: 12, fontWeight: '700', color: THEME.primaryDark },
  filterBtn: {
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: '#FFFFFF',
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  filterBtnActive: {
    backgroundColor: THEME.primarySoft,
    borderColor: THEME.primary,
  },
  filterBtnText: { fontSize: 12, fontWeight: '700', color: THEME.muted },
  filterBtnTextActive: { color: THEME.primaryDark },
  logItem: {
    borderTopWidth: 1,
    borderTopColor: THEME.border,
    paddingTop: 14,
    gap: 8,
  },
  logTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  logTitle: { fontSize: 14, fontWeight: '800', color: THEME.text },
  logMeta: { fontSize: 12, color: THEME.muted, marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  logBodyBox: {
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    padding: 12,
  },
  logBodyText: { fontSize: 13, color: THEME.text, lineHeight: 19 },
  logFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  gatewayText: { flex: 1, fontSize: 11, fontStyle: 'italic', color: THEME.muted },
  retryBtn: {
    backgroundColor: THEME.dangerBg,
    borderWidth: 1,
    borderColor: THEME.dangerBorder,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  retryBtnText: { fontSize: 12, fontWeight: '800', color: THEME.dangerText },
  mutedText: { fontSize: 12, color: THEME.muted },
  emptyText: { textAlign: 'center', color: THEME.muted, fontSize: 13, paddingVertical: 20 },
  btnDisabled: { opacity: 0.55 },
});
