import { Platform } from 'react-native';
import axios from 'axios';
import { getToken } from '../utils/storage';

const LAPTOP_IP = '192.168.56.1';
const GATEWAY_URL = Platform.OS === 'web'
  ? 'http://localhost:8080/api'
  : `http://${LAPTOP_IP}:8080/api`;

export const API_BASE_URL = GATEWAY_URL;

export const ENDPOINTS = {
  AUTH: GATEWAY_URL,
  OWNERS: `${GATEWAY_URL}/owners`,
  PATIENTS: `${GATEWAY_URL}/patients`,
  SERVICES: `${GATEWAY_URL}/services`,
  EMR_SOAP: `${GATEWAY_URL}/emr/medical-records`,
  EMR_SOAP: `${GATEWAY_URL}/emr/medical-records`,
  EMR_TIMELINE: (patientId) => `${GATEWAY_URL}/emr/patients/${patientId}/medical-records`,
  TRANSACTIONS: `${GATEWAY_URL}/transactions`,
  MASTER_MEDICINES: `${GATEWAY_URL}/pharmacy/master/medicines`,
  MASTER_TREATMENTS: `${GATEWAY_URL}/pharmacy/master/treatments`,
  PRESCRIPTIONS: `${GATEWAY_URL}/pharmacy/prescriptions`,
  HOSPITALIZATIONS: `${GATEWAY_URL}/inpatient/hospitalizations`,
  DAILY_MONITORING: (hospId) => `${GATEWAY_URL}/inpatient/hospitalizations/${hospId}/monitorings`,
};

  MASTER_MEDICINES: `${GATEWAY_URL}/pharmacy/master/medicines`,
  MASTER_TREATMENTS: `${GATEWAY_URL}/pharmacy/master/treatments`,
  PRESCRIPTIONS: `${GATEWAY_URL}/pharmacy/prescriptions`,
  HOSPITALIZATIONS: `${GATEWAY_URL}/inpatient/hospitalizations`,
  DAILY_MONITORING: (hospId) => `${GATEWAY_URL}/inpatient/hospitalizations/${hospId}/monitorings`,
};

const api = axios.create({
  baseURL: GATEWAY_URL,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

api.interceptors.request.use(async (config) => {
  const token = await getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
