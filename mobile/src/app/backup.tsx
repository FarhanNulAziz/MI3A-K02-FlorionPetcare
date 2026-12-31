import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { getToken, getUser } from '../utils/storage';
import BackupScreen from '../screens/admin/BackupScreen';

export default function BackupRouteScreen() {
  const [token, setToken] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const { width } = useWindowDimensions();

  useEffect(() => {
    let mounted = true;

    Promise.all([getToken(), getUser()])
      .then(([savedToken, savedUser]) => {
        if (!mounted) return;
        setToken(savedToken);
        setRole(String(savedUser?.role ?? '').toLowerCase());
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  if (loading) {
    return <ActivityIndicator style={{ marginTop: 32 }} />;
  }

  if (role !== 'admin' || !token) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16 }}>
        <Text>Halaman Backup Data hanya dapat diakses oleh Admin.</Text>
      </View>
    );
  }

  // Layar ini di luar drawer, jadi layar sempit butuh tombol kembali.
  const isDesktop = Platform.OS === 'web' && width >= 900;

  return (
    <View style={{ flex: 1 }}>
      {!isDesktop && (
        <TouchableOpacity style={{ padding: 16 }} onPress={() => router.replace('/dashboard' as any)}>
          <Text style={{ color: '#0D9488', fontWeight: '800' }}>← Kembali ke Dashboard</Text>
        </TouchableOpacity>
      )}
      <BackupScreen token={token} />
    </View>
  );
}
