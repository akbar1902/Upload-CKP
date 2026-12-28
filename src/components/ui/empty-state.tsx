import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { SikapIcon, type SikapIconName } from "@/components/ui/sikap-icon";
import type { EmptyIllustrationKind } from "./empty-illustrations";

export interface EmptyStateProps {
  icon?: LucideIcon;
  /** Dipetakan ke ikon solid monokrom bersih (meninggalkan ilustrasi ruko dekoratif). */
  illustration?: EmptyIllustrationKind;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

const KIND_ICON: Record<EmptyIllustrationKind, SikapIconName> = {
  empty: "folder",
  search: "search",
  done: "check",
};

/**
 * EmptyState — tampilan kosong tenang ala Tactile Studio:
 * ikon solid monokrom 1 tingkat + judul ringkas + 1 aksi langsung.
 */
export function EmptyState({ icon: Icon, illustration, title, description, action, className }: EmptyStateProps) {
  const solidIconName = illustration ? KIND_ICON[illustration] : undefined;

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center px-6 py-12 rounded-[16px]",
        className
      )}
      style={{ background: "var(--permukaan)", border: "1px solid var(--garis)" }}
    >
      {solidIconName ? (
        <div
          className="w-11 h-11 rounded-[12px] flex items-center justify-center mb-3.5"
          style={{ background: "var(--permukaan-halus)", color: "var(--sekunder)" }}
          aria-hidden="true"
        >
          <SikapIcon name={solidIconName} size={20} />
        </div>
      ) : Icon ? (
        <div
          className="w-11 h-11 rounded-[12px] flex items-center justify-center mb-3.5"
          style={{ background: "var(--permukaan-halus)", color: "var(--sekunder)" }}
          aria-hidden="true"
        >
          <Icon size={20} strokeWidth={1.8} />
        </div>
      ) : null}

      <h3 className="text-[15px] font-semibold tracking-[-0.01em]" style={{ color: "var(--tinta)" }}>
        {title}
      </h3>
      {description && (
        <p className="text-[13px] mt-1 max-w-sm leading-relaxed" style={{ color: "var(--sekunder)" }}>
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
