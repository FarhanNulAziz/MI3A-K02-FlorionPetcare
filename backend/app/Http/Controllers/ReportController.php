<?php

namespace App\Http\Controllers;

use App\Models\Patient;
use App\Models\Transaction;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

class ReportController extends Controller
{
    /**
     * US-4001: Menampilkan laporan kunjungan berdasarkan periode.
     *
     * Rekam medis (SOAP) disimpan oleh EMR Service (database florion_emr),
     * sehingga datanya diambil lewat HTTP. Nama pasien dan peran dokter
     * dilengkapi dari database Core Service dengan fallback ke data EMR.
     */
    public function visits(Request $request)
    {
        $validated = $request->validate([
            'start_date' => ['required', 'date_format:Y-m-d'],
            'end_date' => [
                'required',
                'date_format:Y-m-d',
                'after_or_equal:start_date',
            ],
        ]);

        $records = $this->fetchEmrRecords(
            $request,
            $validated['start_date'],
            $validated['end_date']
        );

        if ($records->isEmpty()) {
            return response()->json([
                'success' => true,
                'message' => 'Tidak ada kunjungan',
                'data' => [
                    'total_visits' => 0,
                    'patients' => [],
                    'doctors' => [],
                    'visits' => [],
                ],
            ]);
        }

        $patientsById = Patient::whereIn('id', $records->pluck('patient_id')->unique())
            ->get(['id', 'name'])
            ->keyBy('id');

        // Hanya akun ber-role dokter yang dihitung sebagai dokter.
        $doctorsById = User::whereIn('id', $records->pluck('doctor_id')->unique())
            ->where('role', User::ROLE_DOKTER)
            ->get(['id', 'name'])
            ->keyBy('id');

        $patients = $records
            ->pluck('patient_id')
            ->unique()
            ->map(fn ($id) => $patientsById->get($id))
            ->filter()
            ->values()
            ->map(fn ($patient) => [
                'id' => $patient->id,
                'name' => $patient->name,
            ]);

        $doctors = $records
            ->pluck('doctor_id')
            ->unique()
            ->map(fn ($id) => $doctorsById->get($id))
            ->filter()
            ->values()
            ->map(fn ($doctor) => [
                'id' => $doctor->id,
                'name' => $doctor->name,
            ]);

        $visits = $records->map(fn (array $record) => [
            'id' => $record['id'],
            'patient_name' => $patientsById->get($record['patient_id'])?->name
                ?? "Pasien #{$record['patient_id']}",
            'doctor_name' => $doctorsById->get($record['doctor_id'])?->name
                ?? ($record['doctor_name'] ?: '-'),
            'visit_date' => $record['created_at'],
        ])->values();

        return response()->json([
            'success' => true,
            'message' => 'Laporan kunjungan berhasil dimuat.',
            'data' => [
                'total_visits' => $records->count(),
                'patients' => $patients,
                'doctors' => $doctors,
                'visits' => $visits,
            ],
        ]);
    }

    /**
     * Mengambil rekam medis pada periode dari EMR Service.
     *
     * @return Collection<int, array<string, mixed>>
     */
    private function fetchEmrRecords(Request $request, string $startDate, string $endDate): Collection
    {
        $baseUrl = rtrim((string) config('services.emr.url'), '/');
        $headers = ['Accept' => 'application/json'];

        if ($authorization = $request->header('Authorization')) {
            $headers['Authorization'] = $authorization;
        }

        try {
            $response = Http::timeout(5)
                ->withHeaders($headers)
                ->get("{$baseUrl}/medical-records", [
                    'start_date' => $startDate,
                    'end_date' => $endDate,
                ]);
        } catch (ConnectionException $e) {
            $this->throwEmrUnavailable();
        }

        if (! $response->successful()) {
            $this->throwEmrUnavailable();
        }

        $data = $response->json('data', []);

        return collect(is_array($data) ? $data : [])
            ->filter(fn ($record) => is_array($record) && isset($record['id'], $record['patient_id']))
            ->map(fn (array $record) => [
                'id' => (int) $record['id'],
                'patient_id' => (int) $record['patient_id'],
                'doctor_id' => (int) ($record['doctor_id'] ?? 0),
                'doctor_name' => $record['doctor_name'] ?? null,
                'created_at' => $record['created_at'] ?? null,
            ])
            ->values();
    }

    /**
     * Mengembalikan 503 saat EMR Service tidak dapat diakses.
     */
    private function throwEmrUnavailable(): never
    {
        throw new HttpResponseException(
            response()->json([
                'success' => false,
                'message' => 'Layanan rekam medis tidak tersedia',
            ], 503)
        );
    }

    /**
     * US-4002: Menampilkan laporan keuangan berdasarkan periode.
     */
    public function financial(Request $request)
    {
        $validated = $request->validate([
            'start_date' => ['nullable', 'date'],
            'end_date'   => ['nullable', 'date', 'after_or_equal:start_date'],
        ], [
            'start_date.date'         => 'Tanggal mulai tidak valid.',
            'end_date.date'           => 'Tanggal akhir tidak valid.',
            'end_date.after_or_equal' => 'Tanggal akhir tidak boleh lebih awal dari tanggal mulai.',
        ]);

        // Default: awal bulan ini s.d. hari ini jika filter kosong
        $startDate = !empty($validated['start_date'])
            ? Carbon::parse($validated['start_date'])->startOfDay()
            : Carbon::now()->startOfMonth();

        $endDate = !empty($validated['end_date'])
            ? Carbon::parse($validated['end_date'])->endOfDay()
            : Carbon::now()->endOfDay();

        // Ambil transaksi berstatus 'lunas' dalam rentang tanggal
        $transactions = Transaction::where('payment_status', 'lunas')
            ->whereBetween(DB::raw('COALESCE(paid_at, created_at)'), [$startDate, $endDate])
            ->with(['patient.owner', 'details.service', 'payer'])
            ->orderByDesc(DB::raw('COALESCE(paid_at, created_at)'))
            ->get();

        // Hitung ringkasan total pemasukan & jumlah transaksi
        $totalIncome = round((float) $transactions->sum('total_amount'), 2);
        $totalTransactions = $transactions->count();

        // Rekap pemasukan harian untuk grafik pendapatan
        $dailyChart = $transactions
            ->groupBy(function ($trx) {
                $date = $trx->paid_at ?? $trx->created_at;
                return Carbon::parse($date)->toDateString();
            })
            ->map(function ($group, $date) {
                return [
                    'date'         => $date,
                    'total_income' => round((float) $group->sum('total_amount'), 2),
                    'count'        => $group->count(),
                ];
            })
            ->sortKeys()
            ->values();

        return response()->json([
            'success' => true,
            'message' => $transactions->isEmpty()
                ? 'Tidak ada pemasukan pada periode ini'
                : 'Laporan keuangan berhasil diambil',
            'period' => [
                'start_date' => $startDate->toDateString(),
                'end_date'   => $endDate->toDateString(),
            ],
            'summary' => [
                'total_income'       => $totalIncome,
                'total_transactions' => $totalTransactions,
            ],
            'chart' => $dailyChart,
            'data'  => $transactions,
        ]);
    }

    /**
     * Menampilkan log aktivitas login (pemilik, dokter, paramedik, admin).
     */
    public function loginLogs(Request $request)
    {
        $validated = $request->validate([
            'start_date' => ['nullable', 'date_format:Y-m-d'],
            'end_date'   => ['nullable', 'date_format:Y-m-d', 'after_or_equal:start_date'],
            'role'       => ['nullable', 'in:pemilik,dokter,paramedik,admin'],
        ]);

        $query = DB::table('login_logs')->orderByDesc('logged_in_at');

        if (! empty($validated['start_date'])) {
            $query->whereDate('logged_in_at', '>=', $validated['start_date']);
        }
        if (! empty($validated['end_date'])) {
            $query->whereDate('logged_in_at', '<=', $validated['end_date']);
        }
        if (! empty($validated['role'])) {
            $query->where('role', $validated['role']);
        }

        $logs = $query->get();

        return response()->json([
            'success' => true,
            'message' => $logs->isEmpty() ? 'Belum ada riwayat login.' : 'Log aktivitas login berhasil diambil.',
            'total'   => $logs->count(),
            'data'    => $logs,
        ]);
    }
}
