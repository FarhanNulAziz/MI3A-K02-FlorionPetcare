import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system/legacy";
import * as XLSX from "xlsx";

import { getUser } from "../../utils/storage";
import {
  getVisitReport,
  VisitReportParams,
} from "../../services/reportServices";

interface Visit {
  id: number;
  patient_name: string | null;
  doctor_name: string | null;
  visit_date: string;
}

interface VisitReportData {
  total_visits: number;
  patients: { id: number; name: string }[];
  doctors: { id: number; name: string }[];
  visits: Visit[];
}

export default function ReportScreen() {
  const [roleChecked, setRoleChecked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [report, setReport] = useState<VisitReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Memeriksa hak akses Admin
  useEffect(() => {
    const checkRole = async () => {
      try {
        const user = await getUser();
        setIsAdmin(
          String(user?.role || "").toLowerCase() === "admin"
        );
      } catch {
        setIsAdmin(false);
      } finally {
        setRoleChecked(true);
      }
    };

    checkRole();
  }, []);

  // Format tanggal
  const formatDate = (value: string) => {
    if (!value) return "-";

    return new Date(value).toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  };

  // Memuat laporan kunjungan
  const loadReport = useCallback(async () => {
    if (!startDate || !endDate) {
      Alert.alert(
        "Perhatian",
        "Tanggal mulai dan tanggal akhir wajib diisi."
      );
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

    try {
      const params: VisitReportParams = {
        start_date: startDate,
        end_date: endDate,
      };

      const response = await getVisitReport(params);
      setReport(response.data);
    } catch (err: any) {
      setReport(null);
      setError(
        err?.response?.data?.message ||
        "Gagal memuat laporan kunjungan."
      );
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  // Ekspor laporan PDF
  const exportPDF = async () => {
    if (!report || report.total_visits === 0) return;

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

      const patientRows = report.patients
        .map(
          (patient) =>
            `<tr><td>${escapeHTML(patient.name)}</td></tr>`
        )
        .join("");

      const doctorRows = report.doctors
        .map(
          (doctor) =>
            `<tr><td>${escapeHTML(doctor.name)}</td></tr>`
        )
        .join("");

      const visitRows = report.visits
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

      const html = `
        <html>
          <head>
            <meta charset="UTF-8" />
            <style>
              body {
                font-family: Arial, sans-serif;
                padding: 24px;
                color: #111827;
              }
              h1 { color: #0D9488; }
              h2 { margin-top: 24px; }
              table {
                width: 100%;
                border-collapse: collapse;
                margin-top: 10px;
              }
              th, td {
                border: 1px solid #ddd;
                padding: 8px;
                text-align: left;
              }
              th { background: #E6FFFB; }
            </style>
          </head>
          <body>
            <h1>Laporan Kunjungan Florion Petcare</h1>
            <p>Periode: ${startDate} sampai ${endDate}</p>
            <h2>Total Kunjungan: ${report.total_visits}</h2>

            <h2>Daftar Pasien</h2>
            <table>
              <tbody>${patientRows}</tbody>
            </table>

            <h2>Daftar Dokter</h2>
            <table>
              <tbody>${doctorRows}</tbody>
            </table>

            <h2>Riwayat Kunjungan</h2>
            <table>
              <thead>
                <tr>
                  <th>Pasien</th>
                  <th>Dokter</th>
                  <th>Tanggal</th>
                </tr>
              </thead>
              <tbody>${visitRows}</tbody>
            </table>
          </body>
        </html>
      `;

      if (Platform.OS === "web") {
        await Print.printAsync({ html });
      } else {
        const file = await Print.printToFileAsync({ html });

        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(file.uri, {
            mimeType: "application/pdf",
            dialogTitle: "Ekspor Laporan Kunjungan",
          });
        } else {
          Alert.alert("Berhasil", `PDF tersimpan di: ${file.uri}`);
        }
      }
    } catch (err) {
      console.error("Export PDF error:", err);
      Alert.alert("Gagal", "Laporan PDF gagal dibuat.");
    }
  };

  // Ekspor laporan Excel
  const exportExcel = async () => {
    if (!report || report.total_visits === 0) return;

    try {
      const workbook = XLSX.utils.book_new();

      const summaryData = [
        ["LAPORAN KUNJUNGAN FLORION PETCARE"],
        ["Periode", `${startDate} sampai ${endDate}`],
        ["Total Kunjungan", report.total_visits],
      ];

      const visitData = [
        ["No", "Nama Pasien", "Nama Dokter", "Tanggal Kunjungan"],
        ...report.visits.map((visit, index) => [
          index + 1,
          visit.patient_name || "Pasien",
          visit.doctor_name || "-",
          formatDate(visit.visit_date),
        ]),
      ];

      const patientData = [
        ["No", "Nama Pasien"],
        ...report.patients.map((patient, index) => [
          index + 1,
          patient.name,
        ]),
      ];

      const doctorData = [
        ["No", "Nama Dokter"],
        ...report.doctors.map((doctor, index) => [
          index + 1,
          doctor.name,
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
        "Kunjungan"
      );

      XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.aoa_to_sheet(patientData),
        "Pasien"
      );

      XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.aoa_to_sheet(doctorData),
        "Dokter"
      );

      const fileName =
        `Laporan_Kunjungan_${startDate}_${endDate}.xlsx`;

      if (Platform.OS === "web") {
        XLSX.writeFile(workbook, fileName);
      } else {
        const excelBase64 = XLSX.write(workbook, {
          bookType: "xlsx",
          type: "base64",
        });

        const fileUri =
          `${FileSystem.cacheDirectory}${fileName}`;

        await FileSystem.writeAsStringAsync(
          fileUri,
          excelBase64,
          {
            encoding: FileSystem.EncodingType.Base64,
          }
        );

        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(fileUri, {
            mimeType:
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            dialogTitle: "Ekspor Laporan Kunjungan",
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

  // Tampilan saat memeriksa akses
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

  // Pembatasan akses Admin
  if (!isAdmin) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>Akses Ditolak</Text>
          <Text style={styles.infoText}>
            Halaman laporan kunjungan hanya dapat diakses oleh Admin.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Laporan Kunjungan</Text>
          <Text style={styles.subtitle}>
            Rekap kunjungan pasien berdasarkan periode tanggal
          </Text>
        </View>

        <View style={styles.filterCard}>
          <Text style={styles.sectionTitle}>Filter Periode</Text>

          <Text style={styles.label}>Tanggal Mulai</Text>
          <TextInput
            style={styles.input}
            placeholder="YYYY-MM-DD"
            value={startDate}
            onChangeText={setStartDate}
            keyboardType="numbers-and-punctuation"
          />

          <Text style={styles.label}>Tanggal Akhir</Text>
          <TextInput
            style={styles.input}
            placeholder="YYYY-MM-DD"
            value={endDate}
            onChangeText={setEndDate}
            keyboardType="numbers-and-punctuation"
          />

          <TouchableOpacity
            style={styles.applyBtn}
            onPress={loadReport}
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

        {report && !loading && (
          <>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Total Kunjungan</Text>
              <Text style={styles.summaryNumber}>
                {report.total_visits}
              </Text>
              <Text style={styles.summaryPeriod}>
                {startDate} sampai {endDate}
              </Text>
            </View>

            {report.total_visits === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>
                  Tidak ada kunjungan
                </Text>
                <Text style={styles.infoText}>
                  Tidak ditemukan data kunjungan pada periode tersebut.
                </Text>
              </View>
            ) : (
              <>
                <View style={styles.listCard}>
                  <Text style={styles.sectionTitle}>
                    Daftar Pasien ({report.patients.length})
                  </Text>

                  {report.patients.map((patient) => (
                    <View key={patient.id} style={styles.listItem}>
                      <Text style={styles.itemName}>
                        {patient.name}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={styles.listCard}>
                  <Text style={styles.sectionTitle}>
                    Daftar Dokter ({report.doctors.length})
                  </Text>

                  {report.doctors.map((doctor) => (
                    <View key={doctor.id} style={styles.listItem}>
                      <Text style={styles.itemName}>
                        {doctor.name}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={styles.listCard}>
                  <Text style={styles.sectionTitle}>
                    Riwayat Kunjungan
                  </Text>

                  {report.visits.map((visit) => (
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
                  ))}
                </View>

                <View style={styles.exportCard}>
                  <Text style={styles.sectionTitle}>
                    Ekspor Laporan
                  </Text>

                  <Text style={styles.infoText}>
                    Unduh laporan kunjungan dalam format PDF atau Excel.
                  </Text>

                  <TouchableOpacity
                    style={styles.pdfBtn}
                    onPress={exportPDF}
                  >
                    <Text style={styles.exportBtnText}>
                      Ekspor PDF
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.excelBtn}
                    onPress={exportExcel}
                  >
                    <Text style={styles.exportBtnText}>
                      Ekspor Excel
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  content: {
    padding: 18,
    paddingBottom: 32,
  },
  header: {
    marginBottom: 20,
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
  summaryCard: {
    backgroundColor: "#0D9488",
    padding: 20,
    borderRadius: 16,
    marginBottom: 16,
  },
  summaryLabel: {
    color: "#CCFBF1",
    fontSize: 13,
    fontWeight: "600",
  },
  summaryNumber: {
    color: "#FFFFFF",
    fontSize: 36,
    fontWeight: "900",
    marginVertical: 5,
  },
  summaryPeriod: {
    color: "#CCFBF1",
    fontSize: 12,
  },
  listCard: {
    backgroundColor: "#FFFFFF",
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 14,
  },
  listItem: {
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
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
    marginTop: 16,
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
  emptyCard: {
    backgroundColor: "#FFFFFF",
    padding: 24,
    borderRadius: 16,
    alignItems: "center",
    marginBottom: 16,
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
