<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Membuat tabel transaksi pembayaran (US-1005).
     */
    public function up(): void
    {
        Schema::create('transactions', function (Blueprint $table) {
            // Primary Key
            $table->id();

            // Relasi ke pasien yang bertransaksi
            $table->foreignId('patient_id')
                ->constrained('patients')
                ->restrictOnDelete();

            /*
             * Rekam medis SOAP disimpan oleh EMR Service di database terpisah
             * (florion_emr), sehingga tidak memungkinkan foreign key lintas database.
             * Kolom ini hanya menyimpan referensi ID dan divalidasi ke EMR Service.
             */
            $table->unsignedBigInteger('medical_record_id')->nullable();

            // Relasi ke admin yang membuat transaksi
            $table->foreignId('user_id')
                ->constrained('users')
                ->restrictOnDelete();

            // Nominal total dihitung di server dari harga layanan
            $table->decimal('total_amount', 12, 2);
            $table->string('payment_status')->default('belum');

            // Waktu dan admin yang melunasi transaksi
            $table->timestamp('paid_at')->nullable();
            $table->foreignId('paid_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->text('notes')->nullable();
            $table->timestamps();

            // Index untuk pencarian data transaksi
            $table->index('medical_record_id');
            $table->index('patient_id');
            $table->index('payment_status');
            $table->index('created_at');
        });
    }

    /**
     * Menghapus tabel transaksi.
     */
    public function down(): void
    {
        Schema::dropIfExists('transactions');
    }
};
