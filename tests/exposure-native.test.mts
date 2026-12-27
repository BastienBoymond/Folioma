import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import type { CompanyAnalysisProps, CurrencyState, FundComposition, ContributionPlannerProps, PremiumAnalysisProps } from "@folioma/shared-types";
import { estimatedExposureCompositions, exposureHoldings, exposureStocks, exposureCompositions } from "./fixtures/exposure.mts";

test("native company view supports search, overlap, details, scope, contextual paywalls and logout while loading", async () => {
  await mkdir(".context", { recursive: true });
  const outfile = resolve(".context/exposure-native-tests.mjs");
  await build({
    stdin: { contents: `export { AllocationDashboardView } from './apps/mobile/src/components/AllocationDashboardView'; export { checkoutStats } from './apps/mobile/src/hooks/usePremiumCheckout';`, resolveDir: process.cwd() },
    outfile, bundle: true, format: "esm", platform: "node", packages: "external",
    plugins: [{ name: "native-controls", setup(builder) {
      builder.onResolve({ filter: /hooks\/usePremiumCheckout$/ }, () => ({ path: "checkout", namespace: "checkout-fixture" }));
      builder.onLoad({ filter: /.*/, namespace: "checkout-fixture" }, () => ({ contents: `export const checkoutStats={calls:0}; export const usePremiumCheckout=()=>({status:'free',error:'',subscribing:false,handleSubscribe:()=>{checkoutStats.calls++},retry:()=>{}});` }));
      builder.onResolve({ filter: /^lucide-react-native$/ }, () => ({ path: "icons", namespace: "icons-fixture" }));
      builder.onLoad({ filter: /.*/, namespace: "icons-fixture" }, () => ({ contents: `export const LockKeyhole='LockKeyhole';` }));
      builder.onResolve({ filter: /^react-native$/ }, () => ({ path: "react-native", namespace: "native-fixture" }));
      builder.onLoad({ filter: /.*/, namespace: "native-fixture" }, () => ({ contents: `export const View='View', Text='Text', TextInput='TextInput', Pressable='Pressable', ScrollView='ScrollView', Switch='Switch'; export const StyleSheet={create:x=>x}; export const Linking={openURL:async()=>{}};` }));
      builder.onResolve({ filter: /^react-native-svg$/ }, () => ({ path: "svg", namespace: "svg-fixture" }));
      builder.onLoad({ filter: /.*/, namespace: "svg-fixture" }, () => ({ contents: `export default 'Svg'; export const Circle='Circle', Text='SvgText';` }));
    } }],
  });
  const { AllocationDashboardView, checkoutStats } = await import(pathToFileURL(outfile).href) as { AllocationDashboardView: React.ComponentType<CompanyAnalysisProps>; checkoutStats: { calls: number } };
  const currency: CurrencyState = { displayCurrency: "EUR", rates: { EUR: 1 }, status: "fresh", convert: value => value, fmt: String, fmtChange: String };
  let calls = 0, upgrades = 0, estimates = false, requestedEstimates = false, response: Promise<FundComposition[]> | null = null;
  const props: CompanyAnalysisProps = { holdings: exposureHoldings, stocks: exposureStocks, currency, premium: true, scopeKey: "1:all",
    loadCompositions: async (_isins, _signal, options) => { calls++; requestedEstimates = options?.includeEstimates === true; return response ?? (estimates ? estimatedExposureCompositions : exposureCompositions); }, onUpgrade: () => { upgrades++; } };
  let panel!: ReactTestRenderer;
  const render = async (next: CompanyAnalysisProps) => act(async () => { panel.update(React.createElement(AllocationDashboardView, next)); });
  await act(async () => { panel = create(React.createElement(AllocationDashboardView, props)); });
  const button = (label: string) => panel.root.findAllByType("Pressable" as React.ElementType).find(node => node.props.accessibilityLabel === label || node.findAllByType("Text" as React.ElementType).some(text => text.children.join("") === label))!;
  const content = () => panel.root.findAllByType("Text" as React.ElementType).map(node => node.children.filter(child => typeof child === "string").join("")).join("\n");
  const contributions = () => panel.root.findAllByType("Pressable" as React.ElementType).filter(node => /^Contributions de /.test(node.props.accessibilityLabel ?? ""));
  await act(async () => button("Entreprises").props.onPress());
  assert.equal(contributions().length, 2); assert.match(content(), /190,00/);
  await act(async () => panel.root.findByProps({ accessibilityLabel: "Contributions de Apple" }).props.onPress());
  assert.match(content(), /5,00 % de cet ETF/); assert.match(content(), /8,00 % de cet ETF/); assert.match(content(), /2026-06-30/);
  assert.equal(panel.root.findAllByProps({ accessibilityRole: "link" }).length, 2);
  await act(async () => panel.root.findByProps({ accessibilityLabel: "Rechercher une entreprise" }).props.onChangeText("méta"));
  assert.equal(contributions().length, 1); assert.equal(contributions()[0].props.accessibilityLabel, "Contributions de Meta Platforms");
  await act(async () => panel.root.findByProps({ accessibilityLabel: "Présentes dans plusieurs investissements" }).props.onValueChange(true));
  assert.equal(contributions().length, 0);
  await act(async () => panel.root.findByProps({ accessibilityLabel: "Rechercher une entreprise" }).props.onChangeText(""));
  assert.equal(contributions().length, 1);
  await render({ ...props, currency: { ...currency, displayCurrency: "USD", convert: value => value * 2 } });
  assert.match(content(), /380,00/); assert.equal(calls, 1);
  await render({ ...props, scopeKey: "2:all", holdings: [exposureHoldings[2]], stocks: [exposureStocks[2]] });
  assert.equal(contributions().length, 1); assert.match(content(), /100,00 %/); assert.doesNotMatch(content(), /Couverture des ETF/);
  await render({ ...props, scopeKey: "2:crypto", assetFilter: "crypto" });
  assert.equal(contributions().length, 0); assert.match(content(), /Aucune exposition/);
  estimates = true;
  await render({ ...props, scopeKey: "estimated:all" });
  assert.equal(requestedEstimates, true);
  assert.equal(contributions().length, 20); assert.match(content(), /1 597,00/); assert.match(content(), /Hors analyse des entreprises/); assert.match(content(), /Inclut une estimation/);
  await act(async () => button("Afficher plus").props.onPress());
  assert.equal(contributions().length, 25);
  await act(async () => panel.root.findByProps({ accessibilityLabel: "Contributions de Apple" }).props.onPress());
  assert.match(content(), /200,00/); assert.match(content(), /poids estimé/); assert.match(content(), /iShares Core MSCI World/);
  await act(async () => panel.root.findByProps({ accessibilityLabel: "Source et date de ETF Monde" }).props.onPress());
  assert.match(content(), /IE00B4L5Y983/);
  assert.match(content(), /ISIN et pondérations détaillées/);
  await act(async () => button("Comprendre le calcul").props.onPress());
  assert.match(content(), /ne décrivent pas la composition exacte/);
  let finish!: (value: FundComposition[]) => void;
  response = new Promise(resolve => { finish = resolve; });
  await render(props);
  assert.match(content(), /Chargement de l’analyse/);
  await render({ ...props, premium: false });
  const before = calls;
  await act(async () => { finish(exposureCompositions); await response; });
  assert.match(content(), /Voyez ce qui se cache derrière vos ETF/); assert.doesNotMatch(content(), /190,00/);
  await act(async () => button("Débloquer avec Premium").props.onPress());
  assert.equal(checkoutStats.calls, 1); assert.equal(upgrades, 0); assert.equal(calls, before);
  const lockedProps: CompanyAnalysisProps & { planner: ContributionPlannerProps; insights: PremiumAnalysisProps } = {
    ...props, premium: false,
    planner: { premium: false, scopeKey: "free", load: async () => assert.fail("Locked planner must not load"), save: async () => assert.fail("Locked planner must not save"), onUpgrade() {} },
    insights: { premium: false, scopeKey: "free", load: async () => assert.fail("Locked tools must not load"), loadFees: async () => assert.fail("Locked fees must not load"), loadCompositions: props.loadCompositions, onUpgrade() {} },
  };
  await render(lockedProps);
  await act(async () => button("Vue d’ensemble").props.onPress());
  for (const label of ["Entreprises", "Prochain versement", "Outils ETF"]) {
    const locked = button(label);
    assert.notEqual(locked.props.accessibilityState.disabled, true);
    await act(async () => locked.props.onPress());
    assert.equal(button(label).props.accessibilityState.selected, true);
    assert.match(content(), /Réservé à Premium/);
  }
  assert.equal(calls, before);
  assert.doesNotMatch(content(), /Essayez avec un portefeuille fictif|Exemple illustratif|Vos entreprises, au-delà des ETF/);
  await act(async () => button("Revenir à la vue d’ensemble").props.onPress());
  assert.equal(button("Vue d’ensemble").props.accessibilityState.selected, true);
  assert.equal(checkoutStats.calls, 1);
  assert.equal(upgrades, 0);
  assert.equal(calls, before);
  await render({ ...props, premium: true });
  assert.equal(button("Débloquer avec Premium"), undefined);
  await act(async () => panel.unmount());
});
