import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

interface ModalProps {
  id?: string;
  onClose: () => void;
  variant?: "center" | "drawer";
  panelClassName?: string;
  children: ReactNode;
  ariaLabel?: string;
  dismissDisabled?: boolean;
  role?: "dialog" | "alertdialog";
}

export function Modal({ id, onClose, variant = "center", panelClassName = "max-w-sm p-6", children, ariaLabel, dismissDisabled = false, role = "dialog" }: ModalProps) {
  const panel = useRef<HTMLDivElement>(null);
  const returnFocus = useRef(typeof document !== "undefined" && document.activeElement instanceof HTMLElement ? document.activeElement : null);
  const close = useRef(onClose);
  const locked = useRef(dismissDisabled);
  close.current = onClose;
  locked.current = dismissDisabled;
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const previous = returnFocus.current;
    const element = panel.current;
    const viewport = window.visualViewport;
    const updateViewport = () => {
      const overlay = element?.parentElement;
      if (!overlay || !viewport) return;
      overlay.style.setProperty("--dialog-height", `${viewport.height}px`);
      overlay.style.setProperty("--dialog-top", `${viewport.offsetTop}px`);
    };
    updateViewport();
    viewport?.addEventListener("resize", updateViewport);
    viewport?.addEventListener("scroll", updateViewport);
    const focusable = () => [...(element?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, a[href], [tabindex="0"]') ?? [])].filter(item => item.getClientRects().length > 0);
    if (element && !element.contains(document.activeElement)) (element.querySelector<HTMLElement>('[data-autofocus], input:not(:disabled)') ?? focusable()[0] ?? element).focus();
    const onKey = (event: KeyboardEvent) => {
      const dialogs = document.querySelectorAll('[role="dialog"], [role="alertdialog"]');
      if (dialogs[dialogs.length - 1] !== element) return;
      if (event.key === "Escape") { event.preventDefault(); if (!locked.current) close.current(); }
      if (event.key !== "Tab") return;
      const items = focusable(), first = items[0], last = items[items.length - 1];
      if (!first) { event.preventDefault(); element?.focus(); }
      else if (event.shiftKey && (document.activeElement === first || !element?.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !element?.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
      viewport?.removeEventListener("resize", updateViewport);
      viewport?.removeEventListener("scroll", updateViewport);
      requestAnimationFrame(() => {
        if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
        const menuTrigger = previous?.closest("details:not([open])")?.querySelector<HTMLElement>("summary");
        if (menuTrigger?.isConnected) menuTrigger.focus();
        else if (previous?.isConnected && previous.getClientRects().length > 0) previous.focus();
        else [...document.querySelectorAll<HTMLElement>("[data-dialog-return-focus]")].find(item => item.getClientRects().length > 0)?.focus();
      });
    };
  }, []);
  return (
    <div
      className={`modal-overlay fixed inset-0 bg-black/60 flex z-50 ${variant === "drawer" ? "modal-drawer-overlay" : "items-center justify-center p-3 sm:p-6"}`}
      onClick={() => { if (!dismissDisabled) onClose(); }}
    >
      <div
        ref={panel}
        id={id}
        role={role}
        aria-modal="true"
        aria-label={ariaLabel}
        aria-busy={dismissDisabled}
        tabIndex={-1}
        className={`modal-panel bg-surface border border-border w-full overflow-y-auto outline-none ${variant === "drawer" ? "modal-drawer" : "rounded-xl max-h-[calc(100dvh-2rem)] modal-in"} ${panelClassName}`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

export function ModalHeader({ title, onClose, disabled = false }: { title: string; onClose: () => void; disabled?: boolean }) {
  return (
    <div className="modal-heading flex items-center justify-between mb-4">
      <h3 className="text-white font-semibold">{title}</h3>
      <button
        type="button"
        aria-label="Fermer"
        disabled={disabled}
        onClick={onClose}
        className="modal-close p-1 rounded hover:bg-border/50 text-text-muted hover:text-text transition shrink-0"
      >
        <X size={16} />
      </button>
    </div>
  );
}
