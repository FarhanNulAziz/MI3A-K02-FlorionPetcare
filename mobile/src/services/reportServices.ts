import api, { ENDPOINTS } from "../config/api";

// US-4001: Filter laporan berdasarkan rentang tanggal.
export interface VisitReportParams {
  start_date: string;
  end_date: string;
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
