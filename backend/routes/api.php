<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\HospitalizationController;
use App\Http\Controllers\OwnerController;
use App\Http\Controllers\PatientController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\ServiceController;
use App\Http\Controllers\TransactionController;
use Illuminate\Support\Facades\Route;

// Public Routes
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');
Route::post('/register', [AuthController::class, 'register']);

// Protected Routes
Route::middleware('auth:api')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::post('/refresh', [AuthController::class, 'refresh']);
    Route::get('/me', [AuthController::class, 'me']);
    Route::put('/profile', [AuthController::class, 'updateProfile']);

    // Semua role bisa akses Pasien (Backend akan memfilter datanya)
    Route::middleware('role:admin,manajer,dokter,paramedik,pemilik')->group(function () {
        Route::apiResource('patients', PatientController::class);
    });

    // Hanya Admin & Paramedik yang bisa kelola Pemilik
    Route::middleware('role:admin,manajer,paramedik')->group(function () {
        Route::apiResource('owners', OwnerController::class);
    });

    // Hanya Admin & Manajer yang bisa kelola Layanan
    Route::middleware('role:admin,manajer')->group(function () {
        Route::apiResource('services', ServiceController::class);
    });

    // Riwayat medis hanya untuk Dokter dan Paramedik
    Route::middleware('role:dokter,paramedik')->group(function () {
        Route::get(
            '/patients/{patient}/medical-records',
            [PatientController::class, 'medicalRecords']
        );
    });

    // Kelola Rawat Inap & Daily Monitoring (Hanya staf klinik, Pemilik tidak bisa akses)
    Route::middleware('role:admin,manajer,dokter,paramedik')->prefix('hospitalizations')->group(function () {
        Route::get('/', [HospitalizationController::class, 'index']);
        Route::post('/', [HospitalizationController::class, 'store']);
        Route::get('/{id}', [HospitalizationController::class, 'show']);
        Route::post('/{id}/monitorings', [HospitalizationController::class, 'storeMonitoring']);
        Route::patch('/{id}/discharge', [HospitalizationController::class, 'discharge']);
    });

    // Transaksi pembayaran (US-1005) — hanya admin yang boleh membuat & melunasi.
    Route::middleware('role:admin')->group(function () {
        Route::get('/transactions', [TransactionController::class, 'index']);
        Route::post('/transactions', [TransactionController::class, 'store']);
        Route::get('/transactions/{transaction}', [TransactionController::class, 'show']);
        Route::patch('/transactions/{transaction}/pay', [TransactionController::class, 'pay']);
    });

    // Laporan Kunjungan (US-4001) & Laporan Keuangan (US-4002) — diakses oleh Admin & Manajer
    Route::middleware('role:admin,manajer')->group(function () {
        Route::get('/reports/visits', [ReportController::class, 'visits']);
        Route::get('/reports/financial', [ReportController::class, 'financial']);
    });
});
