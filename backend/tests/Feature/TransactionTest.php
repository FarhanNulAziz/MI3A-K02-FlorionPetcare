<?php

namespace Tests\Feature;

use App\Models\Owner;
use App\Models\Patient;
use App\Models\Service;
use App\Models\Transaction;
use App\Models\TransactionDetail;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\TestCase;

class TransactionTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(string $role, string $email): User
    {
        return User::create([
            'name' => 'User '.$role,
            'email' => $email,
            'password' => Hash::make('password123'),
            'role' => $role,
            'is_active' => true,
        ]);
    }

    private function login(string $email): string
    {
        return $this->postJson('/api/login', [
            'email' => $email,
            'password' => 'password123',
        ])->assertOk()->json('access_token');
    }

    private function tokenFor(string $role, string $email): string
    {
        $this->makeUser($role, $email);

        return $this->login($email);
    }

    /**
     * Guard JWT di test perlu di-reset saat berganti user/token.
     */
    private function resetAuthState(): void
    {
        $this->app->forgetInstance('tymon.jwt');
        $this->app->forgetInstance('tymon.jwt.auth');
        $this->app['auth']->forgetGuards();
    }

    private function headers(string $token): array
    {
        return ['Authorization' => "Bearer $token"];
    }

    private function makePatient(string $ownerEmail = 'budi@example.com'): Patient
    {
        $owner = Owner::create([
            'name' => 'Budi Santoso',
            'address' => 'Jl. Melati No. 10',
            'phone' => '081234567890',
            'email' => $ownerEmail,
        ]);

        return Patient::create([
            'owner_id' => $owner->id,
            'name' => 'Milo',
            'species' => 'Kucing',
            'gender' => 'Jantan',
            'age' => 2,
            'weight' => 4.50,
        ]);
    }

    private function makeService(string $name, float $price, bool $active = true): Service
    {
        return Service::create([
            'name' => $name,
            'price' => $price,
            'description' => 'Layanan uji',
            'is_active' => $active,
        ]);
    }

    private function payload(
        Patient $patient,
        array $items,
        ?int $medicalRecordId = null,
        string $paymentStatus = 'belum',
        array $extra = []
    ): array {
        return array_merge([
            'patient_id' => $patient->id,
            'medical_record_id' => $medicalRecordId,
            'payment_status' => $paymentStatus,
            'notes' => 'Catatan transaksi uji',
            'items' => $items,
        ], $extra);
    }

    /**
     * Error validasi Laravel memakai key dotted, jadi dibaca langsung dari array.
     */
    private function assertError($response, string $key, string $message): void
    {
        $errors = $response->json('errors', []);

        $this->assertSame($message, $errors[$key][0] ?? null);
    }

    private function makeTransaction(
        Patient $patient,
        User $admin,
        string $status = 'belum',
        array $overrides = []
    ): Transaction {
        return Transaction::create(array_merge([
            'patient_id' => $patient->id,
            'medical_record_id' => null,
            'user_id' => $admin->id,
            'total_amount' => 50000,
            'payment_status' => $status,
            'paid_at' => $status === 'lunas' ? now() : null,
            'paid_by' => $status === 'lunas' ? $admin->id : null,
            'notes' => 'Transaksi uji pelunasan',
        ], $overrides));
    }

    public function test_admin_dapat_menyimpan_transaksi_lunas(): void
    {
        $admin = $this->makeUser('admin', 'admin-transaksi@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $grooming = $this->makeService('Grooming Uji', 50000);
        $vaksin = $this->makeService('Vaksinasi Uji', 30000);

        Http::fake();

        $this->postJson('/api/transactions', $this->payload($patient, [
            ['service_id' => $grooming->id, 'quantity' => 2],
            ['service_id' => $vaksin->id],
        ], null, 'lunas'), $this->headers($token))
            ->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('message', 'Transaksi berhasil disimpan.')
            ->assertJsonPath('data.payment_status', 'lunas')
            ->assertJsonPath('data.total_amount', '130000.00')
            ->assertJsonPath('data.patient.owner.name', 'Budi Santoso')
            ->assertJsonCount(2, 'data.details');

        $transaction = Transaction::firstOrFail();

        $this->assertSame('130000.00', $transaction->total_amount);
        $this->assertNotNull($transaction->paid_at);
        $this->assertSame($admin->id, $transaction->paid_by);
        $this->assertSame($admin->id, $transaction->user_id);

        $this->assertDatabaseHas('transaction_details', [
            'transaction_id' => $transaction->id,
            'service_id' => $grooming->id,
            'service_name' => 'Grooming Uji',
            'price' => 50000,
            'quantity' => 2,
            'subtotal' => 100000,
        ]);

        Http::assertNothingSent();
    }

    public function test_admin_dapat_menyimpan_transaksi_belum_lunas(): void
    {
        $admin = $this->makeUser('admin', 'admin-belum@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $service = $this->makeService('Rawat Inap Uji', 75000);

        $this->postJson('/api/transactions', $this->payload($patient, [
            ['service_id' => $service->id, 'quantity' => 1],
        ]), $this->headers($token))
            ->assertCreated()
            ->assertJsonPath('data.payment_status', 'belum')
            ->assertJsonPath('data.total_amount', '75000.00')
            ->assertJsonPath('data.paid_at', null)
            ->assertJsonPath('data.paid_by', null);

        $this->assertDatabaseHas('transactions', [
            'patient_id' => $patient->id,
            'payment_status' => 'belum',
            'total_amount' => 75000,
        ]);
    }

    public function test_total_dihitung_server_dan_mengabaikan_harga_dari_client(): void
    {
        $admin = $this->makeUser('admin', 'admin-total@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $service = $this->makeService('Layanan Harga Server', 40000);

        $this->postJson('/api/transactions', $this->payload($patient, [
            [
                'service_id' => $service->id,
                'quantity' => 2,
                'price' => 1,
                'subtotal' => 1,
            ],
        ], null, 'belum', ['total_amount' => 1]), $this->headers($token))
            ->assertCreated()
            ->assertJsonPath('data.total_amount', '80000.00')
            ->assertJsonPath('data.details.0.price', '40000.00')
            ->assertJsonPath('data.details.0.subtotal', '80000.00');

        $this->assertDatabaseHas('transactions', [
            'id' => Transaction::firstOrFail()->id,
            'total_amount' => 80000,
        ]);
    }

    public function test_transaksi_ditolak_jika_item_kosong_atau_tidak_ada(): void
    {
        $admin = $this->makeUser('admin', 'admin-kosong@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();

        $this->postJson('/api/transactions', $this->payload($patient, []), $this->headers($token))
            ->assertStatus(422)
            ->assertJsonPath('errors.items.0', 'Minimal satu item layanan wajib dipilih.');

        $payload = $this->payload($patient, []);
        unset($payload['items']);

        $this->postJson('/api/transactions', $payload, $this->headers($token))
            ->assertStatus(422)
            ->assertJsonPath('errors.items.0', 'Minimal satu item layanan wajib dipilih.');

        $this->assertDatabaseCount('transactions', 0);
        $this->assertDatabaseCount('transaction_details', 0);
    }

    public function test_transaksi_menolak_layanan_tidak_ada_dan_nonaktif(): void
    {
        $admin = $this->makeUser('admin', 'admin-layanan@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $nonaktif = $this->makeService('Layanan Nonaktif', 25000, false);

        $response = $this->postJson('/api/transactions', $this->payload($patient, [
            ['service_id' => 999999, 'quantity' => 1],
        ]), $this->headers($token))->assertStatus(422);
        $this->assertError($response, 'items.0.service_id', 'Layanan tidak ditemukan.');

        $this->postJson('/api/transactions', $this->payload($patient, [
            ['service_id' => $nonaktif->id, 'quantity' => 1],
        ]), $this->headers($token))
            ->assertStatus(422)
            ->assertJsonPath('errors.items.0', 'Layanan Layanan Nonaktif tidak aktif.');

        $this->assertDatabaseCount('transactions', 0);
    }

    public function test_item_layanan_sama_digabung_quantitinya(): void
    {
        $admin = $this->makeUser('admin', 'admin-duplikat@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $service = $this->makeService('Layanan Duplikat', 60000);

        $this->postJson('/api/transactions', $this->payload($patient, [
            ['service_id' => $service->id, 'quantity' => 1],
            ['service_id' => $service->id, 'quantity' => 2],
        ]), $this->headers($token))
            ->assertCreated()
            ->assertJsonPath('data.total_amount', '180000.00')
            ->assertJsonCount(1, 'data.details')
            ->assertJsonPath('data.details.0.quantity', 3)
            ->assertJsonPath('data.details.0.subtotal', '180000.00');

        $this->assertDatabaseCount('transaction_details', 1);
    }

    public function test_tanpa_medical_record_id_tidak_memanggil_emr(): void
    {
        $admin = $this->makeUser('admin', 'admin-tanpa-emr@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $service = $this->makeService('Layanan Tanpa EMR', 30000);

        Http::fake();

        $this->postJson('/api/transactions', $this->payload($patient, [
            ['service_id' => $service->id, 'quantity' => 1],
        ], null), $this->headers($token))
            ->assertCreated();

        Http::assertNothingSent();
        $this->assertDatabaseHas('transactions', [
            'patient_id' => $patient->id,
            'medical_record_id' => null,
        ]);
    }

    public function test_medical_record_id_valid_milik_pasien_dapat_disimpan(): void
    {
        $admin = $this->makeUser('admin', 'admin-emr-valid@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $service = $this->makeService('Layanan EMR Valid', 45000);

        Http::fake([
            "*/patients/{$patient->id}/medical-records" => Http::response([
                'patient_id' => $patient->id,
                'total' => 1,
                'timeline' => [
                    ['id' => 77, 'assessment' => 'Infeksi ringan'],
                ],
            ], 200),
        ]);

        $this->postJson('/api/transactions', $this->payload($patient, [
            ['service_id' => $service->id, 'quantity' => 1],
        ], 77), $this->headers($token))
            ->assertCreated()
            ->assertJsonPath('data.medical_record_id', 77);

        Http::assertSent(function ($request) use ($token) {
            return $request->hasHeader('Authorization', "Bearer {$token}");
        });

        $this->assertDatabaseHas('transactions', [
            'patient_id' => $patient->id,
            'medical_record_id' => 77,
        ]);
    }

    public function test_medical_record_id_bukan_milik_pasien_ditolak(): void
    {
        $admin = $this->makeUser('admin', 'admin-emr-salah@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $service = $this->makeService('Layanan EMR Salah', 45000);

        Http::fake([
            "*/patients/{$patient->id}/medical-records" => Http::response([
                'patient_id' => $patient->id,
                'total' => 1,
                'timeline' => [
                    ['id' => 88, 'assessment' => 'Milik pasien lain'],
                ],
            ], 200),
        ]);

        $this->postJson('/api/transactions', $this->payload($patient, [
            ['service_id' => $service->id, 'quantity' => 1],
        ], 77), $this->headers($token))
            ->assertStatus(422)
            ->assertJsonPath(
                'errors.medical_record_id.0',
                'Rekam medis tidak ditemukan untuk pasien ini.'
            );

        $this->assertDatabaseCount('transactions', 0);
    }

    public function test_emr_tidak_tersedia_mengembalikan_503(): void
    {
        $admin = $this->makeUser('admin', 'admin-emr-down@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $service = $this->makeService('Layanan EMR Down', 45000);

        Http::fake([
            '*' => Http::response(['detail' => 'service unavailable'], 500),
        ]);

        $this->postJson('/api/transactions', $this->payload($patient, [
            ['service_id' => $service->id, 'quantity' => 1],
        ], 77), $this->headers($token))
            ->assertStatus(503)
            ->assertJsonPath('message', 'Layanan rekam medis tidak tersedia');

        $this->assertDatabaseCount('transactions', 0);
    }

    public function test_role_non_admin_tidak_dapat_membuat_transaksi(): void
    {
        $patient = $this->makePatient();
        $service = $this->makeService('Layanan Akses', 20000);
        $payload = $this->payload($patient, [
            ['service_id' => $service->id, 'quantity' => 1],
        ]);

        foreach ([
            'dokter' => 'akses-dokter@florion.test',
            'paramedik' => 'akses-paramedik@florion.test',
            'manajer' => 'akses-manajer@florion.test',
            'pemilik' => 'akses-pemilik@florion.test',
        ] as $role => $email) {
            $token = $this->tokenFor($role, $email);
            $this->resetAuthState();

            $this->postJson('/api/transactions', $payload, $this->headers($token))
                ->assertStatus(403);
        }

        $this->assertDatabaseCount('transactions', 0);
    }

    public function test_tanpa_token_tidak_dapat_membuat_transaksi(): void
    {
        $patient = $this->makePatient();

        $this->postJson('/api/transactions', $this->payload($patient, [
            ['service_id' => 1, 'quantity' => 1],
        ]))->assertStatus(401);
    }

    public function test_transaksi_di_rollback_jika_gagal_di_tengah(): void
    {
        $admin = $this->makeUser('admin', 'admin-rollback@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $service = $this->makeService('Layanan Rollback', 55000);

        $event = 'eloquent.creating: '.TransactionDetail::class;
        Event::listen($event, function () {
            throw new RuntimeException('Simulasi gagal di tengah transaksi.');
        });

        $this->withoutExceptionHandling();

        try {
            $this->postJson('/api/transactions', $this->payload($patient, [
                ['service_id' => $service->id, 'quantity' => 1],
            ]), $this->headers($token));

            $this->fail('Transaksi seharusnya gagal dan di-rollback.');
        } catch (RuntimeException $e) {
            $this->assertSame('Simulasi gagal di tengah transaksi.', $e->getMessage());
        } finally {
            Event::forget($event);
        }

        $this->assertDatabaseCount('transactions', 0);
        $this->assertDatabaseCount('transaction_details', 0);
    }

    public function test_admin_dapat_melunasi_transaksi_belum(): void
    {
        $admin = $this->makeUser('admin', 'admin-pay@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $transaction = $this->makeTransaction($patient, $admin, 'belum');

        $this->patchJson("/api/transactions/{$transaction->id}/pay", [], $this->headers($token))
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('message', 'Transaksi berhasil dilunasi.')
            ->assertJsonPath('data.payment_status', 'lunas')
            ->assertJsonPath('data.paid_by', $admin->id);

        $transaction->refresh();

        $this->assertSame('lunas', $transaction->payment_status);
        $this->assertNotNull($transaction->paid_at);
        $this->assertSame($admin->id, $transaction->paid_by);
    }

    public function test_transaksi_sudah_lunas_tidak_dapat_dilunasi_lagi(): void
    {
        $admin = $this->makeUser('admin', 'admin-pay-lunas@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $transaction = $this->makeTransaction($patient, $admin, 'lunas');
        $paidAt = $transaction->paid_at;

        $this->patchJson("/api/transactions/{$transaction->id}/pay", [], $this->headers($token))
            ->assertStatus(422)
            ->assertJsonPath('errors.payment_status.0', 'Transaksi sudah lunas.');

        $transaction->refresh();

        $this->assertSame('lunas', $transaction->payment_status);
        $this->assertTrue($paidAt->equalTo($transaction->paid_at));
    }

    public function test_pelunasan_transaksi_tidak_ada_mengembalikan_404(): void
    {
        $admin = $this->makeUser('admin', 'admin-pay-404@florion.test');
        $token = $this->login($admin->email);

        $this->patchJson('/api/transactions/999999/pay', [], $this->headers($token))
            ->assertStatus(404);
    }

    public function test_role_non_admin_tidak_dapat_melunasi_transaksi(): void
    {
        $admin = $this->makeUser('admin', 'admin-pay-owner@florion.test');
        $patient = $this->makePatient();
        $transaction = $this->makeTransaction($patient, $admin, 'belum');
        $token = $this->tokenFor('dokter', 'pay-dokter@florion.test');

        $this->patchJson("/api/transactions/{$transaction->id}/pay", [], $this->headers($token))
            ->assertStatus(403);

        $this->assertDatabaseHas('transactions', [
            'id' => $transaction->id,
            'payment_status' => 'belum',
            'paid_at' => null,
            'paid_by' => null,
        ]);
    }

    public function test_index_dapat_difilter_berdasarkan_status_pembayaran(): void
    {
        $admin = $this->makeUser('admin', 'admin-index-status@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $service = $this->makeService('Grooming Uji', 50000);
        $belum = $this->makeTransaction($patient, $admin, 'belum');
        $lunas = $this->makeTransaction($patient, $admin, 'lunas');
        TransactionDetail::create([
            'transaction_id' => $lunas->id,
            'service_id' => $service->id,
            'service_name' => 'Grooming Uji',
            'price' => 50000,
            'quantity' => 1,
            'subtotal' => 50000,
        ]);

        $this->getJson('/api/transactions?payment_status=belum', $this->headers($token))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $belum->id)
            ->assertJsonPath('data.0.payment_status', 'belum')
            ->assertJsonPath('data.0.paid_by_name', null);

        $this->getJson('/api/transactions?payment_status=lunas', $this->headers($token))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $lunas->id)
            ->assertJsonPath('data.0.payment_status', 'lunas')
            ->assertJsonPath('data.0.paid_by_name', 'User admin')
            ->assertJsonPath('data.0.patient.owner.name', 'Budi Santoso')
            ->assertJsonCount(1, 'data.0.details');

        $this->getJson('/api/transactions', $this->headers($token))
            ->assertOk()
            ->assertJsonCount(2, 'data');
    }

    public function test_index_filter_status_dapat_digabung_dengan_tanggal_dan_pasien(): void
    {
        $admin = $this->makeUser('admin', 'admin-index-gabungan@florion.test');
        $token = $this->login($admin->email);

        $owner = Owner::create([
            'name' => 'Siti Aminah',
            'address' => 'Jl. Mawar No. 5',
            'phone' => '081298765432',
            'email' => 'siti@example.com',
        ]);
        $patient = Patient::create([
            'owner_id' => $owner->id,
            'name' => 'Luna',
            'species' => 'Anjing',
            'gender' => 'Betina',
            'age' => 3,
            'weight' => 6.50,
        ]);

        $target = $this->makeTransaction($patient, $admin, 'belum');
        $lama = $this->makeTransaction($this->makePatient('budi-lain@example.com'), $admin, 'belum');
        Transaction::whereKey($lama->id)->update([
            'created_at' => now()->subYear(),
            'updated_at' => now()->subYear(),
        ]);

        $this->getJson(
            '/api/transactions?payment_status=belum&start_date='.now()->toDateString().'&patient_name=Siti',
            $this->headers($token)
        )
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $target->id)
            ->assertJsonPath('data.0.patient.name', 'Luna');
    }

    public function test_index_menolak_status_pembayaran_tidak_valid(): void
    {
        $admin = $this->makeUser('admin', 'admin-index-invalid@florion.test');
        $token = $this->login($admin->email);
        $this->makeTransaction($this->makePatient(), $admin, 'belum');

        $this->getJson('/api/transactions?payment_status=menunggu', $this->headers($token))
            ->assertStatus(422)
            ->assertJsonPath('errors.payment_status.0', 'Status pembayaran harus lunas atau belum.');
    }

    public function test_show_menyertakan_informasi_pembayaran_dan_relasi(): void
    {
        $admin = $this->makeUser('admin', 'admin-show@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $service = $this->makeService('Grooming Uji', 50000);
        $transaction = $this->makeTransaction($patient, $admin, 'lunas');
        TransactionDetail::create([
            'transaction_id' => $transaction->id,
            'service_id' => $service->id,
            'service_name' => 'Grooming Uji',
            'price' => 50000,
            'quantity' => 1,
            'subtotal' => 50000,
        ]);

        $response = $this->getJson("/api/transactions/{$transaction->id}", $this->headers($token))
            ->assertOk()
            ->assertJsonPath('data.payment_status', 'lunas')
            ->assertJsonPath('data.total_amount', '50000.00')
            ->assertJsonPath('data.paid_by', $admin->id)
            ->assertJsonPath('data.paid_by_name', 'User admin')
            ->assertJsonPath('data.patient.owner.name', 'Budi Santoso')
            ->assertJsonCount(1, 'data.details');

        $this->assertNotNull($response->json('data.paid_at'));
    }

    public function test_layanan_relatif_tanpa_price_mengembalikan_422(): void
    {
        $admin = $this->makeUser('admin', 'admin-relatif-kosong@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $laboratorium = $this->makeService('Laboratorium', 0);

        $response = $this->postJson('/api/transactions', $this->payload($patient, [
            ['service_id' => $laboratorium->id, 'quantity' => 1],
        ], null, 'lunas'), $this->headers($token))
            ->assertStatus(422);

        $this->assertError($response, 'items.0.price', 'Layanan Laboratorium berharga relatif, harga wajib diisi.');
        $this->assertDatabaseCount('transactions', 0);
        $this->assertDatabaseCount('transaction_details', 0);
    }

    public function test_layanan_relatif_dengan_price_valid_menyimpan_total_benar(): void
    {
        $admin = $this->makeUser('admin', 'admin-relatif-valid@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $operasi = $this->makeService('Operasi Minor', 0);

        $this->postJson('/api/transactions', $this->payload($patient, [
            ['service_id' => $operasi->id, 'quantity' => 2, 'price' => 75000],
        ], null, 'lunas', ['total_amount' => 0]), $this->headers($token))
            ->assertCreated()
            ->assertJsonPath('data.total_amount', '150000.00')
            ->assertJsonPath('data.payment_status', 'lunas')
            ->assertJsonPath('data.details.0.price', '75000.00')
            ->assertJsonPath('data.details.0.subtotal', '150000.00');

        $this->assertDatabaseMissing('transactions', ['total_amount' => 0]);
        $this->assertDatabaseHas('transaction_details', [
            'service_id' => $operasi->id,
            'price' => 75000,
            'quantity' => 2,
            'subtotal' => 150000,
        ]);
    }

    public function test_harga_client_dipakai_hanya_untuk_layanan_relatif(): void
    {
        $admin = $this->makeUser('admin', 'admin-harga-campuran@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $grooming = $this->makeService('Grooming Harga Tetap', 50000);
        $laboratorium = $this->makeService('Laboratorium Relatif', 0);

        $this->postJson('/api/transactions', $this->payload($patient, [
            ['service_id' => $grooming->id, 'quantity' => 1, 'price' => 1],
            ['service_id' => $laboratorium->id, 'quantity' => 2, 'price' => 25000],
        ], null, 'belum'), $this->headers($token))
            ->assertCreated()
            ->assertJsonPath('data.total_amount', '100000.00')
            ->assertJsonPath('data.details.0.price', '50000.00')
            ->assertJsonPath('data.details.1.price', '25000.00');

        $this->assertDatabaseHas('transaction_details', [
            'service_id' => $grooming->id,
            'price' => 50000,
            'subtotal' => 50000,
        ]);
        $this->assertDatabaseHas('transaction_details', [
            'service_id' => $laboratorium->id,
            'price' => 25000,
            'subtotal' => 50000,
        ]);
    }

    public static function invalidRelativePrices(): array
    {
        return [
            'nol' => [0, 'Harga layanan harus lebih dari 0.'],
            'negatif' => [-5000, 'Harga layanan harus lebih dari 0.'],
            'non_numerik' => ['abc', 'Harga layanan harus berupa angka.'],
        ];
    }

    #[DataProvider('invalidRelativePrices')]
    public function test_price_relatif_tidak_valid_mengembalikan_422(int|float|string $price, string $message): void
    {
        $admin = $this->makeUser('admin', 'admin-relatif-invalid@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $petshop = $this->makeService('Petshop', 0);

        $response = $this->postJson('/api/transactions', $this->payload($patient, [
            ['service_id' => $petshop->id, 'quantity' => 1, 'price' => $price],
        ], null, 'lunas'), $this->headers($token))
            ->assertStatus(422);

        $this->assertError($response, 'items.0.price', $message);
        $this->assertDatabaseCount('transactions', 0);
    }

    public function test_total_transaksi_kurang_atau_sama_dengan_nol_ditolak(): void
    {
        $admin = $this->makeUser('admin', 'admin-total-nol@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $layanan = $this->makeService('Layanan Total Nol', -1000);

        $response = $this->postJson('/api/transactions', $this->payload($patient, [
            ['service_id' => $layanan->id, 'quantity' => 1],
        ], null, 'lunas'), $this->headers($token))
            ->assertStatus(422);

        $this->assertError($response, 'total_amount', 'Total transaksi harus lebih dari 0.');
        $this->assertDatabaseCount('transactions', 0);
        $this->assertDatabaseCount('transaction_details', 0);
    }

    public function test_item_relatif_harga_berbeda_tidak_digabung(): void
    {
        $admin = $this->makeUser('admin', 'admin-relatif-duplikat@florion.test');
        $token = $this->login($admin->email);
        $patient = $this->makePatient();
        $laboratorium = $this->makeService('Laboratorium Duplikat', 0);

        $this->postJson('/api/transactions', $this->payload($patient, [
            ['service_id' => $laboratorium->id, 'quantity' => 1, 'price' => 20000],
            ['service_id' => $laboratorium->id, 'quantity' => 1, 'price' => 30000],
        ], null, 'belum'), $this->headers($token))
            ->assertCreated()
            ->assertJsonPath('data.total_amount', '50000.00')
            ->assertJsonCount(2, 'data.details');

        $this->assertDatabaseCount('transaction_details', 2);
        $this->assertDatabaseHas('transaction_details', [
            'service_id' => $laboratorium->id,
            'price' => 20000,
        ]);
        $this->assertDatabaseHas('transaction_details', [
            'service_id' => $laboratorium->id,
            'price' => 30000,
        ]);
    }
}
