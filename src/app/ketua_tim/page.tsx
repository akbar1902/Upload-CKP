import { Suspense } from 'react';
import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import type { CKPUpload, User } from '@/types/database';
import KetuaTimDashboardClient from './_client';
import { getDefaultPeriod } from '@/lib/utils';
import PimpinanKetuaTimDashboardClient from './_pimpinan_client';
import { getAllDinilaiPimpinanUserIds } from '@/lib/penilai';

export default async function KetuaTimPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const supabase = await createServerSupabaseClient();
  const { data: { session } } = await supabase.auth.getSession();
  const user = session?.user;

  if (!user) {
    redirect('/');
  }

  // Try JWT metadata first (instant, no DB call) — proxy writes role to JWT on login
  let userRole = user.user_metadata?.role as string | undefined;
  if (!userRole || userRole === 'pegawai') {
    // Fallback: fetch from DB (only needed on first session or after role change)
    const { data: userData } = await supabase.from('users').select('role').eq('id', user.id).single();
    userRole = userData?.role;
  }
  const isPimpinan = userRole === 'pimpinan' || userRole === 'admin';

  const resolvedParams = await searchParams;
  const rawBulan = resolvedParams.bulan as string | undefined;
  const qTahun = resolvedParams.tahun ? parseInt(resolvedParams.tahun as string) : undefined;

  const defaultPeriod = getDefaultPeriod(10);
  // Dukung mode bulan (number) dan triwulan T1-T4 (string) — nilai bulan masuk ke queryKey ['ketua-tim-uploads', bulan, tahun] agar cocok dengan _client.tsx
  let bulan: string | number = defaultPeriod.bulan;
  if (rawBulan && rawBulan.startsWith('T')) {
    bulan = rawBulan;
  } else if (rawBulan) {
    const parsed = parseInt(rawBulan);
    if (!isNaN(parsed)) bulan = parsed;
  }
  const tahun = qTahun || defaultPeriod.tahun;

  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 1000 * 60 * 2 } },
  });

  if (isPimpinan) {
    // Dukung mode bulan dan triwulan T1-T4 (kolom bulan numeric)
    const triwulanMapPimpinan: Record<string, number[]> = {
      T1: [1, 2, 3],
      T2: [4, 5, 6],
      T3: [7, 8, 9],
      T4: [10, 11, 12],
    };
    const pimpinanBulanFilter =
      typeof bulan === 'string' && bulan.startsWith('T')
        ? { mode: 'in' as const, values: triwulanMapPimpinan[bulan] || [] }
        : { mode: 'eq' as const, values: [bulan as number] };
    await queryClient.prefetchQuery({
      queryKey: ['pimpinan-ketua-tim-uploads', bulan, tahun],
      queryFn: async () => {
        let uploadsQuery = supabase
          .from('ckp_uploads')
          .select('*, user:user_id(id, email, full_name, nip, role, unit_kerja, is_active)')
          .eq('tahun', tahun)
          .order('uploaded_at', { ascending: false });
        uploadsQuery =
          pimpinanBulanFilter.mode === 'in'
            ? uploadsQuery.in('bulan', pimpinanBulanFilter.values)
            : uploadsQuery.eq('bulan', pimpinanBulanFilter.values[0]);
        // Roster penilaian pimpinan: semua ketua tim + pegawai Statistisi Ahli Madya
        // (seluruh RK-nya dinilai pimpinan, baik tim sendiri maupun tim lain).
        const pimpinanOnlyIds = await getAllDinilaiPimpinanUserIds(supabase);
        const rosterFilter = pimpinanOnlyIds.length > 0
          ? `role.eq.ketua_tim,id.in.(${pimpinanOnlyIds.join(',')})`
          : 'role.eq.ketua_tim';
        const [uploadsRes, usersRes] = await Promise.all([
          uploadsQuery,
          supabase
            .from('users')
            .select('*, rk_ketua_tim_mapping!rk_ketua_tim_mapping_ketua_tim_id_fkey(tim_kerja)')
            .or(rosterFilter)
            .eq('is_active', true)
            .order('full_name'),
        ]);

        const newUploads = (uploadsRes.data ?? []).map((u: Record<string, unknown>) => ({
          ...u,
          user: u.user as User | undefined,
        })) as (CKPUpload & { user?: User })[];

        const mappedUsers = (usersRes.data as any[] ?? []).map((u) => {
          // Fallback unit_kerja to tim_kerja from mapping if empty
          let timKerja = null;
          if (u.rk_ketua_tim_mapping && u.rk_ketua_tim_mapping.length > 0) {
            timKerja = u.rk_ketua_tim_mapping.find((m: any) => m.tim_kerja)?.tim_kerja || u.rk_ketua_tim_mapping[0].tim_kerja;
          }
          return {
            ...u,
            unit_kerja: u.unit_kerja || timKerja || null,
          };
        });

        return {
          uploads: newUploads,
          users: mappedUsers as User[],
        };
      },
      staleTime: 1000 * 60 * 5,
    });
  } else {
    await queryClient.prefetchQuery({
      // KEY must match exactly what _client.tsx uses: ['ketua-tim-uploads', bulan, tahun]
      queryKey: ['ketua-tim-uploads', bulan, tahun],
      queryFn: async () => {
        // 1. Get RKs for this ketua tim (+ daftar pegawai Statistisi Ahli Madya
        //    yang seluruh RK-nya dinilai pimpinan — harus sama dengan _client.tsx)
        const [{ data: mappingData, error: mapError }, pimpinanOnlyUserIds] = await Promise.all([
          supabase
            .from('rk_ketua_tim_mapping')
            .select('*')
            .eq('is_active', true)
            .eq('ketua_tim_id', user.id),
          getAllDinilaiPimpinanUserIds(supabase),
        ]);
        
        if (mapError) throw mapError;
        
        if (!mappingData || mappingData.length === 0) {
          return { rks: [], uploads: [], entries: [], users: [], assignments: [], pimpinanOnlyUserIds };
        }
        
        const rkNames = mappingData.map((m: any) => m.rencana_kinerja);
        const rkIds = mappingData.map((m: any) => m.id);
        
        // 2. Fetch uploads + assignments in parallel (independent queries)
        // Dukung mode bulan dan triwulan T1-T4 (sama seperti _client.tsx)
        const triwulanMap: Record<string, number[]> = {
          T1: [1, 2, 3],
          T2: [4, 5, 6],
          T3: [7, 8, 9],
          T4: [10, 11, 12],
        };
        let uploadsQuery = supabase
          .from('ckp_uploads')
          .select('id, user_id, status, uploaded_at')
          .eq('tahun', tahun)
          .in('status', ['submitted', 'scored', 'approved', 'revision_required']);
        if (typeof bulan === 'string' && bulan.startsWith('T')) {
          uploadsQuery = uploadsQuery.in('bulan', triwulanMap[bulan] || []);
        } else {
          uploadsQuery = uploadsQuery.eq('bulan', bulan);
        }
        const [uploadsRes, assignmentsRes] = await Promise.all([
          uploadsQuery,
          supabase
            .from('user_rk_assignments')
            .select('user_id, rk_id')
            .in('rk_id', rkIds),
        ]);
          
        if (uploadsRes.error) throw uploadsRes.error;
        const uploadIds = uploadsRes.data?.map((u: any) => u.id) || [];
        
        if (uploadIds.length === 0) {
          return { rks: mappingData, uploads: [], entries: [], users: [], assignments: assignmentsRes.data || [], pimpinanOnlyUserIds };
        }
        
        // 3. Get entries for these uploads with dual strategy (pola getRkDetailAction di actions/penilaian.ts):
        // A) Data lama: rencana_kinerja = nama parent RK; B) Data baru: rk_ketua_tim_id = UUID parent RK. Dedupe by id.
        const rawEntries: any[] = [];
        const batchSize = 50;
        for (let i = 0; i < uploadIds.length; i += batchSize) {
          const batchIds = uploadIds.slice(i, i + batchSize);
          // A) Data lama: filter by nama parent RK
          let from = 0;
          const limit = 999;
          while (true) {
            const { data: chunk, error: entriesError } = await supabase
              .from('ckp_entries')
              .select('*')
              .in('upload_id', batchIds)
              .in('rencana_kinerja', rkNames)
              .range(from, from + limit);

            if (entriesError) throw entriesError;
            if (chunk) rawEntries.push(...chunk);
            if (!chunk || chunk.length <= limit) break;
            from += limit + 1;
          }
          // B) Data baru: filter by UUID parent RK (rencana_kinerja berisi nama Sub-RK)
          from = 0;
          while (true) {
            const { data: chunk, error: entriesError } = await supabase
              .from('ckp_entries')
              .select('*')
              .in('upload_id', batchIds)
              .in('rk_ketua_tim_id', rkIds)
              .range(from, from + limit);

            if (entriesError) throw entriesError;
            if (chunk) rawEntries.push(...chunk);
            if (!chunk || chunk.length <= limit) break;
            from += limit + 1;
          }
        }
        const entryMap = new Map<string, any>();
        rawEntries.forEach((e) => entryMap.set(e.id, e));
        const entriesData = Array.from(entryMap.values());
        
        const relevantUploadIds = new Set((entriesData || []).map((e: any) => e.upload_id));
        const relevantUploads = (uploadsRes.data || []).filter((u: any) => relevantUploadIds.has(u.id) && u.user_id !== user.id);
        const relevantUserIds = Array.from(new Set(relevantUploads.map((u: any) => u.user_id)));
        
        let usersData: any[] = [];
        if (relevantUserIds.length > 0) {
          const { data: uData, error: uError } = await supabase
            .from('users')
            .select('id, email, full_name, nip, role, unit_kerja, is_active')
            .in('id', relevantUserIds);
          if (uError) throw uError;
          usersData = uData || [];
        }

        return {
          rks: mappingData,
          uploads: relevantUploads,
          entries: entriesData || [],
          users: usersData,
          assignments: assignmentsRes.data || [],
          pimpinanOnlyUserIds,
        };
      },
      staleTime: 1000 * 60 * 2,
    });
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <Suspense fallback={null}>
        {isPimpinan ? <PimpinanKetuaTimDashboardClient /> : <KetuaTimDashboardClient />}
      </Suspense>
    </HydrationBoundary>
  );
}
