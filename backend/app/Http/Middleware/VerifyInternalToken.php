<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class VerifyInternalToken
{
    public function handle(Request $request, Closure $next): Response
    {
        $expected = (string) config('florion.internal_token');

        // Token kosong = tolak semua, supaya endpoint tidak terbuka tanpa sengaja.
        if ($expected === '' || ! hash_equals($expected, (string) $request->header('X-Internal-Token'))) {
            return response()->json(['success' => false, 'message' => 'Token internal tidak valid.'], 401);
        }

        return $next($request);
    }
}
