"use client";
import { SUPPORTED_CURRENCIES } from "@folioma/core";

import { useState, useCallback, useRef } from "react";
import { Upload, AlertTriangle, Check, Loader2, X } from "lucide-react";
import type { ImportedHolding } from "@folioma/shared-types";
import { parsePortfolioCsv } from "@folioma/bank-sync";
import { api } from "@/lib/api";

interface Props {
  onImport: (holdings: ImportedHolding[]) => Promise<void>;
  onBack: () => void;
  portfolioName: string;
}

type Status = "idle" | "parsing" | "ready" | "importing" | "done" | "error";

export function PortfolioImportView({ onImport, onBack, portfolioName }: Props) {
  const [status, setStatus]   = useState<Status>("idle");
  const [holdings, setHoldings] = useState<ImportedHolding[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError]     = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const processFile = useCallback(async (file: File) => {
    setStatus("parsing");
    setError(null);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase();
      let parsed: ImportedHolding[];

      if (ext === "csv") {
        const text = await file.text();
        parsed = parsePortfolioCsv(text);
      } else if (ext === "pdf") {
        parsed = await api.parseBankPdf(file);
      } else {
        throw new Error("Format non supporté. Utilisez un fichier PDF ou CSV.");
      }

      if (parsed.length === 0) {
        throw new Error(
          "Aucun actif reconnu dans ce fichier. Vérifiez qu'il s'agit d'un relevé de portefeuille."
        );
      }

      setHoldings(parsed);
      setSelected(new Set(parsed.map((h) => h.isin)));
      setStatus("ready");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Erreur lors de l'analyse du fichier.");
      setStatus("error");
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) processFile(file);
    },
    [processFile]
  );

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) processFile(file);
    },
    [processFile]
  );

  const toggle = useCallback((isin: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(isin)) next.delete(isin);
      else next.add(isin);
      return next;
    });
  }, []);

  const toggleAll = useCallback(() => {
    setSelected((prev) =>
      prev.size === holdings.length
        ? new Set()
        : new Set(holdings.map((h) => h.isin))
    );
  }, [holdings]);

  const handleImport = useCallback(async () => {
    const toImport = holdings.filter((h) => selected.has(h.isin));
    if (toImport.length === 0 || toImport.some((h) => !h.costBasisCurrency)) return;
    setStatus("importing");
    try {
      await onImport(toImport);
      setStatus("done");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Erreur lors de l'import.");
      setStatus("error");
    }
  }, [holdings, selected, onImport]);

  const reset = useCallback(() => {
    setStatus("idle");
    setHoldings([]);
    setSelected(new Set());
    setError(null);
    if (fileRef.current) fileRef.current.value = "";
  }, []);

  const missingCurrency = holdings.some((h) => selected.has(h.isin) && !h.costBasisCurrency);
  const hasPruWarning = holdings.some((h) => selected.has(h.isin) && !h.pruAvailable);

  if (status === "done") {
    return (
      <div className="flex-1 flex items-center justify-center flex-col gap-4">
        <div className="w-12 h-12 rounded-full bg-up/20 flex items-center justify-center">
          <Check size={24} className="text-up" />
        </div>
        <p className="text-white font-semibold">Import réussi !</p>
        <button onClick={onBack} className="px-5 py-2 rounded-lg bg-accent text-white text-sm font-semibold">Voir mon portefeuille</button>
        <button
          onClick={reset}
          className="text-sm text-accent hover:text-accent/80 transition-colors"
        >
          Importer un autre fichier
        </button>
      </div>
    );
  }

  return (
    <div className="portfolio-import flex-1 overflow-y-auto p-6 space-y-5 max-w-3xl mx-auto w-full">
      <button type="button" onClick={onBack} disabled={status === "importing"} className="text-sm text-accent disabled:opacity-50">← Retour au portefeuille</button>
      <div>
        <p className="text-xs text-text-muted mb-2">Destination : {portfolioName}</p>
        <h2 className="text-lg font-semibold text-white mb-1">
          Importer un portefeuille
        </h2>
        <p className="text-sm text-text-muted">
          Compatible avec les relevés PDF et CSV de la plupart des courtiers
          (EasyBourse, Trade Republic, Boursorama…)
        </p>
      </div>

      {/* Drop zone — shown when idle or after an error */}
      {(status === "idle" || status === "error") && (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-10 flex flex-col items-center gap-3 cursor-pointer transition-colors ${
            dragOver
              ? "border-accent bg-accent/10"
              : "border-border hover:border-accent/50 hover:bg-surface"
          }`}
        >
          <Upload size={32} className="text-text-muted" />
          <p className="text-sm text-text-muted text-center">
            Glissez un fichier PDF ou CSV ici, ou{" "}
            <span className="text-accent">parcourir</span>
          </p>
          <p className="text-xs text-text-muted/60">Max 10 Mo</p>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.csv"
            className="hidden"
            onChange={handleFileChange}
          />
        </div>
      )}

      {/* Error message */}
      {status === "error" && error && (
        <div className="flex items-start gap-3 p-4 rounded-lg bg-down/10 border border-down/30">
          <X size={16} className="text-down shrink-0 mt-0.5" />
          <p className="text-sm text-down">{error}</p>
        </div>
      )}

      {/* Parsing indicator */}
      {status === "parsing" && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-surface border border-border">
          <Loader2 size={16} className="text-accent animate-spin shrink-0" />
          <p className="text-sm text-text-muted">Analyse du fichier en cours…</p>
        </div>
      )}

      {/* PRU warning banner */}
      {status === "ready" && hasPruWarning && (
        <div className="flex items-start gap-3 p-4 rounded-lg bg-yellow-500/10 border border-yellow-500/30">
          <AlertTriangle size={16} className="text-yellow-400 shrink-0 mt-0.5" />
          <div className="text-sm text-yellow-200/80">
            <p className="font-medium text-yellow-200 mb-0.5">PRU non disponible</p>
            <p>
              Certains actifs n&apos;ont pas de Prix de Revient Unitaire dans le
              fichier. Le cours actuel a été utilisé comme estimation — pensez à
              le corriger manuellement après l&apos;import.
            </p>
          </div>
        </div>
      )}

      {/* Results table */}
      {status === "ready" && holdings.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-white">
              {holdings.length} actif{holdings.length > 1 ? "s" : ""} détecté
              {holdings.length > 1 ? "s" : ""}
            </p>
            <button
              onClick={toggleAll}
              className="text-xs text-accent hover:text-accent/80 transition-colors"
            >
              {selected.size === holdings.length
                ? "Tout désélectionner"
                : "Tout sélectionner"}
            </button>
          </div>

          <div className="rounded-lg border border-border overflow-x-auto" tabIndex={0} role="region" aria-label="Actifs à importer">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface/50">
                  <th className="w-10 px-3 py-2.5" />
                  <th className="px-3 py-2.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">
                    Actif
                  </th>
                  <th className="px-3 py-2.5 text-right text-xs font-semibold text-text-muted uppercase tracking-wider">
                    Quantité
                  </th>
                  <th className="px-3 py-2.5 text-right text-xs font-semibold text-text-muted uppercase tracking-wider">
                    PRU
                  </th>
                </tr>
              </thead>
              <tbody>
                {holdings.map((h, i) => (
                  <tr
                    key={h.isin}
                    onClick={() => toggle(h.isin)}
                    className={`cursor-pointer transition-colors ${
                      i < holdings.length - 1 ? "border-b border-border" : ""
                    } ${
                      selected.has(h.isin) ? "bg-surface" : "opacity-40"
                    } hover:bg-border/30`}
                  >
                    <td className="px-3 py-3 text-center">
                      <div
                        className={`w-4 h-4 rounded border inline-flex items-center justify-center ${
                          selected.has(h.isin)
                            ? "bg-accent border-accent"
                            : "border-border"
                        }`}
                      >
                        {selected.has(h.isin) && (
                          <Check size={11} className="text-white" />
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium text-white">{h.name}</div>
                      <div className="text-xs text-text-muted font-mono">
                        {h.isin}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-white">
                      {h.quantity.toLocaleString("fr-FR", {
                        maximumFractionDigits: 6,
                      })}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {h.pruAvailable ? (
                        <span className="text-white">
                          {h.averageBuyIn.toLocaleString("fr-FR", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 4,
                          })}{" "}
                          {h.costBasisCurrency ?? ""}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-yellow-400">
                          <AlertTriangle size={11} />
                          {h.averageBuyIn > 0
                            ? `~${h.averageBuyIn.toLocaleString("fr-FR", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })} ${h.costBasisCurrency ?? ""}`
                            : "—"}
                        </span>
                      )}
                      <select aria-label={`Devise du PRU de ${h.name}`} value={h.costBasisCurrency ?? ""} onClick={(e) => e.stopPropagation()} onChange={(e) => {
                        const value = e.currentTarget.value;
                        setHoldings((previous) => previous.map((item, index) => index === i ? { ...item, costBasisCurrency: value || undefined } : item));
                      }} style={{ display: "block", background: "#16213e", color: "white", border: "1px solid #0f3460", padding: 4 }}>
                        <option value="">Choisir la devise du PRU</option>
                        {[...SUPPORTED_CURRENCIES, "GBX"].map((code) => <option key={code} value={code}>{code}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap gap-3 items-center justify-between pt-1">
            <button
              onClick={reset}
              className="text-sm text-text-muted hover:text-text transition-colors"
            >
              Changer de fichier
            </button>
            <button
              onClick={handleImport}
              disabled={selected.size === 0 || missingCurrency}
              className="px-5 py-2 rounded-lg bg-accent text-white text-sm font-semibold hover:bg-accent/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Importer {selected.size} actif{selected.size > 1 ? "s" : ""}
            </button>
          </div>
        </div>
      )}

      {/* Importing indicator */}
      {status === "importing" && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-surface border border-border">
          <Loader2 size={16} className="text-accent animate-spin shrink-0" />
          <p className="text-sm text-text-muted">Import en cours…</p>
        </div>
      )}
    </div>
  );
}
