/**
 * Cache leve em memória (Stale-While-Revalidate) para navegação instantânea entre abas.
 * - Retorna dados em cache imediatamente (0ms) ao voltar para uma tela.
 * - Revalida em segundo plano quando o TTL expira ou quando invalidado após mutações.
 */

interface CacheEntry<T = unknown> {
  data: T;
  ts: number;
}

const store = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

const DEFAULT_TTL_MS = 3 * 60 * 1000; // 3 minutos

export function getCached<T>(key: string): T | null {
  const entry = store.get(key);
  return entry ? (entry.data as T) : null;
}

export function isCacheFresh(key: string, ttlMs = DEFAULT_TTL_MS): boolean {
  const entry = store.get(key);
  if (!entry) return false;
  return Date.now() - entry.ts < ttlMs;
}

export function setCached<T>(key: string, data: T): void {
  store.set(key, { data, ts: Date.now() });
}

export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const k of Array.from(store.keys())) {
    if (k.startsWith(prefix)) store.delete(k);
  }
}

export function clearAllCache(): void {
  store.clear();
  inflight.clear();
}

export async function cachedFetch<T>(
  url: string,
  options?: { ttlMs?: number; force?: boolean }
): Promise<T | null> {
  const ttlMs = options?.ttlMs ?? DEFAULT_TTL_MS;
  const force = Boolean(options?.force);

  if (!force && isCacheFresh(url, ttlMs)) {
    return getCached<T>(url);
  }

  if (!force && inflight.has(url)) {
    return (await inflight.get(url)) as T | null;
  }

  const promise = (async () => {
    try {
      const res = await fetch(url);
      if (!res.ok) return getCached<T>(url);
      const data = (await res.json()) as T;
      setCached(url, data);
      return data;
    } catch {
      return getCached<T>(url);
    } finally {
      inflight.delete(url);
    }
  })();

  inflight.set(url, promise);
  return await promise;
}

/**
 * Pré-carrega URLs silenciosamente em segundo plano (sequencialmente, 1 por vez,
 * para não sobrecarregar o limite de conexões simultâneas do MySQL na UOL Host).
 */
export function prefetchUrls(urls: string[]): void {
  if (typeof window === "undefined") return;
  void (async () => {
    for (const url of urls) {
      if (!isCacheFresh(url)) {
        await cachedFetch(url);
        await new Promise((r) => setTimeout(r, 120));
      }
    }
  })();
}
