<?php

namespace App\Services;

use App\Models\WhatsappLog;
use App\Models\WhatsappTemplate;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use App\Models\Patient;
use App\Models\Owner;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class WhatsappService
{
    /**
     * Kirim pesan WhatsApp berdasarkan event_key template
     */
    public function sendByEvent(string $eventKey, string $phone, string $ownerName, array $variables = []): array
    {
        $template = WhatsappTemplate::where('event_key', $eventKey)->first();

        if (!$template) {
            return [
                'success' => false,
                'message' => "Template event '{$eventKey}' tidak ditemukan.",
            ];
        }

        // Susun pesan dengan mengganti placeholder variabel
        $allVars = array_merge(['owner_name' => $ownerName], $variables);
        $messageBody = $template->message_template;

        foreach ($allVars as $key => $value) {
            $messageBody = str_replace('{' . $key . '}', (string) $value, $messageBody);
        }

        $normalizedPhone = $this->normalizePhone($phone);

        // Cek apakah fitur WA global atau template spesifik dinonaktifkan
        $globalEnabled = filter_var(env('WHATSAPP_ENABLED', true), FILTER_VALIDATE_BOOLEAN);
        if (!$globalEnabled || !$template->is_active) {
            WhatsappLog::create([
                'event_key' => $eventKey,
                'recipient_phone' => $normalizedPhone,
                'recipient_name' => $ownerName,
                'message_body' => $messageBody,
                'status' => 'disabled',
                'response_log' => 'Notifikasi WhatsApp sedang dinonaktifkan oleh Admin.',
            ]);

            return [
                'success' => true,
                'status' => 'disabled',
                'message' => 'Notifikasi WhatsApp dinonaktifkan, pesan tidak dikirim.',
            ];
        }

        return $this->dispatchToFonnte($eventKey, $normalizedPhone, $ownerName, $messageBody);
    }

    /**
     * Kirim request ke API Fonnte & catat hasilnya di whatsapp_logs
     */
    public function dispatchToFonnte(?string $eventKey, string $phone, string $recipientName, string $messageBody): array
    {
        $apiUrl = env('FONNTE_API_URL', 'https://api.fonnte.com/send');
        $token = env('FONNTE_TOKEN', '');

        // Mode Simulasi jika token Fonnte belum dikonfigurasi
        if (empty($token) || $token === 'isi_token_fonnte_disini') {
            WhatsappLog::create([
                'event_key' => $eventKey,
                'recipient_phone' => $phone,
                'recipient_name' => $recipientName,
                'message_body' => $messageBody,
                'status' => 'simulated',
                'response_log' => 'Mode simulasi: FONNTE_TOKEN belum diisi di .env.',
            ]);

            return [
                'success' => true,
                'status' => 'simulated',
                'message' => 'Pesan dicatat dalam mode simulasi (Token Fonnte belum diatur).',
            ];
        }

        try {
            $response = Http::timeout(10)
                ->withHeaders([
                    'Authorization' => $token,
                ])
                ->asForm()
                ->post($apiUrl, [
                    'target' => $phone,
                    'message' => $messageBody,
                    'countryCode' => '62',
                ]);

            $body = $response->json();
            $isSuccess = $response->successful() && ($body['status'] ?? false) === true;

            if ($isSuccess) {
                WhatsappLog::create([
                    'event_key' => $eventKey,
                    'recipient_phone' => $phone,
                    'recipient_name' => $recipientName,
                    'message_body' => $messageBody,
                    'status' => 'sent',
                    'response_log' => json_encode($body),
                ]);

                return [
                    'success' => true,
                    'status' => 'sent',
                    'message' => 'Notifikasi WhatsApp berhasil dikirim.',
                ];
            }

            // Jika API Fonnte mengembalikan gagal (misal device disconnect / nomor invalid)
            $errorDetail = json_encode($body ?? $response->body());
            Log::error("WhatsApp Fonnte gagal dikirim ke {$phone}: {$errorDetail}");

            WhatsappLog::create([
                'event_key' => $eventKey,
                'recipient_phone' => $phone,
                'recipient_name' => $recipientName,
                'message_body' => $messageBody,
                'status' => 'failed',
                'response_log' => $errorDetail,
            ]);

            return [
                'success' => false,
                'status' => 'failed',
                'message' => 'Pengiriman WhatsApp gagal dan sudah dicatat di error log.',
            ];
        } catch (\Throwable $e) {
            Log::error("Exception WhatsApp Gateway ({$phone}): " . $e->getMessage());

            WhatsappLog::create([
                'event_key' => $eventKey,
                'recipient_phone' => $phone,
                'recipient_name' => $recipientName,
                'message_body' => $messageBody,
                'status' => 'failed',
                'response_log' => $e->getMessage(),
            ]);

            return [
                'success' => false,
                'status' => 'failed',
                'message' => 'Terjadi kesalahan koneksi ke WhatsApp Gateway (tercatat di log).',
            ];
        }
    }

    /**
     * Ubah awalan 08xxx menjadi 628xxx
     */
    private function normalizePhone(string $phone): string
    {
        $cleaned = preg_replace('/[^0-9]/', '', $phone);
        if (str_starts_with($cleaned, '0')) {
            return '62' . substr($cleaned, 1);
        }
        return $cleaned;
    }
}
