import React, { useState, useCallback } from 'react';
import ResponsiveContainer from '../../components/ResponsiveContainer';
import {
  useWindowDimensions,
  View, Text, TouchableOpacity, StyleSheet, FlatList, Modal, TextInput,
  ActivityIndicator, SafeAreaView, RefreshControl, ScrollView, Platform, Alert
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import api from '../../config/api';
import { getHospitalizations, getPatientsList } from '../../services/inpatientService';
import { getUser } from '../../utils/storage';

const STAFF_ROLES = ['admin', 'manajer', 'dokter', 'paramedik'];
const CAGE_ADMIN_ROLES = ['admin', 'manajer'];
const CAGE_TYPES = ['Standard', 'VIP', 'ICU', 'Isolasi'];

type CageItem = {
  id: number;
  code: string;
  cage_type: string;
  daily_rate: number;
  status: string;
};

export default function InpatientListScreen() {
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width >= 900;
  const router = useRouter();
  const [role, setRole] = useState<string>('');
  const [data, setData] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<'inpatient' | 'discharged'>('inpatient');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // State Modal Kelola / Tambah Kandang (Admin & Manajer)
  const [cageModalVisible, setCageModalVisible] = useState(false);
  const [cages, setCages] = useState<CageItem[]>([]);
  const [loadingCages, setLoadingCages] = useState(false);
  const [newCageCode, setNewCageCode] = useState('');
  const [newCageType, setNewCageType] = useState('Standard');
  const [newCageRate, setNewCageRate] = useState('35000');
  const [savingCage, setSavingCage] = useState(false);

  const canManageCages = CAGE_ADMIN_ROLES.includes(role);

  const notify = (title: string, message: string) => {
    if (Platform.OS === 'web') window.alert(`${title}: ${message}`);
    else Alert.alert(title, message);
  };

  const fetchCages = useCallback(async () => {
    setLoadingCages(true);
    try {
      const res = await api.get('/inpatient/cages');
      const list = Array.isArray(res?.data) ? res.data : (res?.data?.data || []);
      setCages(Array.isArray(list) ? list : []);
    } catch {
      setCages([]);
    } finally {
      setLoadingCages(false);
    }
  }, []);

  const fetchData = async () => {
    try {
      const user = await getUser();
      const userRole = String(user?.role || '').toLowerCase();
      setRole(userRole);

      if (!STAFF_ROLES.includes(userRole)) {
        router.replace('/(tabs)');
        return;
      }

      const apiStatus = statusFilter === 'inpatient' ? 'admitted' : 'discharged';
      const [hospRes, patientRes] = await Promise.all([
        getHospitalizations(apiStatus),
        getPatientsList().catch(() => []),
      ]);

      const rawList = Array.isArray(hospRes)
        ? hospRes
        : (Array.isArray(hospRes?.data) ? hospRes.data : []);
      const patientList = Array.isArray(patientRes)
        ? patientRes
        : (Array.isArray(patientRes?.data) ? patientRes.data : []);

      const patientMap = new Map<number, any>();
      patientList.forEach((p: any) => patientMap.set(Number(p.id), p));

      const enriched = rawList.map((item: any) => ({
        ...item,
        patient: item.patient || patientMap.get(Number(item.patient_id)) || null,
      }));

      setData(enriched);
    } catch (error) {
      console.log('Gagal memuat data rawat inap:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      fetchData();
    }, [statusFilter])
  );

  const openCageModal = () => {
    setCageModalVisible(true);
    fetchCages();
  };

  const handleCreateCage = async () => {
    const codeClean = newCageCode.trim().toUpperCase();
    const rateNum = Number(String(newCageRate).replace(/[^0-9]/g, ''));

    if (!codeClean) {
      notify('Validasi', 'Kode kandang wajib diisi (contoh: KDG-03).');
      return;
    }
    if (!rateNum || rateNum < 1000) {
      notify('Validasi', 'Tarif harian kandang minimal Rp 1.000.');
      return;
    }

    setSavingCage(true);
    try {
      await api.post('/inpatient/cages', {
        code: codeClean,
        cage_type: newCageType,
        daily_rate: rateNum,
        status: 'available',
      });
      setNewCageCode('');
      await fetchCages();
      notify('Berhasil', `Kandang ${codeClean} berhasil ditambahkan.`);
    } catch (error: any) {
      const msg = error?.response?.data?.detail || error?.response?.data?.message || 'Gagal menambah kandang.';
      notify('Gagal', msg);
    } finally {
      setSavingCage(false);
    }
  };

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };

  const renderItem = ({ item }: { item: any }) => {
    const isInpatient = item.status === 'admitted' || item.status === 'inpatient';
    return (
      <TouchableOpacity
        style={[styles.card, isDesktop && { flex: 1, marginBottom: 16 }]}
        activeOpacity={0.8}
        onPress={() => router.push({ pathname: '/inpatient-detail', params: { id: item.id } })}
      >
        <View style={styles.cardTop}>
          <View style={styles.cagePill}>
            <Text style={styles.cagePillLabel}>KANDANG</Text>
            <Text style={styles.cagePillValue}>{item.cage?.code || item.cage_number || `#${item.cage_id}`}</Text>
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.patientName}>{item.patient?.name || `Pasien #${item.patient_id}`}</Text>
            <Text style={styles.ownerText}>
              Pemilik: {item.patient?.owner?.name || '-'} • {item.patient?.species || 'Hewan'}
            </Text>
          </View>
          <View style={[styles.badge, isInpatient ? styles.badgeActive : styles.badgeDone]}>
            <Text style={[styles.badgeText, isInpatient ? styles.badgeTextActive : styles.badgeTextDone]}>
              {isInpatient ? 'Dirawat' : 'Pulang'}
            </Text>
          </View>
        </View>

        <View style={styles.cardDivider} />

        <View style={styles.cardBottom}>
          <Text style={styles.metaText}>
            Masuk: <Text style={styles.metaBold}>{String(item.admission_date || '').slice(0, 10)}</Text>
          </Text>
          <Text style={styles.priceText}>
            Rp {Number(item.cage?.daily_rate ?? item.package_price_per_day ?? 0).toLocaleString('id-ID')}/hari
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <ResponsiveContainer maxWidth={1080}>
      <View style={[styles.header, isDesktop && { backgroundColor: 'transparent', borderBottomWidth: 0, paddingHorizontal: 0, paddingTop: 24, paddingBottom: 12 }]}>
        <View style={styles.headerRow}>
          {!isDesktop && (
            <TouchableOpacity onPress={handleBack} style={styles.backBtn}>
            <Text style={styles.backText}>← Kembali</Text>
          </TouchableOpacity>
          )}
          <Text style={styles.headerTitle}>Rawat Inap</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {canManageCages && (
              <TouchableOpacity
                style={styles.cageManageBtn}
                onPress={openCageModal}
              >
                <Text style={styles.cageManageBtnText}>+ Kandang</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.addBtn}
              onPress={() => router.push('/inpatient-form')}
            >
              <Text style={styles.addBtnText}>+ Daftar</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabBtn, statusFilter === 'inpatient' && styles.tabBtnActive]}
            onPress={() => setStatusFilter('inpatient')}
          >
            <Text style={[styles.tabText, statusFilter === 'inpatient' && styles.tabTextActive]}>
              Sedang Dirawat
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, statusFilter === 'discharged' && styles.tabBtnActive]}
            onPress={() => setStatusFilter('discharged')}
          >
            <Text style={[styles.tabText, statusFilter === 'discharged' && styles.tabTextActive]}>
              Sudah Pulang
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color="#0D9488" />
          <Text style={styles.loadingText}>Memuat daftar rawat inap...</Text>
        </View>
      ) : (
        <FlatList
          key={isDesktop ? 'grid-2' : 'list-1'}
          numColumns={isDesktop ? 2 : 1}
          columnWrapperStyle={isDesktop ? { gap: 16 } : undefined}
          data={data}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); fetchData(); }}
              colors={['#0D9488']}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>
                {statusFilter === 'inpatient' ? 'Tidak Ada Pasien Dirawat' : 'Belum Ada Riwayat Pulang'}
              </Text>
              <Text style={styles.emptyDesc}>
                {statusFilter === 'inpatient'
                  ? 'Tekan tombol "+ Daftar" di kanan atas untuk mendaftarkan pasien rawat inap baru.'
                  : 'Pasien yang telah menyelesaikan rawat inap akan muncul di sini.'}
              </Text>
            </View>
          }
        />
      )}

      {/* Modal Kelola & Tambah Kandang (Khusus Admin / Manajer) */}
      <Modal visible={cageModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Kelola Kandang Rawat Inap</Text>
              <TouchableOpacity onPress={() => setCageModalVisible(false)}>
                <Text style={styles.modalCloseText}>✕ Tutup</Text>
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.modalSubTitle}>Tambah Kandang Baru</Text>

              <Text style={styles.inputLabel}>Kode Kandang *</Text>
              <TextInput
                style={styles.input}
                value={newCageCode}
                onChangeText={setNewCageCode}
                placeholder="Contoh: KDG-03 atau VIP-01"
                placeholderTextColor="#94A3B8"
                autoCapitalize="characters"
              />

              <Text style={styles.inputLabel}>Tipe Kandang</Text>
              <View style={styles.typeRow}>
                {CAGE_TYPES.map((t) => {
                  const active = newCageType === t;
                  return (
                    <TouchableOpacity
                      key={t}
                      style={[styles.typeChip, active && styles.typeChipActive]}
                      onPress={() => setNewCageType(t)}
                    >
                      <Text style={[styles.typeChipText, active && styles.typeChipTextActive]}>{t}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.inputLabel}>Tarif Harian (Rp) *</Text>
              <TextInput
                style={styles.input}
                value={newCageRate}
                onChangeText={(v) => setNewCageRate(v.replace(/[^0-9]/g, ''))}
                placeholder="Contoh: 35000"
                placeholderTextColor="#94A3B8"
                keyboardType="numeric"
              />

              <TouchableOpacity
                style={[styles.saveCageBtn, savingCage && { opacity: 0.6 }]}
                onPress={handleCreateCage}
                disabled={savingCage}
              >
                {savingCage ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveCageBtnText}>+ Simpan Kandang</Text>
                )}
              </TouchableOpacity>

              <View style={styles.modalDivider} />
              <Text style={styles.modalSubTitle}>Daftar Kandang Terdaftar ({cages.length})</Text>

              {loadingCages ? (
                <ActivityIndicator color="#0D9488" style={{ marginVertical: 14 }} />
              ) : cages.length === 0 ? (
                <Text style={styles.emptyDesc}>Belum ada data kandang.</Text>
              ) : (
                cages.map((c) => {
                  const avail = c.status === 'available';
                  return (
                    <View key={c.id} style={styles.cageListRow}>
                      <View>
                        <Text style={styles.cageListCode}>{c.code} • {c.cage_type}</Text>
                        <Text style={styles.cageListRate}>
                          Rp {Number(c.daily_rate).toLocaleString('id-ID')}/hari
                        </Text>
                      </View>
                      <View style={[styles.badge, avail ? styles.badgeActive : styles.badgeOccupied]}>
                        <Text style={[styles.badgeText, avail ? styles.badgeTextActive : styles.badgeTextOccupied]}>
                          {avail ? 'Tersedia' : 'Terisi'}
                        </Text>
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
          </ResponsiveContainer>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    backgroundColor: '#FFFFFF', paddingHorizontal: 20, paddingTop: 42, paddingBottom: 14,
    borderBottomWidth: 1, borderBottomColor: '#E2E8F0',
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  backBtn: { paddingVertical: 4 },
  backText: { color: '#0D9488', fontWeight: '700', fontSize: 15 },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  cageManageBtn: {
    backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE',
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10,
  },
  cageManageBtnText: { color: '#1D4ED8', fontWeight: '700', fontSize: 13 },
  addBtn: { backgroundColor: '#0D9488', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  addBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },

  tabRow: { flexDirection: 'row', backgroundColor: '#F1F5F9', borderRadius: 10, padding: 4 },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  tabBtnActive: { backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 2, elevation: 1 },
  tabText: { fontSize: 13, fontWeight: '600', color: '#64748B' },
  tabTextActive: { color: '#0D9488', fontWeight: '800' },

  listContent: { padding: 20, paddingBottom: 40 },
  card: {
    backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16, marginBottom: 14,
    borderWidth: 1, borderColor: '#E2E8F0',
  },
  cardTop: { flexDirection: 'row', alignItems: 'center' },
  cagePill: {
    backgroundColor: '#F0FDFA', borderWidth: 1, borderColor: '#99F6E4',
    borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, alignItems: 'center', minWidth: 64,
  },
  cagePillLabel: { fontSize: 9, fontWeight: '800', color: '#0F766E' },
  cagePillValue: { fontSize: 14, fontWeight: '800', color: '#0D9488', marginTop: 1 },
  patientName: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  ownerText: { fontSize: 12, color: '#64748B', marginTop: 3 },

  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeActive: { backgroundColor: '#DCFCE7' },
  badgeDone: { backgroundColor: '#F1F5F9' },
  badgeOccupied: { backgroundColor: '#FEF3C7' },
  badgeText: { fontSize: 11, fontWeight: '800' },
  badgeTextActive: { color: '#15803D' },
  badgeTextDone: { color: '#475569' },
  badgeTextOccupied: { color: '#B45309' },

  cardDivider: { height: 1, backgroundColor: '#F1F5F9', marginVertical: 12 },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metaText: { fontSize: 12, color: '#64748B' },
  metaBold: { fontWeight: '700', color: '#334155' },
  priceText: { fontSize: 13, fontWeight: '800', color: '#0D9488' },

  centerWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 10, fontSize: 13, color: '#64748B' },
  emptyCard: {
    backgroundColor: '#FFFFFF', borderRadius: 14, padding: 28, alignItems: 'center',
    borderWidth: 1, borderColor: '#E2E8F0', marginTop: 20,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: '#334155', marginBottom: 6 },
  emptyDesc: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 19 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.5)', justifyContent: 'flex-end' },
  modalBox: {
    backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: 20, maxHeight: '85%', maxWidth: 640, width: '100%', alignSelf: 'center',
  },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', marginBottom: 14,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  modalCloseText: { fontSize: 13, fontWeight: '700', color: '#EF4444' },
  modalSubTitle: { fontSize: 14, fontWeight: '800', color: '#1E293B', marginBottom: 8 },
  inputLabel: { fontSize: 12, fontWeight: '700', color: '#475569', marginTop: 8, marginBottom: 6 },
  input: {
    backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1',
    borderRadius: 10, padding: 11, fontSize: 14, color: '#0F172A',
  },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: {
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8,
    backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0',
  },
  typeChipActive: { backgroundColor: '#CCFBF1', borderColor: '#0D9488' },
  typeChipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  typeChipTextActive: { color: '#0F766E', fontWeight: '800' },
  saveCageBtn: {
    backgroundColor: '#0D9488', paddingVertical: 13, borderRadius: 10, alignItems: 'center', marginTop: 14,
  },
  saveCageBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  modalDivider: { height: 1, backgroundColor: '#E2E8F0', marginVertical: 16 },
  cageListRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9',
  },
  cageListCode: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  cageListRate: { fontSize: 12, color: '#0D9488', fontWeight: '600', marginTop: 2 },
});
