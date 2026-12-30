import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  Platform,
} from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { getUser, clearSession } from '../utils/storage';
import api from '../config/api';

const PAGE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/dashboard': 'Dashboard',
  '/pemilik': 'Data Pemilik',
  '/owner-detail': 'Detail Pemilik',
  '/pasien': 'Data Pasien',
  '/patient-detail': 'Detail Pasien',
  '/owner-form': 'Form Data Pemilik',
  '/patient-form': 'Form Data Pasien',
  '/inpatient-form': 'Form Rawat Inap',
  '/service-form': 'Form Master Layanan',
  '/soap-form': 'Catatan Medis (SOAP)',
  '/prescription-form': 'Resep & Tindakan',
  '/inpatient': 'Rawat Inap',
  '/inpatient-detail': 'Detail Rawat Inap',
  '/layanan': 'Master Layanan',
  '/pos': 'Kasir / Transaksi',
  '/riwayat-transaksi': 'Riwayat Transaksi',
  '/transaksi-belum-lunas': 'Transaksi Belum Lunas',
  '/laporan-kunjungan': 'Laporan Kunjungan',
  '/laporan-keuangan': 'Laporan Keuangan',
  '/notifikasi-wa': 'Notifikasi WhatsApp',
  '/backup': 'Backup Data',
  '/profil': 'Profil Saya',
  '/kelola-pengguna': 'Kelola Pengguna',
};

let cachedSidebarUser: any = undefined;

export default function DesktopSidebar({ children }: { children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<any>(cachedSidebarUser ?? null);
  const [isPublicLanding, setIsPublicLanding] = useState(false);
  const [authReady, setAuthReady] = useState(cachedSidebarUser !== undefined);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    let mounted = true;
    const landingFlag =
      pathname === '/' &&
      typeof window !== 'undefined' &&
      window.sessionStorage?.getItem('fp_public_landing') === '1';
    setIsPublicLanding(landingFlag);

    getUser()
      .then((data) => {
        cachedSidebarUser = data ?? null;
        if (mounted) {
          setUser(data ?? null);
          setAuthReady(true);
          if (data && pathname !== '/') {
            setIsPublicLanding(false);
            if (typeof window !== 'undefined' && window.sessionStorage) {
              window.sessionStorage.removeItem('fp_public_landing');
            }
          }
        }
      })
      .catch(() => {
        cachedSidebarUser = null;
        if (mounted) {
          setUser(null);
          setAuthReady(true);
        }
      });

    return () => {
      mounted = false;
    };
  }, [pathname]);

  const isLandingPage = pathname === '/';
  const isAuthPage = pathname.includes('login') || pathname.includes('register');
  const isFormPage = pathname.includes('-form');
  const showDesktopShell =
    Platform.OS === 'web' &&
    width >= 900 &&
    Boolean(user) &&
    !isAuthPage &&
    !isLandingPage &&
    !isPublicLanding;
  const showSidebar = showDesktopShell && !isFormPage;

  if (!authReady && !isLoggingOut) {
    return <View style={{ flex: 1, backgroundColor: '#FAFAFA' }} />;
  }

  if (isLoggingOut) {
    return null;
  }

  if (!showDesktopShell) {
    return <>{children}</>;
  }

  const role = String(user?.role || '').toLowerCase();
  const canAccessPemilik = ['admin', 'manajer', 'paramedik'].includes(role);
  const canAccessPasien = ['admin', 'manajer', 'dokter', 'paramedik', 'pemilik'].includes(role);
  const canAccessRawatInap = ['admin', 'manajer', 'dokter', 'paramedik'].includes(role);
  const canAccessLayanan = ['admin', 'manajer'].includes(role);
  const canAccessKasir = ['admin', 'manajer'].includes(role);
  const canAccessLaporan = ['admin', 'manajer', 'dokter'].includes(role);
  const canAccessKeuangan = ['admin', 'manajer'].includes(role);

  const menuItems = [
    { label: 'Dashboard', route: '/dashboard', icon: '📊', visible: true, matchPaths: ['/dashboard'] },
    { label: 'Data Pemilik', route: '/pemilik', icon: '👤', visible: canAccessPemilik, matchPaths: ['/pemilik', '/owner-detail'] },
    { label: role === 'pemilik' ? 'Hewan Saya' : 'Data Pasien', route: '/pasien', icon: '🐶', visible: canAccessPasien, matchPaths: ['/pasien', '/patient-detail'] },
    { label: 'Rawat Inap', route: '/inpatient', icon: '🏥', visible: canAccessRawatInap, matchPaths: ['/inpatient', '/inpatient-detail'] },
    { label: 'Master Layanan', route: '/layanan', icon: '💉', visible: canAccessLayanan, matchPaths: ['/layanan'] },
    { label: 'Kasir / Transaksi', route: '/pos', icon: '💳', visible: canAccessKasir, matchPaths: ['/pos'] },
    { label: 'Riwayat Transaksi', route: '/riwayat-transaksi', icon: '📜', visible: ['admin', 'manajer'].includes(role), matchPaths: ['/riwayat-transaksi', '/transaksi-belum-lunas'] },
    { label: 'Laporan Kunjungan', route: '/laporan-kunjungan', icon: '📈', visible: ['admin', 'manajer'].includes(role), matchPaths: ['/laporan-kunjungan'] },
    { label: 'Laporan Keuangan', route: '/laporan-keuangan', icon: '💰', visible: canAccessKeuangan, matchPaths: ['/laporan-keuangan'] },
    { label: 'Notifikasi WhatsApp', route: '/notifikasi-wa', icon: '💬', visible: role === 'admin', matchPaths: ['/notifikasi-wa'] },
    { label: 'Backup Data', route: '/backup', icon: '💾', visible: role === 'admin', matchPaths: ['/backup'] },
    { label: 'Kelola Pengguna', route: '/kelola-pengguna', icon: '👥', visible: role === 'admin', matchPaths: ['/kelola-pengguna'] },
    { label: 'Profil Saya', route: '/profil', icon: '⚙️', visible: true, matchPaths: ['/profil'] },
  ].filter((item) => item.visible);

  const currentTitle =
    pathname === '/pasien' && role === 'pemilik'
      ? 'Hewan Saya'
      : PAGE_TITLES[pathname] || 'Florion Petcare';

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await api.post('/logout').catch(() => {});
    } finally {
      await clearSession();
      cachedSidebarUser = null;
      setUser(null);
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem('fp_public_landing', '1');
      }
      setIsPublicLanding(true);
      router.replace('/' as any);
      setTimeout(() => setIsLoggingOut(false), 300);
    }
  };

  return (
    <View style={styles.shell}>
      {/* Sidebar Kiri Tunggal & Konsisten (disembunyikan di halaman Form) */}
      {showSidebar && (
      <View style={styles.sidebar}>
        <View style={styles.drawerHeader}>
          <View style={styles.logoBox}>
            <Text style={{ fontSize: 28 }}>🐾</Text>
          </View>
          <View>
            <Text style={styles.logoTitle}>Florion Petcare</Text>
            <Text style={styles.logoSubtitle}>Sistem Informasi Klinik</Text>
          </View>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.menuContainer}
          showsVerticalScrollIndicator={false}
        >
          {menuItems.map((item) => {
            const isActive =
              item.route === '/dashboard'
                ? pathname === '/dashboard'
                : item.matchPaths.some((p) => pathname.startsWith(p));
            return (
              <TouchableOpacity
                key={item.route}
                style={[styles.menuItem, isActive && styles.menuItemActive]}
                onPress={() => router.push(item.route as any)}
              >
                <Text style={styles.menuIcon}>{item.icon}</Text>
                <Text style={[styles.menuText, isActive && styles.menuTextActive]}>{item.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.drawerFooter}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{user?.name?.charAt(0).toUpperCase() || 'U'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName} numberOfLines={1}>{user?.name || 'Memuat...'}</Text>
            <Text style={styles.userRole}>{user?.role?.toUpperCase() || 'USER'}</Text>
          </View>
          <TouchableOpacity onPress={handleLogout} style={styles.logoutChip}>
            <Text style={styles.logoutChipText}>Keluar</Text>
          </TouchableOpacity>
        </View>
      </View>
      )}

      {/* Area Konten + Top Bar Putih Tunggal di Seluruh Screen */}
      <View style={styles.mainContent}>
        <View style={styles.topHeader}>
          <Text style={styles.topHeaderTitle}>{currentTitle}</Text>
          <TouchableOpacity
            style={styles.topHeaderProfile}
            onPress={() => router.push('/profil' as any)}
          >
            <Text style={styles.topHeaderGreeting}>Halo, {user?.name || '...'}</Text>
            <View style={styles.topHeaderAvatar}>
              <Text style={styles.topHeaderAvatarText}>
                {user?.name?.charAt(0).toUpperCase() || 'U'}
              </Text>
            </View>
          </TouchableOpacity>
        </View>
        <View style={{ flex: 1 }}>{children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, flexDirection: 'row', backgroundColor: '#F3F4F6' },
  sidebar: {
    width: 280,
    backgroundColor: '#FFFFFF',
    borderRightWidth: 1,
    borderRightColor: '#E5E7EB',
  },
  drawerHeader: {
    padding: 24,
    paddingTop: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  logoBox: {
    width: 48,
    height: 48,
    backgroundColor: '#E6F4F1',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoTitle: { fontSize: 18, fontWeight: '900', color: '#0D9488' },
  logoSubtitle: { fontSize: 12, color: '#6B7280', marginTop: 2, fontWeight: '500' },
  menuContainer: { paddingTop: 14, paddingBottom: 16, paddingHorizontal: 12 },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    marginBottom: 4,
  },
  menuItemActive: { backgroundColor: '#E6F4F1' },
  menuIcon: { fontSize: 19, marginRight: 14 },
  menuText: { fontSize: 15, fontWeight: '600', color: '#6B7280' },
  menuTextActive: { color: '#0D9488', fontWeight: '800' },
  drawerFooter: {
    padding: 18,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FAFAFA',
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#0D9488',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 17, fontWeight: 'bold', color: '#FFFFFF' },
  userName: { fontSize: 14, fontWeight: '800', color: '#111827' },
  userRole: { fontSize: 11, fontWeight: '700', color: '#0D9488', marginTop: 2 },
  logoutChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FEE2E2',
  },
  logoutChipText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
  mainContent: { flex: 1 },
  topHeader: {
    height: 64,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topHeaderTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0D9488',
  },
  topHeaderProfile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  topHeaderGreeting: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4B5563',
  },
  topHeaderAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#0D9488',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topHeaderAvatarText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 16,
  },
});
