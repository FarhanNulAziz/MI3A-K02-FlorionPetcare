import api, { ENDPOINTS } from '../config/api';

/**
 * Mengambil data Laporan Keuangan (US-4002)
 * @param {Object} params - { start_date: 'YYYY-MM-DD', end_date: 'YYYY-MM-DD' }
 */
export const getFinancialReport = async (params = {}) => {
  const queryParams = {};

  if (params.start_date) {
    queryParams.start_date = params.start_date;
  }
  if (params.end_date) {
    queryParams.end_date = params.end_date;
  }

  const response = await api.get(ENDPOINTS.FINANCIAL_REPORT, {
    params: queryParams,
  });

  return response.data;
};
