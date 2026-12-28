import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[12px] font-medium leading-tight",
  {
    variants: {
      variant: {
        default: "border-transparent bg-[var(--aksen-lembut)] text-[var(--aksen-tinta)]",
        secondary: "border-[var(--garis)] bg-[var(--permukaan-halus)] text-[var(--sekunder)]",
        success: "border-transparent bg-[var(--ok-lembut)] text-[var(--ok-tinta)]",
        destructive: "border-transparent bg-[var(--bahaya-lembut)] text-[var(--bahaya-tinta)]",
        warning: "border-transparent bg-[var(--peringatan-lembut)] text-[var(--peringatan-tinta)]",
        outline: "border-[var(--garis-kuat)] text-[var(--sekunder)]",
        draft: "border-transparent bg-[var(--permukaan-halus)] text-[var(--sekunder)]",
        submitted: "border-transparent bg-[var(--perhatian-lembut)] text-[var(--perhatian)]",
        scored: "border-transparent bg-[var(--aksen-lembut)] text-[var(--aksen-tinta)]",
        approved: "border-transparent bg-[var(--ok-lembut)] text-[var(--ok-tinta)]",
        rejected: "border-transparent bg-[var(--bahaya-lembut)] text-[var(--bahaya-tinta)]",
        revision_required: "border-transparent bg-[var(--bahaya-lembut)] text-[var(--bahaya-tinta)]",
        superseded: "border-transparent bg-[var(--permukaan-halus)] text-[var(--redup)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
