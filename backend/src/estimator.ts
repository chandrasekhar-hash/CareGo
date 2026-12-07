import type { ResolvedCountry } from "./countries.ts";
import type { ExchangeRateResult } from "./fxService.ts";
import type { SourceItem } from "./schemas.ts";

export type EstimateLabel =
  | "Indicative estimate"
  | "Limited evidence"
  | "Broad market estimate"
  | "Insufficient information";

export type ConfidenceLevel = "high" | "medium" | "low" | "none";

export interface DerivedCountryEstimate {
  country: string;
  countryCode: string;
  currency: string | null;
  minimum: number | null;
  maximum: number | null;
  estimateLabel: EstimateLabel;
  confidence: ConfidenceLevel;
  usefulSourcesCount: number;
  outliersFlagged: number;
  estimationNotes: string[];
  pricingScope: string;
  unavailableReason: string | null;
  sources: SourceItem[];
  convertedToHomeCurrency?: {
    currency: string;
    minimum: number;
    maximum: number;
    fxRate: number;
    fxSourceName: string;
    fxSourceUrl: string;
    fxAsOfDate: string;
  } | null;
}

function normalizeUrlKey(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.hostname.replace(/^www\./, "").toLowerCase()}${parsed.pathname.replace(/\/+$/, "").toLowerCase()}`;
  } catch {
    return url.trim().toLowerCase();
  }
}

const TIER_RANK: Record<SourceItem["sourceTier"], number> = {
  "Tier 1 - Official / Government": 3,
  "Tier 2 - Healthcare Research / Institution": 2,
  "Tier 3 - Reputable Medical Directory": 1,
};

function deduplicateSources(sources: SourceItem[]): SourceItem[] {
  const byUrl = new Map<string, SourceItem>();
  for (const s of sources) {
    const key = normalizeUrlKey(s.url);
    const existing = byUrl.get(key);
    if (!existing) {
      byUrl.set(key, s);
      continue;
    }
    const existingScore = TIER_RANK[existing.sourceTier] + (existing.priceMinimum !== null ? 2 : 0);
    const nextScore = TIER_RANK[s.sourceTier] + (s.priceMinimum !== null ? 2 : 0);
    if (nextScore > existingScore) {
      byUrl.set(key, s);
    }
  }
  return [...byUrl.values()];
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

export function percentile(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * q;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

interface NormalizedObservation {
  source: SourceItem;
  min: number;
  max: number;
  midpoint: number;
  isPackage: boolean;
  isGeneralMarket: boolean;
}

export async function deriveCountryEstimate(
  rawSources: SourceItem[],
  country: ResolvedCountry,
  targetCurrency: string,
  getFxRateFn: (from: string, to: string) => Promise<ExchangeRateResult | null>,
  rawPricingScope?: string,
  rawUnavailableReason?: string | null,
): Promise<DerivedCountryEstimate> {
  const deduplicated = deduplicateSources(rawSources);
  const estimationNotes: string[] = [];

  // Keep sources that have at least one valid finite price amount
  const pricedRaw = deduplicated.filter(
    (s) =>
      (typeof s.priceMinimum === "number" && Number.isFinite(s.priceMinimum) && s.priceMinimum > 0) ||
      (typeof s.priceMaximum === "number" && Number.isFinite(s.priceMaximum) && s.priceMaximum > 0),
  );

  // Case E: No credible price evidence exists
  if (pricedRaw.length === 0) {
    return {
      country: country.countryName,
      countryCode: country.countryCode,
      currency: null,
      minimum: null,
      maximum: null,
      estimateLabel: "Insufficient information",
      confidence: "none",
      usefulSourcesCount: 0,
      outliersFlagged: 0,
      estimationNotes: [
        "Reliable published pricing information is currently insufficient for this treatment and country.",
      ],
      pricingScope: rawPricingScope?.trim() || "Published pricing information unavailable",
      unavailableReason:
        rawUnavailableReason?.trim() ||
        "Reliable published pricing information is currently insufficient for this treatment and country.",
      sources: deduplicated,
    };
  }

  // Normalise source currencies into targetCurrency (or dominant currency if conversion unavailable)
  const observations: NormalizedObservation[] = [];
  const unconvertible: SourceItem[] = [];

  for (const src of pricedRaw) {
    let rawMin = src.priceMinimum ?? src.priceMaximum!;
    let rawMax = src.priceMaximum ?? src.priceMinimum!;
    if (rawMin > rawMax) [rawMin, rawMax] = [rawMax, rawMin];

    const srcCurr = (src.currency || targetCurrency).toUpperCase();
    let normMin = rawMin;
    let normMax = rawMax;

    if (srcCurr !== targetCurrency) {
      const fx = await getFxRateFn(srcCurr, targetCurrency);
      if (!fx || fx.rate <= 0) {
        unconvertible.push(src);
        continue;
      }
      normMin = Math.round(rawMin * fx.rate);
      normMax = Math.round(rawMax * fx.rate);
      estimationNotes.push(
        `Converted ${src.sourceName} from ${srcCurr} to ${targetCurrency} (rate ${fx.rate.toFixed(4)} via ${fx.sourceName}).`,
      );
    }

    observations.push({
      source: src,
      min: normMin,
      max: normMax,
      midpoint: (normMin + normMax) / 2,
      isPackage: src.pricingType === "Official published hospital package",
      isGeneralMarket: src.pricingType === "General market estimate",
    });
  }

  if (unconvertible.length > 0 && observations.length === 0) {
    // Fallback to the primary unconvertible currency if none matched targetCurrency
    const primaryFallbackCurr = (unconvertible[0].currency || targetCurrency).toUpperCase();
    const sameCurrObs = unconvertible.filter(
      (s) => (s.currency || primaryFallbackCurr).toUpperCase() === primaryFallbackCurr,
    );
    for (const src of sameCurrObs) {
      let minVal = src.priceMinimum ?? src.priceMaximum!;
      let maxVal = src.priceMaximum ?? src.priceMinimum!;
      if (minVal > maxVal) [minVal, maxVal] = [maxVal, minVal];
      observations.push({
        source: src,
        min: minVal,
        max: maxVal,
        midpoint: (minVal + maxVal) / 2,
        isPackage: src.pricingType === "Official published hospital package",
        isGeneralMarket: src.pricingType === "General market estimate",
      });
    }
    targetCurrency = primaryFallbackCurr;
  }

  // Flag obvious outliers when >= 3 observations exist (>3x or <1/3 of median midpoint)
  let outliersFlagged = 0;
  let activeObs = observations;
  if (observations.length >= 3) {
    const medMid = median(observations.map((o) => o.midpoint));
    const filtered = observations.filter((o) => {
      const isOutlier = medMid > 0 && (o.midpoint > medMid * 3 || o.midpoint < medMid / 3);
      if (isOutlier) outliersFlagged++;
      return !isOutlier;
    });
    if (filtered.length >= 2) {
      activeObs = filtered;
      if (outliersFlagged > 0) {
        estimationNotes.push(
          `Flagged ${outliersFlagged} extreme outlier source(s) (>3x deviation from median) so one extreme charge does not skew the estimate.`,
        );
      }
    }
  }

  // Distinguish package prices vs procedure-only / starting prices
  const hasPackages = activeObs.some((o) => o.isPackage);
  const hasNonPackages = activeObs.some((o) => !o.isPackage);
  if (hasPackages && hasNonPackages) {
    estimationNotes.push(
      "Sources mix bundled hospital package estimates and procedure-only or advertised starting prices.",
    );
  }

  const allGeneralMarket = activeObs.every((o) => o.isGeneralMarket);
  const hasTier1Or2 = activeObs.some((o) => TIER_RANK[o.source.sourceTier] >= 2);

  // Compute deterministic representative range
  let estMin: number;
  let estMax: number;
  let estimateLabel: EstimateLabel;
  let confidence: ConfidenceLevel;

  if (activeObs.length === 1) {
    // Case B & Case D: Single reliable published source -> preserve exact published range (never fabricate spread from 1 number)
    const only = activeObs[0];
    estMin = Math.round(only.min);
    estMax = Math.round(only.max);
    estimateLabel = allGeneralMarket ? "Broad market estimate" : "Limited evidence";
    confidence = "low";
    estimationNotes.push(
      only.min === only.max
        ? `Based on a single published point figure from ${only.source.sourceName}; treated as ${estimateLabel.toLowerCase()}.`
        : `Derived directly from 1 published source (${only.source.sourceName}); displayed as ${estimateLabel.toLowerCase()}.`,
    );
  } else if (activeObs.length === 2) {
    // Case A / C with 2 sources: span observed comparable bounds and explain spread
    estMin = Math.round(Math.min(...activeObs.map((o) => o.min)));
    estMax = Math.round(Math.max(...activeObs.map((o) => o.max)));
    estimateLabel = allGeneralMarket ? "Broad market estimate" : "Indicative estimate";
    confidence = allGeneralMarket ? "low" : hasTier1Or2 ? "medium" : "low";
    if (activeObs[0].max < activeObs[1].min || activeObs[1].max < activeObs[0].min) {
      estimationNotes.push(
        "The two published sources quote non-overlapping ranges; the derived interval spans both sources due to hospital/facility tier variation.",
      );
    }
  } else {
    // Case A / C with >= 3 sources: robust median / percentile calculation
    const mins = activeObs.map((o) => o.min);
    const maxs = activeObs.map((o) => o.max);
    const allSinglePoints = activeObs.every((o) => o.min === o.max);
    if (allSinglePoints) {
      estMin = Math.round(percentile(mins, 0.25));
      estMax = Math.round(percentile(maxs, 0.75));
    } else {
      estMin = Math.round(median(mins));
      estMax = Math.round(median(maxs));
    }
    if (estMin > estMax) [estMin, estMax] = [estMax, estMin];
    estimateLabel = allGeneralMarket ? "Broad market estimate" : "Indicative estimate";
    confidence = allGeneralMarket ? "low" : hasTier1Or2 ? "high" : "medium";
    estimationNotes.push(
      `Representative range computed deterministically using median/percentile aggregation across ${activeObs.length} sources.`,
    );
  }

  return {
    country: country.countryName,
    countryCode: country.countryCode,
    currency: targetCurrency,
    minimum: estMin,
    maximum: estMax,
    estimateLabel,
    confidence,
    usefulSourcesCount: activeObs.length,
    outliersFlagged,
    estimationNotes,
    pricingScope:
      rawPricingScope?.trim() ||
      (hasPackages
        ? "Published hospital package and procedure estimates"
        : "Published healthcare cost estimates"),
    unavailableReason: null,
    sources: deduplicated,
  };
}
