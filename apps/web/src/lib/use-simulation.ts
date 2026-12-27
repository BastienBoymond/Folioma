"use client";
import { useState, useEffect, useMemo, useRef } from "react";
import { api } from "@/lib/api";
import {
  createSimulationDraft, validateSimulationDraft, buildSimulationCapital, computeCompoundInterest,
  simulationContributionMonths, parseSimulationNumber,
} from "@folioma/core";
import type { UserStock, EnrichedStock, CurrencyState, InvestmentGoal, ContributionRecord, SimulationDraft } from "@folioma/shared-types";

export function useSimulation(portfolioId: string, holdings: UserStock[], enriched: EnrichedStock[], currency: CurrencyState, capitalLoading: boolean) {
  const [draft, setDraft] = useState(() => createSimulationDraft(null));
  const [savedDraft, setSavedDraft] = useState<SimulationDraft | null>(null);
  const [savedGoal, setSavedGoal] = useState<InvestmentGoal | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState(false);
  const [contributions, setContributions] = useState<ContributionRecord[]>([]);
  const [contributionsLoading, setContributionsLoading] = useState(true);
  const [contributionError, setContributionError] = useState("");
  const [contributionReload, setContributionReload] = useState(0);
  const [contributionBusy, setContributionBusy] = useState(false);
  const [editingMonth, setEditingMonth] = useState<string | null>(null);
  const [editStocks, setEditStocks] = useState("0");
  const [editCrypto, setEditCrypto] = useState("0");
  const [editError, setEditError] = useState("");
  const generation = useRef(0);
  const goalRequest = useRef(0);
  const goalPortfolio = useRef<string | null>(null);
  useEffect(() => () => { ++generation.current; ++goalRequest.current; }, []);
  const savingRef = useRef(false);
  const contributionBusyRef = useRef(false);
  const edited = useRef(false);
  const editVersion = useRef(0);
  const refreshState = useRef({ loading, editingMonth });
  refreshState.current = { loading, editingMonth };
  const wasCapitalLoading = useRef(capitalLoading);
  const refreshExternal = () => {
    if (refreshState.current.loading || savingRef.current || contributionBusyRef.current || refreshState.current.editingMonth) return;
    if (!edited.current) setReload(value => value + 1);
    setContributionReload(value => value + 1);
  };
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") refreshExternal(); };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, []);
  useEffect(() => {
    if (wasCapitalLoading.current && !capitalLoading) refreshExternal();
    wasCapitalLoading.current = capitalLoading;
  }, [capitalLoading]);

  useEffect(() => {
    const changedPortfolio = goalPortfolio.current !== portfolioId;
    goalPortfolio.current = portfolioId;
    const request = ++goalRequest.current;
    if (!changedPortfolio && (edited.current || savingRef.current || contributionBusyRef.current || refreshState.current.editingMonth)) {
      setLoading(false);
      return;
    }
    const version = editVersion.current;
    if (changedPortfolio) {
      ++generation.current;
      edited.current = false;
      savingRef.current = false; contributionBusyRef.current = false;
      setSaving(false); setContributionBusy(false); setEditingMonth(null); setEditError("");
      setDraft(createSimulationDraft(null)); setSavedDraft(null); setSavedGoal(null);
    }
    setLoading(true); setLoadError(""); setSaveError(""); setSaved(false);
    api.getGoal(portfolioId).then(goal => {
      if (request !== goalRequest.current) return;
      const next = createSimulationDraft(goal);
      const explicit = goal && goal.annualRateOverrideStocks != null && goal.annualRateOverrideCrypto != null && goal.targetDate;
      // A background response must not overwrite typing that began after it started.
      if (version === editVersion.current && !edited.current) setDraft(next);
      setSavedDraft(explicit ? next : null); setSavedGoal(goal);
    }).catch(() => {
      if (request === goalRequest.current) setLoadError("Impossible de charger la simulation enregistrée.");
    }).finally(() => { if (request === goalRequest.current) setLoading(false); });
    return () => { ++goalRequest.current; };
  }, [portfolioId, reload]);

  useEffect(() => {
    let cancelled = false;
    setContributionsLoading(true); setContributionError(""); setContributions([]);
    api.getContributions(portfolioId).then(records => { if (!cancelled) setContributions(records); })
      .catch(() => { if (!cancelled) setContributionError("Impossible de charger les versements."); })
      .finally(() => { if (!cancelled) setContributionsLoading(false); });
    return () => { cancelled = true; };
  }, [portfolioId, contributionReload]);

  const validation = useMemo(() => validateSimulationDraft(draft), [draft]);
  const capital = useMemo(() => buildSimulationCapital(holdings, enriched, currency, capitalLoading), [holdings, enriched, currency, capitalLoading]);
  const projection = useMemo(() => {
    if (!validation.goal || !capital.available || loading || loadError) return { result: null, error: "" };
    try {
      return { result: computeCompoundInterest({
        currentCapitalStocks: capital.stocks, currentCapitalCrypto: capital.crypto,
        monthlyContributionStocks: validation.goal.monthlyContributionStocks,
        monthlyContributionCrypto: validation.goal.monthlyContributionCrypto,
        annualRateStocks: validation.goal.annualRateOverrideStocks!, annualRateCrypto: validation.goal.annualRateOverrideCrypto!,
        targetDate: validation.goal.targetDate!,
      }), error: "" };
    } catch {
      return { result: null, error: "Ces hypothèses produisent un montant trop élevé. Réduisez les taux ou les montants." };
    }
  }, [validation.goal, capital, loading, loadError]);
  const dirty = !savedDraft || JSON.stringify(draft) !== JSON.stringify(savedDraft);
  const canSave = !loading && !loadError && !!validation.goal && !projection.error && !saving && dirty;
  const change = (field: keyof SimulationDraft, value: string) => {
    edited.current = true; ++editVersion.current;
    setDraft(previous => ({ ...previous, [field]: value })); setSaveError(""); setSaved(false);
  };
  const save = async () => {
    if (!canSave || !validation.goal || savingRef.current) return;
    savingRef.current = true;
    const request = generation.current;
    const submitted = { ...draft };
    const submittedVersion = editVersion.current;
    setSaving(true); setSaveError("");
    try {
      const goal = await api.setGoal(portfolioId, validation.goal);
      if (request !== generation.current) return;
      if (submittedVersion === editVersion.current) edited.current = false;
      setSavedGoal(goal); setSavedDraft(submitted); setSaved(true);
    } catch {
      if (request === generation.current) setSaveError("Enregistrement impossible. Vos modifications sont conservées ; réessayez.");
    } finally {
      if (request === generation.current) { savingRef.current = false; setSaving(false); }
    }
  };
  const months = useMemo(() => simulationContributionMonths(contributions), [contributions]);
  const byMonth = useMemo(() => new Map(contributions.map(record => [record.yearMonth, record])), [contributions]);
  const monthlyTarget = savedGoal ? savedGoal.monthlyContributionStocks + savedGoal.monthlyContributionCrypto : 0;
  const editContribution = (month: string) => {
    const record = byMonth.get(month);
    setEditingMonth(month); setEditStocks(String(record?.amountStocks ?? 0));
    setEditCrypto(String(record?.amountCrypto ?? 0)); setEditError("");
  };
  const saveContribution = async () => {
    if (!editingMonth || contributionBusyRef.current) return;
    const amountStocks = parseSimulationNumber(editStocks), amountCrypto = parseSimulationNumber(editCrypto);
    if (![amountStocks, amountCrypto].every(value => Number.isFinite(value) && value >= 0) || !Number.isFinite(amountStocks + amountCrypto)) {
      setEditError("Saisissez des montants positifs ou nuls."); return;
    }
    contributionBusyRef.current = true; setContributionBusy(true); setEditError("");
    const request = generation.current;
    try {
      const updated = await api.updateContribution(portfolioId, editingMonth, { amountStocks, amountCrypto });
      if (request !== generation.current) return;
      setContributions(previous => [...previous.filter(record => record.yearMonth !== updated.yearMonth), updated]);
      setEditingMonth(null);
    } catch {
      if (request === generation.current) setEditError("Enregistrement impossible. Vos montants sont conservés ; réessayez.");
    } finally {
      if (request === generation.current) { contributionBusyRef.current = false; setContributionBusy(false); }
    }
  };
  const deleteContribution = async (month: string) => {
    if (contributionBusyRef.current) return;
    contributionBusyRef.current = true; setContributionBusy(true); setContributionError("");
    const request = generation.current;
    try {
      await api.deleteContribution(portfolioId, month);
      if (request !== generation.current) return;
      // The existing endpoint deletes entered amounts, but dismisses an empty month.
      setContributions(previous => byMonth.has(month) ? previous.filter(record => record.yearMonth !== month) : [...previous, {
        yearMonth: month, amountStocks: 0, amountCrypto: 0, met: false, isManualOverride: false, dismissed: true,
      }]);
    } catch {
      if (request === generation.current) setContributionError("Impossible de modifier ce mois. Réessayez.");
    } finally {
      if (request === generation.current) { contributionBusyRef.current = false; setContributionBusy(false); }
    }
  };
  return {
    draft, change, loading, loadError, retry: () => setReload(value => value + 1),
    errors: validation.errors, goal: validation.goal, capital, result: projection.result, projectionError: projection.error,
    canSave, save, saving, saveError, dirty, saved,
    contributionsLoading, contributionError, retryContributions: () => setContributionReload(value => value + 1),
    months, byMonth, monthlyTarget, contributionBusy, deleteContribution,
    editingMonth, editContribution, closeEditor: () => { if (!contributionBusyRef.current) setEditingMonth(null); },
    editStocks, setEditStocks, editCrypto, setEditCrypto, editError, saveContribution,
  };
}
