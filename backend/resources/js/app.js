import React, { useEffect, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { ActivityIndicator, View, Text, Platform } from 'react-native';
import Constants from 'expo-constants';

// Import Screens
import LoginScreen from './src/screens/auth/LoginScreen';
import ServiceListScreen from './src/screens/service/ServiceListScreen';
import OwnerListScreen from './src/screens/owner/OwnerListScreen';
import PatientListScreen from './src/screens/patient/PatientListScreen';
// (Import Screen Beranda dan Profil kalian di sini)

import { getToken } from './src/utils/storage';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

// Auto-detect prefix untuk Web & Deep Linking (tanpa IP statis)
const getLinkingPrefixes = () => {
    const prefixes = [];

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
        prefixes.push(window.location.origin);
    }

    const hostUri =
        Constants.expoConfig?.hostUri ||
        Constants.manifest2?.extra?.expoGo?.debuggerHost ||
        '';
    if (hostUri) {
        prefixes.push(`http://${hostUri}`);
        prefixes.push(`exp://${hostUri}`);
    }

    return prefixes;
};

const linking = {
    prefixes: getLinkingPrefixes(),
    config: {
        screens: {
            Login: 'login',
            MainTabs: {
                path: '',
                screens: {
                    Beranda: 'dashboard',
                    Pemilik: 'pemilik',
                    Pasien: 'pasien',
                    Layanan: 'layanan',
                    Profil: 'profil',
                },
            },
        },
    },
};

// Halaman Tab Utama (Setelah Login)
function MainTabs() {
    return (
        <Tab.Navigator
            screenOptions={{
                headerShown: false,
                tabBarActiveTintColor: '#0D9488',
                tabBarInactiveTintColor: '#9CA3AF',
                tabBarStyle: { height: 60, paddingBottom: 10 },
            }}
        >
            {/* Contoh Tab, sesuaikan dengan komponen kalian */}
            <Tab.Screen
                name="Beranda"
                component={() => <View><Text>Beranda</Text></View>}
                options={{ title: 'Dashboard | Florion Petcare' }}
            />
            <Tab.Screen
                name="Pemilik"
                component={OwnerListScreen}
                options={{ title: 'Data Pemilik | Florion Petcare' }}
            />
            <Tab.Screen
                name="Pasien"
                component={PatientListScreen}
                options={{ title: 'Data Pasien | Florion Petcare' }}
            />
            <Tab.Screen
                name="Layanan"
                component={ServiceListScreen}
                options={{ title: 'Master Layanan | Florion Petcare' }}
            />
            <Tab.Screen
                name="Profil"
                component={() => <View><Text>Profil</Text></View>}
                options={{ title: 'Profil | Florion Petcare' }}
            />
        </Tab.Navigator>
    );
}

export default function App() {
    const [isLoading, setIsLoading] = useState(true);
    const [isLoggedIn, setIsLoggedIn] = useState(false);

    useEffect(() => {
        const checkLogin = async () => {
            const token = await getToken();
            setIsLoggedIn(!!token);
            setIsLoading(false);
        };
        checkLogin();
    }, []);

    if (isLoading) {
        return (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <ActivityIndicator size="large" color="#0D9488" />
            </View>
        );
    }

    return (
        <NavigationContainer
            linking={linking}
            documentTitle={{
                formatter: (options, route) =>
                    `${options?.title ?? route?.name ?? 'Florion Petcare'}`,
            }}
        >
            <Stack.Navigator screenOptions={{ headerShown: false }}>
                {isLoggedIn ? (
                    <Stack.Screen name="MainTabs" component={MainTabs} />
                ) : (
                    <Stack.Screen
                        name="Login"
                        component={LoginScreen}
                        options={{ title: 'Login | Florion Petcare' }}
                    />
                )}
            </Stack.Navigator>
        </NavigationContainer>
    );
}
