<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Membuat tabel detail item layanan pada transaksi (US-1005).
     */
    public function up(): void
    {
        Schema::create('transaction_details', function (Blueprint $table) {
            // Primary Key
            $table->id();

            // Relasi ke transaksi induk
            $table->foreignId('transaction_id')
                ->constrained('transactions')
                ->cascadeOnDelete();

            // Relasi ke master layanan
            $table->foreignId('service_id')
                ->constrained('services')
                ->restrictOnDelete();

            // Snapshot nama dan harga saat transaksi dibuat
            $table->string('service_name');
            $table->decimal('price', 12, 2);

            $table->unsignedInteger('quantity')->default(1);
            $table->decimal('subtotal', 12, 2);

            $table->timestamps();
        });
    }

    /**
     * Menghapus tabel detail transaksi.
     */
    public function down(): void
    {
        Schema::dropIfExists('transaction_details');
    }
};
