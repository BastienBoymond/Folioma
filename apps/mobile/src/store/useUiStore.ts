import { parseSecondaryCurrency, parseTreemapGrouping } from "@folioma/core";
import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ColorMode, AssetFilter, TreemapGrouping } from "@folioma/shared-types";

const UI_STATE_KEY = "uiState";

interface UiState {
  colorMode: ColorMode;
  treemapGrouping: TreemapGrouping;
  assetFilter: AssetFilter;
  displayCurrency: string;
  secondaryCurrency: string | null;
}

interface UiStore extends UiState {
  loadUiState: () => Promise<void>;
  setTreemapGrouping: (grouping: TreemapGrouping) => void;
  setColorMode: (mode: ColorMode) => void;
  toggleColorMode: () => void;
  cycleAssetFilter: () => void;
  setDisplayCurrency: (currency: string) => void;
  setSecondaryCurrency: (currency: string | null) => void;
}

function persist(state: UiState) {
  AsyncStorage.setItem(UI_STATE_KEY, JSON.stringify(state));
}

export const useUiStore = create<UiStore>((set, get) => ({
  colorMode: "daily",
  treemapGrouping: "positions",
  assetFilter: "all",
  displayCurrency: "EUR",
  secondaryCurrency: null,

  loadUiState: async () => {
    const raw = await AsyncStorage.getItem(UI_STATE_KEY);
    if (raw) {
      const saved: Partial<UiState> = JSON.parse(raw);
      set({
        colorMode: saved.colorMode ?? "daily",
        treemapGrouping: parseTreemapGrouping(saved.treemapGrouping),
        assetFilter: saved.assetFilter ?? "all",
        displayCurrency: saved.displayCurrency ?? "EUR",
        secondaryCurrency: parseSecondaryCurrency(saved.secondaryCurrency, saved.displayCurrency ?? "EUR"),
      });
    }
  },

  setTreemapGrouping: (grouping) => {
    set({ treemapGrouping: grouping });
    persist({ ...get(), treemapGrouping: grouping });
  },

  setColorMode: (mode) => {
    set({ colorMode: mode });
    persist({ ...get(), colorMode: mode });
  },

  toggleColorMode: () => {
    const newMode = get().colorMode === "daily" ? "gainloss" : "daily";
    get().setColorMode(newMode);
  },

  cycleAssetFilter: () => {
    const cycle: AssetFilter[] = ["all", "stock", "crypto"];
    const idx = (cycle.indexOf(get().assetFilter) + 1) % cycle.length;
    const newFilter = cycle[idx];
    set({ assetFilter: newFilter });
    persist({ ...get(), assetFilter: newFilter });
  },

  setDisplayCurrency: (currency) => {
    set({ displayCurrency: currency, secondaryCurrency: parseSecondaryCurrency(get().secondaryCurrency, currency) });
    persist(get());
  },
  setSecondaryCurrency: (currency) => {
    set({ secondaryCurrency: parseSecondaryCurrency(currency, get().displayCurrency) });
    persist(get());
  },
}));
