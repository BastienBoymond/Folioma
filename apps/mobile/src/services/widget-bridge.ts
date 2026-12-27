import { NativeModules, Platform } from "react-native";
import type { EnrichedStock, ColorMode, UserStock, RateState } from "@folioma/shared-types";
import { buildWidgetData } from "@folioma/core";

export async function updateWidgetData(
  stocks: EnrichedStock[],
  portfolioName: string,
  colorMode: ColorMode,
  holdings: UserStock[] = stocks,
  rates?: RateState
): Promise<void> {
  if (Platform.OS !== "android") return;

  try {
    const data = buildWidgetData(stocks, portfolioName, colorMode, holdings, rates);
    const json = JSON.stringify(data);
    await NativeModules.WidgetBridge.updateWidgetData(json);
  } catch (err) {
    console.warn("Failed to update widget:", err);
  }
}
