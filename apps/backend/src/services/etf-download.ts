/** Issuer GETs only. A transient 5xx gets one retry within the caller's timeout. */
export async function fetchEtfDocument(fetcher: typeof fetch, url: string, signal: AbortSignal): Promise<Response> {
  const options = { signal, headers: { "User-Agent": "Mozilla/5.0" } };
  const response = await fetcher(url, options);
  if (response.status < 500 || signal.aborted) return response;
  await response.body?.cancel();
  await new Promise(resolve => setTimeout(resolve, 250));
  signal.throwIfAborted();
  return fetcher(url, options);
}
