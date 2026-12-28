import * as React from "react";
import { cn } from "@/lib/utils";
import { SikapIcon } from "@/components/ui/sikap-icon";

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  options: { value: string; label: string }[];
  placeholder?: string;
}

const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, options, placeholder, style, ...props }, ref) => {
    return (
      <div className="relative">
        <select
          className={cn(
            "block h-9 w-full appearance-none rounded-[10px] border border-[var(--garis-input)] bg-[var(--permukaan)] px-3 py-1.5 pr-8 text-[13.5px] text-[var(--tinta)] transition-[border-color] duration-150 focus:outline-none focus:border-[var(--aksen-cerah)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aksen-lembut)] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer",
            className
          )}
          style={{
            WebkitAppearance: "none",
            MozAppearance: "none",
            appearance: "none",
            backgroundImage: "none",
            ...style,
          }}
          ref={ref}
          {...props}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <SikapIcon
          name="chevronDown"
          size={14}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
          style={{ color: "var(--redup)" }}
        />
      </div>
    );
  }
);
Select.displayName = "Select";

export { Select };
