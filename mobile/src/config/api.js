import axios from "axios";
import { Platform } from "react-native";
import Constants from "expo-constants";
import { getToken } from "../utils/storage";

// Otomatis ambil IP Wi-Fi laptop dari Metro untuk HP fisik (Expo Go), dan localhost untuk Web
const metroHost = Constants.expoConfig?.hostUri?.split(":")[0];
const BASE_URL =
  Platform.OS === "web"
    ? "http://localhost:8080/api"
    : `http://${metroHost || "192.168.1.2"}:8080/api`;

const GATEWAY_URL = BASE_URL;

const api = axios.create({
  baseURL: GATEWAY_URL,
  timeout: 10000,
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
