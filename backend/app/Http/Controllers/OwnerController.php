<?php

namespace App\Http\Controllers;

use App\Models\Owner;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Database\QueryException;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class OwnerController extends Controller
{
    public function index(Request $request)
    {
        $search = $request->query('search');
        $query = Owner::query();

        if ($search) {
            $query->where('name', 'like', "%{$search}%")
                  ->orWhere('phone', 'like', "%{$search}%");
        }

        return response()->json([
            'success' => true,
            'data'    => $query->orderBy('name')->get()
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'name'    => 'required|string|max:100',
            'phone'   => 'required|string|max:20',
            'email'   => ['required', 'email', 'max:100', Rule::unique('owners', 'email')],
            'address' => 'required|string',
        ]);

        $existingUser = User::where('email', $validated['email'])->first();
        if ($existingUser && $existingUser->role !== 'pemilik') {
            throw ValidationException::withMessages([
                'email' => ['Email ini sudah terdaftar sebagai akun staf klinik.'],
            ]);
        }

        $owner = DB::transaction(function () use ($validated) {
            $owner = Owner::create($validated);

            User::firstOrCreate(
                ['email' => $owner->email],
                [
                    'name'      => $owner->name,
                    'password'  => Hash::make('pemilik123'),
                    'role'      => 'pemilik',
                    'is_active' => true,
                ]
            );

            return $owner;
        });

        return response()->json([
            'success' => true,
            'message' => 'Data pemilik dan akun login berhasil dibuat.',
            'data'    => $owner,
        ], 201);
    }

    public function show($id)
    {
        $owner = Owner::findOrFail($id);
        return response()->json(['success' => true, 'data' => $owner]);
    }

    public function update(Request $request, $id)
    {
        $owner = Owner::findOrFail($id);

        $validated = $request->validate([
            'name'    => 'required|string|max:100',
            'phone'   => 'required|string|max:20',
            'email'   => ['required', 'email', 'max:100', Rule::unique('owners', 'email')->ignore($owner->id)],
            'address' => 'required|string',
        ]);

        $oldEmail = $owner->email;
        if ($oldEmail !== $validated['email']) {
            $conflictUser = User::where('email', $validated['email'])->first();
            if ($conflictUser) {
                throw ValidationException::withMessages([
                    'email' => ['Email tersebut sudah digunakan oleh akun lain.'],
                ]);
            }
        }

        DB::transaction(function () use ($owner, $validated, $oldEmail) {
            $owner->update($validated);

            $user = User::where('email', $oldEmail)->where('role', 'pemilik')->first();
            if ($user) {
                $user->update([
                    'email' => $owner->email,
                    'name'  => $owner->name,
                ]);
            }
        });

        return response()->json([
            'success' => true,
            'message' => 'Data pemilik berhasil diperbarui.',
            'data'    => $owner->fresh(),
        ]);
    }

    public function destroy($id)
    {
        $owner = Owner::findOrFail($id);

        try {
            DB::transaction(function () use ($owner) {
                $email = $owner->email;
                $owner->delete();
                User::where('email', $email)->where('role', 'pemilik')->delete();
            });

            return response()->json([
                'success' => true,
                'message' => 'Data pemilik dan akun login berhasil dihapus.',
            ]);
        } catch (QueryException $e) {
            if ($e->getCode() == "23000") {
                return response()->json([
                    'success' => false,
                    'message' => 'Gagal menghapus! Pemilik ini masih memiliki data hewan terdaftar.',
                ], 400);
            }
            return response()->json([
                'success' => false,
                'message' => 'Error Sistem: ' . $e->getMessage(),
            ], 500);
        }
    }
}
