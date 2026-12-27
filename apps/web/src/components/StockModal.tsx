"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronLeft, Loader2, Search } from "lucide-react";
import { parseHoldingAmount, SUPPORTED_CURRENCIES, validateHoldingInput } from "@folioma/core";
import type { HoldingInput, InstrumentSearchResult, UserStock } from "@folioma/shared-types";
import { api } from "@/lib/api";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { Modal, ModalHeader } from "./ui/Modal";

interface Props {
  stock?: UserStock;
  stockName?: string;
  portfolioName: string;
  onClose: () => void;
  onSubmit: (input: HoldingInput) => Promise<void>;
}

// TODO(platform): Native mobile redesign explicitly deferred by the user; shared search is available for a later rollout.
export function StockModal({ stock, stockName, portfolioName, onClose, onSubmit }: Props) {
  const [assetType, setAssetType] = useState<"stock" | "crypto">(stock?.assetType ?? "stock");
  const [manual, setManual] = useState(false);
  const [code, setCode] = useState(stock?.code ?? "");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<InstrumentSearchResult | null>(null);
  const [results, setResults] = useState<InstrumentSearchResult[]>([]);
  const [searchState, setSearchState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [searchError, setSearchError] = useState("");
  const [shares, setShares] = useState(stock ? String(stock.shares) : "");
  const [cost, setCost] = useState(stock ? String(stock.costBasis) : "");
  const [costBasisCurrency, setCostBasisCurrency] = useState(stock?.costBasisCurrency ?? "EUR");
  const [errors, setErrors] = useState<Partial<Record<keyof HoldingInput, string>>>({});
  const [saveError, setSaveError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const sharesRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useLayoutEffect(() => {
    if (Object.keys(errors).length) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  useLayoutEffect(() => {
    if (selected) sharesRef.current?.focus();
    else if (!stock && !manual) searchRef.current?.focus();
  }, [selected, stock, manual]);

  useEffect(() => {
    if (stock || manual || selected || query.trim().length < 2) { setResults([]); setSearchState("idle"); return; }
    const controller = new AbortController();
    setResults([]); setSearchError(""); setSearchState("loading");
    const timer = setTimeout(() => {
      void api.searchInstruments(query.trim(), assetType, controller.signal).then(values => {
        if (!controller.signal.aborted) { setResults(values); setSearchState("done"); }
      }).catch((error: unknown) => {
        if (!controller.signal.aborted) { setSearchState("error"); setSearchError(error instanceof Error ? error.message : "Recherche indisponible. Saisissez un code manuellement."); }
      });
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, assetType, manual, selected, stock]);

  async function submit() {
    if (submitting.current) return;
    const input: HoldingInput = {
      code: stock?.code ?? (manual ? (assetType === "crypto" ? code.trim().toUpperCase() : code.trim()) : selected?.code ?? ""),
      shares: parseHoldingAmount(shares), costBasis: parseHoldingAmount(cost), costBasisCurrency, assetType,
    };
    const nextErrors = validateHoldingInput(input);
    setErrors(nextErrors); setSaveError("");
    if (Object.keys(nextErrors).length) return;
    submitting.current = true; setBusy(true);
    try { await onSubmit(input); onClose(); }
    catch (error: unknown) { setSaveError(error instanceof Error ? error.message : "Enregistrement impossible. Réessayez."); }
    finally { submitting.current = false; setBusy(false); }
  }

  const title = stock ? "Modifier l’actif" : "Ajouter un actif";
  return <Modal onClose={onClose} ariaLabel={title} dismissDisabled={busy} panelClassName="holding-dialog max-w-xl">
    <ModalHeader title={title} onClose={onClose} disabled={busy} />
    <p className="holding-context">Portefeuille · <span className="text-text">{portfolioName}</span></p>
    <form ref={formRef} className="holding-form" noValidate onSubmit={event => { event.preventDefault(); void submit(); }}>
      <div className="holding-form-body">
      <fieldset disabled={busy} className="space-y-5">
        {stock ? <div className="rounded-lg bg-bg border border-border p-4"><p className="font-semibold text-white break-words">{stockName ?? stock.code}</p><p className="text-xs text-text-muted mt-1">{stock.code} · {assetType === "crypto" ? "Crypto" : "Action / ETF"}</p></div> : <>
          <div className="flex gap-2" aria-label="Type d’actif">
            {([['stock', 'Actions et ETF'], ['crypto', 'Crypto']] as const).map(([type, label]) => <button key={type} type="button" aria-pressed={assetType === type} onClick={() => { setAssetType(type); setSelected(null); setCode(""); setQuery(""); setErrors({}); }} className={`flex-1 rounded-lg py-2.5 text-sm font-medium border transition ${assetType === type ? "border-accent bg-accent/10 text-accent" : "border-border text-text-muted hover:text-text"}`}>{label}</button>)}
          </div>
          {selected && !manual ? <div className="rounded-lg border border-border bg-bg p-4 flex items-start gap-3">
            <Check size={18} className="text-up shrink-0 mt-1" /><div className="min-w-0 flex-1"><p className="font-medium text-white break-words">{selected.name}</p><p className="text-xs text-text-muted mt-1">{[selected.symbol ?? selected.code, selected.isin, selected.exchange].filter(Boolean).join(" · ")}</p></div>
            <button type="button" className="text-sm text-accent" onClick={() => setSelected(null)}>Changer</button>
          </div> : manual ? <div>
            <label htmlFor="holding-code" className="block text-sm text-text mb-2">{assetType === "crypto" ? "Symbole crypto" : "ISIN ou symbole Boursorama"}</label>
            <Input id="holding-code" autoFocus value={code} onChange={event => setCode(event.target.value)} aria-invalid={!!errors.code} aria-describedby={errors.code ? "holding-code-error" : "holding-code-help"} placeholder={assetType === "crypto" ? "Ex. BTC, ETH, SOL" : "Ex. FR0000120271 ou 1rPTTE"} />
            <p id="holding-code-help" className="text-xs text-text-muted mt-2">Vous pouvez ajouter un code même si son cours est temporairement indisponible.</p>
            <button type="button" className="text-sm text-accent mt-3 inline-flex items-center gap-1" onClick={() => { setManual(false); setErrors({}); }}><ChevronLeft size={14} />Rechercher par nom</button>
          </div> : <div>
            <label htmlFor="holding-search" className="block text-sm text-text mb-2">Rechercher un actif</label>
            <div className="relative"><Search size={17} className="absolute left-3 top-3 text-text-muted" /><Input ref={searchRef} id="holding-search" autoFocus className="pl-10" value={query} maxLength={100} onChange={event => { setQuery(event.target.value); setResults([]); setErrors({}); }} aria-invalid={!!errors.code} aria-describedby={errors.code ? "holding-code-error" : "holding-search-help"} placeholder={assetType === "crypto" ? "Bitcoin, Ethereum, BTC…" : "Nom, ISIN ou symbole…"} /></div>
            <p id="holding-search-help" className="text-xs text-text-muted mt-2">{query.trim().length < 2 ? "Saisissez au moins 2 caractères." : "Choisissez l’actif et sa place de cotation."}</p>
            <div aria-live="polite" className="text-sm mt-3">
              {searchState === "loading" && <p className="text-text-muted flex items-center gap-2"><Loader2 size={15} className="animate-spin" />Recherche…</p>}
              {searchState === "error" && <p role="alert" className="text-down">{searchError}</p>}
              {searchState === "done" && results.length === 0 && <p className="text-text-muted">Aucun actif trouvé. Essayez son ISIN ou saisissez un code manuellement.</p>}
            </div>
            {results.length > 0 && <ul aria-label="Résultats de recherche" className="mt-3 max-h-52 overflow-y-auto rounded-lg border border-border divide-y divide-border">
              {results.map(result => <li key={`${result.assetType}:${result.code}`}><button type="button" className="w-full text-left px-4 py-3 hover:bg-border/30 focus-visible:bg-border/30 outline-accent" onClick={() => { setSelected(result); setErrors({}); }}><span className="block text-sm font-medium text-white">{result.name}</span><span className="block text-xs text-text-muted mt-1">{[result.symbol ?? result.code, result.isin, result.exchange].filter(Boolean).join(" · ")}</span></button></li>)}
            </ul>}
            <button type="button" className="text-sm text-accent mt-4 underline underline-offset-4" onClick={() => { setManual(true); setCode(query.trim()); setErrors({}); }}>Saisir un code manuellement</button>
          </div>}
          {errors.code && <p id="holding-code-error" role="alert" className="text-sm text-down">{errors.code}</p>}
        </>}

        <div className="border-t border-border pt-5 space-y-4">
          <div><label htmlFor="holding-shares" className="block text-sm text-text mb-2">Quantité</label><Input ref={sharesRef} autoFocus={!!stock} id="holding-shares" inputMode="decimal" value={shares} onChange={event => setShares(event.target.value)} placeholder={assetType === "crypto" ? "Ex. 0,025" : "Ex. 10"} aria-invalid={!!errors.shares} aria-describedby={errors.shares ? "holding-shares-error" : undefined} />{errors.shares && <p id="holding-shares-error" role="alert" className="text-sm text-down mt-1">{errors.shares}</p>}</div>
          <div className="grid grid-cols-[minmax(0,1fr)_100px] gap-3">
            <div><label htmlFor="holding-cost" className="block text-sm text-text mb-2">Prix moyen d’achat par unité</label><Input id="holding-cost" inputMode="decimal" value={cost} onChange={event => setCost(event.target.value)} placeholder="Ex. 52,43" aria-invalid={!!errors.costBasis} aria-describedby={errors.costBasis ? "holding-cost-error" : "holding-cost-help"} /></div>
            <div><label htmlFor="holding-currency" className="block text-sm text-text mb-2">Devise</label><select id="holding-currency" className="w-full bg-bg border border-border rounded-lg px-2 py-2.5 text-sm h-[42px]" value={costBasisCurrency} onChange={event => setCostBasisCurrency(event.target.value)} aria-invalid={!!errors.costBasisCurrency}>{[...SUPPORTED_CURRENCIES, "GBX"].map(value => <option key={value}>{value}</option>)}</select></div>
          </div>
          {errors.costBasis && <p id="holding-cost-error" role="alert" className="text-sm text-down">{errors.costBasis}</p>}
          {errors.costBasisCurrency && <p role="alert" className="text-sm text-down">{errors.costBasisCurrency}</p>}
          <p id="holding-cost-help" className="text-xs text-text-muted">Votre prix d’achat moyen (PRU), dans la devise d’achat.</p>
        </div>
      </fieldset>
      </div>
      {saveError && <p role="alert" className="holding-save-error">{saveError}</p>}
      <div className="holding-form-actions"><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Annuler</Button><Button type="submit" disabled={busy}>{busy ? "Enregistrement…" : stock ? "Enregistrer" : "Ajouter l’actif"}</Button></div>
    </form>
  </Modal>;
}
