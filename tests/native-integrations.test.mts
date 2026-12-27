import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import type * as NativeApi from "./fixtures/native-integrations-api.ts";
import type { useSimulation } from "../apps/mobile/src/hooks/useSimulation.ts";
import type { useAppStore } from "../apps/mobile/src/store/useAppStore.ts";

test("native account controls and resume reload use actual components, hooks and store", async () => {
  await mkdir(".context", { recursive: true });
  const outfile = resolve(".context/native-integration-tests.mjs");
  await build({
    stdin: {
      contents: `export { IntegrationSettingsPanel } from './apps/mobile/src/components/IntegrationSettingsPanel'; export { useSimulation } from './apps/mobile/src/hooks/useSimulation'; export { useAppStore } from './apps/mobile/src/store/useAppStore'; export * as api from './tests/fixtures/native-integrations-api'; export { resume } from 'react-native';`,
      resolveDir: process.cwd(),
    },
    outfile,
    bundle: true,
    format: "esm",
    platform: "node",
    packages: "external",
    plugins: [
      {
        name: "native-platform-adapters",
        setup(builder) {
          builder.onResolve({ filter: /^react-native$/ }, () => ({
            path: "react-native",
            namespace: "native-fixture",
          }));
          builder.onLoad({ filter: /.*/, namespace: "native-fixture" }, () => ({
            contents: `const listeners = new Set(); export const AppState = { addEventListener: (_, f) => { listeners.add(f); return { remove: () => listeners.delete(f) }; } }; export const resume = () => listeners.forEach(f => f('active')); export const View='View', Text='Text', TextInput='TextInput', Pressable='Pressable'; export const StyleSheet={ create: x=>x }; export const Linking={ openURL: async()=>{} };`,
          }));
          builder.onResolve(
            { filter: /services\/(api|quote-service)$/ },
            () => ({
              path: resolve("tests/fixtures/native-integrations-api.ts"),
            }),
          );
          builder.onResolve(
            {
              filter:
                /services\/(storage-adapter|widget-bridge)$|useAuthStore$/,
            },
            () => ({ path: "platform", namespace: "adapters-fixture" }),
          );
          builder.onLoad(
            { filter: /.*/, namespace: "adapters-fixture" },
            () => ({
              contents: `export const asyncStorageAdapter={get:async()=>undefined,set:async()=>{},remove:async()=>{}}; export const updateWidgetData=async()=>{}; export const useAuthStore={getState:()=>({loggedIn:true})};`,
            }),
          );
        },
      },
    ],
  });
  const native = (await import(pathToFileURL(outfile).href)) as {
    IntegrationSettingsPanel: React.ComponentType;
    useSimulation: typeof useSimulation;
    useAppStore: typeof useAppStore;
    api: typeof NativeApi;
    resume: () => void;
  };
  let panel!: ReactTestRenderer;
  await act(async () => {
    panel = create(React.createElement(native.IntegrationSettingsPanel));
  });
  const button = (label: string) =>
    panel.root
      .findAllByType("Pressable" as React.ElementType)
      .find((node) =>
        node
          .findAllByType("Text" as React.ElementType)
          .some((text) => text.children.join("") === label),
      )!;
  const read = button("Lecture seule");
  assert.equal(read.props.accessibilityState.checked, true);
  await act(async () => {
    panel.root
      .findByProps({ accessibilityLabel: "Nom de la clé" })
      .props.onChangeText("Mobile test");
    button("Lecture et écriture").props.onPress();
  });
  await act(async () => {
    button("Créer une clé").props.onPress();
  });
  assert.deepEqual(native.api.state.created, [
    { name: "Mobile test", permission: "read_write", expiresInDays: 90 },
  ]);
  assert.ok(
    JSON.stringify(panel.toJSON()).includes("folioma_one_time_test_secret"),
  );
  await act(async () => {
    button("J’ai conservé ma clé").props.onPress();
  });
  assert.ok(
    !JSON.stringify(panel.toJSON()).includes("folioma_one_time_test_secret"),
  );
  native.api.state.settings.premium = false;
  await act(async () => native.resume());
  assert.ok(JSON.stringify(panel.toJSON()).includes("Suspendu"));
  assert.equal(button("Créer une clé"), undefined);
  await act(async () => {
    panel.root
      .findByProps({ accessibilityLabel: "Révoquer Mobile test" })
      .props.onPress();
  });
  assert.ok(JSON.stringify(panel.toJSON()).includes("Révoqué"));
  await act(async () => panel.unmount());

  await native.useAppStore.getState().refreshAccount();
  assert.equal(native.useAppStore.getState().portfolio[0].shares, 1);
  native.api.state.holdings[0].shares = 7;
  native.api.state.meta = {
    activeId: "2",
    portfolios: [{ id: "2", name: "Remaining" }],
  };
  await native.useAppStore.getState().refreshAccount();
  assert.equal(native.useAppStore.getState().portfolioMeta?.activeId, "2");
  assert.equal(native.useAppStore.getState().portfolio[0].shares, 7);
  let simulation!: ReturnType<typeof useSimulation>;
  function Probe() {
    simulation = native.useSimulation(
      "2",
      [],
      [],
      {
        displayCurrency: "EUR",
        rates: { EUR: 1 },
        status: "fresh",
        convert: (value) => value,
        format: String,
      },
      false,
    );
    return null;
  }
  let probe!: ReactTestRenderer;
  await act(async () => {
    probe = create(React.createElement(Probe));
  });
  assert.equal(simulation.draft.monthlyContributionStocks, "100");
  native.api.state.goal.monthlyContributionStocks = 200;
  await act(async () => native.resume());
  assert.equal(simulation.draft.monthlyContributionStocks, "200");
  let finishGoal!: () => void;
  native.api.state.goalWait = new Promise<void>(resolve => { finishGoal = resolve; });
  native.api.state.goal.monthlyContributionStocks = 400;
  await act(async () => native.resume());
  assert.equal(simulation.loading, true);
  await act(async () => simulation.change("monthlyContributionStocks", "333"));
  await act(async () => { finishGoal(); await native.api.state.goalWait; });
  native.api.state.goalWait = null;
  assert.equal(simulation.loading, false);
  assert.equal(simulation.draft.monthlyContributionStocks, "333");
  await act(async () => native.resume());
  assert.equal(simulation.draft.monthlyContributionStocks, "333");
  await act(async () => simulation.save());
  assert.equal(native.api.state.goal.monthlyContributionStocks, 333);
  native.api.state.goal.monthlyContributionStocks = 700;
  await act(async () => native.resume());
  assert.equal(simulation.draft.monthlyContributionStocks, "700");
  await act(async () => probe.unmount());
});
