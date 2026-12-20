<?php

namespace App\Http\Controllers;

use App\Models\Patient;
use App\Models\Owner;
use App\Services\WhatsappService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\Rule;

class PatientController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        $search = $request->query('search');
        $query = Patient::with('owner');

        if ($user->role === 'pemilik') {
            $owner = Owner::where('email', $user->email)->first();
            if ($owner) {
                $query->where('owner_id', $owner->id);
            } else {
                return response()->json(['success' => true, 'data' => []]);
            }
        }

        if ($search) {
            $query->where('name', 'like', '%' . trim($search) . '%');
        }

        return response()->json([
            'success' => true,
            'data' => $query->latest()->get(),
        ]);
    }

    public function store(Request $request)
    {
        $user = $request->user();

        $rules = [
            'name' => ['required', 'string', 'max:255'],
            'species' => ['required', 'string', Rule::in(['Anjing', 'Kucing', 'Kelinci', 'Lainnya'])],
            'gender' => ['required', 'string', Rule::in(['Jantan', 'Betina'])],
            'age' => ['required', 'integer', 'min:1'],
            'weight' => ['required', 'numeric', 'gt:0'],
            'temperature' => ['nullable', 'numeric'],
            'special_marks' => ['nullable', 'string'],
            'breed' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string'],
        ];

        if ($user->role !== 'pemilik') {
            $rules['owner_id'] = ['required', 'integer', 'exists:owners,id'];
        }

        $validated = $request->validate($rules, [
            'name.required' => 'Nama hewan wajib diisi.',
            'species.required' => 'Jenis hewan wajib dipilih.',
            'gender.required' => 'Jenis kelamin wajib dipilih.',
            'age.required' => 'Umur hewan wajib diisi.',
            'age.min' => 'Umur hewan minimal 1 bulan.',
            'weight.required' => 'Berat hewan wajib diisi.',
            'weight.gt' => 'Berat hewan harus lebih dari 0 kg.',
            'owner_id.required' => 'Pemilik wajib dipilih.',
        ]);

        if ($user->role === 'pemilik') {
            $owner = Owner::firstOrCreate(
                ['email' => $user->email],
                [
                    'name' => $user->name,
                    'phone' => '-',
                    'address' => '-',
                ]
            );
            $validated['owner_id'] = $owner->id;
        }

        $patient = Patient::create($validated);
        $patient->load('owner');

        // Trigger Notifikasi WhatsApp: Pendaftaran Pasien Berhasil (US-5001)
        if ($patient->owner && !empty($patient->owner->phone) && $patient->owner->phone !== '-') {
            try {
                app(WhatsappService::class)->sendByEvent(
                    'patient_registered',
                    $patient->owner->phone,
                    $patient->owner->name,
                    ['patient_name' => $patient->name]
                );
            } catch (\Throwable $e) {
                // Error pengiriman sudah ditangani dan dicatat di WhatsappService
            }
        }

        return response()->json([
            'success' => true,
            'message' => 'Data pasien berhasil ditambahkan.',
            'data' => $patient,
        ], 201);
    }

    public function show(Request $request, Patient $patient)
    {
        $this->ensurePatientAccess($request, $patient);

        return response()->json([
            'success' => true,
            'data' => $patient->load('owner'),
        ]);
    }

    public function update(Request $request, Patient $patient)
    {
        $this->ensurePatientAccess($request, $patient);
        $user = $request->user();

        $rules = [
            'name' => ['required', 'string', 'max:255'],
            'species' => ['required', 'string', Rule::in(['Anjing', 'Kucing', 'Kelinci', 'Lainnya'])],
            'gender' => ['required', 'string', Rule::in(['Jantan', 'Betina'])],
            'age' => ['required', 'integer', 'min:1'],
            'weight' => ['required', 'numeric', 'gt:0'],
            'temperature' => ['nullable', 'numeric'],
            'special_marks' => ['nullable', 'string'],
            'breed' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string'],
        ];

        if ($user->role !== 'pemilik') {
            $rules['owner_id'] = ['required', 'integer', 'exists:owners,id'];
        }

        $validated = $request->validate($rules);

        if ($user->role === 'pemilik') {
            unset($validated['owner_id']);
        }

        $patient->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'Data pasien berhasil diperbarui.',
            'data' => $patient->fresh()->load('owner'),
        ]);
    }

    /**
     * Menampilkan riwayat medis pasien dari EMR Service (dengan fallback ke tabel lokal).
     */
    public function medicalRecords(Request $request, Patient $patient)
    {
        $validated = $request->validate([
            'date' => ['sometimes', 'date_format:Y-m-d'],
        ]);

        $baseUrl = rtrim((string) config('services.emr.url', 'http://localhost:8080/api/emr'), '/');
        $headers = ['Accept' => 'application/json'];
        if ($auth = $request->header('Authorization')) {
            $headers['Authorization'] = $auth;
        }

        try {
            $response = Http::timeout(5)
                ->withHeaders($headers)
                ->get("{$baseUrl}/patients/{$patient->id}/medical-records");

            if ($response->successful()) {
                $records = collect($response->json('data', []));
                if (!empty($validated['date'])) {
                    $records = $records->filter(
                        fn($r) => str_starts_with((string) ($r['created_at'] ?? ''), $validated['date'])
                    )->values();
                }

                return response()->json([
                    'success' => true,
                    'patient_id' => $patient->id,
                    'total' => $records->count(),
                    'data' => $records,
                    'timeline' => $records,
                ]);
            }
        } catch (\Throwable $e) {
            // Fallback ke tabel lokal jika EMR service tidak terjangkau
        }

        $query = $patient->medicalRecords()
            ->with('user:id,name,role');

        if (!empty($validated['date'])) {
            $query->whereDate('created_at', $validated['date']);
        }

        $medicalRecords = $query
            ->orderBy('created_at', 'desc')
            ->get()
            ->map(function ($record) {
                return [
                    'id' => $record->id,
                    'patient_id' => $record->patient_id,
                    'doctor_name' => $record->user?->name ?? 'Dokter',
                    'subjective' => $record->subjective,
                    'objective' => $record->objective,
                    'assessment' => $record->assessment,
                    'plan' => $record->plan,
                    'temperature' => $record->temperature,
                    'created_at' => $record->created_at,
                ];
            });

        return response()->json([
            'success' => true,
            'patient_id' => $patient->id,
            'total' => $medicalRecords->count(),
            'data' => $medicalRecords,
            'timeline' => $medicalRecords,
        ]);
    }

    public function destroy(Request $request, Patient $patient)
    {
        $this->ensurePatientAccess($request, $patient);
        $patient->delete();

        return response()->json([
            'success' => true,
            'message' => 'Data pasien berhasil dihapus.',
        ]);
    }

    private function ensurePatientAccess(Request $request, Patient $patient): void
    {
        $user = $request->user();
        if ($user->role !== 'pemilik') {
            return;
        }

        $owner = Owner::where('email', $user->email)->first();
        if (! $owner || (int) $patient->owner_id !== (int) $owner->id) {
            abort(403, 'Anda tidak memiliki hak akses untuk data pasien ini.');
        }
    }
}
