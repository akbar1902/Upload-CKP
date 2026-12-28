import * as React from "react";
import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-9 w-full rounded-[10px] border border-[var(--garis-input)] bg-[var(--permukaan)] px-3 py-2 text-[13.5px] text-[var(--tinta)] placeholder:text-[var(--redup)] transition-[border-color] duration-150 focus:outline-none focus:border-[var(--aksen-cerah)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aksen-lembut)] disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };
