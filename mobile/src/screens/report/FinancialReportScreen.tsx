import React, { useEffect, useState } from 'react';
import ResponsiveContainer from '../../components/ResponsiveContainer';
import {
  useWindowDimensions,
  ActivityIndicator,
  Alert,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import * as XLSX from 'xlsx';
import { getFinancialReport } from '../../services/reportService';

interface ChartItem {
  date: string;
  total_income: number;
  count: number;
}

interface TransactionDetail {
  id: number;
  service_name: string;
  quantity: number;
  subtotal: string | number;
}

interface TransactionItem {
  id: number;
  total_amount: string | number;
  paid_at?: string;
  created_at: string;
  patient?: {
    name?: string;
    owner?: {
      name?: string;
    };
  };
  details?: TransactionDetail[];
}

export default function FinancialReportScreen() {
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width >= 900;
  const router = useRouter();

  const formatDateInput = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const today = new Date();
  const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);

  const [startDate, setStartDate] = useState(formatDateInput(firstDay));
  const [endDate, setEndDate] = useState(formatDateInput(today));
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [totalIncome, setTotalIncome] = useState(0);
  const [totalTransactions, setTotalTransactions] = useState(0);
  const [chartData, setChartData] = useState<ChartItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);

  const formatRupiah = (amount: number | string) => {
    const num = Number(amount) || 0;
    return 'Rp ' + num.toLocaleString('id-ID');
  };

  const fetchReport = async (customStart = startDate, customEnd = endDate) => {
    try {
      const res = await getFinancialReport({
        start_date: customStart.trim(),
        end_date: customEnd.trim(),
      });

      if (res?.success) {
        setTotalIncome(res.summary?.total_income || 0);
        setTotalTransactions(res.summary?.total_transactions || 0);
        setChartData(res.chart || []);
        setTransactions(res.data || []);
      }
    } catch (error: any) {
      const msg =
        error?.response?.data?.message ||
        'Gagal memuat laporan keuangan. Periksa rentang tanggal yang dipilih.';
      Alert.alert('Error', msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, []);

  const handleFilter = () => {
    setLoading(true);
    fetchReport(startDate, endDate);
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchReport(startDate, endDate);
  };

  const applyPreset = (type: 'today' | '7days' | 'month') => {
    const now = new Date();
    let start = new Date();

    if (type === 'today') {
      start = now;
    } else if (type === '7days') {
      start.setDate(now.getDate() - 6);
    } else if (type === 'month') {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
    }

    const formattedStart = formatDateInput(start);
    const formattedEnd = formatDateInput(now);
    setStartDate(formattedStart);
    setEndDate(formattedEnd);
    setLoading(true);
    fetchReport(formattedStart, formattedEnd);
  };

  const onChangeStartDate = (_event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === 'android') setShowStartPicker(false);
    if (selectedDate) {
      setStartDate(formatDateInput(selectedDate));
    }
  };

  const onChangeEndDate = (_event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === 'android') setShowEndPicker(false);
    if (selectedDate) {
      setEndDate(formatDateInput(selectedDate));
    }
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const handleExportPDF = async () => {
    if (transactions.length === 0) {
      Alert.alert('Info', 'Tidak ada data transaksi pada periode ini untuk diekspor.');
      return;
    }

    const printedDate = new Date().toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });

    const rowsHtml = transactions
      .map((trx, idx) => {
        const rawDate = trx.paid_at || trx.created_at || '';
        const dateOnly = rawDate.split('T')[0].split(' ')[0];
        const servicesHtml =
          trx.details && trx.details.length > 0
            ? trx.details
                .map((d) => `<div>- ${d.service_name} (${d.quantity}x)</div>`)
                .join('')
            : '-';

        return `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td style="text-align:center;">#${trx.id}</td>
            <td style="white-space:nowrap;">${dateOnly}</td>
            <td>
              <strong>${trx.patient?.name || '-'}</strong><br/>
              <span style="font-size:10.5px; color:#4B5563;">Pemilik: ${trx.patient?.owner?.name || '-'}</span>
            </td>
            <td>${servicesHtml}</td>
            <td style="text-align:right; white-space:nowrap;">${formatRupiah(trx.total_amount)}</td>
          </tr>
        `;
      })
      .join('');

    const html = `
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Laporan Keuangan - Florion Petcare</title>
          <style>
            @page { margin: 20mm 18mm; }
            body {
              font-family: 'Times New Roman', Times, serif;
              color: #111827;
              margin: 0;
              padding: 0;
              font-size: 12px;
              line-height: 1.4;
            }
            .kop-surat {
              text-align: center;
              border-bottom: 3px double #111827;
              padding-bottom: 10px;
              margin-bottom: 18px;
            }
            .kop-surat h1 {
              font-size: 18px;
              margin: 0 0 2px 0;
              letter-spacing: 1px;
              text-transform: uppercase;
            }
            .kop-surat p {
              margin: 1px 0;
              font-size: 11px;
              color: #374151;
            }
            .judul-dokumen {
              text-align: center;
              margin-bottom: 16px;
            }
            .judul-dokumen h2 {
              font-size: 14px;
              margin: 0;
              text-decoration: underline;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            .meta-table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 16px;
              font-size: 11.5px;
            }
            .meta-table td {
              padding: 3px 4px;
              border: none;
              vertical-align: top;
            }
            .data-table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 24px;
              font-family: Arial, Helvetica, sans-serif;
              font-size: 11px;
            }
            .data-table th {
              background-color: #E5E7EB;
              color: #111827;
              font-weight: bold;
              padding: 8px 6px;
              border: 1px solid #374151;
              text-transform: uppercase;
              font-size: 10.5px;
            }
            .data-table td {
              padding: 7px 6px;
              border: 1px solid #374151;
              vertical-align: top;
            }
            .data-table tfoot td {
              background-color: #F3F4F6;
              font-weight: bold;
              padding: 8px 6px;
              border: 1px solid #374151;
              font-size: 11.5px;
            }
            .ttd-wrapper {
              width: 100%;
              margin-top: 28px;
              page-break-inside: avoid;
            }
            .ttd-box {
              float: right;
              width: 220px;
              text-align: center;
              font-size: 11.5px;
            }
            .ttd-space {
              height: 55px;
            }
            .ttd-nama {
              font-weight: bold;
              text-decoration: underline;
            }
          </style>
        </head>
        <body>
          <div class="kop-surat">
            <h1>FLORION PETCARE</h1>
            <p>Praktek Dokter Hewan, Grooming & Petshop</p>
            <p>Sawahlunto, Sumatera Barat | Telp: 0853-6366-0544</p>
          </div>

          <div class="judul-dokumen">
            <h2>LAPORAN KEUANGAN PENDAPATAN KLINIK</h2>
          </div>

          <table class="meta-table">
            <tr>
              <td style="width: 155px;">Periode Laporan</td>
              <td style="width: 12px;">:</td>
              <td>${startDate} s.d. ${endDate}</td>
              <td style="width: 155px;">Jumlah Transaksi Lunas</td>
              <td style="width: 12px;">:</td>
              <td><strong>${totalTransactions} Transaksi</strong></td>
            </tr>
            <tr>
              <td>Status Transaksi</td>
              <td>:</td>
              <td>Lunas (Paid)</td>
              <td>Total Pemasukan</td>
              <td>:</td>
              <td><strong>${formatRupiah(totalIncome)}</strong></td>
            </tr>
          </table>

          <table class="data-table">
            <thead>
              <tr>
                <th style="width:32px; text-align:center;">No</th>
                <th style="width:52px; text-align:center;">ID</th>
                <th style="width:82px; text-align:left;">Tanggal</th>
                <th style="width:160px; text-align:left;">Pasien & Pemilik</th>
                <th style="text-align:left;">Rincian Layanan</th>
                <th style="width:105px; text-align:right;">Nominal</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
            <tfoot>
              <tr>
                <td colspan="5" style="text-align:right;">TOTAL PEMASUKAN BERSIH</td>
                <td style="text-align:right; white-space:nowrap;">${formatRupiah(totalIncome)}</td>
              </tr>
            </tfoot>
          </table>

          <div class="ttd-wrapper">
            <div class="ttd-box">
              <div>Sawahlunto, ${printedDate}</div>
              <div>Penanggung Jawab Klinik,</div>
              <div class="ttd-space"></div>
              <div class="ttd-nama">drh. Resti Aulia Putri</div>
            </div>
          </div>
        </body>
      </html>
    `;

    try {
      if (Platform.OS === 'web') {
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        document.body.appendChild(iframe);

        const doc = iframe.contentWindow?.document;
        if (doc) {
          doc.open();
          doc.write(html);
          doc.close();

          setTimeout(() => {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
            setTimeout(() => {
              if (document.body.contains(iframe)) {
                document.body.removeChild(iframe);
              }
            }, 1000);
          }, 300);
        }
      } else {
        const { uri } = await Print.printToFileAsync({ html });
        const fileName = `Laporan_Keuangan_${startDate}_sd_${endDate}.pdf`;
        const targetUri = `${FileSystem.documentDirectory}${fileName}`;
        await FileSystem.copyAsync({ from: uri, to: targetUri });

        if (Platform.OS === 'android' && FileSystem.StorageAccessFramework) {
          const permissions = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
          if (permissions.granted) {
            const pdfBase64 = await FileSystem.readAsStringAsync(targetUri, {
              encoding: FileSystem.EncodingType.Base64,
            });
            const destUri = await FileSystem.StorageAccessFramework.createFileAsync(
              permissions.directoryUri,
              fileName,
              'application/pdf'
            );
            await FileSystem.writeAsStringAsync(destUri, pdfBase64, {
              encoding: FileSystem.EncodingType.Base64,
            });
            Alert.alert('Berhasil', `File PDF berhasil disimpan (${fileName}).`);
            return;
          }
        }

        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(targetUri, {
            UTI: '.pdf',
            mimeType: 'application/pdf',
            dialogTitle: 'Simpan / Bagikan Laporan Keuangan PDF',
          });
        } else {
          Alert.alert('Berhasil', `File PDF tersimpan di: ${targetUri}`);
        }
      }
    } catch (error) {
      Alert.alert('Error', 'Gagal membuat file PDF.');
    }
  };

  // EKSPOR EXCEL (.xlsx asli untuk Web & Mobile)
  const handleExportExcel = async () => {
    if (transactions.length === 0) {
      Alert.alert('Info', 'Tidak ada data transaksi pada periode ini untuk diekspor.');
      return;
    }

    try {
      const workbook = XLSX.utils.book_new();
      const rows = [
        ['LAPORAN KEUANGAN FLORION PETCARE'],
        ['Periode', `${startDate} s.d. ${endDate}`],
        ['Total Pemasukan', totalIncome],
        ['Jumlah Transaksi', totalTransactions],
        [],
        ['No', 'ID Transaksi', 'Tanggal', 'Pasien', 'Pemilik', 'Layanan', 'Total (Rp)'],
        ...transactions.map((trx, idx) => {
          const rawDate = trx.paid_at || trx.created_at || '';
          const dateOnly = rawDate.split('T')[0].split(' ')[0];
          const servicesText =
            trx.details && trx.details.length > 0
              ? trx.details.map((d) => `${d.service_name} (${d.quantity}x)`).join('; ')
              : '-';

          return [
            idx + 1,
            trx.id,
            dateOnly,
            trx.patient?.name || '-',
            trx.patient?.owner?.name || '-',
            servicesText,
            Number(trx.total_amount) || 0,
          ];
        }),
      ];

      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Laporan Keuangan');
      const fileName = `Laporan_Keuangan_${startDate}_sd_${endDate}.xlsx`;

      if (Platform.OS === 'web') {
        XLSX.writeFile(workbook, fileName);
      } else {
        const excelBase64 = XLSX.write(workbook, { bookType: 'xlsx', type: 'base64' });
        const fileUri = `${FileSystem.documentDirectory}${fileName}`;
        await FileSystem.writeAsStringAsync(fileUri, excelBase64, {
          encoding: FileSystem.EncodingType.Base64,
        });

        if (Platform.OS === 'android' && FileSystem.StorageAccessFramework) {
          const permissions = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
          if (permissions.granted) {
            const destUri = await FileSystem.StorageAccessFramework.createFileAsync(
              permissions.directoryUri,
              fileName,
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            );
            await FileSystem.writeAsStringAsync(destUri, excelBase64, {
              encoding: FileSystem.EncodingType.Base64,
            });
            Alert.alert('Berhasil', `File Excel berhasil disimpan (${fileName}).`);
            return;
          }
        }

        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(fileUri, {
            mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            dialogTitle: 'Simpan / Bagikan Laporan Keuangan Excel',
          });
        } else {
          Alert.alert('Berhasil', `File Excel tersimpan di: ${fileUri}`);
        }
      }
    } catch (error) {
      Alert.alert('Error', 'Gagal membuat file Excel.');
    }
  };

  const maxChartIncome =
    chartData.length > 0
      ? Math.max(...chartData.map((item) => item.total_income), 1)
      : 1;

  return (
    <View style={styles.container}>
      {!isDesktop && (
      <View style={styles.header}>
        <TouchableOpacity onPress={handleBack} style={styles.backBtn}>
          <Text style={styles.backText}>← Kembali</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Laporan Keuangan</Text>
        <View style={{ width: 65 }} />
      </View>
      )}

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
      <ResponsiveContainer maxWidth={960}>
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Filter Periode Laporan</Text>

          <View style={styles.presetRow}>
            <TouchableOpacity style={styles.presetChip} onPress={() => applyPreset('today')}>
              <Text style={styles.presetText}>Hari Ini</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.presetChip} onPress={() => applyPreset('7days')}>
              <Text style={styles.presetText}>7 Hari Terakhir</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.presetChip} onPress={() => applyPreset('month')}>
              <Text style={styles.presetText}>Bulan Ini</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.dateRow}>
            <View style={styles.dateCol}>
              <Text style={styles.label}>Dari Tanggal</Text>
              {Platform.OS === 'web' ? (
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  style={{
                    border: '1px solid #D1D5DB',
                    borderRadius: 8,
                    padding: '8px 10px',
                    fontSize: 13,
                    backgroundColor: '#F9FAFB',
                    color: '#111827',
                    fontFamily: 'inherit',
                  }}
                />
              ) : (
                <>
                  <TouchableOpacity
                    style={styles.dateBtn}
                    onPress={() => setShowStartPicker(true)}
                  >
                    <Text style={styles.dateBtnText}>📅 {startDate}</Text>
                  </TouchableOpacity>
                  {showStartPicker && (
                    <DateTimePicker
                      value={new Date(startDate)}
                      mode="date"
                      display="default"
                      onChange={onChangeStartDate}
                    />
                  )}
                </>
              )}
            </View>

            <View style={styles.dateCol}>
              <Text style={styles.label}>Sampai Tanggal</Text>
              {Platform.OS === 'web' ? (
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  style={{
                    border: '1px solid #D1D5DB',
                    borderRadius: 8,
                    padding: '8px 10px',
                    fontSize: 13,
                    backgroundColor: '#F9FAFB',
                    color: '#111827',
                    fontFamily: 'inherit',
                  }}
                />
              ) : (
                <>
                  <TouchableOpacity
                    style={styles.dateBtn}
                    onPress={() => setShowEndPicker(true)}
                  >
                    <Text style={styles.dateBtnText}>📅 {endDate}</Text>
                  </TouchableOpacity>
                  {showEndPicker && (
                    <DateTimePicker
                      value={new Date(endDate)}
                      mode="date"
                      display="default"
                      onChange={onChangeEndDate}
                    />
                  )}
                </>
              )}
            </View>
          </View>

          <TouchableOpacity style={styles.filterBtn} onPress={handleFilter}>
            <Text style={styles.filterBtnText}>Tampilkan Laporan</Text>
          </TouchableOpacity>

          <View style={styles.exportRow}>
            <TouchableOpacity style={styles.pdfBtn} onPress={handleExportPDF}>
              <Text style={styles.exportBtnText}>📄 Ekspor PDF</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.excelBtn} onPress={handleExportExcel}>
              <Text style={styles.exportBtnText}>📊 Ekspor Excel</Text>
            </TouchableOpacity>
          </View>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color="#2563EB" style={{ marginTop: 30 }} />
        ) : (
          <>
            <View style={styles.summaryRow}>
              <View style={[styles.summaryCard, { backgroundColor: '#ECFDF5' }]}>
                <Text style={styles.summaryLabel}>Total Pemasukan (Lunas)</Text>
                <Text style={[styles.summaryValue, { color: '#059669' }]}>
                  {formatRupiah(totalIncome)}
                </Text>
              </View>
              <View style={[styles.summaryCard, { backgroundColor: '#EFF6FF' }]}>
                <Text style={styles.summaryLabel}>Jumlah Transaksi</Text>
                <Text style={[styles.summaryValue, { color: '#2563EB' }]}>
                  {totalTransactions} Transaksi
                </Text>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Grafik Pendapatan Harian</Text>
              {chartData.length === 0 ? (
                <Text style={styles.emptyText}>Belum ada data pemasukan pada periode ini.</Text>
              ) : (
                chartData.map((item) => {
                  const widthPercent = Math.max(
                    8,
                    Math.round((item.total_income / maxChartIncome) * 100)
                  );
                  return (
                    <View key={item.date} style={styles.chartRow}>
                      <View style={styles.chartHeader}>
                        <Text style={styles.chartDate}>{item.date}</Text>
                        <Text style={styles.chartAmount}>
                          {formatRupiah(item.total_income)} ({item.count}x)
                        </Text>
                      </View>
                      <View style={styles.barTrack}>
                        <View style={[styles.barFill, { width: `${widthPercent}%` }]} />
                      </View>
                    </View>
                  );
                })
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Detail Transaksi Lunas</Text>
              {transactions.length === 0 ? (
                <Text style={styles.emptyText}>Tidak ada transaksi lunas ditemukan.</Text>
              ) : (
                transactions.map((trx) => {
                  const rawDate = trx.paid_at || trx.created_at || '';
                  const displayDate = rawDate.split('T')[0].split(' ')[0];
                  return (
                    <View key={trx.id} style={styles.trxItem}>
                      <View style={styles.trxTop}>
                        <View>
                          <Text style={styles.trxPatient}>
                            {trx.patient?.name || 'Pasien'} ({trx.patient?.owner?.name || 'Pemilik'})
                          </Text>
                          <Text style={styles.trxDate}>
                            #{trx.id} • {displayDate}
                          </Text>
                        </View>
                        <Text style={styles.trxTotal}>{formatRupiah(trx.total_amount)}</Text>
                      </View>
                      {trx.details && trx.details.length > 0 && (
                        <Text style={styles.trxServices}>
                          Layanan:{' '}
                          {trx.details
                            .map((d) => `${d.service_name} (${d.quantity}x)`)
                            .join(', ')}
                        </Text>
                      )}
                    </View>
                  );
                })
              )}
            </View>
          </>
        )}
          </ResponsiveContainer>
    </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    paddingTop: 48,
    paddingBottom: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  backBtn: { paddingVertical: 4 },
  backText: { color: '#2563EB', fontWeight: '600', fontSize: 14 },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#111827' },
  content: { padding: 16, paddingBottom: 32 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#1F2937', marginBottom: 10 },
  presetRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  presetChip: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  presetText: { fontSize: 12, fontWeight: '600', color: '#1D4ED8' },
  dateRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  dateCol: { flex: 1 },
  label: { fontSize: 12, color: '#4B5563', marginBottom: 4 },
  dateBtn: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    backgroundColor: '#F9FAFB',
  },
  dateBtnText: { fontSize: 13, color: '#111827', fontWeight: '500' },
  filterBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
  },
  filterBtnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
  exportRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  pdfBtn: {
    flex: 1,
    backgroundColor: '#DC2626',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  excelBtn: {
    flex: 1,
    backgroundColor: '#059669',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  exportBtnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  summaryRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  summaryCard: {
    flex: 1,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  summaryLabel: { fontSize: 12, color: '#4B5563', marginBottom: 4 },
  summaryValue: { fontSize: 16, fontWeight: '700' },
  chartRow: { marginBottom: 10 },
  chartHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  chartDate: { fontSize: 12, color: '#374151', fontWeight: '600' },
  chartAmount: { fontSize: 12, color: '#059669', fontWeight: '600' },
  barTrack: {
    height: 10,
    backgroundColor: '#E5E7EB',
    borderRadius: 6,
    overflow: 'hidden',
  },
  barFill: { height: '100%', backgroundColor: '#10B981', borderRadius: 6 },
  trxItem: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  trxTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  trxPatient: { fontSize: 14, fontWeight: '600', color: '#111827' },
  trxDate: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  trxTotal: { fontSize: 14, fontWeight: '700', color: '#059669' },
  trxServices: { fontSize: 12, color: '#4B5563', marginTop: 4 },
  emptyText: { fontSize: 13, color: '#6B7280', textAlign: 'center', paddingVertical: 12 },
});
