import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Middleware: validates Supabase session and enforces role-based routing.
 *
 * PERFORMANCE: Role is cached in a short-lived cookie (`ckp-role`, 5 min TTL).
 * The expensive DB query (users.select('role')) only runs when the cookie is
 * missing or expired — not on every navigation. This cuts middleware latency
 * from ~300ms to ~10ms on repeated page loads.
 */
export async function updateSession(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.next({ request });
  }

  // API integrasi memakai Bearer token sendiri (CKP App), bukan cookie sesi.
  // Jangan redirect ke /login dan jangan sentuh cookie sesi browser.
  // Keep-alive dipanggil cron (tanpa sesi) dan punya otorisasi sendiri.
  if (
    request.nextUrl.pathname.startsWith('/api/integrations/') ||
    request.nextUrl.pathname === '/api/keep-alive'
  ) {
    return NextResponse.next({ request });
  }

  // Kebijakan privasi wajib bisa dibuka publik (syarat verifikasi Google OAuth),
  // tanpa login dan tanpa menyentuh sesi.
  if (request.nextUrl.pathname === '/privasi') {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    supabaseUrl,
    supabaseAnonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Validasi JWT + refresh cookie bila perlu.
  //
  // `getClaims()` memverifikasi tanda tangan token secara LOKAL bila proyek
  // memakai signing key asimetris (proyek ini: ES256). Itu menghilangkan satu
  // round-trip ke Auth server pada setiap navigasi/prefetch — termasuk tepat
  // setelah login, saat dashboard pertama kali dibuka. Bila proyek memakai
  // secret simetris (HS256), Supabase otomatis fallback ke `getUser()`.
  let user: {
    id: string;
    email?: string;
    user_metadata?: Record<string, unknown>;
  } | null = null;

  try {
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    if (claimsError) {
      console.warn('[Middleware] getClaims gagal:', claimsError.message);
    }
    const claims = claimsData?.claims;
    if (claims?.sub) {
      user = {
        id: claims.sub,
        email: claims.email,
        user_metadata: claims.user_metadata as Record<string, unknown> | undefined,
      };
    }
  } catch (err) {
    console.warn('[Middleware] getClaims error:', err);
  }

  const pathname = request.nextUrl.pathname;
  const publicRoutes = ['/login', '/', '/reset-password'];

  // ── Penanda sesi: wajib login tiap kali browser dibuka ──────────────
  // 'sikap-session' adalah SESSION cookie (hilang saat browser ditutup).
  // Bila sesi Supabase masih ada (cookie persisten) TAPI penanda ini tidak
  // ada, artinya browser baru dibuka → paksa login & bersihkan sesi lama.
  //
  // PENGECUALIAN /reset-password: tautan reset dari email harus tetap bisa
  // membuka halaman (dan menukar code menjadi session) walau dibuka di
  // browser baru. Jangan hancurkan cookie sb-* untuk path ini.
  const isResetPasswordPath = pathname === '/reset-password';
  const hasSessionMarker = request.cookies.get('sikap-session')?.value === '1';
  if (user && !hasSessionMarker && !isResetPasswordPath) {
    const isLoginPath = pathname === '/login';
    if (isLoginPath) {
      const res = NextResponse.next({ request });
      request.cookies.getAll().forEach((c) => {
        if (c.name.startsWith('sb-') || c.name.startsWith('ckp-role')) {
          res.cookies.set(c.name, '', { maxAge: 0, path: '/' });
        }
      });
      return res;
    }
    const url = new URL('/login', request.url);
    if (pathname.startsWith('/pegawai/integrasi/pair/')) url.searchParams.set('next', pathname);
    const res = NextResponse.redirect(url);
    request.cookies.getAll().forEach((c) => {
      if (c.name.startsWith('sb-') || c.name.startsWith('ckp-role')) {
        res.cookies.set(c.name, '', { maxAge: 0, path: '/' });
      }
    });
    return res;
  }

  // Not logged in → bersihkan role cache. Halaman "/" LANGSUNG disajikan
  // sebagai halaman login (rewrite, bukan redirect) supaya membuka web tidak
  // memerlukan satu hop permintaan ekstra. Path lain di luar daftar publik
  // tetap dialihkan ke /login.
  if (!user) {
    if (pathname === '/') {
      const response = NextResponse.rewrite(new URL('/login', request.url));
      response.cookies.delete('ckp-role');
      return response;
    }
    let response = NextResponse.next({ request });
    if (!publicRoutes.includes(pathname)) {
      const url = new URL('/login', request.url);
      if (pathname.startsWith('/pegawai/integrasi/pair/')) url.searchParams.set('next', pathname);
      response = NextResponse.redirect(url);
    }
    response.cookies.delete('ckp-role');
    return response;
  }

  if (user) {
    // ── Role resolution with cookie cache ────────────────────────────
    // Check cache first (avoid DB query on every navigation)
    // Scope the cache to the user ID to prevent inheriting old sessions
    const cacheKey = `ckp-role-${user.id}`;
    const cachedRole = request.cookies.get(cacheKey)?.value;
    let role: string | undefined = cachedRole;

    if (role === 'pegawai') {
      role = 'anggota'; // Convert old cached role automatically
    }

    // Only hit the DB when cache is missing (first load or after logout)
    if (!role) {
      // Step 1: Try JWT metadata first (instant, no network)
      role = user.user_metadata?.role as string | undefined;

      // Step 2: Fallback — query DB if JWT metadata doesn't have role
      if (!role || role === 'pegawai') {
        try {
          const adminSupabase = serviceRoleKey
            ? createServerClient(supabaseUrl, serviceRoleKey, {
                cookies: {
                  getAll() { return []; },
                  setAll() {},
                },
                auth: { persistSession: false },
              })
            : supabase; // fallback to anon key

          const { data: dbUser } = await adminSupabase
            .from('users')
            .select('role')
            .eq('id', user.id)
            .maybeSingle();

          if (dbUser?.role) {
            role = dbUser.role;
            console.log(`[Middleware] DB role resolved: ${dbUser.role} for ${user.email}`);
          }
        } catch (err) {
          console.warn('[Middleware] DB role lookup failed, using JWT fallback:', err);
        }
      }

    // Default fallback
      if (!role || role === 'pegawai') role = 'anggota';

      // Cache the resolved role in a cookie for 5 minutes.
      // Subsequent navigations skip the DB query entirely — much faster.
      supabaseResponse.cookies.set(cacheKey, role, {
        httpOnly: true,
        sameSite: 'lax',
        maxAge: 60 * 5, // 5 minutes
        path: '/',
      });
    }

    const isPimpinan = role === 'pimpinan' || role === 'admin';
    const isKetuaTim = role === 'ketua_tim' || isPimpinan;
    const isAnggota = role === 'anggota' || isKetuaTim; // Everyone can access pegawai

    // Already logged in → redirect away from login/home
    if (pathname === '/login' || pathname === '/') {
      const url = request.nextUrl.clone();
      url.pathname = isPimpinan ? '/pimpinan' : (role === 'ketua_tim' ? '/ketua_tim' : '/pegawai');
      const redirectResponse = NextResponse.redirect(url);
      // Carry the role cookie to the redirect destination
      supabaseResponse.cookies.getAll().forEach(cookie => {
        redirectResponse.cookies.set(cookie.name, cookie.value);
      });
      return redirectResponse;
    }

    // Protect admin routes
    if (pathname.startsWith('/admin')) {
      const isExportRoute = pathname.startsWith('/admin/export-penilaian');
      const isAllowed = role === 'admin' || (isExportRoute && role === 'pimpinan');
      if (!isAllowed) {
        const url = request.nextUrl.clone();
        url.pathname = isPimpinan ? '/pimpinan' : (role === 'ketua_tim' ? '/ketua_tim' : '/pegawai');
        return NextResponse.redirect(url);
      }
    }

    // Protect pimpinan routes
    if (pathname.startsWith('/pimpinan') && !isPimpinan) {
      const url = request.nextUrl.clone();
      url.pathname = role === 'ketua_tim' ? '/ketua_tim' : '/pegawai';
      return NextResponse.redirect(url);
    }

    // Protect ketua_tim routes
    if (pathname.startsWith('/ketua_tim') && !isKetuaTim) {
      const url = request.nextUrl.clone();
      url.pathname = '/pegawai';
      return NextResponse.redirect(url);
    }

    // Since everyone can access /pegawai (to upload their own CKP),
    // pimpinan/ketua_tim are not redirected away from /pegawai.
    // The layouts no longer do client-side auth guards — the proxy handles all redirects.

  }

  return supabaseResponse;
}
