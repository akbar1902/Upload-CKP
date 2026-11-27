/**
 * Aturan penentuan penilai RK berdasarkan JABATAN pegawai.
 *
 * Pegawai dengan jabatan Statistisi Ahli Madya SELURUH RK-nya dinilai oleh
 * Pimpinan — baik RK tim yang ia ketuai sendiri maupun RK tim lain. Ketua tim
 * tidak berwenang menilai (atau memindah/memberi catatan) CKP mereka.
 *
 * Sumber jabatan: tabel `employee_profiles.jabatan` (bisa dibaca semua user
 * terautentikasi — lihat migrasi 020).
 */
import type { SupabaseClient } from '@supabase/supabase-js';

/** true bila jabatan ini mewajibkan seluruh RK dinilai Pimpinan. */
export function isDinilaiPimpinan(jabatan: string | null | undefined): boolean {
  if (!jabatan) return false;
  return /statistisi\s+ahli\s+madya/i.test(jabatan.replace(/\s+/g, ' '));
}

/** Pesan baku saat ketua tim mencoba menilai CKP pegawai Ahli Madya. */
export const PESAN_DINILAI_PIMPINAN =
  'CKP Statistisi Ahli Madya seluruhnya dinilai pimpinan — ketua tim tidak dapat menilainya';

/** Semua user id berjabatan Statistisi Ahli Madya (seluruh RK dinilai Pimpinan). */
export async function getAllDinilaiPimpinanUserIds(
  db: SupabaseClient,
  signal?: AbortSignal
): Promise<string[]> {
  let q = db.from('employee_profiles').select('user_id, jabatan').ilike('jabatan', '%madya%');
  if (signal) q = q.abortSignal(signal);
  const { data, error } = await q;
  if (error) throw error;
  return ((data || []) as { user_id: string; jabatan: string | null }[])
    .filter((r) => isDinilaiPimpinan(r.jabatan))
    .map((r) => r.user_id);
}

/** Jabatan satu pegawai (null bila tidak ada profil). */
export async function getJabatan(
  db: SupabaseClient,
  userId: string | null | undefined,
  signal?: AbortSignal
): Promise<string | null> {
  if (!userId) return null;
  let q = db.from('employee_profiles').select('jabatan').eq('user_id', userId);
  if (signal) q = q.abortSignal(signal);
  const { data } = await q.maybeSingle();
  return (data as { jabatan: string | null } | null)?.jabatan ?? null;
}

/**
 * Dari daftar user id, kembalikan Set user id yang seluruh RK-nya dinilai
 * Pimpinan (jabatan Statistisi Ahli Madya).
 */
export async function getDinilaiPimpinanUserIds(
  db: SupabaseClient,
  userIds: (string | null | undefined)[]
): Promise<Set<string>> {
  const ids = Array.from(new Set(userIds.filter((v): v is string => !!v)));
  const result = new Set<string>();
  if (ids.length === 0) return result;

  const CHUNK = 100;
  for (let i = 0; i < ids.length; i += CHUNK) {
    const { data, error } = await db
      .from('employee_profiles')
      .select('user_id, jabatan')
      .in('user_id', ids.slice(i, i + CHUNK));
    if (error) throw error;
    for (const row of (data || []) as { user_id: string; jabatan: string | null }[]) {
      if (isDinilaiPimpinan(row.jabatan)) result.add(row.user_id);
    }
  }
  return result;
}
