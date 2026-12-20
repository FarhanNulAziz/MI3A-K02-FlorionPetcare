import React, { useCallback, useEffect, useState } from "react";
import ResponsiveContainer from '../../components/ResponsiveContainer';
import {
  useWindowDimensions,
  ActivityIndicator,
  FlatList,
  Platform,
  RefreshControl,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from "expo-router";
import DateTimePicker, { DateTimePickerEvent } from "@react-native-community/datetimepicker";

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
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width >= 900;
  const router = useRouter();

  const [role, setRole] = useState<string | null>(null);
  const [roleChecked, setRoleChecked] = useState(false);

  const [startDateInput, setStartDateInput] = useState("");
  const [endDateInput, setEndDateInput] = useState("");
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);
  const [patientNameInput, setPatientNameInput] = useState("");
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

  const formatDateValue = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const onChangeStartDate = (_event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === "android") setShowStartPicker(false);
    if (selectedDate) setStartDateInput(formatDateValue(selectedDate));
  };

  const onChangeEndDate = (_event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === "android") setShowEndPicker(false);
    if (selectedDate) setEndDateInput(formatDateValue(selectedDate));
  };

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
        <View style={{ flex: 1 }}>
          <Text style={styles.dateLabel}>Dari Tanggal</Text>
          {Platform.OS === "web" ? (
            <input
              type="date"
              value={startDateInput}
              onChange={(e) => setStartDateInput(e.target.value)}
              style={{
                border: "1px solid #E5E7EB",
                borderRadius: 10,
                padding: "9px 12px",
                fontSize: 13,
                backgroundColor: "#FAFAFA",
                color: "#111827",
                fontFamily: "inherit",
                marginBottom: 10,
              }}
            />
          ) : (
            <>
              <TouchableOpacity
                style={[styles.input, { justifyContent: "center" }]}
                onPress={() => setShowStartPicker(true)}
              >
                <Text style={{ fontSize: 13, color: startDateInput ? "#111827" : "#9CA3AF" }}>
                  📅 {startDateInput || "Pilih tanggal mulai"}
                </Text>
              </TouchableOpacity>
              {showStartPicker && (
                <DateTimePicker
                  value={startDateInput ? new Date(startDateInput) : new Date()}
                  mode="date"
                  display="default"
                  onChange={onChangeStartDate}
                />
              )}
            </>
          )}
        </View>

        <View style={{ flex: 1 }}>
          <Text style={styles.dateLabel}>Sampai Tanggal</Text>
          {Platform.OS === "web" ? (
            <input
              type="date"
              value={endDateInput}
              onChange={(e) => setEndDateInput(e.target.value)}
              style={{
                border: "1px solid #E5E7EB",
                borderRadius: 10,
                padding: "9px 12px",
                fontSize: 13,
                backgroundColor: "#FAFAFA",
                color: "#111827",
                fontFamily: "inherit",
                marginBottom: 10,
              }}
            />
          ) : (
            <>
              <TouchableOpacity
                style={[styles.input, { justifyContent: "center" }]}
                onPress={() => setShowEndPicker(true)}
              >
                <Text style={{ fontSize: 13, color: endDateInput ? "#111827" : "#9CA3AF" }}>
                  📅 {endDateInput || "Pilih tanggal akhir"}
                </Text>
              </TouchableOpacity>
              {showEndPicker && (
                <DateTimePicker
                  value={endDateInput ? new Date(endDateInput) : new Date()}
                  mode="date"
                  display="default"
                  onChange={onChangeEndDate}
                />
              )}
            </>
          )}
        </View>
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
      <View style={[styles.card, isDesktop && { flex: 1, marginBottom: 16 }]}>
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
      <ResponsiveContainer maxWidth={1080}>
      {!isDesktop && (
      <View style={styles.header}>
        <TouchableOpacity onPress={handleBack} style={styles.backBtn}>
          <Text style={styles.backText}>← Kembali</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Riwayat Transaksi</Text>
      </View>
      )}

      {!isAllowed ? (
        <View style={styles.center}>
          <Text style={styles.emptyText}>
            Anda tidak memiliki akses ke halaman ini.
          </Text>
        </View>
      ) : (
        <FlatList
          key={isDesktop ? 'grid-2' : 'list-1'}
          numColumns={isDesktop ? 2 : 1}
          columnWrapperStyle={isDesktop ? { gap: 16 } : undefined}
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
          </ResponsiveContainer>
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
  dateLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#6B7280",
    marginBottom: 4,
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
