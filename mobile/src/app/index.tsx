import React, { useEffect, useRef, useState } from 'react';
import {
  Platform,
  View, Text, StyleSheet, ScrollView, Pressable,
  useWindowDimensions, Animated, Image, Linking
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';

export default function LandingPage() {
  if (typeof window !== 'undefined' && window.sessionStorage) {
    window.sessionStorage.setItem('fp_public_landing', '1');
  }
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;

  // State untuk PWA install prompt
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  // Animasi utama & per section
  const navAnim = useRef(new Animated.Value(0)).current;
  const heroLeftAnim = useRef(new Animated.Value(0)).current;
  const heroRightAnim = useRef(new Animated.Value(0)).current;
  const trustAnim = useRef(new Animated.Value(0)).current;
  const stepsAnim = useRef(new Animated.Value(0)).current;
  const infoAnim = useRef(new Animated.Value(0)).current;
  const ctaAnim = useRef(new Animated.Value(0)).current;

  const floatAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;

  const cardAnims = [
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
  ];

  const stepCardAnims = [
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
  ];

  const nativeDriver = Platform.OS !== 'web';

  // Tangkap event beforeinstallprompt untuk PWA (Android/Chrome/Desktop)
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    // 1. Sequence animasi masuk tiap bagian secara berurutan
    Animated.stagger(130, [
      Animated.timing(navAnim, { toValue: 1, duration: 500, useNativeDriver: nativeDriver }),
      Animated.timing(heroLeftAnim, { toValue: 1, duration: 650, useNativeDriver: nativeDriver }),
      Animated.timing(heroRightAnim, { toValue: 1, duration: 650, useNativeDriver: nativeDriver }),
      Animated.timing(trustAnim, { toValue: 1, duration: 550, useNativeDriver: nativeDriver }),
      Animated.stagger(
        110,
        cardAnims.map((anim) =>
          Animated.timing(anim, { toValue: 1, duration: 500, useNativeDriver: nativeDriver })
        )
      ),
      Animated.timing(stepsAnim, { toValue: 1, duration: 550, useNativeDriver: nativeDriver }),
      Animated.stagger(
        120,
        stepCardAnims.map((anim) =>
          Animated.timing(anim, { toValue: 1, duration: 500, useNativeDriver: nativeDriver })
        )
      ),
      Animated.timing(infoAnim, { toValue: 1, duration: 600, useNativeDriver: nativeDriver }),
      Animated.timing(ctaAnim, { toValue: 1, duration: 600, useNativeDriver: nativeDriver }),
    ]).start();

    // 2. Animasi melayang lembut pada kartu kanan hero
    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, { toValue: -10, duration: 2000, useNativeDriver: nativeDriver }),
        Animated.timing(floatAnim, { toValue: 0, duration: 2000, useNativeDriver: nativeDriver }),
      ])
    ).start();

    // 3. Animasi denyut halus pada indikator status buka
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.25, duration: 1000, useNativeDriver: nativeDriver }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 1000, useNativeDriver: nativeDriver }),
      ])
    ).start();
  }, []);

  const handlePressIn = () => {
    Animated.spring(buttonScale, { toValue: 0.96, useNativeDriver: nativeDriver }).start();
  };
  const handlePressOut = () => {
    Animated.spring(buttonScale, { toValue: 1, useNativeDriver: nativeDriver }).start();
  };

  const handleOpenWhatsApp = () => {
    const message = encodeURIComponent('Halo Florion Petcare, saya ingin berkonsultasi mengenai perawatan hewan peliharaan saya.');
    Linking.openURL(`https://wa.me/6285363660544?text=${message}`);
  };

  const handleInstallApp = async () => {
    if (deferredPrompt) {
      try {
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
      } catch (e) {
        // Jika prompt sudah pernah dipakai sebelumnya tanpa refresh halaman
      }
    }
  };

  const slideUp = (anim: Animated.Value, distance = 22) => ({
    opacity: anim,
    transform: [
      {
        translateY: anim.interpolate({
          inputRange: [0, 1],
          outputRange: [distance, 0],
        }),
      },
    ],
  });

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* NAVBAR */}
        <View style={styles.navbarOuter}>
          <Animated.View style={[styles.navbarInner, slideUp(navAnim, 12)]}>
            <View style={styles.logoWrap}>
              <View style={styles.logoIcon}>
                <Text style={{ fontSize: 20 }}>🐾</Text>
              </View>
              <View>
                <Text style={styles.logoText}>Florion Petcare</Text>
                <Text style={styles.logoSub}>Praktek Dokter Hewan & Petshop</Text>
              </View>
            </View>

            {isDesktop && (
              <View style={styles.navCenterInfo}>
                <Text style={styles.navInfoItem}>📍 Sawahlunto, Sumatera Barat</Text>
                <Text style={styles.navInfoDot}>•</Text>
                <Text style={styles.navInfoItem}>📞 0853-6366-0544</Text>
              </View>
            )}

            <Pressable style={styles.btnNavLogin} onPress={() => router.push('/login')}>
              <Text style={styles.btnNavLoginText}>Masuk Aplikasi</Text>
            </Pressable>
          </Animated.View>
        </View>

        {/* HERO SECTION */}
        <View style={styles.heroOuter}>
          <Image
            source={{
              uri: 'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?q=80&w=1400&auto=format&fit=crop',
            }}
            style={styles.heroBgImage}
          />
          <LinearGradient
            colors={[
              'rgba(249, 250, 251, 0.96)',
              'rgba(249, 250, 251, 0.84)',
              'rgba(249, 250, 251, 0.45)',
            ]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.heroBgGradient}
          />

          <View style={[styles.heroInner, isDesktop && styles.heroInnerDesktop]}>
            {/* KOLOM KIRI HERO */}
            <Animated.View
              style={[
                styles.heroContent,
                isDesktop && { marginBottom: 0, paddingRight: 24 },
                slideUp(heroLeftAnim, 26),
              ]}
            >
              <View style={styles.heroBadge}>
                <Text style={styles.heroTag}>PRAKTEK DOKTER HEWAN SAWAHLUNTO</Text>
              </View>

              <Text style={[styles.heroTitle, isDesktop && { fontSize: 44, lineHeight: 54 }]}>
                Berikan yang Terbaik untuk{' '}
                <Text style={{ color: '#0D9488' }}>Hewan Kesayangan</Text> Anda.
              </Text>

              <Text style={styles.heroSubtitle}>
                Florion Petcare menyediakan layanan medis, vaksinasi, grooming, dan rawat inap untuk hewan kecil dengan fasilitas modern serta pencatatan rekam medis digital yang terintegrasi.
              </Text>

              <View style={styles.heroActionRow}>
                <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
                  <Pressable
                    style={styles.btnPrimary}
                    onPress={() => router.push('/login')}
                    onPressIn={handlePressIn}
                    onPressOut={handlePressOut}
                  >
                    <Text style={styles.btnPrimaryText}>Masuk Sistem Klinik →</Text>
                  </Pressable>
                </Animated.View>

                <Pressable style={styles.btnSecondary} onPress={handleOpenWhatsApp}>
                  <Text style={styles.btnSecondaryText}>💬 Hubungi Klinik</Text>
                </Pressable>

                {Platform.OS === 'web' && (
                  <Pressable style={styles.btnDownload} onPress={handleInstallApp}>
                    <Text style={styles.btnDownloadText}>📲 Pasang Aplikasi</Text>
                  </Pressable>
                )}
              </View>

              {/* Info Dokter Penanggung Jawab */}
              <View style={styles.doctorInlineCard}>
                <Text style={styles.doctorInlineIcon}>🩺</Text>
                <View>
                  <Text style={styles.doctorInlineLabel}>Dokter Hewan Penanggung Jawab</Text>
                  <Text style={styles.doctorInlineName}>drh. Resti Aulia Putri</Text>
                </View>
              </View>
            </Animated.View>

            {/* KOLOM KANAN HERO: KARTU JADWAL & INFO CEPAT MENGAMBANG */}
            <Animated.View
              style={[
                styles.heroRightCard,
                isDesktop ? styles.heroRightCardDesktop : styles.heroRightCardMobile,
                slideUp(heroRightAnim, 28),
                { transform: [{ translateY: floatAnim }] },
              ]}
            >
              <View style={styles.heroCardHeader}>
                <View style={styles.statusLivePill}>
                  <Animated.View style={[styles.statusLiveDot, { transform: [{ scale: pulseAnim }] }]} />
                  <Text style={styles.statusLiveText}>JADWAL LAYANAN KLINIK</Text>
                </View>
              </View>

              <Text style={styles.heroCardTitle}>Jam Operasional Harian</Text>
              <Text style={styles.heroCardSub}>Sawahlunto, Sumatera Barat</Text>

              <View style={styles.heroCardList}>
                <View style={styles.heroCardRow}>
                  <Text style={styles.heroCardDay}>🛍️ Petshop</Text>
                  <Text style={styles.heroCardTime}>08.00 – 20.00 WIB</Text>
                </View>
                <View style={styles.heroCardDivider} />
                <View style={styles.heroCardRow}>
                  <Text style={styles.heroCardDay}>🛁 Grooming</Text>
                  <Text style={styles.heroCardTime}>08.00 – 14.00 WIB</Text>
                </View>
                <View style={styles.heroCardDivider} />
                <View style={styles.heroCardRow}>
                  <Text style={styles.heroCardDay}>🩺 Praktek Dokter</Text>
                  <Text style={styles.heroCardTime}>17.00 – 20.00 WIB</Text>
                </View>
              </View>

              <Pressable style={styles.heroCardWaBtn} onPress={handleOpenWhatsApp}>
                <Text style={styles.heroCardWaText}>💬 WhatsApp: 0853-6366-0544</Text>
              </Pressable>
            </Animated.View>
          </View>
        </View>

        {/* STRIP KEUNGGULAN (TRUST BAR) */}
        <Animated.View style={[styles.trustOuter, slideUp(trustAnim, 18)]}>
          <View style={styles.trustInner}>
            <View style={styles.trustItem}>
              <Text style={styles.trustIcon}>🩺</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.trustTitle}>Dokter Berlisensi</Text>
                <Text style={styles.trustSub}>Penanganan medis profesional</Text>
              </View>
            </View>
            <View style={styles.trustItem}>
              <Text style={styles.trustIcon}>📋</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.trustTitle}>Rekam Medis Digital</Text>
                <Text style={styles.trustSub}>Riwayat SOAP & resep terdata</Text>
              </View>
            </View>
            <View style={styles.trustItem}>
              <Text style={styles.trustIcon}>🏥</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.trustTitle}>Rawat Inap Terpantau</Text>
                <Text style={styles.trustSub}>Kandang higienis & observasi rutin</Text>
              </View>
            </View>
            <View style={styles.trustItem}>
              <Text style={styles.trustIcon}>🛍️</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.trustTitle}>Petshop & Grooming</Text>
                <Text style={styles.trustSub}>Kebutuhan nutrisi & perawatan</Text>
              </View>
            </View>
          </View>
        </Animated.View>

        {/* LAYANAN UNGGULAN */}
        <View style={styles.section}>
          <Animated.View style={[styles.sectionHeader, slideUp(cardAnims[0], 16)]}>
            <Text style={styles.sectionEyebrow}>LAYANAN KAMI</Text>
            <Text style={styles.sectionTitle}>Layanan Unggulan Klinik</Text>
            <Text style={styles.sectionSubtitle}>
              Berbagai perawatan kesehatan dan kebersihan terbaik untuk sahabat berbulu Anda.
            </Text>
          </Animated.View>

          <View style={styles.gridWrap}>
            <Animated.View style={[styles.cardService, slideUp(cardAnims[0], 24)]}>
              <View style={styles.iconBox}>
                <Text style={styles.iconService}>🩺</Text>
              </View>
              <Text style={styles.titleService}>Konsultasi & Diagnostik</Text>
              <Text style={styles.descService}>
                Pemeriksaan kesehatan menyeluruh dan penanganan medis oleh dokter hewan berpengalaman.
              </Text>
            </Animated.View>

            <Animated.View style={[styles.cardService, slideUp(cardAnims[1], 24)]}>
              <View style={styles.iconBox}>
                <Text style={styles.iconService}>💉</Text>
              </View>
              <Text style={styles.titleService}>Vaksinasi & Sterilisasi</Text>
              <Text style={styles.descService}>
                Program imunisasi rutin dan tindakan bedah steril dengan standar keamanan tinggi.
              </Text>
            </Animated.View>

            <Animated.View style={[styles.cardService, slideUp(cardAnims[2], 24)]}>
              <View style={styles.iconBox}>
                <Text style={styles.iconService}>🛁</Text>
              </View>
              <Text style={styles.titleService}>Grooming & Perawatan</Text>
              <Text style={styles.descService}>
                Perawatan mandi sehat, potong kuku, dan pembersihan telinga agar hewan tetap nyaman.
              </Text>
            </Animated.View>

            <Animated.View style={[styles.cardService, slideUp(cardAnims[3], 24)]}>
              <View style={styles.iconBox}>
                <Text style={styles.iconService}>🏥</Text>
              </View>
              <Text style={styles.titleService}>Rawat Inap</Text>
              <Text style={styles.descService}>
                Fasilitas kandang bersih dengan pemantauan kondisi harian selama masa pemulihan.
              </Text>
            </Animated.View>
          </View>
        </View>

        {/* ALUR PELAYANAN (3 LANGKAH) */}
        <View style={styles.stepsOuter}>
          <View style={styles.stepsInner}>
            <Animated.View style={[styles.sectionHeader, slideUp(stepsAnim, 18)]}>
              <Text style={styles.sectionEyebrow}>ALUR PELAYANAN</Text>
              <Text style={styles.sectionTitle}>Proses Perawatan yang Mudah & Terstruktur</Text>
              <Text style={styles.sectionSubtitle}>
                Setiap kunjungan tercatat rapi dalam sistem untuk memantau riwayat kesehatan hewan Anda.
              </Text>
            </Animated.View>

            <View style={styles.stepsGrid}>
              <Animated.View style={[styles.stepCard, slideUp(stepCardAnims[0], 24)]}>
                <View style={styles.stepNumberBadge}>
                  <Text style={styles.stepNumberText}>1</Text>
                </View>
                <Text style={styles.stepTitle}>Registrasi Pemilik & Pasien</Text>
                <Text style={styles.stepDesc}>
                  Pendataan identitas pemilik dan profil hewan peliharaan untuk memastikan rekam medis akurat.
                </Text>
              </Animated.View>

              <Animated.View style={[styles.stepCard, slideUp(stepCardAnims[1], 24)]}>
                <View style={styles.stepNumberBadge}>
                  <Text style={styles.stepNumberText}>2</Text>
                </View>
                <Text style={styles.stepTitle}>Pemeriksaan & Catatan SOAP</Text>
                <Text style={styles.stepDesc}>
                  Dokter hewan melakukan pemeriksaan fisik, diagnosis, serta menyusun rencana tindakan dan resep.
                </Text>
              </Animated.View>

              <Animated.View style={[styles.stepCard, slideUp(stepCardAnims[2], 24)]}>
                <View style={styles.stepNumberBadge}>
                  <Text style={styles.stepNumberText}>3</Text>
                </View>
                <Text style={styles.stepTitle}>Tindakan, Rawat Inap & Pantauan</Text>
                <Text style={styles.stepDesc}>
                  Pelaksanaan vaksinasi, grooming, atau perawatan inap dengan pemantauan berkala hingga pulih.
                </Text>
              </Animated.View>
            </View>
          </View>
        </View>

        {/* PROFIL KLINIK, JAM OPERASIONAL & KONTAK */}
        <Animated.View style={[styles.section, slideUp(infoAnim, 24)]}>
          <View style={styles.infoGrid}>
            <View style={styles.clinicInfoCard}>
              <Text style={styles.sectionEyebrow}>TENTANG KLINIK</Text>
              <Text style={styles.clinicCardTitle}>Florion Petcare Sawahlunto</Text>
              <Text style={styles.clinicCardDesc}>
                Berdedikasi memberikan pelayanan kesehatan hewan kesayangan yang ramah, higienis, dan terpercaya bagi masyarakat Kota Sawahlunto dan sekitarnya.
              </Text>

              <View style={styles.clinicDetailList}>
                <View style={styles.clinicDetailRow}>
                  <Text style={styles.clinicDetailIcon}>🩺</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.clinicDetailLabel}>Dokter Penanggung Jawab</Text>
                    <Text style={styles.clinicDetailValue}>drh. Resti Aulia Putri</Text>
                  </View>
                </View>

                <View style={styles.clinicDetailRow}>
                  <Text style={styles.clinicDetailIcon}>📍</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.clinicDetailLabel}>Lokasi Praktek</Text>
                    <Text style={styles.clinicDetailValue}>Sawahlunto, Sumatera Barat</Text>
                  </View>
                </View>

                <View style={styles.clinicDetailRow}>
                  <Text style={styles.clinicDetailIcon}>📞</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.clinicDetailLabel}>Telepon / WhatsApp</Text>
                    <Text style={styles.clinicDetailValue}>0853-6366-0544</Text>
                  </View>
                </View>
              </View>
            </View>

            <View style={styles.scheduleCard}>
              <Text style={styles.sectionEyebrow}>JADWAL & AKSES</Text>
              <Text style={styles.clinicCardTitle}>Jam Operasional Klinik</Text>
              <Text style={styles.clinicCardDesc}>
                Melayani kebutuhan petshop, perawatan grooming, serta konsultasi medis dokter hewan.
              </Text>

              <View style={styles.scheduleBox}>
                <View style={styles.scheduleRow}>
                  <Text style={styles.scheduleDay}>🛍️ Petshop</Text>
                  <Text style={styles.scheduleTime}>08.00 – 20.00 WIB</Text>
                </View>
                <View style={styles.scheduleDivider} />
                <View style={styles.scheduleRow}>
                  <Text style={styles.scheduleDay}>🛁 Grooming</Text>
                  <Text style={styles.scheduleTime}>08.00 – 14.00 WIB</Text>
                </View>
                <View style={styles.scheduleDivider} />
                <View style={styles.scheduleRow}>
                  <Text style={styles.scheduleDay}>🩺 Praktek Dokter Hewan</Text>
                  <Text style={styles.scheduleTime}>17.00 – 20.00 WIB</Text>
                </View>
              </View>

              <Pressable style={styles.btnWhatsappCard} onPress={handleOpenWhatsApp}>
                <Text style={styles.btnWhatsappCardText}>💬 Buat Janji via WhatsApp</Text>
              </Pressable>
            </View>
          </View>
        </Animated.View>

        {/* CTA BANNER BAWAH */}
        <Animated.View style={[styles.ctaOuter, slideUp(ctaAnim, 24)]}>
          <LinearGradient
            colors={['#0D9488', '#0F766E']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.ctaBanner}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.ctaTitle}>Akses Sistem Informasi Florion Petcare</Text>
              <Text style={styles.ctaSub}>
                Masuk untuk memantau profil hewan peliharaan Anda atau mengelola operasional layanan klinik.
              </Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              <Pressable style={styles.btnCtaWhite} onPress={() => router.push('/login')}>
                <Text style={styles.btnCtaWhiteText}>Masuk Sekarang →</Text>
              </Pressable>
              {Platform.OS === 'web' && (
                <Pressable style={styles.btnCtaOutline} onPress={handleInstallApp}>
                  <Text style={styles.btnCtaOutlineText}>📲 Pasang Aplikasi</Text>
                </Pressable>
              )}
            </View>
          </LinearGradient>
        </Animated.View>

        {/* FOOTER */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>
            © 2026 Florion Petcare • Praktek Dokter Hewan & Petshop • Sawahlunto, Sumatera Barat
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },

  // NAVBAR
  navbarOuter: {
    width: '100%',
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  navbarInner: {
    width: '100%',
    maxWidth: 1080,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  logoWrap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoIcon: {
    width: 40,
    height: 40,
    backgroundColor: '#E6F4F1',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { fontSize: 18, fontWeight: '900', color: '#0D9488' },
  logoSub: { fontSize: 11, fontWeight: '600', color: '#6B7280' },
  navCenterInfo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  navInfoItem: { fontSize: 13, fontWeight: '600', color: '#4B5563' },
  navInfoDot: { fontSize: 13, color: '#D1D5DB' },
  btnNavLogin: {
    backgroundColor: '#E6F4F1',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  btnNavLoginText: { color: '#0D9488', fontWeight: '800', fontSize: 14 },

  // HERO
  heroOuter: {
    width: '100%',
    backgroundColor: '#F9FAFB',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  heroBgImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
    opacity: 0.34,
  },
  heroBgGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  heroInner: {
    width: '100%',
    maxWidth: 1080,
    paddingHorizontal: 24,
    paddingVertical: 40,
    zIndex: 1,
  },
  heroInnerDesktop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 60,
  },
  heroContent: { flex: 1, maxWidth: 580, marginBottom: 28 },
  heroBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#E6F4F1',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  heroTag: { color: '#0D9488', fontWeight: '800', fontSize: 12, letterSpacing: 0.8 },
  heroTitle: { fontSize: 34, fontWeight: '900', color: '#111827', marginBottom: 14, lineHeight: 42 },
  heroSubtitle: { fontSize: 15, color: '#374151', lineHeight: 24, marginBottom: 24, fontWeight: '500' },
  heroActionRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 },
  btnPrimary: {
    backgroundColor: '#0D9488',
    paddingVertical: 14,
    paddingHorizontal: 22,
    borderRadius: 12,
    shadowColor: '#0D9488',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 4,
  },
  btnPrimaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  btnSecondary: {
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  btnSecondaryText: { color: '#111827', fontSize: 14, fontWeight: '700' },
  btnDownload: {
    backgroundColor: '#111827',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  btnDownloadText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  doctorInlineCard: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  doctorInlineIcon: { fontSize: 20 },
  doctorInlineLabel: { fontSize: 11, fontWeight: '600', color: '#6B7280' },
  doctorInlineName: { fontSize: 13, fontWeight: '800', color: '#111827' },

  // KOLOM KANAN HERO: KARTU JADWAL
  heroRightCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 22,
    padding: 24,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 6,
  },
  heroRightCardDesktop: { width: 390 },
  heroRightCardMobile: { width: '100%' },
  heroCardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  statusLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#E6F4F1',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  statusLiveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#0D9488',
  },
  statusLiveText: { fontSize: 11, fontWeight: '800', color: '#0D9488', letterSpacing: 0.6 },
  heroCardTitle: { fontSize: 20, fontWeight: '900', color: '#111827' },
  heroCardSub: { fontSize: 13, fontWeight: '600', color: '#6B7280', marginTop: 2, marginBottom: 16 },
  heroCardList: {
    backgroundColor: '#F9FAFB',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    marginBottom: 16,
  },
  heroCardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  heroCardDivider: { height: 1, backgroundColor: '#E5E7EB', marginVertical: 4 },
  heroCardDay: { fontSize: 13, fontWeight: '700', color: '#374151' },
  heroCardTime: { fontSize: 13, fontWeight: '800', color: '#0D9488' },
  heroCardWaBtn: {
    backgroundColor: '#E6F4F1',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  heroCardWaText: { fontSize: 13, fontWeight: '800', color: '#0D9488' },

  // TRUST BAR
  trustOuter: {
    width: '100%',
    backgroundColor: '#E6F4F1',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#CCFBF1',
    alignItems: 'center',
  },
  trustInner: {
    width: '100%',
    maxWidth: 1080,
    paddingHorizontal: 24,
    paddingVertical: 20,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  trustItem: {
    flex: 1,
    minWidth: 210,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  trustIcon: { fontSize: 24 },
  trustTitle: { fontSize: 14, fontWeight: '800', color: '#0F766E' },
  trustSub: { fontSize: 12, fontWeight: '500', color: '#4B5563', marginTop: 1 },

  // SECTION COMMON
  section: {
    width: '100%',
    paddingHorizontal: 24,
    paddingVertical: 56,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  sectionHeader: { alignItems: 'center', marginBottom: 34, maxWidth: 640 },
  sectionEyebrow: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0D9488',
    letterSpacing: 1,
    marginBottom: 6,
  },
  sectionTitle: { fontSize: 26, fontWeight: '900', color: '#111827', marginBottom: 8, textAlign: 'center' },
  sectionSubtitle: { fontSize: 14, color: '#6B7280', textAlign: 'center', lineHeight: 21 },

  // LAYANAN GRID
  gridWrap: {
    width: '100%',
    maxWidth: 1080,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 16,
  },
  cardService: {
    flex: 1,
    minWidth: 220,
    maxWidth: 255,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 18,
    padding: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#E6F4F1',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  iconService: { fontSize: 24 },
  titleService: { fontSize: 16, fontWeight: '800', color: '#111827', marginBottom: 6 },
  descService: { fontSize: 13, color: '#6B7280', lineHeight: 20 },

  // ALUR PELAYANAN (STEPS)
  stepsOuter: {
    width: '100%',
    backgroundColor: '#F9FAFB',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#F3F4F6',
    paddingHorizontal: 24,
    paddingVertical: 56,
    alignItems: 'center',
  },
  stepsInner: { width: '100%', maxWidth: 1080, alignItems: 'center' },
  stepsGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 18,
  },
  stepCard: {
    flex: 1,
    minWidth: 260,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 24,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  stepNumberBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#0D9488',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  stepNumberText: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },
  stepTitle: { fontSize: 16, fontWeight: '800', color: '#111827', marginBottom: 6 },
  stepDesc: { fontSize: 13, color: '#6B7280', lineHeight: 20 },

  // PROFIL KLINIK & JADWAL
  infoGrid: {
    width: '100%',
    maxWidth: 1080,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 20,
  },
  clinicInfoCard: {
    flex: 1,
    minWidth: 300,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 28,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  scheduleCard: {
    flex: 1,
    minWidth: 300,
    backgroundColor: '#F9FAFB',
    borderRadius: 20,
    padding: 28,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  clinicCardTitle: { fontSize: 22, fontWeight: '900', color: '#111827', marginBottom: 8 },
  clinicCardDesc: { fontSize: 14, color: '#6B7280', lineHeight: 21, marginBottom: 22 },
  clinicDetailList: { gap: 14 },
  clinicDetailRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  clinicDetailIcon: { fontSize: 20 },
  clinicDetailLabel: { fontSize: 12, fontWeight: '600', color: '#6B7280' },
  clinicDetailValue: { fontSize: 14, fontWeight: '800', color: '#111827', marginTop: 1 },

  scheduleBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 18,
  },
  scheduleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  scheduleDivider: { height: 1, backgroundColor: '#F3F4F6', marginVertical: 4 },
  scheduleDay: { fontSize: 13, fontWeight: '700', color: '#374151' },
  scheduleTime: { fontSize: 13, fontWeight: '800', color: '#0D9488' },
  btnWhatsappCard: {
    backgroundColor: '#E6F4F1',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  btnWhatsappCardText: { color: '#0D9488', fontSize: 14, fontWeight: '800' },

  // CTA BANNER
  ctaOuter: {
    width: '100%',
    paddingHorizontal: 24,
    paddingBottom: 48,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  ctaBanner: {
    width: '100%',
    maxWidth: 1080,
    borderRadius: 22,
    padding: 32,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 20,
  },
  ctaTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', marginBottom: 6 },
  ctaSub: { fontSize: 14, color: 'rgba(255,255,255,0.9)', lineHeight: 20 },
  btnCtaWhite: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 12,
  },
  btnCtaWhiteText: { color: '#0D9488', fontSize: 14, fontWeight: '800' },
  btnCtaOutline: {
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.85)',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 12,
  },
  btnCtaOutlineText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },

  // FOOTER
  footer: {
    padding: 24,
    backgroundColor: '#F9FAFB',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  footerText: { fontSize: 12, fontWeight: '500', color: '#6B7280', textAlign: 'center' },
});
