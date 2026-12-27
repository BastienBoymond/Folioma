import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { CONTRIBUTION_DEMO } from "@folioma/core";
import type { ContributionPlannerProps } from "@folioma/shared-types";

test("native planner edits, saves, reports missing quotes and switches to an isolated free demo", async () => {
  await mkdir(".context", { recursive: true });
  const outfile = resolve(".context/contribution-native-tests.mjs");
  await build({ stdin: { contents: `export { ContributionPlanner } from './apps/mobile/src/components/ContributionPlanner';`, resolveDir: process.cwd() }, outfile, bundle: true, format: "esm", platform: "node", packages: "external",
    plugins: [{ name: "native-controls", setup(builder) { builder.onResolve({ filter: /^react-native$/ }, () => ({ path: "native", namespace: "fixture" })); builder.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: `export const View='View',Text='Text',ScrollView='ScrollView',Pressable='Pressable',TextInput='TextInput',Switch='Switch'; export const StyleSheet={create:x=>x};` })); } }],
  });
  const { ContributionPlanner } = await import(pathToFileURL(outfile).href) as { ContributionPlanner: React.ComponentType<ContributionPlannerProps> };
  let saves = 0, loads = 0, upgrades = 0;
  const props: ContributionPlannerProps = { premium: true, scopeKey: "account1:portfolio1", load: async () => { loads++; return structuredClone(CONTRIBUTION_DEMO); }, save: async settings => { saves++; return settings; }, onUpgrade: () => { upgrades++; } };
  let panel!: ReactTestRenderer;
  await act(async () => { panel = create(React.createElement(ContributionPlanner, props)); });
  const text = () => panel.root.findAllByType("Text" as React.ElementType).flatMap(node => node.children.filter(child => typeof child === "string")).join(" ");
  const button = (title: string) => panel.root.findAllByType("Pressable" as React.ElementType).find(node => node.props.accessibilityLabel === title || node.findAllByType("Text" as React.ElementType).some(item => item.children.join("") === title))!;
  assert.match(text(), /1 300,00/);
  await act(async () => panel.root.findByProps({ accessibilityLabel: "Montant à investir (€)" }).props.onChangeText("10"));
  assert.match(text(), /Aucun achat prévu/);
  await act(async () => panel.root.findByProps({ accessibilityLabel: "Autoriser les fractions d’actions et d’ETF" }).props.onValueChange(true));
  assert.match(text(), /0,5 parts/);
  await act(async () => button("Enregistrer mon plan").props.onPress()); assert.equal(saves, 1);
  await act(async () => panel.update(React.createElement(ContributionPlanner, { ...props, scopeKey: "missing", load: async () => ({ ...CONTRIBUTION_DEMO, positions: CONTRIBUTION_DEMO.positions.map(row => ({ ...row, priceEur: null })) }) })));
  assert.match(text(), /Calcul indisponible/);
  await act(async () => panel.update(React.createElement(ContributionPlanner, { ...props, premium: false, scopeKey: "free" })));
  assert.match(text(), /portefeuille fictif/); assert.equal(loads, 1);
  assert.equal(button("Enregistrer mon plan"), undefined);
  await act(async () => button("Découvrir Premium · 4,99 €/mois").props.onPress()); assert.equal(upgrades, 1);
  await act(async () => panel.unmount());
});
