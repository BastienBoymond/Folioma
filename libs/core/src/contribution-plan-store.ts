import type { ContributionPlanContext, ContributionPlanDraft, ContributionPlannerProps } from "@folioma/shared-types";
import { CONTRIBUTION_DEMO, contributionDraft, currentContributionTargets, readContributionDraft } from "./contribution-plan.js";

interface PlannerState {
  status: "loading" | "ready" | "error" | "forbidden";
  context: ContributionPlanContext | null;
  draft: ContributionPlanDraft | null;
  dirty: boolean;
  saving: boolean;
  saved: boolean;
  error: string | null;
}

export function createContributionPlanner(props: Pick<ContributionPlannerProps, "premium" | "load" | "save">) {
  const demo = !props.premium;
  let state: PlannerState = { status: demo ? "ready" : "loading", context: demo ? CONTRIBUTION_DEMO : null,
    draft: demo ? contributionDraft(CONTRIBUTION_DEMO) : null, dirty: false, saving: false, saved: false, error: null };
  let version = 0, edits = 0;
  let readController: AbortController | undefined, saveController: AbortController | undefined;
  const listeners = new Set<() => void>();
  const set = (next: PlannerState) => { state = next; listeners.forEach(listener => listener()); };
  const change = (draft: ContributionPlanDraft) => { edits++; set({ ...state, draft, dirty: true, saved: false, error: null }); };
  const fail = (error: unknown) => {
    const denied = error && typeof error === "object" && "status" in error && [401, 403].includes(Number(error.status));
    if (denied) { version++; readController?.abort(); saveController?.abort(); }
    set({ ...state, ...(denied ? { status: "forbidden" as const, context: null, draft: null, dirty: false } : {}), saving: false,
      error: error instanceof Error ? error.message : "Le plan est indisponible. Réessayez." });
  };
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    dispose() { version++; readController?.abort(); saveController?.abort(); },
    async refresh() {
      if (demo || state.saving) return;
      const current = ++version;
      readController?.abort(); readController = new AbortController();
      set({ ...state, status: "loading", context: null, error: null, saved: false });
      try {
        const context = await props.load(readController.signal);
        if (current !== version) return;
        const draft = state.draft && state.dirty ? { ...state.draft, targets: Object.fromEntries(context.positions.map(position => [position.key, state.draft!.targets[position.key] ?? ""])) } : contributionDraft(context);
        set({ ...state, status: "ready", context, draft, error: null });
      } catch (error) { if (current === version) { set({ ...state, status: "error" }); fail(error); } }
    },
    budget(value: string) { if (state.draft) change({ ...state.draft, budget: value }); },
    target(key: string, value: string) { if (state.draft && state.context?.positions.some(position => position.key === key)) change({ ...state.draft, targets: { ...state.draft.targets, [key]: value } }); },
    fractional(value: boolean) { if (state.draft) change({ ...state.draft, fractionalShares: value }); },
    useCurrent() { const targets = state.context && currentContributionTargets(state.context.positions); if (targets && state.draft) change({ ...state.draft, targets }); },
    async save() {
      if (demo || state.saving || state.status !== "ready" || !state.context || !state.draft) return;
      const { settings, error } = readContributionDraft(state.draft, state.context.positions);
      if (error) { set({ ...state, error }); return; }
      const current = version, revision = edits;
      saveController?.abort(); saveController = new AbortController();
      set({ ...state, saving: true, saved: false, error: null });
      try {
        const saved = await props.save(settings, saveController.signal);
        if (current === version) set({ ...state, context: state.context ? { ...state.context, settings: saved } : null, saving: false, dirty: revision !== edits, saved: revision === edits });
      } catch (error) { if (current === version) fail(error); }
    },
  };
}
