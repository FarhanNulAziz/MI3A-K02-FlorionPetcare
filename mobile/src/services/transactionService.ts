import api, { ENDPOINTS } from "../config/api";

// US-1006: Parameter filter transaksi.
export interface TransactionFilterParams {
  payment_status?: string;
  start_date?: string;
  end_date?: string;
  patient_name?: string;
}

// US-1005: Simpan transaksi pembayaran baru.
export const createTransaction = async (payload: any) => {
  const response = await api.post(ENDPOINTS.TRANSACTIONS, payload);
  return response.data;
};

// US-1005 & US-1006: Daftar transaksi (mendukung filter status, tanggal, dan nama pasien).
export const getTransactions = async ({
  payment_status,
  start_date,
  end_date,
  patient_name,
}: TransactionFilterParams = {}) => {
  const params: Record<string, string> = {};
  if (payment_status?.trim()) {
    params.payment_status = payment_status.trim();
  }
  if (start_date?.trim()) {
    params.start_date = start_date.trim();
  }
  if (end_date?.trim()) {
    params.end_date = end_date.trim();
  }
  if (patient_name?.trim()) {
    params.patient_name = patient_name.trim();
  }
  const response = await api.get(ENDPOINTS.TRANSACTIONS, { params });
  return response.data;
};

// US-1005: Detail satu transaksi.
export const getTransactionDetail = async (id: number) => {
  const response = await api.get(`${ENDPOINTS.TRANSACTIONS}/${id}`);
  return response.data;
};

// US-1005: Melunasi transaksi berstatus "belum".
export const payTransaction = async (id: number) => {
  const response = await api.patch(`${ENDPOINTS.TRANSACTIONS}/${id}/pay`);
  return response.data;
};

// Ubah error axios menjadi satu pesan Bahasa Indonesia yang aman ditampilkan.
export const getTransactionErrorMessage = (error: any): string => {
  const fallback = "Gagal memproses transaksi";
  const serverFallback = "Terjadi kesalahan pada server, coba lagi.";

  if (!error || !error.response) {
    return "Tidak dapat terhubung ke server, periksa koneksi/IP gateway";
  }

  const { status, data } = error.response;

  if (status === 503) {
    return "Layanan rekam medis tidak tersedia";
  }

  if (status >= 500) {
    console.error("[transaction] server error", { status, data });
    return serverFallback;
  }

  if (status === 401 || status === 403) {
    return "Sesi habis atau akses ditolak";
  }

  const messages: string[] = [];

  if (data?.errors && typeof data.errors === "object") {
    for (const value of Object.values(data.errors as Record<string, unknown>)) {
      if (Array.isArray(value)) {
        for (const item of value) {
          if (typeof item === "string" && item.trim()) messages.push(item);
        }
      } else if (typeof value === "string" && value.trim()) {
        messages.push(value);
      }
    }
  }

  if (typeof data?.detail === "string" && data.detail.trim()) {
    messages.push(data.detail);
  }

  if (Array.isArray(data?.detail)) {
    for (const item of data.detail) {
      if (typeof item === "string" && item.trim()) {
        messages.push(item);
      } else if (item && typeof item.msg === "string" && item.msg.trim()) {
        messages.push(item.msg);
      }
    }
  }

  if (typeof data?.message === "string" && data.message.trim()) {
    messages.push(data.message);
  }

  const message = messages.find((item) => item.trim());

  // Detail SQL / stack trace tidak pernah ditampilkan langsung ke pengguna.
  if (message && /sql|sqlstate|syntax error|duplicate entry|foreign key|unknown column|integrity constraint/i.test(message)) {
    console.error("[transaction] unexpected server detail", { status, data });
    return serverFallback;
  }

  if (message) return message;
  if (status === 422) return "Periksa kembali data transaksi Anda.";

  return fallback;
};
