import * as React from "react";
import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        className={cn(
          "flex min-h-[92px] w-full rounded-[10px] border border-[var(--garis-input)] bg-[var(--permukaan)] px-3 py-2.5 text-[13.5px] text-[var(--tinta)] placeholder:text-[var(--redup)] transition-[border-color] duration-150 focus:outline-none focus:border-[var(--aksen-cerah)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aksen-lembut)] disabled:cursor-not-allowed disabled:opacity-50 resize-y",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Textarea.displayName = "Textarea";

export { Textarea };
