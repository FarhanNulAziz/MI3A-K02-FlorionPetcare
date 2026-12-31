<?php

use App\Http\Controllers\Api\Admin\AdminUserController;
use App\Http\Controllers\Api\Admin\BackupController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\AuthController;
use App\Http\Middleware\VerifyInternalToken;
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

// Internal Auto-Billing Webhook (dari microservice Farmasi & Rawat Inap)
Route::post('/internal/billing/auto-queue', [TransactionController::class, 'autoQueue']);

// Notifikasi WA dari inpatient-service (tanpa JWT, pakai X-Internal-Token)
Route::post('/internal/notifications/trigger-patient', [NotificationController::class, 'triggerByPatient'])
    ->middleware(VerifyInternalToken::class);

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

    // Dokter juga butuh membaca daftar pemilik saat menambah/mengedit pasien
    Route::middleware('role:admin,manajer,dokter,paramedik')->group(function () {
        Route::get('/owners', [OwnerController::class, 'index']);
        Route::get('/owners/{owner}', [OwnerController::class, 'show']);
    });

    // Hanya Admin, Manajer & Paramedik yang bisa tambah/ubah/hapus Pemilik
    Route::middleware('role:admin,manajer,paramedik')->group(function () {
        Route::post('/owners', [OwnerController::class, 'store']);
        Route::put('/owners/{owner}', [OwnerController::class, 'update']);
        Route::patch('/owners/{owner}', [OwnerController::class, 'update']);
        Route::delete('/owners/{owner}', [OwnerController::class, 'destroy']);
    });

    // Hanya Admin & Manajer yang bisa kelola Layanan
    Route::middleware('role:admin,manajer')->group(function () {
        Route::apiResource('services', ServiceController::class);
    });

    // Riwayat medis untuk Dokter, Paramedik, Admin & Manajer
    Route::middleware('role:admin,manajer,dokter,paramedik')->group(function () {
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

    // Laporan Kunjungan, Log Aktivitas Login & Laporan Keuangan — diakses oleh Admin & Manajer
    Route::middleware('role:admin,manajer')->group(function () {
        Route::get('/reports/visits', [ReportController::class, 'visits']);
        Route::get('/reports/login-logs', [ReportController::class, 'loginLogs']);
        Route::get('/reports/financial', [ReportController::class, 'financial']);
    });

    // Notifikasi WhatsApp (US-5001)
    Route::prefix('notifications')->middleware('role:admin')->group(function () {
        Route::get('/templates', [NotificationController::class, 'getTemplates']);
        Route::put('/templates/{id}', [NotificationController::class, 'updateTemplate']);
        Route::get('/logs', [NotificationController::class, 'getLogs']);
        Route::post('/logs/{id}/retry', [NotificationController::class, 'retry']);
        Route::post('/trigger', [NotificationController::class, 'trigger']);
        Route::post('/test', [NotificationController::class, 'sendTest']);
    });

       // Backup Database (US-5002) — hanya Admin yang bisa akses
Route::prefix('admin/backups')->middleware('role:admin')->group(function () {
    Route::get('/', [BackupController::class, 'index']);
    Route::post('/', [BackupController::class, 'store'])->middleware('throttle:3,1');
    Route::get('/status/{runId?}', [BackupController::class, 'status']);
    Route::get('/{filename}/download', [BackupController::class, 'download']);
    Route::post('/{filename}/restore', [BackupController::class, 'restore']);
    Route::delete('/{filename}', [BackupController::class, 'destroy']);
});

// Kelola Pengguna / Karyawan — khusus Admin
Route::prefix('admin/users')->middleware('role:admin')->group(function () {
    Route::get('/', [AdminUserController::class, 'index']);
    Route::post('/', [AdminUserController::class, 'store']);
    Route::put('/{id}', [AdminUserController::class, 'update']);
    Route::patch('/{id}/status', [AdminUserController::class, 'toggleStatus']);
    Route::patch('/{id}/reset-password', [AdminUserController::class, 'resetPassword']);
});
});
