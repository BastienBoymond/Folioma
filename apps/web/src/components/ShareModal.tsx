"use client";

import { useState, useEffect } from "react";
import { X, Copy, Check, Trash2, ExternalLink, Plus } from "lucide-react";
import { Modal } from "./ui/Modal";
import { api } from "@/lib/api";

interface ShareLink {
  id: string;
  expiresAt: string | null;
  createdAt: string;
}

interface Props {
  portfolioId: string;
  portfolioName: string;
  onClose: () => void;
}

const EXPIRY_OPTIONS = [
  { label: "Permanent", value: null },
  { label: "7 jours", value: 7 },
  { label: "30 jours", value: 30 },
  { label: "90 jours", value: 90 },
];

function linkUrl(token: string) {
  return `${window.location.origin}/share?token=${token}`;
}

export function ShareModal({ portfolioId, portfolioName, onClose }: Props) {
  const [links, setLinks] = useState<ShareLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [expiry, setExpiry] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getShares(portfolioId)
      .then(setLinks)
      .catch(() => setError("Impossible de charger les liens."))
      .finally(() => setLoading(false));
  }, [portfolioId]);

  async function handleCreate() {
    setCreating(true);
    setError(null);
    try {
      const expiresAt = expiry !== null
        ? new Date(Date.now() + expiry * 24 * 60 * 60 * 1000).toISOString()
        : null;
      const result = await api.createShare(portfolioId, expiresAt);
      setLinks((prev) => [{ id: result.token, expiresAt: result.expiresAt, createdAt: result.createdAt }, ...prev]);
      setShowCreate(false);
    } catch {
      setError("Impossible de créer le lien.");
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(shareId: string) {
    try {
      await api.deleteShare(portfolioId, shareId);
      setLinks((prev) => prev.filter((l) => l.id !== shareId));
    } catch {
      setError("Impossible de révoquer ce lien.");
    }
  }

  async function handleCopy(shareId: string) {
    await navigator.clipboard.writeText(linkUrl(shareId));
    setCopiedId(shareId);
    setTimeout(() => setCopiedId(null), 2000);
  }

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

  return (
    <Modal onClose={onClose} ariaLabel="Partager le portefeuille" panelClassName="max-w-md flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
          <h2 className="text-sm font-semibold text-text">Partager « {portfolioName} »</h2>
          <button
            onClick={onClose}
            aria-label="Fermer"
            className="modal-close shrink-0 p-1 rounded-md text-text-muted hover:text-text hover:bg-border/50 transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {error && <p className="text-xs text-down">{error}</p>}

          {/* Existing links */}
          {loading ? (
            <p className="text-xs text-text-muted text-center py-4">Chargement…</p>
          ) : links.length === 0 && !showCreate ? (
            <p className="text-xs text-text-muted text-center py-4">Aucun lien de partage actif.</p>
          ) : (
            <div className="space-y-2">
              {links.map((link) => (
                <div key={link.id} className="flex items-center gap-2 bg-bg border border-border rounded-lg px-3 py-2.5">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-mono text-text truncate">{linkUrl(link.id)}</p>
                    <p className="text-[10px] text-text-muted mt-0.5">
                      Créé le {formatDate(link.createdAt)}
                      {link.expiresAt ? ` · Expire le ${formatDate(link.expiresAt)}` : " · Permanent"}
                    </p>
                  </div>
                  <button
                    onClick={() => handleCopy(link.id)}
                    className="shrink-0 p-1.5 rounded text-text-muted hover:text-text transition-colors"
                    title="Copier"
                  >
                    {copiedId === link.id ? <Check size={13} className="text-up" /> : <Copy size={13} />}
                  </button>
                  <a
                    href={linkUrl(link.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 p-1.5 rounded text-text-muted hover:text-text transition-colors"
                    title="Ouvrir"
                  >
                    <ExternalLink size={13} />
                  </a>
                  <button
                    onClick={() => handleRevoke(link.id)}
                    className="shrink-0 p-1.5 rounded text-text-muted hover:text-down transition-colors"
                    title="Révoquer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Create form */}
          {showCreate && (
            <div className="border border-border rounded-lg p-4 space-y-3">
              <p className="text-xs font-medium text-text-muted">Durée de validité</p>
              <div className="flex gap-2 flex-wrap">
                {EXPIRY_OPTIONS.map((opt) => (
                  <button
                    key={String(opt.value)}
                    onClick={() => setExpiry(opt.value)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors border ${
                      expiry === opt.value
                        ? "bg-accent text-white border-accent"
                        : "border-border text-text-muted hover:text-text hover:border-text-muted"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleCreate}
                  disabled={creating}
                  className="flex-1 py-2 rounded-lg bg-accent hover:bg-accent/90 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {creating ? "Création…" : "Créer"}
                </button>
                <button
                  onClick={() => setShowCreate(false)}
                  className="px-3 py-2 rounded-lg border border-border text-text-muted hover:text-text text-xs transition-colors"
                >
                  Annuler
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        {!showCreate && (
          <div className="px-5 py-4 border-t border-border shrink-0">
            <button
              onClick={() => { setShowCreate(true); setError(null); }}
              className="w-full py-2.5 rounded-lg bg-accent hover:bg-accent/90 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
            >
              <Plus size={14} />
              Nouveau lien
            </button>
          </div>
        )}
    </Modal>
  );
}
