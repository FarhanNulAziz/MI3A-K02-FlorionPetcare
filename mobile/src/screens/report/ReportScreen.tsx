import React, { useCallback, useEffect, useState } from "react";
import ResponsiveContainer from '../../components/ResponsiveContainer';
import {
  useWindowDimensions,
  ActivityIndicator,
  Alert,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from "expo-router";
import DateTimePicker, { DateTimePickerEvent } from "@react-native-community/datetimepicker";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system/legacy";
import * as XLSX from "xlsx";

import { getUser } from "../../utils/storage";
import {
  getLoginLogs,
  getVisitReport,
  VisitReportParams,
} from "../../services/reportServices";

interface Visit {
  id: number;
  patient_name: string | null;
  doctor_name: string | null;
  visit_date: string;
}

interface PersonItem {
  id: number;
  name: string;
}

interface VisitReportData {
  total_visits: number;
  patients: PersonItem[];
  doctors: PersonItem[];
  visits: Visit[];
}

interface LoginLogItem {
  id: number;
  user_id: number;
  name: string;
  email: string;
  role: string;
  ip_address?: string | null;
  logged_in_at: string;
}

type RoleFilter = "semua" | "pemilik" | "dokter" | "paramedik" | "admin";

const ROLE_CHIPS: Array<{ value: RoleFilter; label: string }> = [
  { value: "semua", label: "Semua" },
  { value: "pemilik", label: "Pemilik" },
  { value: "dokter", label: "Dokter" },
  { value: "paramedik", label: "Paramedik" },
  { value: "admin", label: "Admin" },
];

const EMPTY_VISIT_REPORT: VisitReportData = {
  total_visits: 0,
  patients: [],
  doctors: [],
  visits: [],
};

export default function ReportScreen() {
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width >= 900;
  const router = useRouter();

  const formatDateValue = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const today = new Date();
  const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);

  const [roleChecked, setRoleChecked] = useState(false);
  const [isAllowed, setIsAllowed] = useState(false);

  const [startDate, setStartDate] = useState(formatDateValue(firstDay));
  const [endDate, setEndDate] = useState(formatDateValue(today));
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  const [roleFilter, setRoleFilter] = useState<RoleFilter>("semua");
  const [report, setReport] = useState<VisitReportData>(EMPTY_VISIT_REPORT);
  const [loginLogs, setLoginLogs] = useState<LoginLogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [emrWarning, setEmrWarning] = useState("");

  const onChangeStartDate = (_event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === "android") setShowStartPicker(false);
    if (selectedDate) setStartDate(formatDateValue(selectedDate));
  };

  const onChangeEndDate = (_event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === "android") setShowEndPicker(false);
    if (selectedDate) setEndDate(formatDateValue(selectedDate));
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  };

  useEffect(() => {
    const checkRole = async () => {
      try {
        const user = await getUser();
        const userRole = String(user?.role || "").toLowerCase();
        setIsAllowed(userRole === "admin" || userRole === "manajer");
      } catch {
        setIsAllowed(false);
      } finally {
        setRoleChecked(true);
      }
    };

    checkRole();
  }, []);

  const formatDate = (value: string) => {
    if (!value) return "-";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  };

  const formatDateTime = (value: string) => {
    if (!value) return "-";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getRoleBadgeStyle = (role: string) => {
    switch (role.toLowerCase()) {
      case "admin":
        return { bg: "#FEE2E2", text: "#B91C1C" };
      case "dokter":
        return { bg: "#CCFBF1", text: "#0F766E" };
      case "paramedik":
        return { bg: "#DBEAFE", text: "#1D4ED8" };
      default:
        return { bg: "#FEF3C7", text: "#B45309" };
    }
  };

  const loadReport = useCallback(
    async (selectedRole: RoleFilter = roleFilter) => {
      if (!startDate || !endDate) {
        Alert.alert("Perhatian", "Tanggal mulai dan tanggal akhir wajib diisi.");
        return;
      }

      const datePattern = /^\d{4}-\d{2}-\d{2}$/;
      if (!datePattern.test(startDate) || !datePattern.test(endDate)) {
        Alert.alert("Format tanggal salah", "Gunakan format YYYY-MM-DD.");
        return;
      }

      if (startDate > endDate) {
        Alert.alert(
          "Rentang tanggal salah",
          "Tanggal mulai tidak boleh melewati tanggal akhir."
        );
        return;
      }

      setLoading(true);
      setError("");
      setEmrWarning("");

      try {
        const logsRes = await getLoginLogs({
          start_date: startDate,
          end_date: endDate,
          role: selectedRole,
        });
        setLoginLogs(Array.isArray(logsRes?.data) ? logsRes.data : []);
      } catch (err: any) {
        setLoginLogs([]);
        setError(
          err?.response?.data?.message || "Gagal memuat log aktivitas login."
        );
      }

      try {
        const params: VisitReportParams = {
          start_date: startDate,
          end_date: endDate,
        };
        const visitRes = await getVisitReport(params);
        const rawData = visitRes?.data ?? {};
        const parsedVisits = Array.isArray(rawData.visits) ? rawData.visits : [];
        const parsedTotalVisits =
          rawData.total_visits !== undefined && rawData.total_visits !== null
            ? Number(rawData.total_visits)
            : parsedVisits.length;

        setReport({
          total_visits: Number.isNaN(parsedTotalVisits) ? 0 : parsedTotalVisits,
          patients: Array.isArray(rawData.patients) ? rawData.patients : [],
          doctors: Array.isArray(rawData.doctors) ? rawData.doctors : [],
          visits: parsedVisits,
        });
      } catch (err: any) {
        setReport(EMPTY_VISIT_REPORT);
        setEmrWarning(
          err?.response?.data?.message || "Layanan rekam medis tidak tersedia"
        );
      } finally {
        setLoading(false);
      }
    },
    [startDate, endDate, roleFilter]
  );

  useEffect(() => {
    if (roleChecked && isAllowed) {
      loadReport();
    }
  }, [roleChecked, isAllowed, loadReport]);

  const handleRoleChipPress = (role: RoleFilter) => {
    setRoleFilter(role);
    loadReport(role);
  };

  const patientsList = report.patients;
  const doctorsList = report.doctors;
  const visitsList = report.visits;
  const totalVisits = report.total_visits;

  const exportPDF = async () => {
    const hasVisits = totalVisits > 0 || visitsList.length > 0;
    const hasLogs = loginLogs.length > 0;
    if (!hasVisits && !hasLogs) return;

    try {
      const escapeHTML = (value: string) =>
        value.replace(/[&<>"']/g, (char) => {
          const entities: Record<string, string> = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          };
          return entities[char];
        });

      const patientRows = patientsList
        .map(
          (patient, idx) => `
            <tr>
              <td>${idx + 1}</td>
              <td>${escapeHTML(patient.name)}</td>
            </tr>
          `
        )
        .join("");

      const doctorRows = doctorsList
        .map(
          (doctor, idx) => `
            <tr>
              <td>${idx + 1}</td>
              <td>${escapeHTML(doctor.name)}</td>
            </tr>
          `
        )
        .join("");

      const visitRows = visitsList
        .map(
          (visit) => `
            <tr>
              <td>${escapeHTML(visit.patient_name || "Pasien")}</td>
              <td>${escapeHTML(visit.doctor_name || "-")}</td>
              <td>${formatDate(visit.visit_date)}</td>
            </tr>
          `
        )
        .join("");

      const loginRows = loginLogs
        .map(
          (log, idx) => `
            <tr>
              <td>${idx + 1}</td>
              <td>${escapeHTML(log.name)}</td>
              <td>${escapeHTML(log.email)}</td>
              <td style="text-transform:uppercase;">${escapeHTML(log.role)}</td>
              <td>${formatDateTime(log.logged_in_at)}</td>
            </tr>
          `
        )
        .join("");

      const html = `
        <html>
          <head>
            <meta charset="UTF-8" />
            <style>
              body { font-family: Arial, sans-serif; padding: 24px; color: #111827; }
              h1 { color: #0D9488; margin-bottom: 4px; }
              h2 { margin-top: 22px; font-size: 16px; }
              table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12px; }
              th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
              th { background: #E6FFFB; }
            </style>
          </head>
          <body>
            <h1>Laporan Kunjungan & Log Aktivitas Login</h1>
            <p>Periode: ${startDate} sampai ${endDate}</p>

            <h2>1. Riwayat Kunjungan Medis (Total: ${totalVisits})</h2>
            <table>
              <thead>
                <tr><th>Pasien</th><th>Dokter</th><th>Tanggal</th></tr>
              </thead>
              <tbody>${visitRows || '<tr><td colspan="3">Tidak ada kunjungan medis</td></tr>'}</tbody>
            </table>

            <h2>2. Daftar Pasien (${patientsList.length})</h2>
            <table>
              <thead>
                <tr><th>No</th><th>Nama Pasien</th></tr>
              </thead>
              <tbody>${patientRows || '<tr><td colspan="2">Tidak ada data pasien</td></tr>'}</tbody>
            </table>

            <h2>3. Daftar Dokter (${doctorsList.length})</h2>
            <table>
              <thead>
                <tr><th>No</th><th>Nama Dokter</th></tr>
              </thead>
              <tbody>${doctorRows || '<tr><td colspan="2">Tidak ada data dokter</td></tr>'}</tbody>
            </table>

            <h2>4. Log Aktivitas Login (Total: ${loginLogs.length})</h2>
            <table>
              <thead>
                <tr><th>No</th><th>Nama</th><th>Email</th><th>Role</th><th>Waktu Login</th></tr>
              </thead>
              <tbody>${loginRows || '<tr><td colspan="5">Tidak ada aktivitas login</td></tr>'}</tbody>
            </table>
          </body>
        </html>
      `;

      if (Platform.OS === "web") {
        await Print.printAsync({ html });
      } else {
        const file = await Print.printToFileAsync({ html });
        const fileName = `Laporan_Kunjungan_${startDate}_${endDate}.pdf`;
        const targetUri = `${FileSystem.documentDirectory}${fileName}`;
        await FileSystem.copyAsync({ from: file.uri, to: targetUri });

        if (Platform.OS === "android" && FileSystem.StorageAccessFramework) {
          const permissions = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
          if (permissions.granted) {
            const pdfBase64 = await FileSystem.readAsStringAsync(targetUri, {
              encoding: FileSystem.EncodingType.Base64,
            });
            const destUri = await FileSystem.StorageAccessFramework.createFileAsync(
              permissions.directoryUri,
              fileName,
              "application/pdf"
            );
            await FileSystem.writeAsStringAsync(destUri, pdfBase64, {
              encoding: FileSystem.EncodingType.Base64,
            });
            Alert.alert("Berhasil", `PDF berhasil disimpan ke folder pilihan (${fileName}).`);
            return;
          }
        }

        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(targetUri, {
            UTI: ".pdf",
            mimeType: "application/pdf",
            dialogTitle: "Simpan / Bagikan Laporan Kunjungan PDF",
          });
        } else {
          Alert.alert("Berhasil", `PDF tersimpan di: ${targetUri}`);
        }
      }
    } catch (err) {
      console.error("Export PDF error:", err);
      Alert.alert("Gagal", "Laporan PDF gagal dibuat.");
    }
  };

  const exportExcel = async () => {
    const hasVisits = totalVisits > 0 || visitsList.length > 0;
    const hasLogs = loginLogs.length > 0;
    if (!hasVisits && !hasLogs) return;

    try {
      const workbook = XLSX.utils.book_new();

      const summaryData = [
        ["LAPORAN KUNJUNGAN & AKTIVITAS LOGIN FLORION PETCARE"],
        ["Periode", `${startDate} sampai ${endDate}`],
        ["Total Kunjungan Medis", totalVisits],
        ["Jumlah Pasien", patientsList.length],
        ["Jumlah Dokter", doctorsList.length],
        ["Total Aktivitas Login", loginLogs.length],
      ];

      const visitData = [
        ["No", "Nama Pasien", "Nama Dokter", "Tanggal Kunjungan"],
        ...visitsList.map((visit, index) => [
          index + 1,
          visit.patient_name || "Pasien",
          visit.doctor_name || "-",
          formatDate(visit.visit_date),
        ]),
      ];

      const patientData = [
        ["No", "Nama Pasien"],
        ...patientsList.map((patient, index) => [index + 1, patient.name]),
      ];

      const doctorData = [
        ["No", "Nama Dokter"],
        ...doctorsList.map((doctor, index) => [index + 1, doctor.name]),
      ];

      const loginData = [
        ["No", "Nama", "Email", "Role", "IP Address", "Waktu Login"],
        ...loginLogs.map((log, index) => [
          index + 1,
          log.name,
          log.email,
          log.role.toUpperCase(),
          log.ip_address || "-",
          formatDateTime(log.logged_in_at),
        ]),
      ];

      XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.aoa_to_sheet(summaryData),
        "Ringkasan"
      );
      XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.aoa_to_sheet(visitData),
        "Kunjungan Medis"
      );
      XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.aoa_to_sheet(patientData),
        "Daftar Pasien"
      );
      XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.aoa_to_sheet(doctorData),
        "Daftar Dokter"
      );
      XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.aoa_to_sheet(loginData),
        "Log Login"
      );

      const fileName = `Laporan_Kunjungan_${startDate}_${endDate}.xlsx`;

      if (Platform.OS === "web") {
        XLSX.writeFile(workbook, fileName);
      } else {
        const excelBase64 = XLSX.write(workbook, {
          bookType: "xlsx",
          type: "base64",
        });

        const fileUri = `${FileSystem.documentDirectory}${fileName}`;
        await FileSystem.writeAsStringAsync(fileUri, excelBase64, {
          encoding: FileSystem.EncodingType.Base64,
        });

        if (Platform.OS === "android" && FileSystem.StorageAccessFramework) {
          const permissions = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
          if (permissions.granted) {
            const destUri = await FileSystem.StorageAccessFramework.createFileAsync(
              permissions.directoryUri,
              fileName,
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            );
            await FileSystem.writeAsStringAsync(destUri, excelBase64, {
              encoding: FileSystem.EncodingType.Base64,
            });
            Alert.alert("Berhasil", `Excel berhasil disimpan ke folder pilihan (${fileName}).`);
            return;
          }
        }

        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(fileUri, {
            mimeType:
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            dialogTitle: "Simpan / Bagikan Laporan Kunjungan Excel",
          });
        } else {
          Alert.alert("Berhasil", `Excel tersimpan di: ${fileUri}`);
        }
      }
    } catch (err) {
      console.error("Export Excel error:", err);
      Alert.alert("Gagal", "Laporan Excel gagal dibuat.");
    }
  };

  if (!roleChecked) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#0D9488" />
          <Text style={styles.infoText}>Memeriksa akses...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!isAllowed) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>Akses Ditolak</Text>
          <Text style={styles.infoText}>
            Halaman laporan kunjungan hanya dapat diakses oleh Admin atau Manajer.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ResponsiveContainer maxWidth={1080}>
      {!isDesktop && (
      <View style={styles.topBar}>
        <TouchableOpacity onPress={handleBack} style={styles.backBtn}>
          <Text style={styles.backText}>← Kembali</Text>
        </TouchableOpacity>
        <Text style={styles.topBarTitle}>Laporan Kunjungan & Login</Text>
        <View style={{ width: 65 }} />
      </View>
      )}

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Laporan Kunjungan & Aktivitas</Text>
          <Text style={styles.subtitle}>
            Rekap jumlah kunjungan, pasien, dokter, dan riwayat login pengguna
          </Text>
        </View>

        <View style={styles.filterCard}>
          <Text style={styles.sectionTitle}>Filter Periode & Role</Text>

          <Text style={styles.label}>Filter Role Login</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginBottom: 12 }}
          >
            <View style={{ flexDirection: "row", gap: 8 }}>
              {ROLE_CHIPS.map((chip) => {
                const active = roleFilter === chip.value;
                return (
                  <TouchableOpacity
                    key={chip.value}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => handleRoleChipPress(chip.value)}
                  >
                    <Text
                      style={[styles.chipText, active && styles.chipTextActive]}
                    >
                      {chip.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          <View style={styles.dateRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Tanggal Mulai</Text>
              {Platform.OS === "web" ? (
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  style={{
                    border: "1px solid #E5E7EB",
                    borderRadius: 10,
                    padding: 11,
                    fontSize: 13,
                    marginBottom: 12,
                    color: "#111827",
                    backgroundColor: "#FAFAFA",
                    fontFamily: "inherit",
                  }}
                />
              ) : (
                <>
                  <TouchableOpacity
                    style={styles.input}
                    onPress={() => setShowStartPicker(true)}
                  >
                    <Text style={{ fontSize: 13, color: "#111827" }}>
                      📅 {startDate || "Pilih tanggal mulai"}
                    </Text>
                  </TouchableOpacity>
                  {showStartPicker && (
                    <DateTimePicker
                      value={startDate ? new Date(startDate) : new Date()}
                      mode="date"
                      display="default"
                      onChange={onChangeStartDate}
                    />
                  )}
                </>
              )}
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Tanggal Akhir</Text>
              {Platform.OS === "web" ? (
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  style={{
                    border: "1px solid #E5E7EB",
                    borderRadius: 10,
                    padding: 11,
                    fontSize: 13,
                    marginBottom: 12,
                    color: "#111827",
                    backgroundColor: "#FAFAFA",
                    fontFamily: "inherit",
                  }}
                />
              ) : (
                <>
                  <TouchableOpacity
                    style={styles.input}
                    onPress={() => setShowEndPicker(true)}
                  >
                    <Text style={{ fontSize: 13, color: "#111827" }}>
                      📅 {endDate || "Pilih tanggal akhir"}
                    </Text>
                  </TouchableOpacity>
                  {showEndPicker && (
                    <DateTimePicker
                      value={endDate ? new Date(endDate) : new Date()}
                      mode="date"
                      display="default"
                      onChange={onChangeEndDate}
                    />
                  )}
                </>
              )}
            </View>
          </View>

          <TouchableOpacity
            style={styles.applyBtn}
            onPress={() => loadReport()}
            disabled={loading}
          >
            <Text style={styles.applyBtnText}>
              {loading ? "Memuat..." : "Tampilkan Laporan"}
            </Text>
          </TouchableOpacity>
        </View>

        {loading && (
          <ActivityIndicator
            size="large"
            color="#0D9488"
            style={styles.loader}
          />
        )}

        {!!error && <Text style={styles.errorText}>{error}</Text>}

        {!loading && (
          <>
            <View style={styles.summaryRow}>
              <View style={[styles.summaryCard, { flex: 1 }]}>
                <Text style={styles.summaryLabel}>Jumlah Kunjungan</Text>
                <Text style={styles.summaryNumber}>{totalVisits}</Text>
                <Text style={styles.summaryPeriod}>Catatan SOAP</Text>
              </View>

              <View
                style={[
                  styles.summaryCard,
                  { flex: 1, backgroundColor: "#0F766E" },
                ]}
              >
                <Text style={styles.summaryLabel}>Aktivitas Login</Text>
                <Text style={styles.summaryNumber}>{loginLogs.length}</Text>
                <Text style={styles.summaryPeriod}>
                  {roleFilter === "semua"
                    ? "Semua Role"
                    : roleFilter.toUpperCase()}
                </Text>
              </View>
            </View>

            <View style={styles.entityGrid}>
              <View style={[styles.listCard, { flex: 1, marginBottom: 0 }]}>
                <Text style={styles.sectionTitle}>
                  Daftar Pasien ({patientsList.length})
                </Text>
                {patientsList.length === 0 ? (
                  <Text style={styles.infoText}>
                    Tidak ada pasien pada periode ini.
                  </Text>
                ) : (
                  patientsList.map((patient, index) => (
                    <View key={patient.id} style={styles.entityRow}>
                      <Text style={styles.entityIndex}>{index + 1}.</Text>
                      <Text style={styles.itemName}>{patient.name}</Text>
                    </View>
                  ))
                )}
              </View>

              <View style={[styles.listCard, { flex: 1, marginBottom: 0 }]}>
                <Text style={styles.sectionTitle}>
                  Daftar Dokter ({doctorsList.length})
                </Text>
                {doctorsList.length === 0 ? (
                  <Text style={styles.infoText}>
                    Tidak ada dokter pada periode ini.
                  </Text>
                ) : (
                  doctorsList.map((doctor, index) => (
                    <View key={doctor.id} style={styles.entityRow}>
                      <Text style={styles.entityIndex}>{index + 1}.</Text>
                      <Text style={styles.itemName}>{doctor.name}</Text>
                    </View>
                  ))
                )}
              </View>
            </View>

            <View style={styles.listCard}>
              <Text style={styles.sectionTitle}>
                Riwayat Kunjungan Medis ({totalVisits})
              </Text>

              {emrWarning ? (
                <Text style={styles.warningText}>{emrWarning}</Text>
              ) : totalVisits > 0 || visitsList.length > 0 ? (
                visitsList.map((visit) => (
                  <View key={visit.id} style={styles.visitItem}>
                    <Text style={styles.itemName}>
                      {visit.patient_name || "Pasien"}
                    </Text>
                    <Text style={styles.infoText}>
                      Dokter: {visit.doctor_name || "-"}
                    </Text>
                    <Text style={styles.infoText}>
                      Tanggal: {formatDate(visit.visit_date)}
                    </Text>
                  </View>
                ))
              ) : (
                <Text style={styles.infoText}>
                  Tidak ada kunjungan
                </Text>
              )}
            </View>

            <View style={styles.listCard}>
              <Text style={styles.sectionTitle}>
                Riwayat Login Pengguna ({loginLogs.length})
              </Text>

              {loginLogs.length === 0 ? (
                <Text style={styles.infoText}>
                  Belum ada catatan login pada periode dan role yang dipilih.
                </Text>
              ) : (
                loginLogs.map((log) => {
                  const badge = getRoleBadgeStyle(log.role);
                  return (
                    <View key={log.id} style={styles.visitItem}>
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <Text style={styles.itemName}>{log.name}</Text>
                        <View
                          style={[
                            styles.roleBadge,
                            { backgroundColor: badge.bg },
                          ]}
                        >
                          <Text
                            style={[styles.roleBadgeText, { color: badge.text }]}
                          >
                            {log.role.toUpperCase()}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.infoText}>{log.email}</Text>
                      <Text style={styles.infoText}>
                        Login: {formatDateTime(log.logged_in_at)}
                        {log.ip_address ? ` • IP: ${log.ip_address}` : ""}
                      </Text>
                    </View>
                  );
                })
              )}
            </View>

            {(loginLogs.length > 0 || totalVisits > 0 || visitsList.length > 0) && (
              <View style={styles.exportCard}>
                <Text style={styles.sectionTitle}>Ekspor Laporan</Text>
                <Text style={styles.infoText}>
                  Unduh laporan kunjungan, pasien, dokter & log aktivitas login dalam format PDF atau Excel.
                </Text>

                <TouchableOpacity style={styles.pdfBtn} onPress={exportPDF}>
                  <Text style={styles.exportBtnText}>📄 Ekspor PDF</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.excelBtn} onPress={exportExcel}>
                  <Text style={styles.exportBtnText}>📊 Ekspor Excel</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </ScrollView>
          </ResponsiveContainer>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    paddingTop: 40,
    paddingBottom: 14,
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  backBtn: { paddingVertical: 4 },
  backText: { color: "#0D9488", fontWeight: "700", fontSize: 14 },
  topBarTitle: { fontSize: 16, fontWeight: "800", color: "#111827" },
  content: {
    padding: 18,
    paddingBottom: 32,
    maxWidth: 800,
    width: "100%",
    alignSelf: "center",
  },
  header: {
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: "#111827",
  },
  subtitle: {
    fontSize: 13,
    color: "#6B7280",
    marginTop: 5,
  },
  filterCard: {
    backgroundColor: "#FFFFFF",
    padding: 16,
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#111827",
    marginBottom: 12,
  },
  label: {
    fontSize: 12,
    fontWeight: "700",
    color: "#374151",
    marginBottom: 6,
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
  dateRow: {
    flexDirection: "row",
    gap: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 10,
    padding: 12,
    fontSize: 13,
    marginBottom: 12,
    color: "#111827",
    backgroundColor: "#FAFAFA",
  },
  applyBtn: {
    backgroundColor: "#0D9488",
    padding: 13,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 4,
  },
  applyBtnText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 13,
  },
  summaryRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 16,
  },
  summaryCard: {
    backgroundColor: "#0D9488",
    padding: 18,
    borderRadius: 16,
  },
  summaryLabel: {
    color: "#CCFBF1",
    fontSize: 12,
    fontWeight: "700",
  },
  summaryNumber: {
    color: "#FFFFFF",
    fontSize: 32,
    fontWeight: "900",
    marginVertical: 4,
  },
  summaryPeriod: {
    color: "#CCFBF1",
    fontSize: 11,
  },
  entityGrid: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 14,
  },
  entityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  entityIndex: {
    fontSize: 12,
    fontWeight: "700",
    color: "#6B7280",
  },
  listCard: {
    backgroundColor: "#FFFFFF",
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 14,
  },
  visitItem: {
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
    gap: 4,
  },
  itemName: {
    fontSize: 14,
    color: "#111827",
    fontWeight: "700",
  },
  roleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: "800",
  },
  exportCard: {
    backgroundColor: "#FFFFFF",
    padding: 16,
    borderRadius: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  pdfBtn: {
    backgroundColor: "#0D9488",
    padding: 13,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 14,
  },
  excelBtn: {
    backgroundColor: "#2563EB",
    padding: 13,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 10,
  },
  exportBtnText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 13,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#374151",
    marginBottom: 8,
  },
  infoText: {
    fontSize: 13,
    color: "#6B7280",
    lineHeight: 19,
  },
  warningText: {
    fontSize: 12,
    color: "#B45309",
    fontStyle: "italic",
  },
  errorText: {
    color: "#B91C1C",
    fontSize: 13,
    textAlign: "center",
    marginVertical: 12,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  loader: {
    marginVertical: 20,
  },
});
