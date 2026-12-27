import { getAnalyticsContext } from "./analytics";
import { createApiClient } from "@folioma/api-client";
import { browserStorage, marketStorage } from "./storage";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000/api";

export const api = createApiClient({
  baseUrl: API_BASE_URL,
  deviceLabel: "web",
  getAnalyticsContext,
  storage: browserStorage,
  marketStorage,
});
