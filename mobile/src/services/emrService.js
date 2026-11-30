import api, { ENDPOINTS } from '../config/api';

// US-2001: Ambil Timeline Riwayat Medis Pasien
export const getPatientMedicalRecords = async (patientId) => {
  try {
    const res = await api.get(ENDPOINTS.EMR_TIMELINE(patientId));
    return res.data;
  } catch (error) {
    throw new Error(error?.response?.data?.detail || error.message || 'Gagal memuat riwayat medis');
  }
};

// US-2002: Simpan Diagnostik SOAP baru
export const createSOAPRecord = async (payload) => {
  try {
    const res = await api.post(ENDPOINTS.EMR_SOAP, payload);
    return res.data;
  } catch (error) {
    throw new Error(error?.response?.data?.detail || error.message || 'Gagal menyimpan catatan SOAP');
  }
};
