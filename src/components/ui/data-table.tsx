import * as React from "react";
import { cn } from "@/lib/utils";

export interface DataTableProps extends React.HTMLAttributes<HTMLDivElement> {
  isLoading?: boolean;
  skeletonRows?: number;
  skeletonCols?: number;
  isEmpty?: boolean;
  emptyState?: React.ReactNode;
}

export function DataTable({
  className,
  isLoading = false,
  skeletonRows = 5,
  skeletonCols = 4,
  isEmpty = false,
  emptyState,
  children,
  ...props
}: DataTableProps) {
  return (
    <div
      className={cn("overflow-x-auto rounded-[16px] border", className)}
      style={{ borderColor: "var(--garis)", background: "var(--permukaan)" }}
      {...props}
    >
      {isLoading ? (
        <Table>
          <TableBody>
            {Array.from({ length: skeletonRows }).map((_, rowIdx) => (
              <TableRow key={rowIdx} className="hover:bg-transparent" aria-hidden="true">
                {Array.from({ length: skeletonCols }).map((_, colIdx) => (
                  <TableCell key={colIdx} className="py-3.5">
                    <div
                      className="skeleton h-3.5"
                      style={{ width: `${[72, 48, 60, 40, 56][colIdx % 5]}%`, minWidth: 56 }}
                    />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : isEmpty && emptyState ? (
        emptyState
      ) : (
        children
      )}
    </div>
  );
}

export function Table({ className, ...props }: React.HTMLAttributes<HTMLTableElement>) {
  return (
    <table
      className={cn("w-full text-left text-[13.5px] border-collapse tabular-nums", className)}
      {...props}
    />
  );
}

export function TableHeader({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead
      className={cn("text-[12.5px] sticky top-0 z-[2]", className)}
      style={{
        background: "var(--permukaan-halus)",
        color: "var(--sekunder)",
        borderBottom: "1px solid var(--garis-kuat)",
      }}
      {...props}
    />
  );
}

export function TableBody({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={className} {...props} />;
}

export function TableRow({
  className,
  style,
  ...props
}: React.HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn(
        "border-b last:border-b-0 transition-colors duration-100 hover:bg-[var(--permukaan-halus)]",
        className
      )}
      style={{ borderColor: "var(--garis)", ...style }}
      {...props}
    />
  );
}

export function TableHead({
  className,
  ...props
}: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn("px-4 py-2.5 text-left font-medium whitespace-nowrap", className)}
      {...props}
    />
  );
}

export function TableCell({
  className,
  ...props
}: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("px-4 py-3 align-middle", className)} {...props} />;
}
