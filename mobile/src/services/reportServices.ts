import api, { ENDPOINTS } from "../config/api";

// US-4001: Filter laporan berdasarkan rentang tanggal.
export interface VisitReportParams {
  start_date: string;
  end_date: string;
}

export interface LoginLogParams {
  start_date?: string;
  end_date?: string;
  role?: string;
}

// US-4001: Mengambil laporan kunjungan.
export const getVisitReport = async ({
  start_date,
  end_date,
}: VisitReportParams) => {
  const response = await api.get(ENDPOINTS.REPORT_VISITS, {
    params: {
      start_date,
      end_date,
    },
  });

  return response.data;
};

// Mengambil log aktivitas login (pemilik, dokter, paramedik, admin).
export const getLoginLogs = async ({
  start_date,
  end_date,
  role,
}: LoginLogParams) => {
  const response = await api.get("/reports/login-logs", {
    params: {
      start_date: start_date || undefined,
      end_date: end_date || undefined,
      role: role && role !== "semua" ? role : undefined,
    },
  });

  return response.data;
};

// US-4003: Mengambil laporan keuangan untuk dashboard.
export const getFinancialReport = async ({
  start_date,
  end_date,
}: VisitReportParams) => {
  const response = await api.get(ENDPOINTS.FINANCIAL_REPORT, {
    params: {
      start_date,
      end_date,
    },
  });

  return response.data;
};
