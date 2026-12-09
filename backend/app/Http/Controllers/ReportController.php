<?php

namespace App\Http\Controllers;

use App\Models\MedicalRecord;
use App\Models\Transaction;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ReportController extends Controller
{
    /**
     * US-4001: Menampilkan laporan kunjungan berdasarkan periode.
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

        $records = MedicalRecord::with([
            'patient:id,name',
            'user:id,name,role',
        ])
            ->whereDate('created_at', '>=', $validated['start_date'])
            ->whereDate('created_at', '<=', $validated['end_date'])
            ->orderBy('created_at', 'desc')
            ->get();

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

        $patients = $records
            ->pluck('patient')
            ->filter()
            ->unique('id')
            ->values()
            ->map(fn ($patient) => [
                'id' => $patient->id,
                'name' => $patient->name,
            ]);

        $doctors = $records
            ->pluck('user')
            ->filter(fn ($user) => $user && $user->role === 'dokter')
            ->unique('id')
            ->values()
            ->map(fn ($doctor) => [
                'id' => $doctor->id,
                'name' => $doctor->name,
            ]);

        $visits = $records->map(fn ($record) => [
            'id' => $record->id,
            'patient_name' => $record->patient?->name,
            'doctor_name' => $record->user?->role === 'dokter'
                ? $record->user->name
                : null,
            'visit_date' => $record->created_at,
        ]);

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
}
