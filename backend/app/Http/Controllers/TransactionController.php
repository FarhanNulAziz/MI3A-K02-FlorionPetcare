<?php

namespace App\Http\Controllers;

use App\Models\Service;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class TransactionController extends Controller
{
    public function index(Request $request)
    {
        $request->validate([
            'payment_status' => ['nullable', Rule::in(['lunas', 'belum'])],
        ], [
            'payment_status.in' => 'Status pembayaran harus lunas atau belum.',
        ]);

        $query = Transaction::with(['patient.owner', 'details', 'payer'])->latest();
        if ($request->filled('payment_status')) {
            $query->where('payment_status', $request->query('payment_status'));
        }
        if ($request->filled('start_date')) {
            $query->whereDate('created_at', '>=', $request->query('start_date'));
        }
        if ($request->filled('end_date')) {
            $query->whereDate('created_at', '<=', $request->query('end_date'));
        }
        if ($request->filled('patient_name')) {
            $search = trim((string) $request->query('patient_name'));
            $query->whereHas('patient', function ($patientQuery) use ($search) {
                $patientQuery->where('name', 'like', "%{$search}%")
                    ->orWhereHas('owner', function ($ownerQuery) use ($search) {
                        $ownerQuery->where('name', 'like', "%{$search}%");
                    });
            });
        }

        $transactions = $query->get()->map(
            fn (Transaction $transaction) => $this->withPayerName($transaction)
        );

        return response()->json([
            'success' => true,
            'message' => $transactions->isEmpty()
                ? 'Belum ada transaksi'
                : 'Riwayat transaksi berhasil diambil',
            'data' => $transactions,
        ]);
    }

    public function show(Transaction $transaction)
    {
        return response()->json([
            'success' => true,
            'data' => $this->withPayerName($transaction->load([
                'patient.owner',
                'details.service',
                'user',
                'payer',
            ])),
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'patient_id' => ['required', 'integer', 'exists:patients,id'],
            'medical_record_id' => ['nullable', 'integer', 'min:1'],
            'payment_status' => ['required', 'string', Rule::in(['lunas', 'belum'])],
            'notes' => ['nullable', 'string'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.service_id' => ['required', 'integer', 'exists:services,id'],
            'items.*.quantity' => ['nullable', 'integer', 'min:1', 'max:1000'],
            'items.*.price' => ['nullable', 'numeric', 'min:1', 'max:99999999.99'],
        ], [
            'patient_id.required' => 'Pasien wajib dipilih.',
            'patient_id.exists' => 'Pasien tidak ditemukan.',
            'medical_record_id.integer' => 'Rekam medis tidak valid.',
            'medical_record_id.min' => 'Rekam medis tidak valid.',
            'payment_status.required' => 'Status pembayaran wajib dipilih.',
            'payment_status.in' => 'Status pembayaran harus lunas atau belum.',
            'notes.string' => 'Catatan harus berupa teks.',
            'items.required' => 'Minimal satu item layanan wajib dipilih.',
            'items.array' => 'Item layanan harus berupa daftar.',
            'items.min' => 'Minimal satu item layanan wajib dipilih.',
            'items.*.service_id.required' => 'Layanan wajib dipilih.',
            'items.*.service_id.integer' => 'Layanan tidak valid.',
            'items.*.service_id.exists' => 'Layanan tidak ditemukan.',
            'items.*.quantity.integer' => 'Jumlah layanan harus berupa bilangan bulat.',
            'items.*.quantity.min' => 'Jumlah layanan minimal 1.',
            'items.*.quantity.max' => 'Jumlah layanan maksimal 1000.',
            'items.*.price.numeric' => 'Harga layanan harus berupa angka.',
            'items.*.price.min' => 'Harga layanan harus lebih dari 0.',
            'items.*.price.max' => 'Harga layanan maksimal Rp 99.999.999,99.',
        ]);

        $user = $request->user();
        $patientId = (int) $validated['patient_id'];
        $medicalRecordId = isset($validated['medical_record_id'])
            ? (int) $validated['medical_record_id']
            : null;

        if ($medicalRecordId !== null) {
            $this->ensureMedicalRecordBelongsToPatient(
                $request,
                $patientId,
                $medicalRecordId
            );
        }

        $requestedItems = [];
        foreach ($validated['items'] as $index => $item) {
            $requestedItems[] = [
                'index' => $index,
                'service_id' => (int) $item['service_id'],
                'quantity' => (int) ($item['quantity'] ?? 1),
                'price' => isset($item['price']) ? (float) $item['price'] : null,
            ];
        }

        $transaction = DB::transaction(function () use (
            $validated,
            $requestedItems,
            $user,
            $patientId,
            $medicalRecordId
        ) {
            $services = Service::whereIn('id', array_column($requestedItems, 'service_id'))
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            $groups = [];

            foreach ($requestedItems as $item) {
                $service = $services->get($item['service_id']);

                if (! $service) {
                    throw ValidationException::withMessages([
                        'items' => 'Layanan tidak ditemukan.',
                    ]);
                }

                if (! $service->is_active) {
                    throw ValidationException::withMessages([
                        'items' => "Layanan {$service->name} tidak aktif.",
                    ]);
                }

                $servicePrice = (float) $service->price;

                if ($servicePrice !== 0.0) {
                    $price = $servicePrice;
                    $groupKey = "fixed:{$service->id}";
                } else {
                    if ($item['price'] === null || $item['price'] <= 0) {
                        throw ValidationException::withMessages([
                            "items.{$item['index']}.price" => "Layanan {$service->name} berharga relatif, harga wajib diisi.",
                        ]);
                    }

                    $price = round($item['price'], 2);
                    $groupKey = "relative:{$service->id}:".number_format($price, 2, '.', '');
                }

                if (! isset($groups[$groupKey])) {
                    $groups[$groupKey] = [
                        'service' => $service,
                        'price' => $price,
                        'quantity' => 0,
                    ];
                }

                $groups[$groupKey]['quantity'] += $item['quantity'];
            }

            $details = [];
            $total = 0;

            foreach ($groups as $group) {
                $service = $group['service'];
                $price = $group['price'];
                $quantity = $group['quantity'];
                $subtotal = round($price * $quantity, 2);

                $details[] = [
                    'service_id' => $service->id,
                    'service_name' => $service->name,
                    'price' => $price,
                    'quantity' => $quantity,
                    'subtotal' => $subtotal,
                ];

                $total += $subtotal;
            }

            if ($total <= 0) {
                throw ValidationException::withMessages([
                    'total_amount' => 'Total transaksi harus lebih dari 0.',
                ]);
            }

            if ($total > 99999999.99) {
                throw ValidationException::withMessages([
                    'total_amount' => 'Total transaksi melebihi batas maksimum Rp 99.999.999,99.',
                ]);
            }

            $isPaid = $validated['payment_status'] === 'lunas';

            $transaction = Transaction::create([
                'patient_id' => $patientId,
                'medical_record_id' => $medicalRecordId,
                'user_id' => $user->id,
                'total_amount' => round($total, 2),
                'payment_status' => $validated['payment_status'],
                'paid_at' => $isPaid ? now() : null,
                'paid_by' => $isPaid ? $user->id : null,
                'notes' => $validated['notes'] ?? null,
            ]);

            $transaction->details()->createMany($details);

            return $transaction;
        });

        return response()->json([
            'success' => true,
            'message' => 'Transaksi berhasil disimpan.',
            'data' => $transaction->fresh()->load([
                'details.service',
                'patient.owner',
                'user',
                'payer',
            ]),
        ], 201);
    }

    /**
     * Menerima antrean tagihan otomatis dari microservice Farmasi & Rawat Inap.
     */
    public function autoQueue(Request $request)
    {
        $validated = $request->validate([
            'source' => ['required', 'string', Rule::in(['pharmacy', 'inpatient'])],
            'reference_id' => ['required', 'integer'],
            'patient_id' => ['required', 'integer', 'exists:patients,id'],
            'medical_record_id' => ['nullable', 'integer'],
            'description' => ['nullable', 'string'],
            'total_amount' => ['required', 'numeric', 'min:0'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.name' => ['required', 'string'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'items.*.unit_price' => ['required', 'numeric', 'min:0'],
            'items.*.subtotal' => ['required', 'numeric', 'min:0'],
        ]);

        $totalAmount = round((float) $validated['total_amount'], 2);
        if ($totalAmount <= 0) {
            return response()->json([
                'success' => true,
                'message' => 'Total 0, tidak membuat tagihan.',
            ]);
        }

        $transaction = DB::transaction(function () use ($validated, $totalAmount) {
            $fallbackUserId = User::where('role', 'admin')->value('id')
                ?? User::value('id');
            $fallbackServiceId = Service::value('id');

            $trx = Transaction::create([
                'patient_id' => (int) $validated['patient_id'],
                'medical_record_id' => $validated['medical_record_id'] ?? null,
                'user_id' => $fallbackUserId,
                'total_amount' => $totalAmount,
                'payment_status' => 'belum',
                'notes' => $validated['description'] ?? "Tagihan otomatis ({$validated['source']} #{$validated['reference_id']})",
            ]);

            foreach ($validated['items'] as $item) {
                $trx->details()->create([
                    'service_id' => $fallbackServiceId,
                    'service_name' => $item['name'],
                    'price' => round((float) $item['unit_price'], 2),
                    'quantity' => (int) $item['quantity'],
                    'subtotal' => round((float) $item['subtotal'], 2),
                ]);
            }

            return $trx;
        });

        return response()->json([
            'success' => true,
            'message' => 'Tagihan berhasil masuk ke antrean kasir admin.',
            'data' => $transaction->load('details'),
        ], 201);
    }

    public function pay(Request $request, Transaction $transaction)
    {
        $user = $request->user();

        $paid = DB::transaction(function () use ($transaction, $user) {
            $locked = Transaction::whereKey($transaction->getKey())
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->payment_status === 'lunas') {
                throw ValidationException::withMessages([
                    'payment_status' => 'Transaksi sudah lunas.',
                ]);
            }

            $locked->update([
                'payment_status' => 'lunas',
                'paid_at' => now(),
                'paid_by' => $user->id,
            ]);

            return $locked;
        });

        return response()->json([
            'success' => true,
            'message' => 'Transaksi berhasil dilunasi.',
            'data' => $paid->fresh()->load([
                'details.service',
                'patient.owner',
                'user',
                'payer',
            ]),
        ]);
    }

    private function withPayerName(Transaction $transaction): Transaction
    {
        $transaction->setAttribute('paid_by_name', $transaction->payer?->name);

        return $transaction;
    }

    private function ensureMedicalRecordBelongsToPatient(
        Request $request,
        int $patientId,
        int $medicalRecordId
    ): void {
        $baseUrl = rtrim((string) config('services.emr.url'), '/');
        $headers = ['Accept' => 'application/json'];

        if ($authorization = $request->header('Authorization')) {
            $headers['Authorization'] = $authorization;
        }

        try {
            $response = Http::timeout(5)
                ->withHeaders($headers)
                ->get("{$baseUrl}/patients/{$patientId}/medical-records");
        } catch (ConnectionException $e) {
            $this->throwEmrUnavailable();
        }

        if (! $response->successful()) {
            if ($response->status() === 404) {
                throw ValidationException::withMessages([
                    'medical_record_id' => 'Rekam medis tidak ditemukan untuk pasien ini.',
                ]);
            }

            $this->throwEmrUnavailable();
        }

        $payload = $response->json();
        $records = is_array($payload) && array_is_list($payload)
            ? $payload
            : ($response->json('data') ?? $response->json('timeline') ?? []);

        $found = is_array($records) && collect($records)->contains(
            fn ($record) => is_array($record) && (int) ($record['id'] ?? 0) === $medicalRecordId
        );

        if (! $found) {
            throw ValidationException::withMessages([
                'medical_record_id' => 'Rekam medis tidak ditemukan untuk pasien ini.',
            ]);
        }
    }

    private function throwEmrUnavailable(): never
    {
        throw new HttpResponseException(
            response()->json([
                'success' => false,
                'message' => 'Layanan rekam medis tidak tersedia',
            ], 503)
        );
    }
}
