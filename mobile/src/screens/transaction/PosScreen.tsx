import React, { useCallback, useEffect, useState } from "react";
import ResponsiveContainer from '../../components/ResponsiveContainer';
import {
  useWindowDimensions,
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from "expo-router";

import api from "../../config/api";
import { getUser } from "../../utils/storage";
import { formatRupiah } from "../../utils/currency";
import { getPatientMedicalRecords } from "../../services/emrService";
import {
  createTransaction,
  getTransactionErrorMessage,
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

type PatientItem = {
  id: number;
  name: string;
  species?: string;
  breed?: string | null;
  owner?: { name?: string } | null;
};

type ServiceItem = {
  id: number;
  name: string;
  price: number | string;
  description?: string | null;
  is_active?: boolean;
};

type CartItem = {
  service: ServiceItem;
  quantity: number;
  manualPrice: string;
};

type MedicalRecordItem = {
  id: number;
  created_at?: string | null;
  assessment?: string | null;
};

type PaymentStatus = "lunas" | "belum";

const formatDate = (value?: string | null) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const summarizeAssessment = (value?: string | null) => {
  if (!value) return "Tanpa ringkasan";
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > 52 ? `${clean.slice(0, 52)}…` : clean;
};

const getSpeciesEmoji = (species?: string) => {
  const value = species?.toLowerCase() || "";
  if (value.includes("anjing")) return "🐶";
  if (value.includes("kucing")) return "🐱";
  if (value.includes("kelinci")) return "🐰";
  if (value.includes("burung")) return "🐦";
  return "🐾";
};

const isRelativeService = (service: ServiceItem) =>
  Number(service.price ?? 0) === 0;

const normalizeManualPrice = (value: string) =>
  value.replace(/\D/g, "").replace(/^0+/, "");

const getItemPrice = (item: CartItem) => {
  if (!isRelativeService(item.service)) {
    return Number(item.service.price ?? 0);
  }

  const digits = normalizeManualPrice(item.manualPrice);
  return digits ? Number(digits) : 0;
};

const getItemSubtotal = (item: CartItem) =>
  getItemPrice(item) * item.quantity;

export default function PosScreen() {
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width >= 900;
  const router = useRouter();

  const [role, setRole] = useState<string | null>(null);
  const [roleChecked, setRoleChecked] = useState(false);

  const [alert, setAlert] = useState<AlertState>({
    visible: false,
    title: "",
    message: "",
    type: "info",
  });

  const [patients, setPatients] = useState<PatientItem[]>([]);
  const [patientSearch, setPatientSearch] = useState("");
  const [debouncedPatientSearch, setDebouncedPatientSearch] = useState("");
  const [loadingPatients, setLoadingPatients] = useState(false);
  const [patientsError, setPatientsError] = useState("");
  const [selectedPatient, setSelectedPatient] = useState<PatientItem | null>(null);

  const [services, setServices] = useState<ServiceItem[]>([]);
  const [serviceSearch, setServiceSearch] = useState("");
  const [debouncedServiceSearch, setDebouncedServiceSearch] = useState("");
  const [loadingServices, setLoadingServices] = useState(false);
  const [servicesError, setServicesError] = useState("");

  const [cart, setCart] = useState<CartItem[]>([]);

  const [records, setRecords] = useState<MedicalRecordItem[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [recordsError, setRecordsError] = useState("");
  const [selectedRecordId, setSelectedRecordId] = useState<number | null>(null);

  const [paymentModalVisible, setPaymentModalVisible] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("lunas");
  const [notes, setNotes] = useState("");
  const [modalError, setModalError] = useState("");
  const [saving, setSaving] = useState(false);

  const [successTransaction, setSuccessTransaction] = useState<any>(null);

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
          message: "Halaman kasir hanya dapat dibuka oleh admin.",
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

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedPatientSearch(patientSearch), 300);
    return () => clearTimeout(timer);
  }, [patientSearch]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedServiceSearch(serviceSearch), 300);
    return () => clearTimeout(timer);
  }, [serviceSearch]);

  const loadPatients = useCallback(async (keyword = "") => {
    setLoadingPatients(true);
    setPatientsError("");

    try {
      const query = keyword ? `?search=${encodeURIComponent(keyword)}` : "";
      const res = await api.get(`/patients${query}`);

      if (res.data.success) {
        setPatients(Array.isArray(res.data.data) ? res.data.data : []);
      } else {
        setPatients([]);
      }
    } catch (error) {
      setPatientsError(getTransactionErrorMessage(error));
      setPatients([]);
    } finally {
      setLoadingPatients(false);
    }
  }, []);

  const loadServices = useCallback(async (keyword = "") => {
    setLoadingServices(true);
    setServicesError("");

    try {
      const query = keyword ? `?search=${encodeURIComponent(keyword)}` : "";
      const res = await api.get(`/services${query}`);
      const list = Array.isArray(res.data.data) ? res.data.data : [];
      setServices(list.filter((item: ServiceItem) => item.is_active !== false));
    } catch (error) {
      setServicesError(getTransactionErrorMessage(error));
      setServices([]);
    } finally {
      setLoadingServices(false);
    }
  }, []);

  const loadRecords = useCallback(async (patientId: number) => {
    setLoadingRecords(true);
    setRecordsError("");

    try {
      const res = await getPatientMedicalRecords(patientId);
      const list = Array.isArray(res)
        ? res
        : Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.timeline)
            ? res.timeline
            : [];
      setRecords(list);
      setSelectedRecordId(null);
    } catch (error: any) {
      setRecordsError(error?.message || "Gagal memuat rekam medis pasien.");
      setRecords([]);
      setSelectedRecordId(null);
    } finally {
      setLoadingRecords(false);
    }
  }, []);

  useEffect(() => {
    if (!roleChecked || role !== "admin") return;
    loadPatients(debouncedPatientSearch);
  }, [roleChecked, role, debouncedPatientSearch, loadPatients]);

  useEffect(() => {
    if (!roleChecked || role !== "admin") return;
    loadServices(debouncedServiceSearch);
  }, [roleChecked, role, debouncedServiceSearch, loadServices]);

  useEffect(() => {
    if (!selectedPatient) {
      setRecords([]);
      setSelectedRecordId(null);
      setRecordsError("");
      return;
    }

    loadRecords(selectedPatient.id);
  }, [selectedPatient, loadRecords]);

  const handleSelectPatient = (patient: PatientItem) => {
    setSelectedPatient(patient);
  };

  const handleChangePatient = () => {
    setSelectedPatient(null);
    setRecords([]);
    setSelectedRecordId(null);
    setRecordsError("");
  };

  const addService = (service: ServiceItem) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.service.id === service.id);

      if (existing) {
        return prev.map((item) =>
          item.service.id === service.id
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }

      return [...prev, { service, quantity: 1, manualPrice: "" }];
    });
  };

  const setManualPrice = (serviceId: number, value: string) => {
    setCart((prev) =>
      prev.map((item) =>
        item.service.id === serviceId
          ? { ...item, manualPrice: normalizeManualPrice(value) }
          : item,
      ),
    );
  };

  const changeQuantity = (serviceId: number, delta: number) => {
    setCart((prev) =>
      prev.map((item) =>
        item.service.id === serviceId
          ? { ...item, quantity: Math.max(1, item.quantity + delta) }
          : item,
      ),
    );
  };

  const removeService = (serviceId: number) => {
    setCart((prev) => prev.filter((item) => item.service.id !== serviceId));
  };

  const incompleteItems = cart.filter(
    (item) => isRelativeService(item.service) && getItemPrice(item) <= 0,
  );
  const cartTotal = cart.reduce(
    (sum, item) => sum + getItemSubtotal(item),
    0,
  );
  const canSubmitCart =
    cart.length > 0 && incompleteItems.length === 0 && cartTotal > 0;
  const cartWarning = incompleteItems.length > 0
    ? `${incompleteItems.length} layanan harga relatif belum diisi harganya.`
    : cartTotal <= 0
      ? "Total transaksi harus lebih dari 0."
      : "";

  const openPaymentModal = () => {
    if (!selectedPatient) {
      setAlert({
        visible: true,
        title: "Pasien Belum Dipilih",
        message: "Pilih pasien terlebih dahulu sebelum membuat transaksi.",
        type: "error",
      });
      return;
    }

    if (cart.length === 0) {
      setAlert({
        visible: true,
        title: "Keranjang Kosong",
        message: "Minimal satu item layanan wajib dipilih.",
        type: "error",
      });
      return;
    }

    if (incompleteItems.length > 0) {
      setAlert({
        visible: true,
        title: "Harga Relatif Belum Diisi",
        message: `Isi harga lebih dari 0 untuk ${incompleteItems
          .map((item) => item.service.name)
          .join(", ")} sebelum menyimpan transaksi.`,
        type: "error",
      });
      return;
    }

    if (cartTotal <= 0) {
      setAlert({
        visible: true,
        title: "Total Tidak Valid",
        message: "Total transaksi harus lebih dari 0.",
        type: "error",
      });
      return;
    }

    setModalError("");
    setPaymentModalVisible(true);
  };

  const closePaymentModal = () => {
    if (saving) return;
    setPaymentModalVisible(false);
    setModalError("");
  };

  const handleConfirmPayment = async () => {
    if (saving) return;

    if (!selectedPatient) {
      setModalError("Pasien wajib dipilih.");
      return;
    }

    if (cart.length === 0) {
      setModalError("Minimal satu item layanan wajib dipilih.");
      return;
    }

    if (incompleteItems.length > 0) {
      setModalError(cartWarning);
      return;
    }

    if (cartTotal <= 0) {
      setModalError(cartWarning);
      return;
    }

    setSaving(true);
    setModalError("");

    try {
      const res = await createTransaction({
        patient_id: selectedPatient.id,
        medical_record_id: selectedRecordId,
        payment_status: paymentStatus,
        notes: notes.trim() ? notes.trim() : null,
        items: cart.map((item) => {
          const base = {
            service_id: item.service.id,
            quantity: item.quantity,
          };

          return isRelativeService(item.service)
            ? { ...base, price: getItemPrice(item) }
            : base;
        }),
      });

      setPaymentModalVisible(false);
      setSuccessTransaction(res?.data ?? null);
      setCart([]);
      setNotes("");
      setPaymentStatus("lunas");
      setSelectedRecordId(null);
    } catch (error) {
      setModalError(getTransactionErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const handleFinishSuccess = () => {
    setSuccessTransaction(null);
  };

  const renderErrorBox = (message: string, onRetry: () => void) => (
    <View style={styles.errorBox}>
      <Text style={styles.errorText}>{message}</Text>
      <TouchableOpacity style={styles.retryBtn} onPress={onRetry}>
        <Text style={styles.retryText}>Coba lagi</Text>
      </TouchableOpacity>
    </View>
  );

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
            <Text style={styles.headerTitle}>Kasir / Transaksi</Text>
          </View>
        )}

        <KeyboardAvoidingView
          style={{ flex: 1, width: '100%' }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={
              isDesktop
                ? {
                    flex: 1,
                    width: '100%',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    paddingTop: 20,
                  }
                : { flex: 1, width: '100%' }
            }
          >
            {/* Kolom Kiri (63% di Desktop): 1. Pasien, 2. Layanan, 3. Keranjang, 4. Rekam Medis */}
            <View style={isDesktop ? { width: '63%', height: '100%' } : { flex: 1 }}>
              <ScrollView
                contentContainerStyle={[
                  styles.scroll,
                  isDesktop && { padding: 0, paddingBottom: 40, maxWidth: '100%', width: '100%' },
                ]}
                keyboardShouldPersistTaps="handled"
              >
                {/* 1. Pilih pasien */}
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>1. Pilih Pasien</Text>

                  {selectedPatient ? (
                    <View style={styles.selectedPatientCard}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {getSpeciesEmoji(selectedPatient.species)}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.selectedPatientName}>
                          {selectedPatient.name}
                        </Text>
                        <Text style={styles.selectedPatientMeta}>
                          {selectedPatient.species || 'Hewan'}
                        </Text>
                        <Text style={styles.selectedPatientOwner}>
                          Pemilik: {selectedPatient.owner?.name || '-'}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.changeBtn}
                        onPress={handleChangePatient}
                      >
                        <Text style={styles.changeBtnText}>Ganti</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <>
                      <View style={styles.searchWrap}>
                        <Text style={styles.searchIcon}>🔍</Text>
                        <TextInput
                          style={styles.searchInput}
                          value={patientSearch}
                          onChangeText={setPatientSearch}
                          placeholder="Cari nama hewan..."
                          placeholderTextColor="#9CA3AF"
                        />
                        {patientSearch.length > 0 && (
                          <TouchableOpacity
                            onPress={() => setPatientSearch('')}
                            style={styles.clearBtn}
                          >
                            <Text style={styles.clearIcon}>✕</Text>
                          </TouchableOpacity>
                        )}
                      </View>

                      {loadingPatients ? (
                        <ActivityIndicator color="#0D9488" style={{ marginVertical: 12 }} />
                      ) : patientsError ? (
                        renderErrorBox(patientsError, () =>
                          loadPatients(debouncedPatientSearch),
                        )
                      ) : patients.length === 0 ? (
                        <Text style={styles.emptyText}>Data pasien tidak ditemukan.</Text>
                      ) : (
                        <View style={styles.listWrap}>
                          {patients.map((patient) => (
                            <TouchableOpacity
                              key={patient.id}
                              style={styles.patientCard}
                              onPress={() => handleSelectPatient(patient)}
                            >
                              <View style={styles.avatar}>
                                <Text style={styles.avatarText}>
                                  {getSpeciesEmoji(patient.species)}
                                </Text>
                              </View>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.patientName}>{patient.name}</Text>
                                <Text style={styles.patientMeta}>
                                  {patient.species || 'Hewan'} • Pemilik:{' '}
                                  {patient.owner?.name || '-'}
                                </Text>
                              </View>
                              <Text style={styles.pickText}>Pilih</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}
                    </>
                  )}
                </View>

                {/* 2. Pilih layanan */}
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>2. Tambah Layanan</Text>

                  <View style={styles.searchWrap}>
                    <Text style={styles.searchIcon}>🔍</Text>
                    <TextInput
                      style={styles.searchInput}
                      value={serviceSearch}
                      onChangeText={setServiceSearch}
                      placeholder="Cari nama layanan..."
                      placeholderTextColor="#9CA3AF"
                    />
                    {serviceSearch.length > 0 && (
                      <TouchableOpacity
                        onPress={() => setServiceSearch('')}
                        style={styles.clearBtn}
                      >
                        <Text style={styles.clearIcon}>✕</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {loadingServices ? (
                    <ActivityIndicator color="#0D9488" style={{ marginVertical: 12 }} />
                  ) : servicesError ? (
                    renderErrorBox(servicesError, () =>
                      loadServices(debouncedServiceSearch),
                    )
                  ) : services.length === 0 ? (
                    <Text style={styles.emptyText}>Layanan aktif tidak ditemukan.</Text>
                  ) : (
                    <View style={styles.listWrap}>
                      {services.map((service) => {
                        const inCart = cart.find(
                          (item) => item.service.id === service.id,
                        );

                        return (
                          <TouchableOpacity
                            key={service.id}
                            style={styles.serviceCard}
                            onPress={() => addService(service)}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={styles.serviceName}>{service.name}</Text>
                              {isRelativeService(service) ? (
                                <Text style={styles.servicePriceRelative}>
                                  Harga relatif — isi saat transaksi
                                </Text>
                              ) : (
                                <Text style={styles.servicePrice}>
                                  {formatRupiah(service.price)}
                                </Text>
                              )}
                              {service.description ? (
                                <Text style={styles.serviceDesc} numberOfLines={1}>
                                  {service.description}
                                </Text>
                              ) : null}
                            </View>
                            <View style={styles.addBtn}>
                              <Text style={styles.addBtnText}>
                                {inCart ? `+${inCart.quantity}` : '+ Tambah'}
                              </Text>
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                </View>

                {/* 3. Keranjang */}
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>3. Keranjang</Text>

                  {cart.length === 0 ? (
                    <View style={styles.emptyCart}>
                      <Text style={styles.emptyCartIcon}>🧾</Text>
                      <Text style={styles.emptyText}>
                        Keranjang masih kosong. Tambahkan layanan terlebih dahulu.
                      </Text>
                    </View>
                  ) : (
                    <>
                      {cart.map((item) => {
                        const relative = isRelativeService(item.service);
                        const incomplete = relative && getItemPrice(item) <= 0;

                        return (
                          <View
                            key={item.service.id}
                            style={[
                              styles.cartItem,
                              incomplete && styles.cartItemIncomplete,
                            ]}
                          >
                            <View style={{ flex: 1 }}>
                              <Text
                                style={[
                                  styles.cartName,
                                  incomplete && styles.cartNameIncomplete,
                                ]}
                              >
                                {item.service.name}
                              </Text>
                              {relative ? (
                                <View style={styles.manualPriceWrap}>
                                  <Text style={styles.manualPriceLabel}>
                                    Harga (Rp)
                                  </Text>
                                  <TextInput
                                    style={[
                                      styles.manualPriceInput,
                                      incomplete && styles.manualPriceInputError,
                                    ]}
                                    value={
                                      item.manualPrice
                                        ? formatRupiah(
                                            normalizeManualPrice(item.manualPrice),
                                          )
                                        : ''
                                    }
                                    onChangeText={(text) =>
                                      setManualPrice(item.service.id, text)
                                    }
                                    keyboardType="numeric"
                                    placeholder="Belum diisi"
                                    placeholderTextColor="#DC2626"
                                    maxLength={15}
                                  />
                                  <Text
                                    style={[
                                      styles.cartPrice,
                                      incomplete
                                        ? styles.cartPriceIncomplete
                                        : undefined,
                                    ]}
                                  >
                                    {incomplete
                                      ? 'Belum lengkap'
                                      : `Subtotal ${formatRupiah(getItemSubtotal(item))}`}
                                  </Text>
                                </View>
                              ) : (
                                <Text style={styles.cartPrice}>
                                  {formatRupiah(getItemSubtotal(item))}
                                </Text>
                              )}
                            </View>

                            <View style={styles.stepper}>
                              <TouchableOpacity
                                style={styles.stepBtn}
                                onPress={() => changeQuantity(item.service.id, -1)}
                              >
                                <Text style={styles.stepBtnText}>−</Text>
                              </TouchableOpacity>
                              <Text style={styles.stepValue}>{item.quantity}</Text>
                              <TouchableOpacity
                                style={styles.stepBtn}
                                onPress={() => changeQuantity(item.service.id, 1)}
                              >
                                <Text style={styles.stepBtnText}>+</Text>
                              </TouchableOpacity>
                            </View>

                            <TouchableOpacity
                              style={styles.removeBtn}
                              onPress={() => removeService(item.service.id)}
                            >
                              <Text style={styles.removeText}>Hapus</Text>
                            </TouchableOpacity>
                          </View>
                        );
                      })}

                      <View style={styles.totalRow}>
                        <Text style={styles.totalLabel}>Total</Text>
                        <Text
                          style={[
                            styles.totalValue,
                            !canSubmitCart && styles.totalValueIncomplete,
                          ]}
                        >
                          {incompleteItems.length > 0
                            ? 'Belum lengkap'
                            : formatRupiah(cartTotal)}
                        </Text>
                      </View>
                      {cartWarning ? (
                        <Text style={styles.cartWarning}>{cartWarning}</Text>
                      ) : null}
                      <Text style={styles.totalHint}>
                        Total final dihitung ulang oleh server. Harga layanan relatif
                        memakai nominal yang Anda isi.
                      </Text>
                    </>
                  )}
                </View>

                {/* 4. Rekam medis opsional */}
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>
                    4. Hubungkan Rekam Medis (Opsional)
                  </Text>

                  {!selectedPatient ? (
                    <Text style={styles.emptyText}>
                      Pilih pasien untuk melihat rekam medisnya.
                    </Text>
                  ) : loadingRecords ? (
                    <ActivityIndicator color="#0D9488" style={{ marginVertical: 12 }} />
                  ) : recordsError ? (
                    renderErrorBox(recordsError, () =>
                      loadRecords(selectedPatient.id),
                    )
                  ) : records.length === 0 ? (
                    <View style={styles.infoBox}>
                      <Text style={styles.infoText}>
                        Belum ada rekam medis. Transaksi tetap boleh dilanjutkan tanpa
                        rekam medis.
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.recordList}>
                      <TouchableOpacity
                        style={[
                          styles.recordChip,
                          selectedRecordId === null && styles.recordChipActive,
                        ]}
                        onPress={() => setSelectedRecordId(null)}
                      >
                        <Text
                          style={[
                            styles.recordChipTitle,
                            selectedRecordId === null &&
                              styles.recordChipTextActive,
                          ]}
                        >
                          Tanpa rekam medis
                        </Text>
                      </TouchableOpacity>

                      {records.map((record) => {
                        const active = selectedRecordId === record.id;

                        return (
                          <TouchableOpacity
                            key={record.id}
                            style={[
                              styles.recordChip,
                              active && styles.recordChipActive,
                            ]}
                            onPress={() => setSelectedRecordId(record.id)}
                          >
                            <Text
                              style={[
                                styles.recordChipTitle,
                                active && styles.recordChipTextActive,
                              ]}
                            >
                              {formatDate(record.created_at)}
                            </Text>
                            <Text
                              style={[
                                styles.recordChipSub,
                                active && styles.recordChipTextActive,
                              ]}
                              numberOfLines={1}
                            >
                              {summarizeAssessment(record.assessment)}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                </View>
              </ScrollView>
            </View>

            {/* Kolom Kanan (35% di Desktop) / Bottom Bar (Mobile): Ringkasan Pembayaran */}
            <View style={isDesktop ? { width: '35%' } : undefined}>
              <View
                style={
                  isDesktop
                    ? {
                        width: '100%',
                        flexDirection: 'column',
                        gap: 16,
                        borderWidth: 1,
                        borderColor: '#E5E7EB',
                        borderRadius: 16,
                        padding: 24,
                        backgroundColor: '#FFFFFF',
                        shadowColor: '#000',
                        shadowOpacity: 0.04,
                        shadowRadius: 10,
                      }
                    : styles.bottomBar
                }
              >
                <View style={isDesktop ? { width: '100%' } : { flex: 1 }}>
                  <Text style={styles.bottomLabel}>Total transaksi</Text>
                  <Text
                    style={[
                      styles.bottomTotal,
                      !canSubmitCart && styles.totalValueIncomplete,
                    ]}
                  >
                    {incompleteItems.length > 0
                      ? 'Belum lengkap'
                      : formatRupiah(cartTotal)}
                  </Text>
                  {cartWarning ? (
                    <Text style={styles.bottomWarning}>{cartWarning}</Text>
                  ) : null}
                </View>

                <TouchableOpacity
                  style={[
                    styles.payBtn,
                    !canSubmitCart && styles.payBtnDisabled,
                    isDesktop && {
                      width: '100%',
                      alignItems: 'center',
                      justifyContent: 'center',
                    },
                  ]}
                  onPress={openPaymentModal}
                  disabled={!canSubmitCart}
                >
                  <Text style={styles.payBtnText}>Bayar / Simpan</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>

      {/* Modal pembayaran */}
      <Modal
        visible={paymentModalVisible}
        transparent
        animationType="slide"
        onRequestClose={closePaymentModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Modal Pembayaran</Text>
            <Text style={styles.modalSubtitle}>
              Periksa ringkasan transaksi sebelum menyimpan.
            </Text>

            <ScrollView style={{ maxHeight: 220 }}>
              {cart.map((item) => {
                const incomplete =
                  isRelativeService(item.service) && getItemPrice(item) <= 0;

                return (
                  <View key={item.service.id} style={styles.summaryRow}>
                    <Text style={styles.summaryName} numberOfLines={1}>
                      {item.service.name} × {item.quantity}
                    </Text>
                    <Text style={[styles.summaryPrice, incomplete && styles.cartPriceIncomplete]}>
                      {incomplete
                        ? "Belum diisi"
                        : formatRupiah(getItemSubtotal(item))}
                    </Text>
                  </View>
                );
              })}
            </ScrollView>

            <View style={styles.summaryTotalRow}>
              <Text style={styles.summaryTotalLabel}>Total</Text>
              <Text style={styles.summaryTotalValue}>
                {formatRupiah(cartTotal)}
              </Text>
            </View>

            <Text style={styles.fieldLabel}>Status pembayaran</Text>
            <View style={styles.statusRow}>
              <TouchableOpacity
                style={[
                  styles.statusBtn,
                  paymentStatus === "lunas" && styles.statusBtnActive,
                ]}
                onPress={() => setPaymentStatus("lunas")}
              >
                <Text
                  style={[
                    styles.statusBtnText,
                    paymentStatus === "lunas" && styles.statusBtnTextActive,
                  ]}
                >
                  Lunas
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.statusBtn,
                  paymentStatus === "belum" && styles.statusBtnActive,
                ]}
                onPress={() => setPaymentStatus("belum")}
              >
                <Text
                  style={[
                    styles.statusBtnText,
                    paymentStatus === "belum" && styles.statusBtnTextActive,
                  ]}
                >
                  Belum
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Catatan (opsional)</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={notes}
              onChangeText={setNotes}
              placeholder="Catatan tambahan transaksi..."
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={3}
              maxLength={255}
            />

            {!canSubmitCart ? (
              <Text style={styles.modalError}>{cartWarning || "Periksa kembali keranjang."}</Text>
            ) : null}
            {modalError ? <Text style={styles.modalError}>{modalError}</Text> : null}

            <View style={styles.modalButtonRow}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnGhost]}
                onPress={closePaymentModal}
                disabled={saving}
              >
                <Text style={styles.modalBtnGhostText}>Batal</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modalBtn,
                  styles.modalBtnPrimary,
                  (!canSubmitCart || saving) && styles.btnDisabled,
                ]}
                onPress={handleConfirmPayment}
                disabled={!canSubmitCart || saving}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalBtnPrimaryText}>Konfirmasi</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal sukses transaksi */}
      <Modal visible={!!successTransaction} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.successIcon}>✅</Text>
            <Text style={styles.modalTitle}>
              {successTransaction?.payment_status === "lunas"
                ? "Transaksi Lunas"
                : "Transaksi Berhasil"}
            </Text>
            <Text style={styles.modalSubtitle}>
              {successTransaction?.payment_status === "lunas"
                ? "Pembayaran berhasil disimpan."
                : "Transaksi tersimpan dengan status belum lunas."}
            </Text>

            <View style={styles.successSummary}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryName}>Pasien</Text>
                <Text style={styles.summaryPrice}>
                  {successTransaction?.patient?.name || selectedPatient?.name || "-"}
                </Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryName}>Total</Text>
                <Text style={styles.summaryTotalValue}>
                  {formatRupiah(successTransaction?.total_amount)}
                </Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryName}>Status</Text>
                <Text style={styles.summaryPrice}>
                  {successTransaction?.payment_status === "lunas"
                    ? "Lunas"
                    : "Belum Lunas"}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.modalBtn, styles.modalBtnPrimary]}
              onPress={handleFinishSuccess}
            >
              <Text style={styles.modalBtnPrimaryText}>Selesai</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <CustomAlert
        visible={alert.visible}
        title={alert.title}
        message={alert.message}
        type={alert.type}
        loading={alert.loading}
        onClose={closeAlert}
        onConfirm={alert.onConfirm}
      />          </ResponsiveContainer>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FAFAFA" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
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
  scroll: { padding: 24, paddingBottom: 120, maxWidth: 800, width: "100%", alignSelf: "center" },
  section: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#F3F4F6",
    padding: 16,
    marginBottom: 16,
  },
  sectionTitle: { fontSize: 16, fontWeight: "bold", color: "#111827", marginBottom: 12 },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  searchIcon: { fontSize: 13, marginRight: 8, color: "#9CA3AF" },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 14, color: "#111827" },
  clearBtn: { padding: 8 },
  clearIcon: { fontSize: 13, color: "#9CA3AF", fontWeight: "bold" },
  listWrap: { gap: 8 },
  patientCard: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 12,
    backgroundColor: "#FFFFFF",
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#E6F4F1",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  avatarText: { fontSize: 22 },
  patientName: { fontSize: 14, fontWeight: "700", color: "#111827" },
  patientMeta: { fontSize: 12, color: "#6B7280", marginTop: 2 },
  pickText: { fontSize: 12, fontWeight: "700", color: "#0D9488", marginLeft: 8 },
  selectedPatientCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#E6F4F1",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#CCFBF1",
  },
  selectedPatientName: { fontSize: 15, fontWeight: "800", color: "#111827" },
  selectedPatientMeta: { fontSize: 12, color: "#4B5563", marginTop: 2 },
  selectedPatientOwner: { fontSize: 12, color: "#0F766E", marginTop: 2, fontWeight: "600" },
  changeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#0D9488",
  },
  changeBtnText: { fontSize: 12, fontWeight: "700", color: "#0D9488" },
  serviceCard: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 12,
    backgroundColor: "#FFFFFF",
  },
  serviceName: { fontSize: 14, fontWeight: "700", color: "#111827" },
  servicePrice: { fontSize: 13, fontWeight: "700", color: "#0D9488", marginTop: 2 },
  servicePriceRelative: { fontSize: 12, fontWeight: "700", color: "#B45309", marginTop: 2 },
  serviceDesc: { fontSize: 11, color: "#6B7280", marginTop: 2 },
  addBtn: {
    marginLeft: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#E6F4F1",
  },
  addBtnText: { fontSize: 12, fontWeight: "700", color: "#0F766E" },
  emptyCart: { alignItems: "center", paddingVertical: 20 },
  emptyCartIcon: { fontSize: 32, marginBottom: 8 },
  emptyText: { fontSize: 13, color: "#9CA3AF", fontStyle: "italic", textAlign: "center" },
  cartItem: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
    paddingVertical: 12,
    gap: 8,
  },
  cartItemIncomplete: { borderWidth: 1, borderColor: "#FCA5A5", borderRadius: 10 },
  cartName: { fontSize: 14, fontWeight: "700", color: "#111827" },
  cartNameIncomplete: { color: "#B91C1C" },
  cartPrice: { fontSize: 12, color: "#0D9488", fontWeight: "600", marginTop: 2 },
  cartPriceIncomplete: { color: "#B91C1C" },
  manualPriceWrap: { marginTop: 6 },
  manualPriceLabel: { fontSize: 11, fontWeight: "700", color: "#6B7280" },
  manualPriceInput: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13,
    color: "#111827",
    marginTop: 4,
    minWidth: 150,
  },
  manualPriceInputError: { borderColor: "#EF4444", backgroundColor: "#FEF2F2" },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
  },
  stepBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  stepBtnText: { fontSize: 15, fontWeight: "bold", color: "#0D9488" },
  stepValue: { minWidth: 26, textAlign: "center", fontSize: 13, fontWeight: "700", color: "#111827" },
  removeBtn: { paddingHorizontal: 8, paddingVertical: 6 },
  removeText: { fontSize: 12, fontWeight: "700", color: "#EF4444" },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },
  totalLabel: { fontSize: 14, fontWeight: "700", color: "#374151" },
  totalValue: { fontSize: 18, fontWeight: "900", color: "#0D9488" },
  totalValueIncomplete: { color: "#B91C1C", fontSize: 15 },
  totalHint: { fontSize: 11, color: "#9CA3AF", marginTop: 6 },
  cartWarning: { fontSize: 12, color: "#B91C1C", marginTop: 6 },
  infoBox: {
    backgroundColor: "#F0FDFA",
    borderWidth: 1,
    borderColor: "#CCFBF1",
    borderRadius: 12,
    padding: 12,
  },
  infoText: { fontSize: 12, color: "#0F766E", lineHeight: 18 },
  recordList: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  recordChip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    maxWidth: 280,
  },
  recordChipActive: { backgroundColor: "#0D9488", borderColor: "#0D9488" },
  recordChipTitle: { fontSize: 13, color: "#374151", fontWeight: "600" },
  recordChipSub: { fontSize: 11, color: "#6B7280", marginTop: 2 },
  recordChipTextActive: { color: "#FFFFFF" },
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 24,
    paddingVertical: 16,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },
  bottomLabel: { fontSize: 12, color: "#6B7280" },
  bottomTotal: { fontSize: 18, fontWeight: "900", color: "#0D9488", marginTop: 2 },
  bottomWarning: { fontSize: 10, color: "#B91C1C", marginTop: 2 },
  payBtn: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: "#0D9488",
  },
  payBtnDisabled: { backgroundColor: "#D1D5DB" },
  payBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  errorBox: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 12,
    padding: 12,
    marginVertical: 8,
  },
  errorText: { fontSize: 12, color: "#B91C1C", marginBottom: 8 },
  retryBtn: { alignSelf: "flex-start" },
  retryText: { fontSize: 12, fontWeight: "700", color: "#0D9488" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    width: "100%",
    maxWidth: 460,
    borderRadius: 20,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 10,
  },
  modalTitle: { fontSize: 18, fontWeight: "800", color: "#111827", marginBottom: 6 },
  modalSubtitle: { fontSize: 13, color: "#6B7280", marginBottom: 14, lineHeight: 19 },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    paddingVertical: 6,
  },
  summaryName: { flex: 1, fontSize: 13, color: "#374151" },
  summaryPrice: { fontSize: 13, fontWeight: "600", color: "#111827" },
  summaryTotalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },
  summaryTotalLabel: { fontSize: 14, fontWeight: "700", color: "#374151" },
  summaryTotalValue: { fontSize: 17, fontWeight: "900", color: "#0D9488" },
  fieldLabel: { fontSize: 13, fontWeight: "600", color: "#374151", marginTop: 12, marginBottom: 8 },
  statusRow: { flexDirection: "row", gap: 10 },
  statusBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
  },
  statusBtnActive: { backgroundColor: "#0D9488", borderColor: "#0D9488" },
  statusBtnText: { fontSize: 14, fontWeight: "700", color: "#374151" },
  statusBtnTextActive: { color: "#FFFFFF" },
  input: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: "#111827",
  },
  textArea: { minHeight: 76, textAlignVertical: "top" },
  modalError: {
    marginTop: 12,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 10,
    padding: 10,
    fontSize: 12,
    color: "#B91C1C",
  },
  modalButtonRow: { flexDirection: "row", gap: 12, marginTop: 18 },
  modalBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBtnGhost: { backgroundColor: "#F3F4F6" },
  modalBtnGhostText: { fontSize: 14, fontWeight: "700", color: "#374151" },
  modalBtnPrimary: { backgroundColor: "#0D9488" },
  modalBtnPrimaryText: { fontSize: 14, fontWeight: "700", color: "#FFFFFF" },
  btnDisabled: { opacity: 0.6 },
  successIcon: { fontSize: 44, textAlign: "center", marginBottom: 8 },
  successSummary: {
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 6,
  },
});
