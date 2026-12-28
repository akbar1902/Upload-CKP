"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { SikapIcon } from "@/components/ui/sikap-icon";

interface DialogContextType {
  open: boolean;
  onClose: () => void;
  contentRef: React.RefObject<HTMLDivElement | null>;
}

const DialogContext = React.createContext<DialogContextType>({
  open: false,
  onClose: () => {},
  contentRef: { current: null },
});

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function getFocusable(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.tabIndex !== -1 && el.getAttribute("aria-hidden") !== "true" && el.offsetParent !== null
  );
}

const openDialogs: symbol[] = [];
const emptySubscribe = () => () => {};

function useIsClient() {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

interface DialogProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

const EXIT_MS = 150;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

function Dialog({ open, onClose, children }: DialogProps) {
  const mounted = useIsClient();
  const contentRef = React.useRef<HTMLDivElement | null>(null);
  const dialogId = React.useRef<symbol>(Symbol("dialog"));
  const onCloseRef = React.useRef(onClose);

  const [rendered, setRendered] = React.useState(open);
  const [exiting, setExiting] = React.useState(false);

  React.useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  React.useEffect(() => {
    if (open) {
      const raf = requestAnimationFrame(() => {
        setRendered(true);
        setExiting(false);
      });
      return () => cancelAnimationFrame(raf);
    }
    if (!rendered) return;

    const raf = requestAnimationFrame(() => setExiting(true));
    const delay = prefersReducedMotion() ? 0 : EXIT_MS;
    const timer = setTimeout(() => {
      setRendered(false);
      setExiting(false);
    }, delay);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [open, rendered]);

  React.useEffect(() => {
    if (!rendered) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [rendered]);

  React.useEffect(() => {
    if (!rendered || !mounted) return;
    const id = dialogId.current;
    openDialogs.push(id);
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const raf = requestAnimationFrame(() => {
      const panel = contentRef.current;
      if (!panel) return;
      if (!panel.contains(document.activeElement)) {
        const first = getFocusable(panel)[0];
        (first ?? panel).focus();
      }
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== id) return;
      if (event.key === "Escape" && event.defaultPrevented) return;

      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== "Tab") return;
      const panel = contentRef.current;
      if (!panel) return;

      const focusables = getFocusable(panel);
      if (focusables.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      const inside = panel.contains(active);

      if (event.shiftKey) {
        if (!inside || active === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (!inside || active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", handleKeyDown);
      const index = openDialogs.lastIndexOf(id);
      if (index !== -1) openDialogs.splice(index, 1);
      if (trigger && document.contains(trigger)) trigger.focus();
    };
  }, [rendered, mounted]);

  if (!rendered || !mounted) return null;

  return createPortal(
    <DialogContext.Provider value={{ open, onClose, contentRef }}>
      <div className="fixed inset-0 z-[400] flex items-center justify-center">
        <div
          className={`fixed inset-0 ${exiting ? "sikap-fade-out" : "sikap-fade-in"}`}
          style={{ background: "var(--scrim)" }}
          onClick={onClose}
          aria-hidden="true"
        />
        <div
          className={`relative z-10 flex flex-col w-full items-center justify-center p-4 ${exiting ? "sikap-pop-out" : "sikap-pop-in"}`}
        >
          {children}
        </div>
      </div>
    </DialogContext.Provider>,
    document.body
  );
}

function DialogContent({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const { onClose, contentRef } = React.useContext(DialogContext);

  return (
    <div
      ref={contentRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      className={cn(
        "w-full max-w-lg rounded-[16px] max-h-[85vh] overflow-y-auto relative focus:outline-none",
        className
      )}
      style={{
        background: "var(--permukaan)",
        border: "1px solid var(--garis-kuat)",
        boxShadow: "var(--bayang-modal)",
      }}
      {...props}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Tutup dialog"
        className="tombol-ikon absolute top-3.5 right-3.5 z-10"
      >
        <SikapIcon name="close" size={16} />
      </button>
      {children}
    </div>
  );
}

function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-6 pt-5 pb-2 pr-12", className)} {...props} />;
}

function DialogTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      className={cn("text-[17px] font-semibold tracking-[-0.015em] text-[var(--tinta)]", className)}
      {...props}
    />
  );
}

function DialogDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn("text-[13px] text-[var(--sekunder)] mt-1", className)} {...props} />
  );
}

function DialogBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-6 py-4", className)} {...props} />;
}

function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex items-center justify-end gap-2 px-6 py-4 border-t border-[var(--garis)]", className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
};
