import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap text-[13.5px] font-medium rounded-[10px] transition-[background-color,border-color,color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-[var(--aksen-cerah)] focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer active:scale-[0.97]",
  {
    variants: {
      variant: {
        default: "bg-[var(--aksen)] text-[var(--tinta-di-aksen)] border border-transparent hover:bg-[var(--aksen-hover)] active:bg-[var(--aksen-tekan)]",
        destructive: "bg-[var(--bahaya)] text-[var(--on-solid)] border border-transparent hover:opacity-90",
        outline: "border border-[var(--garis-kuat)] bg-[var(--permukaan)] text-[var(--tinta)] hover:bg-[var(--permukaan-halus)] hover:border-[var(--tinta)]",
        secondary: "border border-[var(--garis-kuat)] bg-[var(--permukaan)] text-[var(--tinta)] hover:bg-[var(--permukaan-halus)] hover:border-[var(--tinta)]",
        ghost: "border border-transparent bg-transparent text-[var(--sekunder)] hover:bg-[var(--kontrol)] hover:text-[var(--tinta)]",
        link: "border-0 bg-transparent text-[var(--aksen-tinta)] underline-offset-[3px] hover:underline",
        success: "bg-[var(--ok)] text-[var(--on-solid)] border border-transparent hover:opacity-90",
        warning: "bg-[var(--peringatan)] text-[var(--on-solid)] border border-transparent hover:opacity-90",
      },
      size: {
        default: "h-9 px-3.5",
        sm: "h-8 px-3 text-[12.5px] rounded-[8px]",
        lg: "h-10 px-5 text-[14px] rounded-[12px]",
        icon: "h-9 w-9 p-0",
        "icon-sm": "h-8 w-8 p-0 rounded-[8px]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading, children, disabled, ...props }, ref) => {
    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {loading && (
          <svg className="animate-spin h-3.5 w-3.5 opacity-80" viewBox="0 0 24 24" aria-hidden="true">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" fill="none" />
            <path className="opacity-80" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        )}
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
