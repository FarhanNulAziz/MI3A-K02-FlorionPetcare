<?php

namespace App\Http\Controllers;

use App\Models\MedicalRecord;
use Illuminate\Http\Request;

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
}
