import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import api from '../../config/api';
import CustomAlert from '../../components/custom-alert';

interface WhatsappTemplateItem {
  id: number;
  event_key: string;
  title: string;
  message_template: string;
  is_active: boolean;
}

interface WhatsappLogItem {
  id: number;
  event_key: string;
  recipient_phone: string;
  recipient_name: string;
  message_body: string;
  status: 'sent' | 'failed' | 'simulated' | 'disabled';
  response_log: string;
  created_at: string;
}

export default function WhatsappSettingsScreen() {
  const [templates, setTemplates] = useState<WhatsappTemplateItem[]>([]);
  const [logs, setLogs] = useState<WhatsappLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);

  // State uji kirim pesan
  const [testPhone, setTestPhone] = useState('');
  const [testEventKey, setTestEventKey] = useState('patient_registered');
  const [sendingTest, setSendingTest] = useState(false);

  const [alert, setAlert] = useState({
    visible: false,
    title: '',
    message: '',
    type: 'info' as any,
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const [resTemplates, resLogs] = await Promise.all([
        api.get('/notifications/templates'),
        api.get('/notifications/logs'),
      ]);
      if (resTemplates.data?.success) {
        setTemplates(resTemplates.data.data || []);
      }
      if (resLogs.data?.success) {
        setLogs(resLogs.data.data || []);
      }
    } catch (error: any) {
      setAlert({
        visible: true,
        title: 'Gagal Memuat Data',
        message: error?.response?.data?.message || 'Tidak dapat terhubung ke server notifikasi.',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleFieldChange = (id: number, field: keyof WhatsappTemplateItem, value: any) => {
    setTemplates((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const handleSaveTemplate = async (item: WhatsappTemplateItem) => {
    if (!item.message_template.trim()) {
      setAlert({
        visible: true,
        title: 'Validasi Gagal',
        message: 'Isi template pesan WhatsApp tidak boleh kosong.',
        type: 'error',
      });
      return;
    }

    setSavingId(item.id);
    try {
      const res = await api.put(`/notifications/templates/${item.id}`, {
        title: item.title,
        message_template: item.message_template,
        is_active: item.is_active,
      });

      setAlert({
        visible: true,
        title: 'Tersimpan',
        message: res.data?.message || 'Template pesan WhatsApp berhasil diperbarui.',
        type: 'success',
      });
    } catch (error: any) {
      setAlert({
        visible: true,
        title: 'Gagal Menyimpan',
        message: error?.response?.data?.message || 'Terjadi kesalahan saat menyimpan template.',
        type: 'error',
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleSendTest = async () => {
    if (!testPhone.trim()) {
      setAlert({
        visible: true,
        title: 'Validasi Gagal',
        message: 'Masukkan nomor WhatsApp tujuan pengujian (contoh: 08123456789).',
        type: 'error',
      });
      return;
    }

    setSendingTest(true);
    try {
      const res = await api.post('/notifications/test', {
        phone: testPhone.trim(),
        event_key: testEventKey,
      });

      setAlert({
        visible: true,
        title: res.data?.success ? 'Hasil Uji Kirim' : 'Gagal Mengirim',
        message: res.data?.message || 'Pengujian selesai.',
        type: res.data?.success ? 'success' : 'error',
      });
      fetchData();
    } catch (error: any) {
      setAlert({
        visible: true,
        title: 'Error Pengujian',
        message: error?.response?.data?.message || 'Gagal menghubungi gateway WhatsApp.',
        type: 'error',
      });
    } finally {
      setSendingTest(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'sent':
        return { bg: '#DCFCE7', text: '#166534', label: 'TERKIRIM' };
      case 'simulated':
        return { bg: '#DBEAFE', text: '#1E40AF', label: 'SIMULASI' };
      case 'disabled':
        return { bg: '#F1F5F9', text: '#475569', label: 'NONAKTIF' };
      default:
        return { bg: '#FEE2E2', text: '#991B1B', label: 'GAGAL' };
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#0D9488" />
        <Text style={styles.loadingText}>Memuat pengaturan WhatsApp...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.wrapper}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.headerTitle}>Notifikasi WhatsApp</Text>
              <Text style={styles.headerSub}>
                Atur template pesan otomatis & pantau log pengiriman gateway
              </Text>
            </View>
            <TouchableOpacity style={styles.refreshBtn} onPress={fetchData}>
              <Text style={styles.refreshBtnText}>{'\u{1F504}'} Muat Ulang</Text>
            </TouchableOpacity>
          </View>

          {/* Info Variabel */}
          <View style={styles.infoBox}>
            <Text style={styles.infoTitle}>{'\u{1F4A1}'} Variabel Dinamis yang Tersedia:</Text>
            <Text style={styles.infoText}>
              Gunakan <Text style={styles.codeTag}>{'{owner_name}'}</Text> untuk nama pemilik hewan dan{' '}
              <Text style={styles.codeTag}>{'{patient_name}'}</Text> untuk nama hewan pasien.
            </Text>
          </View>

          {/* Daftar Kartu Template */}
          {templates.map((item) => (
            <View key={item.id} style={styles.card}>
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.eventBadge}>{item.event_key}</Text>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                </View>

                <View style={styles.switchWrap}>
                  <Text style={[styles.switchLabel, { color: item.is_active ? '#0D9488' : '#94A3B8' }]}>
                    {item.is_active ? 'Aktif' : 'Nonaktif'}
                  </Text>
                  <Switch
                    value={Boolean(item.is_active)}
                    onValueChange={(val) => handleFieldChange(item.id, 'is_active', val)}
                    trackColor={{ false: '#CBD5E1', true: '#99F6E4' }}
                    thumbColor={item.is_active ? '#0D9488' : '#F8FAFC'}
                  />
                </View>
              </View>

              <Text style={styles.label}>Isi Template Pesan</Text>
              <TextInput
                style={styles.textArea}
                multiline
                numberOfLines={5}
                value={item.message_template}
                onChangeText={(text) => handleFieldChange(item.id, 'message_template', text)}
                placeholder="Tulis template pesan WhatsApp..."
                placeholderTextColor="#94A3B8"
                textAlignVertical="top"
              />

              <TouchableOpacity
                style={[styles.saveBtn, savingId === item.id && { opacity: 0.65 }]}
                onPress={() => handleSaveTemplate(item)}
                disabled={savingId === item.id}
              >
                {savingId === item.id ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.saveBtnText}>Simpan Pengaturan Template</Text>
                )}
              </TouchableOpacity>
            </View>
          ))}

          {/* Kartu Uji Kirim WhatsApp */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{'\u{1F4E4}'} Uji Kirim Pesan WhatsApp</Text>
            <Text style={styles.sectionSub}>
              Kirim pesan percobaan untuk memastikan koneksi gateway dan format template berjalan baik.
            </Text>

            <Text style={styles.label}>Pilih Template Event</Text>
            <View style={styles.chipRow}>
              {templates.map((tpl) => {
                const selected = testEventKey === tpl.event_key;
                return (
                  <TouchableOpacity
                    key={tpl.id}
                    style={[styles.chip, selected && styles.chipActive]}
                    onPress={() => setTestEventKey(tpl.event_key)}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                      {tpl.title}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.label}>Nomor WhatsApp Tujuan</Text>
            <View style={styles.testRow}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={testPhone}
                onChangeText={setTestPhone}
                placeholder="Contoh: 081234567890"
                placeholderTextColor="#94A3B8"
                keyboardType="phone-pad"
              />
              <TouchableOpacity
                style={[styles.testBtn, sendingTest && { opacity: 0.65 }]}
                onPress={handleSendTest}
                disabled={sendingTest}
              >
                {sendingTest ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.testBtnText}>Kirim Test</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Kartu Riwayat & Error Log */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{'\u{1F4CB}'} Log Pengiriman & Error WhatsApp</Text>
            <Text style={styles.sectionSub}>
              Menampilkan 50 riwayat pengiriman terbaru beserta status error jika terjadi kegagalan.
            </Text>

            {logs.length === 0 ? (
              <Text style={styles.emptyText}>Belum ada riwayat pengiriman notifikasi WhatsApp.</Text>
            ) : (
              logs.map((log) => {
                const badge = getStatusBadge(log.status);
                return (
                  <View key={log.id} style={styles.logItem}>
                    <View style={styles.logHeader}>
                      <View>
                        <Text style={styles.logRecipient}>
                          {log.recipient_name || 'Pemilik'} ({log.recipient_phone})
                        </Text>
                        <Text style={styles.logMeta}>
                          Event: {log.event_key || '-'} • {new Date(log.created_at).toLocaleString('id-ID')}
                        </Text>
                      </View>
                      <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                        <Text style={[styles.badgeText, { color: badge.text }]}>{badge.label}</Text>
                      </View>
                    </View>

                    <Text style={styles.logMessage} numberOfLines={3}>
                      {log.message_body}
                    </Text>

                    {log.response_log ? (
                      <Text style={styles.logResponse}>Catatan Gateway: {log.response_log}</Text>
                    ) : null}
                  </View>
                );
              })
            )}
          </View>
        </View>
      </ScrollView>

      <CustomAlert
        visible={alert.visible}
        title={alert.title}
        message={alert.message}
        type={alert.type}
        onClose={() => setAlert({ ...alert, visible: false })}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8FAFC' },
  loadingText: { marginTop: 12, color: '#64748B', fontSize: 14, fontWeight: '600' },
  scroll: { padding: 24, paddingBottom: 60, alignItems: 'center' },
  wrapper: { width: '100%', maxWidth: 900 },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    flexWrap: 'wrap',
    gap: 12,
  },
  headerTitle: { fontSize: 22, fontWeight: '900', color: '#0F172A' },
  headerSub: { fontSize: 13, color: '#64748B', marginTop: 2 },
  refreshBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  refreshBtnText: { fontSize: 13, fontWeight: '700', color: '#334155' },

  infoBox: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
  },
  infoTitle: { fontSize: 14, fontWeight: '800', color: '#0F766E', marginBottom: 4 },
  infoText: { fontSize: 13, color: '#115E59', lineHeight: 20 },
  codeTag: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontWeight: '800',
    backgroundColor: '#CCFBF1',
    color: '#0F766E',
  },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    gap: 12,
  },
  eventBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#F1F5F9',
    color: '#475569',
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 4,
  },
  cardTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  switchWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  switchLabel: { fontSize: 13, fontWeight: '700' },

  label: { fontSize: 13, fontWeight: '700', color: '#334155', marginBottom: 6, marginTop: 6 },
  textArea: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 14,
    fontSize: 14,
    color: '#0F172A',
    minHeight: 115,
    marginBottom: 14,
  },
  saveBtn: {
    backgroundColor: '#0D9488',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },

  sectionTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A', marginBottom: 4 },
  sectionSub: { fontSize: 13, color: '#64748B', marginBottom: 14 },

  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipActive: { backgroundColor: '#CCFBF1', borderColor: '#0D9488' },
  chipText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  chipTextActive: { color: '#0F766E' },

  testRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: '#0F172A',
  },
  testBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  testBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },

  emptyText: { textAlign: 'center', color: '#94A3B8', fontSize: 13, paddingVertical: 20 },
  logItem: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingVertical: 14,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 6,
    gap: 8,
  },
  logRecipient: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  logMeta: { fontSize: 11, color: '#64748B', marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  logMessage: {
    fontSize: 13,
    color: '#334155',
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 8,
    marginTop: 4,
  },
  logResponse: { fontSize: 11, color: '#64748B', marginTop: 6, fontStyle: 'italic' },
});
