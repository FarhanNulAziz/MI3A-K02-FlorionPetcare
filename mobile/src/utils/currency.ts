/**
 * Helper format nominal Rupiah yang dipakai lintas layar transaksi.
 */
export const formatRupiah = (value?: number | string | null): string => {
  const amount = Number(value ?? 0);

  if (!Number.isFinite(amount)) {
    return "Rp 0";
  }

  return `Rp ${amount.toLocaleString("id-ID")}`;
};
