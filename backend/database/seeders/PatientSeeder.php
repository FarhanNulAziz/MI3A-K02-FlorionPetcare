<?php

namespace Database\Seeders;

use App\Models\Owner;
use App\Models\Patient;
use Illuminate\Database\Seeder;

class PatientSeeder extends Seeder
{
    public function run(): void
    {
        // Pastikan owner tersedia agar seeder aman dijalankan mandiri.
        $owner = Owner::firstOrCreate(
            ['email' => 'budi.santoso@florion.test'],
            [
                'name' => 'Budi Santoso',
                'address' => 'Jl. Melati No. 10',
                'phone' => '081234567890',
            ]
        );

        Patient::firstOrCreate(
            [
                'name' => 'Milo',
                'owner_id' => $owner->id,
            ],
            [
                'species' => 'Kucing',
                'breed' => 'Persia',
                'age' => 2,
                'weight' => 4.50,
                'notes' => 'Pasien uji untuk pemeriksaan medis.',
            ]
        );
    }
}
