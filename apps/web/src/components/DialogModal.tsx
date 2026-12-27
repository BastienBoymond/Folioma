"use client";

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useRef,
  useEffect,
  type ReactNode,
} from "react";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { Modal, ModalHeader } from "./ui/Modal";

// ── Types ───────────────────────────────────────────────────────────

interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface PromptOptions {
  title: string;
  message?: string;
  placeholder?: string;
  defaultValue?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

interface DialogCtx {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  prompt: (opts: PromptOptions) => Promise<string | null>;
}

// ── Context ─────────────────────────────────────────────────────────

const DialogContext = createContext<DialogCtx | null>(null);

export function useDialog() {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error("useDialog must be used within DialogProvider");
  return ctx;
}

// ── Internal state ──────────────────────────────────────────────────

type DialogState =
  | { type: "confirm"; opts: ConfirmOptions; resolve: (v: boolean) => void }
  | { type: "prompt"; opts: PromptOptions; resolve: (v: string | null) => void }
  | null;

// ── Provider ────────────────────────────────────────────────────────

export function DialogProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<DialogState>(null);

  const confirm = useCallback(
    (opts: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setDialog({ type: "confirm", opts, resolve });
      }),
    []
  );

  const prompt = useCallback(
    (opts: PromptOptions) =>
      new Promise<string | null>((resolve) => {
        setDialog({ type: "prompt", opts, resolve });
      }),
    []
  );

  const close = useCallback(
    (value: boolean | string | null) => {
      if (!dialog) return;
      if (dialog.type === "confirm") {
        dialog.resolve(value as boolean);
      } else {
        dialog.resolve(value as string | null);
      }
      setDialog(null);
    },
    [dialog]
  );

  return (
    <DialogContext.Provider value={{ confirm, prompt }}>
      {children}
      {dialog && (
        <DialogOverlay
          dialog={dialog}
          onClose={close}
        />
      )}
    </DialogContext.Provider>
  );
}

// ── Modal UI ────────────────────────────────────────────────────────

function DialogOverlay({
  dialog,
  onClose,
}: {
  dialog: NonNullable<DialogState>;
  onClose: (value: boolean | string | null) => void;
}) {
  const [inputValue, setInputValue] = useState(
    dialog.type === "prompt" ? (dialog.opts.defaultValue ?? "") : ""
  );
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (dialog.type === "prompt" && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [dialog.type]);

  const title =
    dialog.type === "confirm" ? dialog.opts.title : dialog.opts.title;
  const message =
    dialog.type === "confirm" ? dialog.opts.message : dialog.opts.message;

  const confirmLabel =
    dialog.opts.confirmLabel ??
    (dialog.type === "confirm" ? "Confirmer" : "OK");
  const cancelLabel = dialog.opts.cancelLabel ?? "Annuler";
  const danger =
    dialog.type === "confirm" ? dialog.opts.danger ?? false : false;

  function handleConfirm() {
    if (dialog.type === "confirm") {
      onClose(true);
    } else {
      const val = inputValue.trim();
      onClose(val || null);
    }
  }

  function handleCancel() {
    if (dialog.type === "confirm") {
      onClose(false);
    } else {
      onClose(null);
    }
  }

  return (
    <Modal onClose={handleCancel} ariaLabel={title}>
      <ModalHeader title={title} onClose={handleCancel} />

      {message && (
        <p className="text-sm text-text-muted mb-4">{message}</p>
      )}

      {dialog.type === "prompt" && (
        <Input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleConfirm();
            if (e.key === "Escape") handleCancel();
          }}
          placeholder={dialog.opts.placeholder ?? ""}
          className="mb-4"
        />
      )}

      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" onClick={handleCancel}>{cancelLabel}</Button>
        <Button variant={danger ? "destructive" : "primary"} onClick={handleConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
