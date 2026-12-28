'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { SikapIcon } from '@/components/ui/sikap-icon';

interface ScreenshotButtonProps {
  targetId: string;
  filename?: string;
  className?: string;
  variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link";
  size?: "default" | "sm" | "lg" | "icon";
  children?: React.ReactNode;
}

export function ScreenshotButton({
  targetId,
  filename = 'screenshot',
  className,
  variant = 'outline',
  size = 'default',
  children,
}: ScreenshotButtonProps) {
  const [isCapturing, setIsCapturing] = useState(false);

  const handleCapture = async () => {
    const targetElement = document.getElementById(targetId);

    if (!targetElement) {
      toast.error(`Elemen dengan ID "${targetId}" tidak ditemukan.`);
      return;
    }

    try {
      setIsCapturing(true);
      const htmlToImage = await import('html-to-image');
      const tokenBg = getComputedStyle(document.documentElement)
        .getPropertyValue('--kanvas')
        .trim();
      const dataUrl = await htmlToImage.toPng(targetElement, {
        quality: 1,
        pixelRatio: 2,
        backgroundColor: tokenBg || '#EFEFED',
        style: { transform: 'none' },
        cacheBust: true,
      });

      const link = document.createElement('a');
      link.download = `${filename}.png`;
      link.href = dataUrl;
      link.click();

      toast.success('Tangkapan layar tersimpan');
    } catch (error) {
      console.error('Screenshot error:', error);
      toast.error('Gagal mengambil tangkapan layar');
    } finally {
      setIsCapturing(false);
    }
  };

  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      onClick={handleCapture}
      disabled={isCapturing}
      loading={isCapturing}
      title={size === 'icon' ? 'Simpan tangkapan layar' : undefined}
      aria-label={size === 'icon' ? 'Simpan tangkapan layar' : undefined}
    >
      {!isCapturing && <SikapIcon name="camera" size={15} />}
      {size !== 'icon' && (children || 'Screenshot')}
    </Button>
  );
}
