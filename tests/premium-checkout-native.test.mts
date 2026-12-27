import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import React from "react";
import type { PremiumPaywallProps } from "@folioma/shared-types";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

test("native Premium offer checks entitlement, requires explicit payment, blocks duplicates and refreshes after returning from Stripe", async () => {
  await mkdir(".context", { recursive: true });
  const outfile = resolve(".context/premium-checkout-native-tests.mjs");
  await build({
    stdin: { contents: `export { PricingScreen } from './apps/mobile/src/screens/account/PricingScreen'; export { PremiumFeaturePaywall } from './apps/mobile/src/components/PremiumFeaturePaywall'; export { useAuthStore } from './apps/mobile/src/store/useAuthStore'; export { state } from './apps/mobile/src/services/api'; export { opened, resume } from 'react-native'; export { navigation } from '@react-navigation/native';`, resolveDir: process.cwd() },
    outfile, bundle: true, format: "esm", platform: "node", packages: "external",
    plugins: [{ name: "native-payment-adapters", setup(builder) {
      builder.onResolve({ filter: /^react-native$/ }, () => ({ path: "native", namespace: "fixture" }));
      builder.onResolve({ filter: /^lucide-react-native$/ }, () => ({ path: "icons", namespace: "fixture" }));
      builder.onResolve({ filter: /^@react-navigation\/native$/ }, () => ({ path: "navigation", namespace: "fixture" }));
      builder.onResolve({ filter: /services\/api$/ }, () => ({ path: "api", namespace: "fixture" }));
      builder.onResolve({ filter: /store\/useAuthStore$/ }, () => ({ path: "auth", namespace: "fixture" }));
      builder.onLoad({ filter: /.*/, namespace: "fixture" }, args => ({ resolveDir: process.cwd(), contents: {
        native: `const listeners = new Set(); export const AppState={addEventListener:(_,f)=>{listeners.add(f);return {remove:()=>listeners.delete(f)}}}; export const resume=()=>listeners.forEach(f=>f('active')); export const opened=[]; export const Linking={openURL:async url=>{opened.push(url)}}; export const View='View',Text='Text',Pressable='Pressable',ScrollView='ScrollView'; export const StyleSheet={create:x=>x};`,
        icons: `export const BarChart3='BarChart3',Layers3='Layers3',Target='Target',LockKeyhole='LockKeyhole';`,
        navigation: `export const navigation={backs:0,canGoBack:()=>true,goBack:()=>{navigation.backs++},navigate:()=>{navigation.backs++}}; export const useNavigation=()=>navigation;`,
        auth: `import {create} from 'zustand'; export const useAuthStore=create(set=>({user:{id:1,tier:'free'},loggedIn:true,init:async()=>set({loggedIn:false,user:null})}));`,
        api: `export const state={tier:'free',subscriptionError:false,checkoutError:false,expired:false,checkouts:0,reads:0,delay:null}; export const getSubscription=async()=>{state.reads++; if(state.subscriptionError)throw Error('unavailable');return {tier:state.tier,status:state.tier==='paid'?'active':'none'}}; export const isLoggedIn=async()=>!state.expired; export const createCheckout=async()=>{state.checkouts++;await state.delay;if(state.checkoutError)throw Error('unavailable');return 'https://checkout.stripe.com/c/native-fixture'};`,
      }[args.path] }));
    } }],
  });
  const native = await import(pathToFileURL(outfile).href) as {
    PricingScreen: React.ComponentType;
    PremiumFeaturePaywall: React.ComponentType<PremiumPaywallProps>;
    state: { tier: string; subscriptionError: boolean; checkoutError: boolean; expired: boolean; checkouts: number; reads: number; delay: Promise<void> | null };
    useAuthStore: { getState(): { user: { id: number; tier: string } | null; loggedIn: boolean }; setState(state: { user: { id: number; tier: string }; loggedIn: boolean }): void };
    opened: string[]; resume(): void; navigation: { backs: number };
  };
  let panel!: ReactTestRenderer;
  const mount = async () => act(async () => { panel = create(React.createElement(native.PricingScreen)); });
  const text = () => panel.root.findAllByType("Text" as React.ElementType).flatMap(node => node.children.filter(child => typeof child === "string")).join(" ");
  const button = (label: string) => panel.root.findAllByType("Pressable" as React.ElementType).find(node => node.findAllByType("Text" as React.ElementType).some(child => child.children.join("") === label));
  const subscribeLabel = "Passer en Premium — 4,99 €/mois";
  native.state.subscriptionError = true;
  await mount();
  assert.match(text(), /Impossible de vérifier votre abonnement/);
  assert.equal(button(subscribeLabel), undefined);
  assert.equal(native.state.checkouts, 0);
  native.state.subscriptionError = false;
  await act(async () => button("Réessayer")!.props.onPress());
  assert.match(text(), /4,99/);
  assert.match(text(), /résiliable à tout moment/);
  assert.ok(button(subscribeLabel));
  await act(async () => button("Continuer gratuitement")!.props.onPress());
  assert.equal(native.navigation.backs, 1);
  assert.equal(native.state.checkouts, 0);

  native.state.checkoutError = true;
  await act(async () => button(subscribeLabel)!.props.onPress());
  assert.match(text(), /Le paiement est indisponible/);
  assert.equal(native.state.checkouts, 1);
  assert.deepEqual(native.opened, []);
  native.state.checkoutError = false;
  let release!: () => void;
  native.state.delay = new Promise(resolve => { release = resolve; });
  let paying!: Promise<void>;
  await act(async () => {
    const onPress = button(subscribeLabel)!.props.onPress as () => Promise<void>;
    paying = onPress();
    await onPress();
  });
  assert.equal(native.state.checkouts, 2);
  assert.equal(button("Ouverture du paiement…")!.props.disabled, true);
  await act(async () => { release(); await paying; });
  assert.deepEqual(native.opened, ["https://checkout.stripe.com/c/native-fixture"]);
  native.state.tier = "paid";
  await act(async () => native.resume());
  assert.match(text(), /Vous êtes déjà Premium/);
  assert.equal(button(subscribeLabel), undefined);
  assert.equal(native.useAuthStore.getState().user?.tier, "paid");
  assert.equal(native.state.checkouts, 2);
  await act(async () => panel.unmount());

  // The server entitlement takes precedence over a cached free account.
  native.useAuthStore.setState({ user: { id: 1, tier: "free" }, loggedIn: true });
  await mount();
  assert.match(text(), /Vous êtes déjà Premium/);
  assert.equal(button(subscribeLabel), undefined);
  assert.equal(native.state.checkouts, 2);
  await act(async () => panel.unmount());

  native.state.tier = "free";
  native.state.delay = null;
  let backs = 0;
  native.useAuthStore.setState({ user: { id: 1, tier: "free" }, loggedIn: true });
  for (const feature of ["companies", "contribution", "insights"] as const) {
    await act(async () => { panel = create(React.createElement(native.PremiumFeaturePaywall, { feature, onBack: () => { backs++; }, onUpgrade: () => assert.fail("Signed-in users should go directly to checkout") })); });
    assert.match(text(), /Réservé à Premium/);
    assert.match(text(), /4,99/);
    assert.equal(native.state.checkouts, 2);
    await act(async () => button("Revenir à la vue d’ensemble")!.props.onPress());
    await act(async () => panel.unmount());
  }
  assert.equal(backs, 3);
  await act(async () => { panel = create(React.createElement(native.PremiumFeaturePaywall, { feature: "insights", onBack() {}, onUpgrade() {} })); });
  await act(async () => button("Débloquer avec Premium")!.props.onPress());
  assert.equal(native.state.checkouts, 3);
  assert.equal(native.opened.length, 2);
  native.state.tier = "paid";
  await act(async () => native.resume());
  assert.equal(button("Débloquer avec Premium"), undefined);
  assert.equal(native.useAuthStore.getState().user?.tier, "paid");
  await act(async () => panel.unmount());

  native.state.tier = "free";
  native.state.expired = true;
  native.state.subscriptionError = true;
  native.useAuthStore.setState({ user: { id: 1, tier: "free" }, loggedIn: true });
  await mount();
  assert.equal(native.useAuthStore.getState().loggedIn, false);
  assert.equal(button(subscribeLabel), undefined);
  assert.equal(native.state.checkouts, 3);
  await act(async () => panel.unmount());
  let signIns = 0;
  await act(async () => { panel = create(React.createElement(native.PremiumFeaturePaywall, { feature: "companies", onBack() {}, onUpgrade: () => { signIns++; } })); });
  assert.equal(button("Débloquer avec Premium"), undefined);
  await act(async () => button("Se connecter pour continuer")!.props.onPress());
  assert.equal(signIns, 1);
  assert.equal(native.state.checkouts, 3);
  await act(async () => panel.unmount());
});
