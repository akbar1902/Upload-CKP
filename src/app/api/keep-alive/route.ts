import { createAdminClient } from '@/lib/supabase/server';

/**
 * Keep-alive Supabase.
 *
 * Proyek Supabase paket gratis di-*pause* otomatis bila tidak ada aktivitas
 * database selama ±7 hari. Pengumpulan CKP hanya ramai di akhir/awal bulan,
 * sehingga di sela-selanya database bisa ter-freeze dan web gagal dibuka.
 *
 * Endpoint ini menjalankan satu query ringan ke Postgres. Dipanggil terjadwal
 * oleh:
 *   1. Vercel Cron (lihat `vercel.json`) — setiap hari.
 *   2. GitHub Actions (`.github/workflows/supabase-keep-alive.yml`) — cadangan.
 *
 * Bila `CRON_SECRET` diset, permintaan wajib membawa header
 * `Authorization: Bearer <CRON_SECRET>` (Vercel Cron mengirimnya otomatis).
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return json({ ok: false, error: 'unauthorized' }, 401);
  }

  const startedAt = Date.now();
  try {
    const admin = createAdminClient();
    // Query nyata ke tabel (bukan sekadar endpoint health) supaya tercatat
    // sebagai aktivitas database.
    const { count, error } = await admin
      .from('users')
      .select('id', { count: 'exact', head: true });

    if (error) throw error;

    return json({
      ok: true,
      users: count ?? 0,
      ms: Date.now() - startedAt,
      at: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[keep-alive] gagal query Supabase:', message);
    return json({ ok: false, error: message }, 500);
  }
}
