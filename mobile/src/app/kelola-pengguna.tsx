import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
} from 'react-native';
import api, { ENDPOINTS } from '../config/api';

type RoleStaff = 'admin' | 'dokter' | 'paramedik';

interface UserItem {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
  is_active?: boolean;
}

const STAFF_ROLES: RoleStaff[] = ['dokter', 'paramedik', 'admin'];

export default function KelolaPenggunaScreen() {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');

  const [formVisible, setFormVisible] = useState(false);
  const [editingUser, setEditingUser] = useState<UserItem | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<RoleStaff>('dokter');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [resetTarget, setResetTarget] = useState<UserItem | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await api.get(ENDPOINTS.ADMIN_USERS, {
        params: {
          role: roleFilter !== 'all' ? roleFilter : undefined,
          q: search.trim() || undefined,
        },
      });
      setUsers(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err: any) {
      Alert.alert('Gagal Memuat', err?.response?.data?.message || 'Tidak bisa mengambil data pengguna.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [roleFilter]);

  const openCreateModal = () => {
    setEditingUser(null);
    setName('');
    setEmail('');
    setPhone('');
    setRole('dokter');
    setPassword('');
    setFormVisible(true);
  };

  const openEditModal = (item: UserItem) => {
    setEditingUser(item);
    setName(item.name);
    setEmail(item.email);
    setPhone(item.phone || '');
    setRole((STAFF_ROLES.includes(item.role as RoleStaff) ? item.role : 'dokter') as RoleStaff);
    setPassword('');
    setFormVisible(true);
  };

  const handleSaveUser = async () => {
    if (!name.trim() || !email.trim()) {
      Alert.alert('Validasi', 'Nama dan email wajib diisi.');
      return;
    }
    if (!editingUser && password.length < 8) {
      Alert.alert('Validasi', 'Password awal minimal 8 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingUser) {
        await api.put(`${ENDPOINTS.ADMIN_USERS}/${editingUser.id}`, {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
          role,
        });
        Alert.alert('Berhasil', 'Data akun staf diperbarui.');
      } else {
        await api.post(ENDPOINTS.ADMIN_USERS, {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
          role,
          password,
        });
        Alert.alert('Berhasil', 'Akun staf baru berhasil dibuat.');
      }
      setFormVisible(false);
      fetchUsers();
    } catch (err: any) {
      Alert.alert('Gagal Menyimpan', err?.response?.data?.message || 'Periksa kembali input Anda.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (item: UserItem) => {
    try {
      await api.patch(`${ENDPOINTS.ADMIN_USERS}/${item.id}/status`);
      fetchUsers();
    } catch (err: any) {
      Alert.alert('Gagal', err?.response?.data?.message || 'Tidak bisa mengubah status akun.');
    }
  };

  const handleResetPassword = async () => {
    if (!resetTarget) return;
    if (newPassword.length < 8) {
      Alert.alert('Validasi', 'Password baru minimal 8 karakter.');
      return;
    }
    setSubmitting(true);
    try {
      await api.patch(`${ENDPOINTS.ADMIN_USERS}/${resetTarget.id}/reset-password`, {
        password: newPassword,
      });
      setResetTarget(null);
      setNewPassword('');
      Alert.alert('Berhasil', 'Password akun telah direset.');
    } catch (err: any) {
      Alert.alert('Gagal', err?.response?.data?.message || 'Gagal mereset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>Kelola Pengguna & Karyawan</Text>
          <Text style={styles.subtitle}>Buat dan kelola akun dokter, paramedik, manajer, dan admin.</Text>
        </View>
        <TouchableOpacity style={styles.btnPrimary} onPress={openCreateModal}>
          <Text style={styles.btnPrimaryText}>+ Buat Akun Staf</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.filterCard}>
        <View style={styles.searchRow}>
          <TextInput
            style={styles.searchInput}
            placeholder="Cari nama atau email..."
            value={search}
            onChangeText={setSearch}
            onSubmitEditing={fetchUsers}
          />
          <TouchableOpacity style={styles.btnSearch} onPress={fetchUsers}>
            <Text style={styles.btnSearchText}>Cari</Text>
          </TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow}>
          {['all', ...STAFF_ROLES, 'pemilik'].map((r) => {
            const active = roleFilter === r;
            return (
              <TouchableOpacity
                key={r}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setRoleFilter(r)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {r === 'all' ? 'Semua Role' : r.toUpperCase()}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#0D9488" style={{ marginTop: 32 }} />
      ) : (
        <View style={styles.listWrap}>
          {users.map((item) => {
            const isActive = item.is_active !== false;
            return (
              <View key={item.id} style={styles.userCard}>
                <View style={{ flex: 1 }}>
                  <View style={styles.badgeRow}>
                    <Text style={styles.userName}>{item.name}</Text>
                    <View style={styles.roleBadge}>
                      <Text style={styles.roleBadgeText}>{String(item.role).toUpperCase()}</Text>
                    </View>
                    <View style={[styles.statusBadge, !isActive && styles.statusBadgeOff]}>
                      <Text style={[styles.statusBadgeText, !isActive && styles.statusBadgeTextOff]}>
                        {isActive ? 'Aktif' : 'Nonaktif'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.metaText}>{item.email}</Text>
                  {item.phone ? <Text style={styles.metaText}>WA: {item.phone}</Text> : null}
                </View>

                <View style={styles.actionRow}>
                  <TouchableOpacity style={styles.btnGhost} onPress={() => openEditModal(item)}>
                    <Text style={styles.btnGhostText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.btnGhost}
                    onPress={() => {
                      setResetTarget(item);
                      setNewPassword('');
                    }}
                  >
                    <Text style={styles.btnGhostText}>Reset PW</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.btnStatus, isActive ? styles.btnDisable : styles.btnEnable]}
                    onPress={() => handleToggleStatus(item)}
                  >
                    <Text style={styles.btnStatusText}>{isActive ? 'Nonaktifkan' : 'Aktifkan'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {/* Modal Tambah / Edit Staf */}
      <Modal visible={formVisible} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editingUser ? 'Edit Akun Karyawan' : 'Buat Akun Karyawan Baru'}
            </Text>

            <Text style={styles.label}>Nama Lengkap</Text>
            <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="drh. Resti Aulia Putri" />

            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="dokter@florion.id"
            />

            <Text style={styles.label}>No. HP / WhatsApp (Opsional)</Text>
            <TextInput style={styles.input} value={phone} onChangeText={setPhone} placeholder="0853..." />

            <Text style={styles.label}>Role Staf</Text>
            <View style={styles.rolePicker}>
              {STAFF_ROLES.map((r) => (
                <TouchableOpacity
                  key={r}
                  style={[styles.roleOption, role === r && styles.roleOptionActive]}
                  onPress={() => setRole(r)}
                >
                  <Text style={[styles.roleOptionText, role === r && styles.roleOptionTextActive]}>
                    {r.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {!editingUser && (
              <>
                <Text style={styles.label}>Password Awal (min. 8 karakter)</Text>
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  placeholder="••••••••"
                />
              </>
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.btnCancel} onPress={() => setFormVisible(false)}>
                <Text style={styles.btnCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnPrimary} onPress={handleSaveUser} disabled={submitting}>
                <Text style={styles.btnPrimaryText}>{submitting ? 'Menyimpan...' : 'Simpan'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Reset Password */}
      <Modal visible={Boolean(resetTarget)} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Reset Password — {resetTarget?.name}</Text>
            <Text style={styles.label}>Password Baru (min. 8 karakter)</Text>
            <TextInput
              style={styles.input}
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              placeholder="••••••••"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.btnCancel} onPress={() => setResetTarget(null)}>
                <Text style={styles.btnCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnPrimary} onPress={handleResetPassword} disabled={submitting}>
                <Text style={styles.btnPrimaryText}>{submitting ? 'Memproses...' : 'Reset'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  content: { padding: 24, gap: 16 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  title: { fontSize: 22, fontWeight: '900', color: '#111827' },
  subtitle: { fontSize: 13, color: '#6B7280', marginTop: 2 },
  btnPrimary: { backgroundColor: '#0D9488', paddingHorizontal: 18, paddingVertical: 11, borderRadius: 10 },
  btnPrimaryText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  filterCard: { backgroundColor: '#FFFFFF', padding: 16, borderRadius: 14, borderWidth: 1, borderColor: '#E5E7EB', gap: 12 },
  searchRow: { flexDirection: 'row', gap: 10 },
  searchInput: { flex: 1, backgroundColor: '#F9FAFB', borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  btnSearch: { backgroundColor: '#111827', paddingHorizontal: 18, justifyContent: 'center', borderRadius: 10 },
  btnSearchText: { color: '#FFFFFF', fontWeight: '700' },
  chipsRow: { flexDirection: 'row' },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: '#F3F4F6', marginRight: 8 },
  chipActive: { backgroundColor: '#E6F4F1', borderWidth: 1, borderColor: '#0D9488' },
  chipText: { fontSize: 12, fontWeight: '700', color: '#4B5563' },
  chipTextActive: { color: '#0D9488' },
  listWrap: { gap: 12 },
  userCard: { backgroundColor: '#FFFFFF', padding: 18, borderRadius: 14, borderWidth: 1, borderColor: '#E5E7EB', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 },
  userName: { fontSize: 16, fontWeight: '800', color: '#111827' },
  roleBadge: { backgroundColor: '#E6F4F1', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 6 },
  roleBadgeText: { fontSize: 11, fontWeight: '800', color: '#0D9488' },
  statusBadge: { backgroundColor: '#DCFCE7', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 6 },
  statusBadgeOff: { backgroundColor: '#FEE2E2' },
  statusBadgeText: { fontSize: 11, fontWeight: '700', color: '#15803D' },
  statusBadgeTextOff: { color: '#DC2626' },
  metaText: { fontSize: 13, color: '#6B7280' },
  actionRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  btnGhost: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#D1D5DB', backgroundColor: '#FFFFFF' },
  btnGhostText: { fontSize: 12, fontWeight: '700', color: '#374151' },
  btnStatus: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  btnDisable: { backgroundColor: '#FEE2E2' },
  btnEnable: { backgroundColor: '#DCFCE7' },
  btnStatusText: { fontSize: 12, fontWeight: '700', color: '#111827' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 460, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 22, gap: 10 },
  modalTitle: { fontSize: 18, fontWeight: '900', color: '#111827', marginBottom: 4 },
  label: { fontSize: 12, fontWeight: '700', color: '#374151' },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: '#F9FAFB' },
  rolePicker: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  roleOption: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#D1D5DB' },
  roleOptionActive: { backgroundColor: '#0D9488', borderColor: '#0D9488' },
  roleOptionText: { fontSize: 12, fontWeight: '700', color: '#374151' },
  roleOptionTextActive: { color: '#FFFFFF' },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 10 },
  btnCancel: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: '#F3F4F6' },
  btnCancelText: { fontWeight: '700', color: '#374151' },
});
