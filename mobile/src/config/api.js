import axios from "axios";
import { Platform } from "react-native";
import Constants from "expo-constants";
import { getToken } from "../utils/storage";

const resolveBaseUrl = () => {
  // 1. Jika ada env produksi / custom (misal saat deploy HTTPS)
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl && envUrl.trim() !== "") {
    return envUrl.replace(/\/+$/, "");
  }

  // 2. Jika berjalan di Web Browser (otomatis ikut localhost / IP laptop / domain)
  if (Platform.OS === "web" && typeof window !== "undefined") {
    const { protocol, hostname } = window.location;
    // Asumsi gateway Docker Nginx jalan di port 8080 saat dev lokal
    return `${protocol}//${hostname}:8080/api`;
  }

  // 3. Jika berjalan di Mobile / Expo Go (otomatis ikut IP Wi-Fi laptop dari Metro)
  const hostUri =
    Constants.expoConfig?.hostUri ||
    Constants.manifest2?.extra?.expoGo?.debuggerHost ||
    "";
  const metroHost = hostUri.split(":")[0];

  if (metroHost) {
    return `http://${metroHost}:8080/api`;
  }

  // 4. Fallback terakhir khusus Android Emulator (10.0.2.2 = localhost laptop)
  return Platform.OS === "android"
    ? "http://10.0.2.2:8080/api"
    : "http://localhost:8080/api";
};

export const BASE_URL = resolveBaseUrl();
const GATEWAY_URL = BASE_URL;

const api = axios.create({
  baseURL: GATEWAY_URL,
  timeout: 3600000,
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
  },
});

export const ENDPOINTS = {
  AUTH: BASE_URL,
  OWNERS: `${BASE_URL}/owners`,
  PATIENTS: `${BASE_URL}/patients`,
  SERVICES: `${BASE_URL}/services`,
  EMR_SOAP: `${BASE_URL}/emr/medical-records`,
  EMR_TIMELINE: (patientId) =>
    `${BASE_URL}/emr/patients/${patientId}/medical-records`,
  TRANSACTIONS: `${GATEWAY_URL}/transactions`,
  REPORT_VISITS: `${GATEWAY_URL}/reports/visits`,
  FINANCIAL_REPORT: `${GATEWAY_URL}/reports/financial`,
  MASTER_MEDICINES: `${GATEWAY_URL}/pharmacy/master/medicines`,
  MASTER_TREATMENTS: `${GATEWAY_URL}/pharmacy/master/treatments`,
  PRESCRIPTIONS: `${GATEWAY_URL}/pharmacy/prescriptions`,
  HOSPITALIZATIONS: `${GATEWAY_URL}/inpatient/hospitalizations`,
  DAILY_MONITORING: (hospId) =>
    `${GATEWAY_URL}/inpatient/hospitalizations/${hospId}/monitorings`,
  NOTIFICATIONS: `${GATEWAY_URL}/notifications`,
  ADMIN_USERS: `${GATEWAY_URL}/admin/users`,
};

api.interceptors.request.use(async (config) => {
  const token = await getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
