<?php

namespace Database\Seeders;

use App\Models\MedicalRecord;
use App\Models\Patient;
use App\Models\Service;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class TransactionSeeder extends Seeder
{
    /**
     * Membuat transaksi dummy untuk pasien hasil seeder.
     * Catatan penanda dipakai agar seeder aman dijalankan ulang.
     */
    public function run(): void
    {
        $patients = Patient::orderBy('id')->get();
        $admin = User::where('role', User::ROLE_ADMIN)->orderBy('id')->first();
        $services = Service::where('is_active', true)->get()->keyBy('name');

        if ($patients->isEmpty() || ! $admin || $services->isEmpty()) {
            $this->command->warn(
                'TransactionSeeder dilewati: data pasien, admin, atau layanan belum tersedia.'
            );

            return;
        }

        $samples = [
            [
                'marker' => 'Seeder transaksi #1 - pembayaran grooming',
                'payment_status' => 'lunas',
                'with_record' => false,
                'items' => [
                    'Grooming - Mandi Sehat' => 1,
                    'Grooming - Mandi Lengkap' => 1,
                ],
            ],
            [
                'marker' => 'Seeder transaksi #2 - rawat inap belum lunas',
                'payment_status' => 'belum',
                'with_record' => true,
                'items' => [
                    'Rawat Inap (Paket 35.000)' => 2,
                ],
            ],
            [
                'marker' => 'Seeder transaksi #3 - vaksinasi lunas',
                'payment_status' => 'lunas',
                'with_record' => false,
                'items' => [
                    'Vaksinasi' => 1,
                ],
            ],
            [
                'marker' => 'Seeder transaksi #4 - grooming belum lunas',
                'payment_status' => 'belum',
                'with_record' => true,
                'items' => [
                    'Grooming - Mandi Kutu' => 1,
                    'Grooming - Mandi Sehat' => 2,
                ],
            ],
        ];

        foreach ($samples as $index => $sample) {
            $patient = $patients[$index % $patients->count()];

            $details = [];
            $total = 0;

            foreach ($sample['items'] as $serviceName => $quantity) {
                $service = $services->get($serviceName);

                if (! $service) {
                    continue;
                }

                $price = (float) $service->price;

                // Harga relatif (0) tidak boleh masuk transaksi dummy: total bisa menjadi 0.
                if ($price <= 0) {
                    $this->command->warn(
                        "TransactionSeeder melewati layanan harga relatif: {$service->name}."
                    );

                    continue;
                }

                $subtotal = round($price * (int) $quantity, 2);

                $details[] = [
                    'service_id' => $service->id,
                    'service_name' => $service->name,
                    'price' => $price,
                    'quantity' => (int) $quantity,
                    'subtotal' => $subtotal,
                ];

                $total += $subtotal;
            }

            if (empty($details) || $total <= 0) {
                $this->command->warn(
                    "TransactionSeeder melewati transaksi dummy tanpa total valid: {$sample['marker']}."
                );

                continue;
            }

            $medicalRecordId = null;

            if ($sample['with_record']) {
                $medicalRecordId = MedicalRecord::where('patient_id', $patient->id)
                    ->latest()
                    ->value('id');
            }

            DB::transaction(function () use (
                $sample,
                $patient,
                $admin,
                $details,
                $total,
                $medicalRecordId
            ) {
                $transaction = Transaction::updateOrCreate(
                    ['notes' => $sample['marker']],
                    [
                        'patient_id' => $patient->id,
                        'medical_record_id' => $medicalRecordId,
                        'user_id' => $admin->id,
                        'total_amount' => $total,
                        'payment_status' => $sample['payment_status'],
                        'paid_at' => $sample['payment_status'] === 'lunas' ? now() : null,
                        'paid_by' => $sample['payment_status'] === 'lunas' ? $admin->id : null,
                    ]
                );

                // Tulis ulang detail agar tidak menggandakan data saat seeder diulang.
                $transaction->details()->delete();
                $transaction->details()->createMany($details);
            });
        }

        $this->command->info('TransactionSeeder: data transaksi dummy berhasil dibuat.');
    }
}
