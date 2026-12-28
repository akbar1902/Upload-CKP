"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { SikapIcon } from "@/components/ui/sikap-icon";
import { cn } from "@/lib/utils";

interface ThemeToggleProps {
  /** 'icon' dipakai mandiri (mis. halaman login), 'sidebar' dipakai di kaki sidebar mengambang. */
  variant?: "icon" | "sidebar";
  collapsed?: boolean;
  className?: string;
}

const CYCLE = ["system", "light", "dark"] as const;
type ThemeMode = (typeof CYCLE)[number];

const LABEL: Record<ThemeMode, string> = {
  system: "Sistem",
  light: "Terang",
  dark: "Gelap",
};

const subscribeNoop = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

/**
 * Pengalih tema Sistem → Terang → Gelap selaras keluarga Otomasi BRS/Podes/KCDA.
 * Ganti tema instan tanpa transisi berat agar responsif di seluruh perangkat.
 */
export function ThemeToggle({ variant = "icon", collapsed = false, className }: ThemeToggleProps) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const mounted = React.useSyncExternalStore(
    subscribeNoop,
    getClientSnapshot,
    getServerSnapshot
  );

  const currentMode: ThemeMode =
    mounted && (theme === "light" || theme === "dark" || theme === "system") ? theme : "system";

  const cycleTheme = () => {
    if (variant === "icon") {
      setTheme(resolvedTheme === "dark" ? "light" : "dark");
      return;
    }
    const idx = CYCLE.indexOf(currentMode);
    const next = CYCLE[(idx + 1) % CYCLE.length];
    setTheme(next);
  };

  const iconName =
    variant === "sidebar"
      ? currentMode === "light"
        ? "sun"
        : currentMode === "dark"
          ? "moon"
          : "monitor"
      : mounted && resolvedTheme === "dark"
        ? "sun"
        : "moon";

  if (variant === "sidebar") {
    const label = mounted ? LABEL[currentMode] : "Tema";
    return (
      <button
        type="button"
        onClick={cycleTheme}
        className={cn(
          "tombol-util",
          collapsed && "w-full justify-center px-0",
          className
        )}
        title={`Tema: ${label} (klik untuk ganti)`}
        aria-label={`Tema saat ini ${label}. Klik untuk mengganti tema`}
      >
        <SikapIcon name={iconName} size={15} />
        {!collapsed && <span>{label}</span>}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={cycleTheme}
      className={cn(
        "tombol-ikon",
        className
      )}
      aria-label="Ganti tema terang atau gelap"
      title="Ganti tema"
    >
      <SikapIcon name={iconName} size={17} />
    </button>
  );
}
