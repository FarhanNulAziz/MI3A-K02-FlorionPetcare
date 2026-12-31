<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Owner;
use App\Models\Patient;
use App\Models\WhatsappLog;
use App\Models\WhatsappTemplate;
use App\Services\WhatsappService;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    protected WhatsappService $whatsappService;

    public function __construct(WhatsappService $whatsappService)
    {
        $this->whatsappService = $whatsappService;
    }

    // GET /api/notifications/templates - Ambil semua template & status aktif
    public function getTemplates()
    {
        $templates = WhatsappTemplate::orderBy('id')->get();
        return response()->json([
            'success' => true,
            'data' => $templates,
        ]);
    }

    // PUT /api/notifications/templates/{id} - Ubah isi template atau aktif/nonaktif
    public function updateTemplate(Request $request, $id)
    {
        $template = WhatsappTemplate::findOrFail($id);

        $validated = $request->validate([
            'title' => 'sometimes|string|max:255',
            'message_template' => 'sometimes|string',
            'is_active' => 'sometimes|boolean',
        ]);

        $template->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'Template notifikasi berhasil diperbarui.',
            'data' => $template,
        ]);
    }

    // GET /api/notifications/logs - Ambil riwayat & error log pengiriman WA
    public function getLogs()
    {
        $logs = WhatsappLog::orderByDesc('created_at')->limit(50)->get();
        return response()->json([
            'success' => true,
            'data' => $logs,
        ]);
    }

    // POST /api/notifications/trigger - Endpoint trigger langsung dengan nomor HP
    public function trigger(Request $request)
    {
        $validated = $request->validate([
            'event_key' => 'required|string',
            'phone' => 'required|string',
            'owner_name' => 'required|string',
            'patient_name' => 'nullable|string',
        ]);

        $result = $this->whatsappService->sendByEvent(
            $validated['event_key'],
            $validated['phone'],
            $validated['owner_name'],
            ['patient_name' => $validated['patient_name'] ?? '-']
        );

        return response()->json($result, $result['success'] ? 200 : 502);
    }

    // POST /api/internal/notifications/trigger-patient - Dipanggil microservice (inpatient-service)
    public function triggerByPatient(Request $request)
    {
        $validated = $request->validate([
            'event_key' => 'required|string',
            'patient_id' => 'required|integer',
            'owner_id' => 'nullable|integer',
        ]);

        $patient = Patient::with('owner')->find($validated['patient_id']);
        $owner = $patient?->owner ?? (!empty($validated['owner_id']) ? Owner::find($validated['owner_id']) : null);

        if (!$owner || empty($owner->phone) || $owner->phone === '-') {
            return response()->json([
                'success' => false,
                'message' => 'Nomor telepon pemilik hewan tidak tersedia.',
            ], 404);
        }

        $result = $this->whatsappService->sendByEvent(
            $validated['event_key'],
            $owner->phone,
            $owner->name,
            ['patient_name' => $patient?->name ?? 'Pasien']
        );

        return response()->json($result, $result['success'] ? 200 : 502);
    }

    // POST /api/notifications/logs/{id}/retry
    public function retry($id)
    {
        $result = $this->whatsappService->resend(WhatsappLog::findOrFail($id));

        return response()->json($result, $result['success'] ? 200 : 422);
    }

    // POST /api/notifications/test - Uji kirim pesan WA dari halaman Admin
    public function sendTest(Request $request)
    {
        $validated = $request->validate([
            'phone' => 'required|string',
            'event_key' => 'required|string',
        ]);

        $result = $this->whatsappService->sendByEvent(
            $validated['event_key'],
            $validated['phone'],
            'Budi Santoso (Test)',
            ['patient_name' => 'Milo (Test)']
        );

        return response()->json($result);
    }
}
