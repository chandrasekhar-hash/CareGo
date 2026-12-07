export interface ExchangeRateResult {
  baseCurrency: string;
  targetCurrency: string;
  rate: number;
  sourceName: string;
  sourceUrl: string;
  asOfDate: string;
}

const FX_CACHE = new Map<string, { storedAt: number; rates: Record<string, number>; asOf: string }>();
const FX_TTL_MS = 12 * 60 * 60 * 1000;

export async function getVerifiedExchangeRate(
  fromCurrency: string,
  toCurrency: string,
  fetchFn: typeof fetch = fetch,
): Promise<ExchangeRateResult | null> {
  const from = fromCurrency.trim().toUpperCase();
  const to = toCurrency.trim().toUpperCase();
  if (from === to) {
    return {
      baseCurrency: from,
      targetCurrency: to,
      rate: 1,
      sourceName: "Identity conversion",
      sourceUrl: "https://open.er-api.com",
      asOfDate: new Date().toISOString().slice(0, 10),
    };
  }

  const cached = FX_CACHE.get(from);
  if (cached && Date.now() - cached.storedAt <= FX_TTL_MS && typeof cached.rates[to] === "number") {
    return {
      baseCurrency: from,
      targetCurrency: to,
      rate: cached.rates[to],
      sourceName: "ExchangeRate-API Open Access Feed",
      sourceUrl: `https://open.er-api.com/v6/latest/${from}`,
      asOfDate: cached.asOf,
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetchFn(`https://open.er-api.com/v6/latest/${from}`, {
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        result?: string;
        time_last_update_utc?: string;
        rates?: Record<string, number>;
      };
      if (json.result !== "success" || !json.rates || typeof json.rates[to] !== "number") {
        return null;
      }
      const asOf = json.time_last_update_utc
        ? new Date(json.time_last_update_utc).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10);
      FX_CACHE.set(from, { storedAt: Date.now(), rates: json.rates, asOf });
      return {
        baseCurrency: from,
        targetCurrency: to,
        rate: json.rates[to],
        sourceName: "ExchangeRate-API Open Access Feed",
        sourceUrl: `https://open.er-api.com/v6/latest/${from}`,
        asOfDate: asOf,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}
