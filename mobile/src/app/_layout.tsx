import { useEffect } from 'react';
import { Platform } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import DesktopSidebar from '../components/DesktopSidebar';

export default function RootLayout() {
  const pathname = usePathname();

  // EFEK GLOBAL UNTUK MENGUBAH JUDUL TAB BROWSER & DAFTAR PWA
  useEffect(() => {
    if (Platform.OS === "web") {
      let pageTitle = "Florion Petcare";

      if (pathname === "/") pageTitle = "Beranda | Florion Petcare";
      else if (pathname.includes("dashboard"))
        pageTitle = "Dashboard | Florion Petcare";
      else if (pathname.includes("login"))
        pageTitle = "Masuk | Florion Petcare";
      else if (pathname.includes("register"))
        pageTitle = "Daftar Akun | Florion Petcare";
      else if (pathname.includes("pemilik"))
        pageTitle = "Data Pemilik | Florion Petcare";
      else if (pathname.includes("pasien"))
        pageTitle = "Data Pasien | Florion Petcare";
      else if (pathname.includes("layanan"))
        pageTitle = "Master Layanan | Florion Petcare";
      else if (pathname.includes("profil"))
        pageTitle = "Profil Saya | Florion Petcare";
      else if (pathname.includes("patient-form"))
        pageTitle = "Form Pasien | Florion Petcare";
      else if (pathname.includes("prescription-form"))
        pageTitle = "Resep & Tindakan | Florion Petcare";
      else if (pathname.includes("owner-form"))
        pageTitle = "Form Pemilik | Florion Petcare";
      else if (pathname.includes("service-form"))
        pageTitle = "Form Layanan | Florion Petcare";
      else if (pathname.includes("patient-detail"))
        pageTitle = "Detail Pasien | Florion Petcare";
      else if (pathname.includes("owner-detail"))
        pageTitle = "Detail Pemilik | Florion Petcare";
      else if (pathname.includes("soap-form"))
        pageTitle = "Catat Diagnostik SOAP | Florion Petcare";
      else if (pathname.includes("inpatient"))
        pageTitle = "Rawat Inap | Florion Petcare";
      else if (pathname.includes("pos"))
        pageTitle = "Kasir / Transaksi | Florion Petcare";
      else if (pathname.includes("riwayat-transaksi"))
        pageTitle = "Riwayat Transaksi | Florion Petcare";
      else if (pathname.includes("laporan-kunjungan"))
        pageTitle = "Laporan Kunjungan | Florion Petcare";
      else if (pathname.includes("laporan-keuangan"))
        pageTitle = "Laporan Keuangan | Florion Petcare";
      else if (pathname.includes("backup"))
        pageTitle = "Backup Data | Florion Petcare";

      // Ubah judul di tab browser
      document.title = pageTitle;

      // Pastikan tag manifest & service worker terpasang di mode SPA (output: "single")
      if (!document.querySelector('link[rel="manifest"]')) {
        const link = document.createElement('link');
        link.rel = 'manifest';
        link.href = '/manifest.json';
        document.head.appendChild(link);
      }

      if (!document.querySelector('meta[name="theme-color"]')) {
        const meta = document.createElement('meta');
        meta.name = 'theme-color';
        meta.content = '#0D9488';
        document.head.appendChild(meta);
      }

      if (!document.querySelector('meta[name="mobile-web-app-capable"]')) {
        const metaMobile = document.createElement('meta');
        metaMobile.name = 'mobile-web-app-capable';
        metaMobile.content = 'yes';
        document.head.appendChild(metaMobile);
      }

      if (!document.querySelector('meta[name="apple-mobile-web-app-capable"]')) {
        const metaApple = document.createElement('meta');
        metaApple.name = 'apple-mobile-web-app-capable';
        metaApple.content = 'yes';
        document.head.appendChild(metaApple);
      }

      if (!document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')) {
        const metaStatus = document.createElement('meta');
        metaStatus.name = 'apple-mobile-web-app-status-bar-style';
        metaStatus.content = 'black-translucent';
        document.head.appendChild(metaStatus);
      }

      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
      }
    }
  }, [pathname]);

  return (
    <DesktopSidebar>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="register" options={{ headerShown: false }} />
        <Stack.Screen name="patient-form" options={{ headerShown: false }} />
        <Stack.Screen name="owner-form" options={{ headerShown: false }} />
        <Stack.Screen name="service-form" options={{ headerShown: false }} />
        <Stack.Screen name="owner-detail" options={{ headerShown: false }} />
        <Stack.Screen name="patient-detail" options={{ headerShown: false }} />
        <Stack.Screen name="soap-form" options={{ headerShown: false }} />
        <Stack.Screen name="prescription-form" options={{ headerShown: false }} />
        <Stack.Screen name="inpatient" options={{ headerShown: false }} />
        <Stack.Screen name="inpatient-form" options={{ headerShown: false }} />
        <Stack.Screen name="inpatient-detail" options={{ headerShown: false }} />
        <Stack.Screen name="pos" options={{ headerShown: false }} />
        <Stack.Screen name="riwayat-transaksi" options={{ headerShown: false }} />
        <Stack.Screen name="laporan-kunjungan" options={{ headerShown: false }} />
        <Stack.Screen name="laporan-keuangan" options={{ headerShown: false }} />
        <Stack.Screen name="backup" options={{ headerShown: false }} />
      </Stack>
    </DesktopSidebar>
  );
}
