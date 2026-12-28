"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Route } from 'next';
import { SikapIcon } from '@/components/ui/sikap-icon';
import { createClient } from '@/lib/supabase/client';
import { runSafeRead, createReadClient, withTimeoutRetry } from '@/lib/supabase/read';
import { useAuth } from '@/hooks/use-auth';
import { useDelayedUnmount } from '@/hooks/use-delayed-unmount';

interface Notification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  upload_id: string | null;
  is_read: boolean;
  created_at: string;
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'baru saja';
  if (m < 60) return `${m} mnt lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} hari lalu`;
  return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

function notifLink(n: Notification, role?: string): string {
  if (n.upload_id) {
    if (role === 'anggota') return `/pegawai/ckp/${n.upload_id}`;
    return `/penilaian/${n.upload_id}`;
  }
  return role === 'anggota' ? '/pegawai' : role === 'ketua_tim' ? '/ketua_tim' : '/pimpinan';
}

export function NotificationBell() {
  const { user } = useAuth();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  const { mounted: present, leaving: exiting } = useDelayedUnmount(open, 150);
  const [items, setItems] = useState<Notification[]>([]);
  const boxRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const unread = items.filter((i) => !i.is_read).length;

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    void runSafeRead(async (sb) => {
      const { data, error } = await sb
        .from('notifications')
        .select('id, type, title, body, upload_id, is_read, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) throw new Error(error.message);
      return (data || []) as Notification[];
    })
      .then((rows) => {
        if (!cancelled) setItems(rows);
      })
      .catch(() => {
        /* abaikan */
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    const ch = supabase
      .channel(`notif-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        (payload: { new: Record<string, unknown> }) => {
          setItems((prev) => [payload.new as unknown as Notification, ...prev].slice(0, 20));
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [user?.id, supabase]);

  useEffect(() => {
    if (!open) return;

    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const markAllRead = async () => {
    if (!user?.id || unread === 0) return;
    setItems((prev) => prev.map((i) => ({ ...i, is_read: true })));
    try {
      await withTimeoutRetry(
        async () => {
          const sb = createReadClient();
          await sb
            .from('notifications')
            .update({ is_read: true })
            .eq('user_id', user.id)
            .eq('is_read', false);
        },
        { attempts: 1, timeoutMs: 8000 }
      );
    } catch {
      /* abaikan */
    }
  };

  const openItem = async (n: Notification) => {
    setOpen(false);
    if (!n.is_read) {
      setItems((prev) => prev.map((i) => (i.id === n.id ? { ...i, is_read: true } : i)));
      try {
        await withTimeoutRetry(
          async () => {
            const sb = createReadClient();
            await sb.from('notifications').update({ is_read: true }).eq('id', n.id);
          },
          { attempts: 1, timeoutMs: 8000 }
        );
      } catch {
        /* abaikan */
      }
    }
    router.push(notifLink(n, user?.role) as Route);
  };

  return (
    <div ref={boxRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="tombol-ikon"
        style={
          unread > 0
            ? { background: 'var(--aksen-lembut)', color: 'var(--aksen-tinta)' }
            : { background: 'var(--permukaan)', border: '1px solid var(--garis-kuat)', color: 'var(--sekunder)' }
        }
        aria-label={unread > 0 ? `Notifikasi, ${unread} belum dibaca` : 'Notifikasi'}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Notifikasi"
      >
        <SikapIcon name="bell" size={16} />
        {unread > 0 && (
          <span
            className="angka-tabular absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-semibold flex items-center justify-center"
            style={{ background: 'var(--aksen)', color: 'var(--tinta-di-aksen)' }}
            aria-hidden="true"
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {present && (
        <div
          className={`absolute right-0 mt-2 w-[336px] max-w-[88vw] rounded-[14px] overflow-hidden z-[100] ${exiting ? 'sikap-pop-out' : 'sikap-pop-in'}`}
          style={{
            background: 'var(--permukaan)',
            border: '1px solid var(--garis-kuat)',
            boxShadow: 'var(--bayang-modal)',
            transformOrigin: 'top right',
          }}
          role="dialog"
          aria-label="Riwayat notifikasi"
        >
          <div
            className="flex items-center justify-between px-4 py-3"
            style={{ borderBottom: '1px solid var(--garis)' }}
          >
            <p className="text-[13.5px] font-semibold" style={{ color: 'var(--tinta)' }}>
              Notifikasi
            </p>
            {unread > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-[12px] font-medium transition-opacity hover:opacity-75"
                style={{ color: 'var(--aksen-tinta)' }}
              >
                <SikapIcon name="checkDouble" size={14} />
                <span>Tandai dibaca</span>
              </button>
            )}
          </div>

          <div className="max-h-[360px] overflow-y-auto">
            {items.length === 0 ? (
              <p className="text-center text-[13px] px-6 py-10" style={{ color: 'var(--redup)' }}>
                Belum ada notifikasi
              </p>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => openItem(n)}
                  className="w-full text-left px-4 py-3 transition-colors duration-150 flex gap-3 hover:bg-[var(--permukaan-halus)]"
                  style={{
                    background: n.is_read ? 'transparent' : 'var(--aksen-lembut)',
                    borderBottom: '1px solid var(--garis)',
                  }}
                >
                  {!n.is_read && (
                    <span
                      className="w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0"
                      style={{ background: 'var(--aksen-cerah)' }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="min-w-0 flex-1">
                    <span
                      className="block text-[13px] font-medium leading-snug"
                      style={{ color: 'var(--tinta)' }}
                    >
                      {n.title}
                    </span>
                    {n.body && (
                      <span
                        className="block text-[12px] mt-0.5 leading-snug line-clamp-2"
                        style={{ color: 'var(--sekunder)' }}
                      >
                        {n.body}
                      </span>
                    )}
                    <span className="block text-[11.5px] mt-1" style={{ color: 'var(--redup)' }}>
                      {timeAgo(n.created_at)}
                    </span>
                  </span>
                </button>
              ))
            )}
          </div>

          <Link
            href={user?.role === 'anggota' ? '/pegawai' : user?.role === 'ketua_tim' ? '/ketua_tim' : '/pimpinan'}
            prefetch={true}
            onClick={() => setOpen(false)}
            className="block text-center text-[12.5px] font-medium py-2.5 transition-colors hover:bg-[var(--permukaan-halus)]"
            style={{ color: 'var(--aksen-tinta)', borderTop: '1px solid var(--garis)' }}
          >
            Buka dashboard
          </Link>
        </div>
      )}
    </div>
  );
}
