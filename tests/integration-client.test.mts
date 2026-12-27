import test from "node:test";
import assert from "node:assert/strict";
import { createIntegrationApiClient } from "@folioma/api-client";
import { createIntegrationSettingsStore } from "@folioma/core";
import type {
  CreatedIntegrationKey,
  IntegrationSettings,
} from "@folioma/shared-types";

const settings: IntegrationSettings = {
  premium: true,
  apiUrl: "https://example.test/api/v1",
  mcpUrl: "https://example.test/mcp",
  credentials: [],
  activity: [],
};
const created: CreatedIntegrationKey = {
  secret: "one-time-secret",
  credential: {
    id: "key",
    kind: "key",
    name: "Test",
    permission: "read",
    prefix: "folioma_test",
    createdAt: "2026-09-18T00:00:00Z",
    expiresAt: "2026-12-17T00:00:00Z",
    lastUsedAt: null,
    revokedAt: null,
  },
};
test("API-key client retains the write identifier and never falls back to session refresh on 401", async (t) => {
  const calls: { url: string; method?: string; headers: Headers }[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(url),
        method: init?.method,
        headers: new Headers(init?.headers),
      });
      return Response.json({ error: "Accès révoqué" }, { status: 401 });
    },
  );
  const api = createIntegrationApiClient({
    baseUrl: "https://example.test/api",
    apiKey: async () => "personal-key",
  });
  await assert.rejects(api.createPortfolio("Test", "unique-write"), {
    status: 401,
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://example.test/api/v1/portfolios");
  assert.equal(calls[0].headers.get("authorization"), "Bearer personal-key");
  assert.equal(calls[0].headers.get("idempotency-key"), "unique-write");
});
test("one-time secrets survive a settings refresh failure and cannot repopulate a disposed account view", async () => {
  let failRead = false;
  const source = {
    getIntegrationSettings: async () => {
      if (failRead) throw new Error("Indisponible");
      return settings;
    },
    createIntegrationKey: async () => created,
    revokeIntegrationCredential: async () => ({ ok: true }),
  };
  const store = createIntegrationSettingsStore(source);
  await store.load();
  failRead = true;
  await store.create({ name: "Test", permission: "read" });
  assert.equal(store.getState().secret, created.secret);
  assert.equal(store.getState().error, "Indisponible");
  store.clearSecret();
  assert.equal(store.getState().secret, null);
  store.dispose();
  let finish!: (key: CreatedIntegrationKey) => void;
  const pending = new Promise<CreatedIntegrationKey>((resolve) => {
    finish = resolve;
  });
  const next = createIntegrationSettingsStore({
    ...source,
    createIntegrationKey: () => pending,
  });
  const create = next.create({ name: "Pending", permission: "read" });
  next.dispose();
  finish(created);
  await create;
  assert.equal(next.getState().secret, null);
  assert.equal(next.getState().data, null);
});
