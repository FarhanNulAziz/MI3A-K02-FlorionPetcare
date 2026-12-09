import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";

import { getUser } from "../../utils/storage";
import { formatRupiah } from "../../utils/currency";
import {
  getTransactionErrorMessage,
  getTransactions,
  payTransaction,
  TransactionFilterParams,
} from "../../services/transactionService";
import CustomAlert from "../../components/custom-alert";

type AlertType = "success" | "error" | "info" | "confirm";

type AlertState = {
  visible: boolean;
  title: string;
  message: string;
  type: AlertType;
  loading?: boolean;
  onConfirm?: (() => void) | undefined;
};

// Refactor: chip status baru (Semua / Belum Lunas / Lunas).
type StatusFilter = "semua" | "belum" | "lunas";

const STATUS_CHIPS: Array<{ value: StatusFilter; label: string }> = [
  { value: "semua", label: "Semua" },
  { value: "belum", label: "Belum Lunas" },
  { value: "lunas", label: "Lunas" },
];

type TransactionDetailItem = {
  id: number;
  service_name: string;
  price: number | string;
  quantity: number;
  subtotal: number | string;
};

type TransactionItem = {
  id: number;
  total_amount: number | string;
  payment_status: string;
  paid_at?: string | null;
  paid_by_name?: string | null;
  notes?: string | null;
  created_at?: string | null;
  patient?: {
    name?: string;
    owner?: { name?: string } | null;
  } | null;
  details?: TransactionDetailItem[];
};

const formatDate = (value?: string | null) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function TransactionHistoryScreen() {
  const router = useRouter();

  const [role, setRole] = useState<string | null>(null);
  const [roleChecked, setRoleChecked] = useState(false);

  const [startDateInput, setStartDateInput] = useState("");
  const [endDateInput, setEndDateInput] = useState("");
  const [patientNameInput, setPatientNameInput] = useState("");
  // Refactor: status dipilih lewat chip dan digabung dengan filter tanggal/pasien.
  const [statusInput, setStatusInput] = useState<StatusFilter>("semua");
  const [appliedFilters, setAppliedFilters] = useState<TransactionFilterParams>({});

  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const [alert, setAlert] = useState<AlertState>({
    visible: false,
    title: "",
    message: "",
    type: "info",
  });

  const isAllowed = role === "admin";

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  }, [router]);

  const closeAlert = () => setAlert((prev) => ({ ...prev, visible: false }));

  useEffect(() => {
    let mounted = true;

    const checkRole = async () => {
      const user = await getUser();
      if (!mounted) return;

      const currentRole = user?.role || null;
      setRole(currentRole);
      setRoleChecked(true);

      if (currentRole !== "admin") {
        setAlert({
          visible: true,
          title: "Akses Ditolak",
          message:
            "Halaman riwayat transaksi hanya dapat dibuka oleh admin.",
          type: "error",
          onConfirm: () => {
            setAlert((prev) => ({ ...prev, visible: false }));
            handleBack();
          },
        });
      }
    };

    checkRole();

    return () => {
      mounted = false;
    };
  }, [handleBack]);

  const loadTransactions = useCallback(
    async (filters: TransactionFilterParams = {}, isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      try {
        const res = await getTransactions(filters);
        const list = Array.isArray(res?.data) ? res.data : [];
        setTransactions(list);
      } catch (loadError) {
        setError(getTransactionErrorMessage(loadError));
        setTransactions([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useFocusEffect(
    useCallback(() => {
      if (!roleChecked || role !== "admin") return;
      loadTransactions(appliedFilters);
    }, [roleChecked, role, appliedFilters, loadTransactions]),
  );

  // Refactor: satu helper agar chip status dan tombol "Terapkan Filter" memakai filter yang sama.
  const buildFilters = useCallback(
    (status: StatusFilter = statusInput): TransactionFilterParams => ({
      start_date: startDateInput.trim() || undefined,
      end_date: endDateInput.trim() || undefined,
      patient_name: patientNameInput.trim() || undefined,
      payment_status: status === "semua" ? undefined : status,
    }),
    [endDateInput, patientNameInput, startDateInput, statusInput],
  );

  const applyFilters = useCallback(
    (status: StatusFilter = statusInput) => {
      setExpandedId(null);
      setAppliedFilters(buildFilters(status));
    },
    [buildFilters, statusInput],
  );

  const handleApplyFilter = () => {
    applyFilters();
  };

  const handleStatusChange = (status: StatusFilter) => {
    setStatusInput(status);
    applyFilters(status);
  };

  const handleResetFilter = () => {
    setStartDateInput("");
    setEndDateInput("");
    setPatientNameInput("");
    setStatusInput("semua");
    setExpandedId(null);
    setAppliedFilters({});
  };

  const handleRefresh = () => {
    loadTransactions(appliedFilters, true);
  };

  // Refactor: pelunasan dipindah ke Riwayat Transaksi (menggantikan layar lama).
  const confirmPay = (transaction: TransactionItem) => {
    setAlert({
      visible: true,
      title: "Konfirmasi Pelunasan",
      message: `Tandai transaksi ${transaction.patient?.name || "pasien"} sebesar ${formatRupiah(
        transaction.total_amount,
      )} sebagai lunas?`,
      type: "confirm",
      loading: false,
      onConfirm: async () => {
        setAlert((prev) => ({ ...prev, loading: true }));

        try {
          await payTransaction(transaction.id);
          setAlert({
            visible: true,
            title: "Sukses",
            message: "Transaksi berhasil dilunasi.",
            type: "success",
            loading: false,
          });
        } catch (payError) {
          setAlert({
            visible: true,
            title: "Gagal Melunasi",
            message: getTransactionErrorMessage(payError),
            type: "error",
            loading: false,
          });
        }

        await loadTransactions(appliedFilters, true);
      },
    });
  };

  const renderFilterBar = () => (
    <View style={styles.filterCard}>
      <Text style={styles.filterTitle}>Filter Riwayat Transaksi</Text>

      {/* Refactor: chip status bisa digabung dengan filter tanggal/pasien di bawah. */}
      <View style={styles.statusRow}>
        {STATUS_CHIPS.map((chip) => {
          const active = statusInput === chip.value;
          return (
            <TouchableOpacity
              key={chip.value}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => handleStatusChange(chip.value)}
              activeOpacity={0.75}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {chip.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <TextInput
        style={styles.input}
        placeholder="Cari nama pasien atau pemilik..."
        placeholderTextColor="#9CA3AF"
        value={patientNameInput}
        onChangeText={setPatientNameInput}
        returnKeyType="search"
        onSubmitEditing={handleApplyFilter}
      />

      <View style={styles.dateRow}>
        <TextInput
          style={[styles.input, styles.dateInput]}
          placeholder="Tanggal mulai (YYYY-MM-DD)"
          placeholderTextColor="#9CA3AF"
          value={startDateInput}
          onChangeText={setStartDateInput}
          autoCapitalize="none"
        />
        <TextInput
          style={[styles.input, styles.dateInput]}
          placeholder="Tanggal akhir (YYYY-MM-DD)"
          placeholderTextColor="#9CA3AF"
          value={endDateInput}
          onChangeText={setEndDateInput}
          autoCapitalize="none"
        />
      </View>

      <View style={styles.filterActions}>
        <TouchableOpacity
          style={styles.resetBtn}
          onPress={handleResetFilter}
          activeOpacity={0.75}
        >
          <Text style={styles.resetBtnText}>Reset</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.applyBtn}
          onPress={handleApplyFilter}
          activeOpacity={0.75}
        >
          <Text style={styles.applyBtnText}>Terapkan Filter</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderItem = ({ item }: { item: TransactionItem }) => {
    const expanded = expandedId === item.id;
    const isPaid = item.payment_status === "lunas";

    return (
      <View style={styles.card}>
        <TouchableOpacity
          style={styles.cardHeader}
          onPress={() => setExpandedId(expanded ? null : item.id)}
          activeOpacity={0.7}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.patientName}>
              {item.patient?.name || "Pasien"}
            </Text>
            <Text style={styles.ownerName}>
              Pemilik: {item.patient?.owner?.name || "-"}
            </Text>
            <Text style={styles.dateText}>{formatDate(item.created_at)}</Text>
          </View>

          <View style={{ alignItems: "flex-end" }}>
            <View
              style={[
                styles.badge,
                isPaid ? styles.badgePaid : styles.badgeUnpaid,
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  isPaid ? styles.badgeTextPaid : styles.badgeTextUnpaid,
                ]}
              >
                {isPaid ? "LUNAS" : "BELUM LUNAS"}
              </Text>
            </View>
            <Text style={styles.totalText}>
              {formatRupiah(item.total_amount)}
            </Text>
          </View>
        </TouchableOpacity>

        {expanded ? (
          <View style={styles.detailBox}>
            <Text style={styles.detailTitle}>Rincian Layanan</Text>

            {Array.isArray(item.details) && item.details.length > 0 ? (
              item.details.map((detail) => (
                <View key={detail.id} style={styles.detailRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.detailName} numberOfLines={1}>
                      {detail.service_name} × {detail.quantity}
                    </Text>
                    <Text style={styles.detailUnitPrice}>
                      @{formatRupiah(detail.price)}
                    </Text>
                  </View>
                  <Text style={styles.detailPrice}>
                    {formatRupiah(detail.subtotal)}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={styles.emptyDetail}>Tidak ada rincian item.</Text>
            )}

            <View style={styles.metaBox}>
              <Text style={styles.metaText}>
                Status Pembayaran: {isPaid ? "Lunas" : "Belum Lunas"}
              </Text>
              {isPaid && item.paid_at ? (
                <Text style={styles.metaText}>
                  Waktu Pelunasan: {formatDate(item.paid_at)}
                </Text>
              ) : null}
              {isPaid && item.paid_by_name ? (
                <Text style={styles.metaText}>
                  Dilunasi oleh: {item.paid_by_name}
                </Text>
              ) : null}
              {item.notes ? (
                <Text style={styles.metaText}>Catatan: {item.notes}</Text>
              ) : null}
            </View>

            {/* Refactor: tombol pelunasan hanya tampil untuk admin pada transaksi belum. */}
            {!isPaid && isAllowed ? (
              <TouchableOpacity
                style={styles.payBtn}
                onPress={() => confirmPay(item)}
                activeOpacity={0.75}
              >
                <Text style={styles.payBtnText}>Tandai Lunas</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : (
          <Text style={styles.expandHint}>Tap untuk melihat detail transaksi</Text>
        )}
      </View>
    );
  };

  if (!roleChecked) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#0D9488" />
          <Text style={styles.loadingText}>Memeriksa akses...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={handleBack} style={styles.backBtn}>
          <Text style={styles.backText}>← Kembali</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Riwayat Transaksi</Text>
      </View>

      {!isAllowed ? (
        <View style={styles.center}>
          <Text style={styles.emptyText}>
            Anda tidak memiliki akses ke halaman ini.
          </Text>
        </View>
      ) : (
        <FlatList
          data={loading ? [] : transactions}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={[
            styles.listContent,
            (loading || error || transactions.length === 0) && { flexGrow: 1 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={["#0D9488"]}
              tintColor="#0D9488"
            />
          }
          ListHeaderComponent={
            <View>
              {renderFilterBar()}
              {!loading && !error && transactions.length > 0 ? (
                <Text style={styles.countText}>
                  Menampilkan {transactions.length} transaksi
                </Text>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            loading ? (
              <View style={styles.center}>
                <ActivityIndicator size="large" color="#0D9488" />
                <Text style={styles.loadingText}>Memuat riwayat transaksi...</Text>
              </View>
            ) : error ? (
              <View style={styles.center}>
                <Text style={styles.errorText}>{error}</Text>
                <TouchableOpacity
                  style={styles.retryBtn}
                  onPress={() => loadTransactions(appliedFilters)}
                >
                  <Text style={styles.retryText}>Coba lagi</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.center}>
                <Text style={styles.emptyIcon}>🧾</Text>
                <Text style={styles.emptyTitle}>Belum ada transaksi</Text>
                <Text style={styles.emptyText}>
                  Tidak ada data transaksi yang sesuai dengan filter saat ini.
                </Text>
              </View>
            )
          }
        />
      )}

      <CustomAlert
        visible={alert.visible}
        title={alert.title}
        message={alert.message}
        type={alert.type}
        loading={alert.loading}
        onClose={closeAlert}
        onConfirm={alert.onConfirm}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FAFAFA" },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  loadingText: { marginTop: 12, color: "#6B7280", fontSize: 13 },
  header: {
    padding: 24,
    paddingTop: 40,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  backBtn: { marginRight: 16 },
  backText: { color: "#0D9488", fontWeight: "600", fontSize: 14 },
  headerTitle: { fontSize: 18, fontWeight: "bold", color: "#111827" },
  listContent: {
    padding: 24,
    paddingBottom: 100,
    maxWidth: 800,
    width: "100%",
    alignSelf: "center",
  },
  filterCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#F3F4F6",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  filterTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#111827",
    marginBottom: 10,
  },
  // Refactor: gaya untuk chip filter status.
  statusRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#F3F4F6",
  },
  chipActive: {
    backgroundColor: "#0D9488",
  },
  chipText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#6B7280",
  },
  chipTextActive: {
    color: "#FFFFFF",
  },
  input: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: "#111827",
    backgroundColor: "#FAFAFA",
    marginBottom: 10,
  },
  dateRow: {
    flexDirection: "row",
    gap: 10,
  },
  dateInput: {
    flex: 1,
  },
  filterActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 2,
  },
  resetBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: "#F3F4F6",
  },
  resetBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#374151",
  },
  applyBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: "#0D9488",
  },
  applyBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  countText: {
    fontSize: 12,
    color: "#6B7280",
    marginBottom: 12,
    fontWeight: "600",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#F3F4F6",
    borderRadius: 16,
    marginBottom: 14,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    gap: 12,
  },
  patientName: { fontSize: 16, fontWeight: "800", color: "#111827" },
  ownerName: {
    fontSize: 12,
    color: "#0D9488",
    fontWeight: "600",
    marginTop: 2,
  },
  dateText: { fontSize: 11, color: "#9CA3AF", marginTop: 4 },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badgePaid: {
    backgroundColor: "#CCFBF1",
  },
  badgeUnpaid: {
    backgroundColor: "#FEF3C7",
  },
  badgeText: {
    fontSize: 9,
    fontWeight: "800",
  },
  badgeTextPaid: {
    color: "#0F766E",
  },
  badgeTextUnpaid: {
    color: "#B45309",
  },
  totalText: {
    fontSize: 16,
    fontWeight: "900",
    color: "#111827",
    marginTop: 6,
  },
  expandHint: {
    fontSize: 11,
    color: "#9CA3AF",
    paddingHorizontal: 16,
    paddingBottom: 12,
    fontStyle: "italic",
  },
  detailBox: {
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
    backgroundColor: "#FAFAFA",
    padding: 16,
  },
  detailTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#374151",
    marginBottom: 8,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    paddingVertical: 5,
  },
  detailName: { fontSize: 13, color: "#374151", fontWeight: "600" },
  detailUnitPrice: { fontSize: 11, color: "#9CA3AF", marginTop: 1 },
  detailPrice: { fontSize: 13, fontWeight: "700", color: "#111827" },
  emptyDetail: { fontSize: 12, color: "#9CA3AF", fontStyle: "italic" },
  metaBox: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
    gap: 4,
  },
  metaText: {
    fontSize: 12,
    color: "#4B5563",
  },
  // Refactor: gaya tombol pelunasan di dalam detail transaksi.
  payBtn: {
    marginTop: 14,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: "#0D9488",
    alignItems: "center",
  },
  payBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  emptyIcon: { fontSize: 44, marginBottom: 12 },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#374151",
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 13,
    color: "#9CA3AF",
    textAlign: "center",
    lineHeight: 19,
  },
  errorText: {
    fontSize: 13,
    color: "#B91C1C",
    textAlign: "center",
    marginBottom: 12,
  },
  retryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: "#E6F4F1",
  },
  retryText: { fontSize: 13, fontWeight: "700", color: "#0D9488" },
});
