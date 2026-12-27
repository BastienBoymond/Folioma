"use client";

import { useRef, useState } from "react";
import { Modal, ModalHeader } from "./ui/Modal";
import { Input } from "./ui/Input";
import { Button } from "./ui/Button";

interface Props {
  title: string;
  message: string;
  confirmLabel: string;
  initialName?: string;
  onConfirm: (name: string) => Promise<void>;
  onClose: () => void;
}

export function PortfolioActionDialog({ title, message, confirmLabel, initialName, onConfirm, onClose }: Props) {
  const [name, setName] = useState(initialName ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const rename = initialName !== undefined;
  async function submit() {
    if (pending.current) return;
    if (rename && !name.trim()) { setError("Indiquez le nom du portefeuille."); return; }
    pending.current = true; setBusy(true); setError("");
    try { await onConfirm(name.trim()); onClose(); }
    catch (error: unknown) { setError(error instanceof Error ? error.message : "Cette modification est impossible pour le moment."); }
    finally { pending.current = false; setBusy(false); }
  }
  return <Modal onClose={onClose} ariaLabel={title} role={rename ? "dialog" : "alertdialog"} dismissDisabled={busy} panelClassName="max-w-md p-6">
    <ModalHeader title={title} onClose={onClose} disabled={busy} />
    <p className="text-sm text-text-muted mb-5">{message}</p>
    <form onSubmit={event => { event.preventDefault(); void submit(); }}>
      {rename && <><label htmlFor="portfolio-name" className="block text-sm mb-2">Nom du portefeuille</label><Input id="portfolio-name" autoFocus disabled={busy} value={name} maxLength={100} onChange={event => setName(event.target.value)} /></>}
      {error && <p role="alert" className="text-sm text-down mt-3">{error}</p>}
      <div className="mt-5 flex justify-end gap-2"><Button type="button" data-autofocus={!rename ? true : undefined} variant="ghost" disabled={busy} onClick={onClose}>Annuler</Button><Button type="submit" variant={rename ? "primary" : "destructive"} disabled={busy}>{busy ? "En cours…" : confirmLabel}</Button></div>
    </form>
  </Modal>;
}
