<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Tabel Template Pesan WhatsApp (Dapat dikonfigurasi Admin)
        Schema::create('whatsapp_templates', function (Blueprint $table) {
            $table->id();
            $table->string('event_key')->unique(); // contoh: patient_registered, inpatient_completed
            $table->string('title');
            $table->text('message_template');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        // 2. Tabel Log Pengiriman WhatsApp (Mencatat sukses & error log)
        Schema::create('whatsapp_logs', function (Blueprint $table) {
            $table->id();
            $table->string('event_key')->nullable();
            $table->string('recipient_phone');
            $table->string('recipient_name')->nullable();
            $table->text('message_body');
            $table->enum('status', ['sent', 'failed', 'simulated', 'disabled'])->default('sent');
            $table->text('response_log')->nullable();
            $table->timestamps();
        });

        // 3. Isi Data Awal Template Default
        DB::table('whatsapp_templates')->insert([
            [
                'event_key' => 'patient_registered',
                'title' => 'Pendaftaran Pasien Berhasil',
                'message_template' => "Halo *{owner_name}*,\n\nPendaftaran pasien hewan *{patient_name}* di *Florion Petcare* telah berhasil dicatat.\nTerima kasih telah mempercayakan kesehatan hewan kesayangan Anda kepada kami.",
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'event_key' => 'inpatient_completed',
                'title' => 'Rawat Inap Selesai (Pasien Pulang)',
                'message_template' => "Halo *{owner_name}*,\n\nKabar baik! Perawatan rawat inap untuk *{patient_name}* di *Florion Petcare* telah selesai dan pasien sudah diperbolehkan pulang.\nSilakan menuju bagian administrasi untuk penyelesaian administrasi. Terima kasih!",
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('whatsapp_logs');
        Schema::dropIfExists('whatsapp_templates');
    }
};
