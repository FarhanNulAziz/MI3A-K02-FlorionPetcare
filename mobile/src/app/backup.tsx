import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { getToken, getUser } from '../utils/storage';
import BackupScreen from '../screens/admin/BackupScreen';

export default function BackupRouteScreen() {
  const [token, setToken] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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

  return <BackupScreen token={token} />;
}
