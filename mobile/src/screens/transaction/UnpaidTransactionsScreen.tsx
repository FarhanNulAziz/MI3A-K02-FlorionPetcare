import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  SafeAreaView,
  StyleSheet,
  Text,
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

type TransactionItem = {
  id: number;
  total_amount: number | string;
  payment_status: string;
  created_at?: string | null;
  patient?: {
    name?: string;
    owner?: { name?: string } | null;
  } | null;
  details?: Array<{
    id: number;
    service_name: string;
    price: number | string;
    quantity: number;
    subtotal: number | string;
  }>;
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

export default function UnpaidTransactionsScreen() {
  const router = useRouter();

  const [role, setRole] = useState<string | null>(null);
  const [roleChecked, setRoleChecked] = useState(false);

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
            "Halaman transaksi belum lunas hanya dapat dibuka oleh admin.",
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

  const loadTransactions = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const res = await getTransactions({ payment_status: "belum" });
      const list = Array.isArray(res?.data) ? res.data : [];
      setTransactions(
        list.filter((item: TransactionItem) => item.payment_status === "belum"),
      );
    } catch (loadError) {
      setError(getTransactionErrorMessage(loadError));
      setTransactions([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!roleChecked || role !== "admin") return;
      loadTransactions();
    }, [roleChecked, role, loadTransactions]),
  );

  const handleRefresh = () => {
    loadTransactions(true);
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
          setTransactions((prev) =>
            prev.filter((item) => item.id !== transaction.id),
          );
          setExpandedId((prev) => (prev === transaction.id ? null : prev));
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
          loadTransactions(true);
        }
      },
    });
  };

  const renderItem = ({ item }: { item: TransactionItem }) => {
    const expanded = expandedId === item.id;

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
            <View style={styles.badge}>
              <Text style={styles.badgeText}>BELUM LUNAS</Text>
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
                  <Text style={styles.detailName} numberOfLines={1}>
                    {detail.service_name} × {detail.quantity}
                  </Text>
                  <Text style={styles.detailPrice}>
                    {formatRupiah(detail.subtotal)}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={styles.emptyDetail}>Tidak ada rincian item.</Text>
            )}

            <TouchableOpacity
              style={styles.payBtn}
              onPress={() => confirmPay(item)}
            >
              <Text style={styles.payBtnText}>Tandai Lunas</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <Text style={styles.expandHint}>Tap untuk melihat rincian item</Text>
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
        <Text style={styles.headerTitle}>Transaksi Belum Lunas</Text>
      </View>

      {!isAllowed ? (
        <View style={styles.center}>
          <Text style={styles.emptyText}>
            Anda tidak memiliki akses ke halaman ini.
          </Text>
        </View>
      ) : loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#0D9488" />
          <Text style={styles.loadingText}>Memuat transaksi...</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => loadTransactions()}
          >
            <Text style={styles.retryText}>Coba lagi</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={transactions}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={[
            styles.listContent,
            transactions.length === 0 && { flexGrow: 1 },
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
            transactions.length > 0 ? (
              <Text style={styles.countText}>
                {transactions.length} transaksi menunggu pelunasan
              </Text>
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyIcon}>💳</Text>
              <Text style={styles.emptyTitle}>
                Tidak ada transaksi belum lunas
              </Text>
              <Text style={styles.emptyText}>
                Semua transaksi sudah lunas. Tarik ke bawah untuk memuat ulang.
              </Text>
            </View>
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
    backgroundColor: "#FEF3C7",
  },
  badgeText: { fontSize: 9, fontWeight: "800", color: "#B45309" },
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
  detailName: { flex: 1, fontSize: 13, color: "#374151" },
  detailPrice: { fontSize: 13, fontWeight: "600", color: "#111827" },
  emptyDetail: { fontSize: 12, color: "#9CA3AF", fontStyle: "italic" },
  payBtn: {
    marginTop: 14,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "#0D9488",
    alignItems: "center",
  },
  payBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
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
