import React, { useEffect, useState } from 'react';
import ResponsiveContainer from '../../components/ResponsiveContainer';
import {
  useWindowDimensions,
  View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView,
  ActivityIndicator, SafeAreaView, KeyboardAvoidingView, Platform, Alert
} from 'react-native';
import { useRouter } from 'expo-router';
import api from '../../config/api';
import { admitInpatient, getPatientsList } from '../../services/inpatientService';
import { getUser } from '../../utils/storage';

const STAFF_ROLES = ['admin', 'manajer', 'dokter', 'paramedik'];
const CAGE_ADMIN_ROLES = ['admin', 'manajer'];

type CageItem = {
  id: number;
  code: string;
  cage_type?: string;
  daily_rate: number;
  status: string;
};

const extractErrorMessage = (error: any, fallback = 'Gagal mendaftarkan rawat inap.'): string => {
  const data = error?.response?.data;
  const candidate = data?.detail ?? data?.message ?? error?.message;

  if (typeof candidate === 'string' && candidate.trim()) {
    return candidate.trim();
  }

  if (Array.isArray(candidate) && candidate.length > 0) {
    const messages = candidate
      .map((item) => {
        if (typeof item === 'string') return item.trim();
        if (item && typeof item === 'object') {
          const field = Array.isArray(item.loc) && item.loc.length > 0
            ? String(item.loc[item.loc.length - 1])
            : '';
          const text = typeof item.msg === 'string' && item.msg.trim()
            ? item.msg.trim()
            : typeof item.message === 'string' && item.message.trim()
              ? item.message.trim()
              : '';
          if (field && text) return `${field}: ${text}`;
          if (text) return text;
        }
        return '';
      })
      .filter(Boolean);
    if (messages.length > 0) return messages.join(', ');
  }

  if (candidate && typeof candidate === 'object') {
    if (typeof candidate.msg === 'string' && candidate.msg.trim()) {
      return candidate.msg.trim();
    }
    if (typeof candidate.message === 'string' && candidate.message.trim()) {
      return candidate.message.trim();
    }
    try {
      return JSON.stringify(candidate);
    } catch {
      return fallback;
    }
  }

  if (!error?.response) {
    return 'Tidak dapat terhubung ke server, periksa koneksi/IP gateway.';
  }

  return fallback;
};

export default function InpatientFormScreen() {
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width >= 900;
  const router = useRouter();
  const [role, setRole] = useState<string>('');
  const [patients, setPatients] = useState<any[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null);

  const [cages, setCages] = useState<CageItem[]>([]);
  const [selectedCageId, setSelectedCageId] = useState<number | null>(null);

  const [diagnosis, setDiagnosis] = useState('');
  const [notes, setNotes] = useState('');

  const [loadingPatients, setLoadingPatients] = useState(true);
  const [loadingCages, setLoadingCages] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const canManageCages = CAGE_ADMIN_ROLES.includes(role);

  const notify = (title: string, message: string, onDone?: () => void) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}: ${message}`);
      onDone?.();
    } else {
      Alert.alert(title, message, [{ text: 'OK', onPress: onDone }]);
    }
  };

  useEffect(() => {
    const loadInitialData = async () => {
      try {
        const user = await getUser();
        const userRole = String(user?.role || '').toLowerCase();
        setRole(userRole);

        if (!STAFF_ROLES.includes(userRole)) {
          router.replace('/(tabs)');
          return;
        }

        const [patientRes, cageRes] = await Promise.all([
          getPatientsList(),
          api.get('/inpatient/cages'),
        ]);

        const patientList = patientRes?.data || patientRes || [];
        setPatients(Array.isArray(patientList) ? patientList : []);

        const cageList = cageRes?.data?.data || cageRes?.data || [];
        const availableCages = Array.isArray(cageList)
          ? cageList.filter((c: CageItem) => c.status === 'available')
          : [];
        setCages(availableCages);
        if (availableCages.length > 0) {
          setSelectedCageId(availableCages[0].id);
        }
      } catch {
        notify('Peringatan', 'Gagal memuat data pasien atau kandang dari server.');
      } finally {
        setLoadingPatients(false);
        setLoadingCages(false);
      }
    };
    loadInitialData();
  }, [router]);

  const handleSubmit = async () => {
    if (!selectedPatientId || !selectedCageId) {
      notify('Peringatan', 'Pilih pasien dan kandang terlebih dahulu.');
      return;
    }

    const selectedPatient = patients.find((p) => Number(p.id) === Number(selectedPatientId));
    const ownerId = selectedPatient?.owner_id ?? selectedPatient?.owner?.id ?? null;

    setSubmitting(true);
    try {
      await admitInpatient({
        patient_id: selectedPatientId,
        owner_id: ownerId,
        cage_id: selectedCageId,
        diagnosis: diagnosis.trim() || null,
        notes: notes.trim() || null,
      });
      notify('Berhasil', 'Pasien berhasil didaftarkan ke rawat inap.', () => {
        if (router.canGoBack()) router.back();
        else router.replace('/inpatient');
      });
    } catch (error: any) {
      notify('Gagal', extractErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ResponsiveContainer maxWidth={1080}>
      {isDesktop ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 20, paddingBottom: 8 }}>
          <TouchableOpacity onPress={() => router.back()} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: '#E5E7EB' }}>
            <Text style={{ color: '#0D9488', fontWeight: '700', fontSize: 14 }}>← Kembali</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.header}>
        <TouchableOpacity onPress={() => (router.canGoBack() ? router.back() : router.replace('/inpatient'))}>
          <Text style={styles.backText}>← Kembali</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Daftar Rawat Inap</Text>
      </View>
      )}

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[styles.content, isDesktop && { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 28, marginTop: 8, marginBottom: 32, borderWidth: 1, borderColor: '#E5E7EB', shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 12 }]} keyboardShouldPersistTaps="handled">
          <Text style={styles.sectionLabel}>1. Pilih Pasien</Text>
          {loadingPatients ? (
            <ActivityIndicator color="#0D9488" style={{ marginVertical: 16 }} />
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.patientScroll}>
              {patients.map((p) => {
                const selected = selectedPatientId === p.id;
                return (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.patientChip, selected && styles.patientChipActive]}
                    onPress={() => setSelectedPatientId(p.id)}
                  >
                    <Text style={[styles.patientChipName, selected && styles.patientChipNameActive]}>{p.name}</Text>
                    <Text style={[styles.patientChipSub, selected && { color: '#CCFBF1' }]}>
                      {p.species} • {p.owner?.name || 'Pemilik'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          <Text style={styles.sectionLabel}>2. Pilih Kandang Tersedia</Text>
          {loadingCages ? (
            <ActivityIndicator color="#0D9488" style={{ marginVertical: 16 }} />
          ) : cages.length === 0 ? (
            <View style={styles.fieldCard}>
              <Text style={styles.emptyCageText}>
                Semua kandang sedang terisi atau belum ada kandang tersedia.
                {canManageCages
                  ? ' Silakan tambahkan kandang baru melalui tombol "+ Kandang" di halaman Rawat Inap.'
                  : ' Silakan hubungi Admin/Manajer untuk menambahkan kapasitas kandang baru.'}
              </Text>
            </View>
          ) : (
            <View style={styles.cageGrid}>
              {cages.map((cage) => {
                const active = selectedCageId === cage.id;
                return (
                  <TouchableOpacity
                    key={cage.id}
                    style={[styles.cageCard, active && styles.cageCardActive]}
                    onPress={() => setSelectedCageId(cage.id)}
                  >
                    <Text style={[styles.cageCode, active && { color: '#0D9488' }]}>{cage.code}</Text>
                    <Text style={styles.cageType}>{cage.cage_type || 'Standard'}</Text>
                    <Text style={styles.cageRate}>
                      Rp {Number(cage.daily_rate).toLocaleString('id-ID')}/hari
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <View style={styles.fieldCard}>
            <Text style={styles.inputLabel}>3. Diagnosis Awal (Opsional)</Text>
            <TextInput
              style={styles.input}
              value={diagnosis}
              onChangeText={setDiagnosis}
              placeholder="Contoh: Observasi pasca tindakan / dehidrasi"
              placeholderTextColor="#94A3B8"
            />

            <Text style={[styles.inputLabel, { marginTop: 14 }]}>4. Catatan (Opsional)</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={notes}
              onChangeText={setNotes}
              placeholder="Catatan tambahan rawat inap..."
              placeholderTextColor="#94A3B8"
              multiline
              numberOfLines={3}
            />
          </View>

          <TouchableOpacity
            style={[styles.submitBtn, (submitting || !selectedCageId) && { opacity: 0.6 }]}
            onPress={handleSubmit}
            disabled={submitting || !selectedCageId}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitBtnText}>Simpan Pendaftaran Rawat Inap</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
          </ResponsiveContainer>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF',
    paddingHorizontal: 20, paddingTop: 42, paddingBottom: 16,
    borderBottomWidth: 1, borderBottomColor: '#E2E8F0',
  },
  backText: { color: '#0D9488', fontWeight: '700', fontSize: 15, marginRight: 14 },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  content: { padding: 20, paddingBottom: 44 },

  sectionLabel: { fontSize: 14, fontWeight: '800', color: '#1E293B', marginBottom: 10 },
  patientScroll: { marginBottom: 20 },
  patientChip: {
    backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: '#E2E8F0',
    borderRadius: 12, padding: 14, marginRight: 10, minWidth: 150,
  },
  patientChipActive: { backgroundColor: '#0D9488', borderColor: '#0D9488' },
  patientChipName: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  patientChipNameActive: { color: '#FFFFFF' },
  patientChipSub: { fontSize: 12, color: '#64748B', marginTop: 3 },

  cageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 20 },
  cageCard: {
    minWidth: 145, flex: 1, backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14,
    borderWidth: 1.5, borderColor: '#E2E8F0',
  },
  cageCardActive: { borderColor: '#0D9488', backgroundColor: '#F0FDFA' },
  cageCode: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  cageType: { fontSize: 12, color: '#64748B', marginTop: 2 },
  cageRate: { fontSize: 14, fontWeight: '800', color: '#0D9488', marginTop: 6 },
  emptyCageText: { fontSize: 13, color: '#64748B', lineHeight: 19 },

  fieldCard: {
    backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16,
    borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 20,
  },
  inputLabel: { fontSize: 13, fontWeight: '700', color: '#334155', marginBottom: 8 },
  input: {
    backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1',
    borderRadius: 10, padding: 12, fontSize: 14, color: '#0F172A',
  },
  textArea: { minHeight: 76, textAlignVertical: 'top' },
  submitBtn: {
    backgroundColor: '#0D9488', paddingVertical: 16, borderRadius: 12, alignItems: 'center',
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
