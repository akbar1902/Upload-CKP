'use client';

import React, { useEffect, useState } from 'react';
import { SikapIcon } from '@/components/ui/sikap-icon';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function PwaInstallButton({
  collapsed = false,
  variant = 'sidebar',
}: {
  collapsed?: boolean;
  variant?: 'sidebar' | 'header';
}) {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);

    if (window.matchMedia?.('(display-mode: standalone)').matches) {
      const raf = requestAnimationFrame(() => setInstalled(true));
      return () => {
        cancelAnimationFrame(raf);
        window.removeEventListener('beforeinstallprompt', onPrompt);
        window.removeEventListener('appinstalled', onInstalled);
      };
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed || !deferred) return null;

  const handleInstall = async () => {
    try {
      await deferred.prompt();
      await deferred.userChoice;
    } catch {
      /* abaikan */
    } finally {
      setDeferred(null);
    }
  };

  if (variant === 'header') {
    return (
      <button
        type="button"
        onClick={handleInstall}
        title="Pasang aplikasi SIKAP di perangkat ini"
        aria-label="Pasang aplikasi SIKAP"
        className="btn-secondary hidden sm:inline-flex !h-8 !px-3 !text-[12.5px]"
      >
        <SikapIcon name="download" size={14} style={{ color: 'var(--aksen-tinta)' }} />
        <span>Pasang aplikasi</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleInstall}
      title="Pasang aplikasi SIKAP di perangkat ini"
      aria-label="Pasang aplikasi SIKAP"
      className={`tombol-util w-full ${collapsed ? 'justify-center px-0' : ''}`}
    >
      <SikapIcon name="download" size={15} style={{ color: 'var(--aksen-tinta)' }} />
      {!collapsed && <span>Pasang aplikasi</span>}
    </button>
  );
}
