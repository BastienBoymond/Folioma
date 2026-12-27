export class ProviderError extends Error {
  resolvedSymbol?: string;
  category = "invalid_response";
  constructor(message: string, readonly status?: number, readonly retryAt?: number) { super(message); }
}

interface Options {
  fetch?: typeof fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
}

/** Shared request queue with bounded concurrency and provider backoff. */
export function createProviderHttp(options: Options = {}) {
  const fetcher = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let active = 0;
  let blockedUntil = 0;
  const queue: Array<() => void> = [];

  async function request(url: string, headers?: HeadersInit): Promise<{ body: string; status: number; headers: Headers }> {
    if (active >= 3) await new Promise<void>((resolve) => queue.push(resolve));
    else active++;
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (now() < blockedUntil) {
          const error = new ProviderError("Provider cooldown", 429, blockedUntil);
          error.category = "cooldown";
          throw error;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 10_000);
        try {
          const response = await fetcher(url, { signal: controller.signal, headers });
          if (!response.ok) {
            if (response.status === 429 || response.status === 403) {
              const retry = response.headers.get("retry-after");
              const seconds = retry === null ? NaN : Number(retry);
              const until = Number.isFinite(seconds) ? now() + seconds * 1000 : Date.parse(retry ?? "");
              blockedUntil = Math.max(now() + 1000, Number.isFinite(until) ? until : now() + 60_000);
            }
            // Consume error bodies before releasing the connection and semaphore.
            await response.text();
            const error = new ProviderError(`HTTP ${response.status}`, response.status, blockedUntil || undefined);
            error.category = response.status === 429 ? "rate_limit" : response.status >= 500 ? "server" : "http";
            throw error;
          }
          const body = await response.text();
          return { body, status: response.status, headers: response.headers };
        } catch (error) {
          const retryable = !(error instanceof ProviderError) || (error.status !== undefined && error.status >= 500);
          if (!retryable || attempt === 1) {
            if (error instanceof ProviderError) throw error;
            const failure = new ProviderError(controller.signal.aborted ? "Request timed out (aborted)" : error instanceof Error ? error.message : "Network error");
            failure.category = controller.signal.aborted ? "timeout" : "network";
            throw failure;
          }
        } finally { clearTimeout(timer); }
        await sleep(500);
      }
      throw new ProviderError("Provider unavailable");
    } finally {
      const next = queue.shift();
      if (next) next(); else active--;
    }
  }

  return {
    text: async (url: string) => (await request(url)).body,
    json: async (url: string, headers?: HeadersInit): Promise<unknown> => JSON.parse((await request(url, headers)).body),
    // Crypto crawler uses the same bounded transport, including body consumption.
    fetch: (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const result = await request(url);
      return new Response(result.body, { status: result.status, headers: result.headers });
    }) as typeof fetch,
  };
}
