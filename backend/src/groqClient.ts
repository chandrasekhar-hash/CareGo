import { config } from "./config.ts";
import type { ResolvedCountry } from "./countries.ts";
import { deriveCountryEstimate } from "./estimator.ts";
import { getVerifiedExchangeRate } from "./fxService.ts";
import {
  buildSingleCountryRetryPrompt,
  buildUniversalResearchUserPrompt,
  RESEARCH_SYSTEM_PROMPT,
} from "./prompt.ts";
import { buildDynamicSearchQueryPlan, type SearchQueryPlan } from "./queryBuilder.ts";
import {
  CAREGO_ESTIMATE_DISCLAIMER,
  ResearchResponseSchema,
  type SourceItem,
  type TreatmentPathwayItem,
  type ValidatedResearchResponse,
} from "./schemas.ts";
import type { NormalizedTreatment } from "./treatmentNormalizer.ts";

export class ResearchApiError extends Error {
  statusCode: number;
  code: string;
  retryAfterSeconds?: number;

  constructor(
    message: string,
    statusCode = 502,
    code = "groq_api_error",
    retryAfterSeconds?: number,
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const BLOCKED_UNSUITABLE_DOMAINS = [
  "reddit.com",
  "quora.com",
  "facebook.com",
  "instagram.com",
  "twitter.com",
  "x.com",
  "tiktok.com",
  "pinterest.com",
  "youtube.com",
  "youtu.be",
  "medium.com",
  "blogspot.com",
];

function isUnsuitableDomain(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^www\./, "");
  return BLOCKED_UNSUITABLE_DOMAINS.some((bad) => host === bad || host.endsWith(`.${bad}`));
}

function isValidHttpUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    return !isUnsuitableDomain(parsed.hostname);
  } catch {
    return false;
  }
}

export function classifySourceTier(
  url: string,
  hospitalOrPublisher: string,
  pricingType: SourceItem["pricingType"],
): { sourceTier: SourceItem["sourceTier"]; evidenceQuality: SourceItem["evidenceQuality"] } {
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    // ignore
  }
  const pubLower = hospitalOrPublisher.toLowerCase();

  const isGovtOrHospital =
    /\.gov(\.[a-z]{2})?$/.test(host) ||
    /(^|\.)nhs\.uk$/.test(host) ||
    /(^|\.)(medicare|cms|nih|who)\.gov|\.gov\./.test(host) ||
    /(hospital|clinic|charite|mayoclinic|clevelandclinic|apollo|fortis|medanta|bumrungrad|sheba|narayana|manipal|maxhealthcare|aster|carehospitals)/.test(
      `${host} ${pubLower}`,
    ) ||
    pricingType === "Official published hospital package";

  if (isGovtOrHospital) {
    return { sourceTier: "Tier 1 - Official / Government", evidenceQuality: "high" };
  }

  const isResearchInstitution =
    /(phin\.org\.uk|hfea\.gov\.uk|fairhealth|resolve\.org|kff\.org|cihi\.ca|aihw\.gov\.au|oecd\.org|sidecarhealth|healthcostinstitute|ncbi\.nlm\.nih\.gov|sciencedirect|thelancet|bmj\.com|jamanetwork)/.test(
      `${host} ${pubLower}`,
    ) || pricingType === "Third-party reported price";

  if (isResearchInstitution) {
    return {
      sourceTier: "Tier 2 - Healthcare Research / Institution",
      evidenceQuality: "medium",
    };
  }

  return { sourceTier: "Tier 3 - Reputable Medical Directory", evidenceQuality: "low" };
}

function isPublicationCurrent(publicationDate: string | null): boolean {
  if (!publicationDate) return true;
  const yearMatch = publicationDate.match(/\b(19|20)\d{2}\b/);
  if (!yearMatch) return true;
  return Number(yearMatch[0]) >= 2023;
}

export function sanitizeRawSources(
  rawSources: unknown,
  countryName: string,
  defaultTreatmentName: string,
  fallbackDate: string,
): SourceItem[] {
  if (!Array.isArray(rawSources)) return [];
  const valid: SourceItem[] = [];
  for (const item of rawSources) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    if (!isValidHttpUrl(obj.url)) continue;

    const hospitalOrPublisher = String(
      obj.hospitalOrPublisher || obj.sourceName || "Healthcare source",
    ).slice(0, 160);
    const pricingType: SourceItem["pricingType"] =
      obj.pricingType === "Official published hospital package" ||
      obj.pricingType === "Advertised starting price" ||
      obj.pricingType === "Third-party reported price" ||
      obj.pricingType === "General market estimate"
        ? obj.pricingType
        : "General market estimate";
    const pubDate =
      typeof obj.publicationDate === "string" && obj.publicationDate.trim()
        ? obj.publicationDate.trim().slice(0, 60)
        : null;
    const tierInfo = classifySourceTier(obj.url.trim(), hospitalOrPublisher, pricingType);

    valid.push({
      sourceName: String(obj.sourceName || hospitalOrPublisher || "Published source").slice(0, 160),
      hospitalOrPublisher,
      country: countryName,
      city: typeof obj.city === "string" && obj.city.trim() ? obj.city.trim().slice(0, 80) : null,
      treatmentName:
        typeof obj.treatmentName === "string" && obj.treatmentName.trim()
          ? obj.treatmentName.trim().slice(0, 140)
          : defaultTreatmentName,
      url: obj.url.trim(),
      priceMinimum:
        typeof obj.priceMinimum === "number" &&
        Number.isFinite(obj.priceMinimum) &&
        obj.priceMinimum >= 0
          ? obj.priceMinimum
          : null,
      priceMaximum:
        typeof obj.priceMaximum === "number" &&
        Number.isFinite(obj.priceMaximum) &&
        obj.priceMaximum >= 0
          ? obj.priceMaximum
          : null,
      currency:
        typeof obj.currency === "string" && obj.currency.trim()
          ? obj.currency.trim().toUpperCase().slice(0, 6)
          : null,
      pricingType,
      sourceTier: tierInfo.sourceTier,
      evidenceQuality: tierInfo.evidenceQuality,
      isCurrent: isPublicationCurrent(pubDate),
      verificationStatus: "evidence_backed",
      publicationDate: pubDate,
      dateAccessed:
        typeof obj.dateAccessed === "string" && obj.dateAccessed.trim().length >= 4
          ? obj.dateAccessed.trim().slice(0, 40)
          : fallbackDate,
      inclusions: Array.isArray(obj.inclusions)
        ? obj.inclusions.map((x) => String(x).trim()).filter(Boolean).slice(0, 8)
        : [],
      exclusions: Array.isArray(obj.exclusions)
        ? obj.exclusions.map((x) => String(x).trim()).filter(Boolean).slice(0, 8)
        : [],
      notes: typeof obj.notes === "string" && obj.notes.trim() ? obj.notes.trim().slice(0, 400) : null,
    });
  }
  return valid;
}

function sanitizePathways(rawPathways: unknown): TreatmentPathwayItem[] {
  if (!Array.isArray(rawPathways)) return [];
  const list: TreatmentPathwayItem[] = [];
  for (const p of rawPathways) {
    if (!p || typeof p !== "object") continue;
    const obj = p as Record<string, unknown>;
    const name = typeof obj.pathwayName === "string" ? obj.pathwayName.trim() : "";
    if (!name) continue;
    list.push({
      pathwayName: name.slice(0, 140),
      clinicalScope: String(obj.clinicalScope || "Distinct treatment pathway").slice(0, 240),
      homeCountryRange:
        typeof obj.homeCountryRange === "string" && obj.homeCountryRange.trim()
          ? obj.homeCountryRange.trim().slice(0, 120)
          : null,
      destinationCountryRange:
        typeof obj.destinationCountryRange === "string" && obj.destinationCountryRange.trim()
          ? obj.destinationCountryRange.trim().slice(0, 120)
          : null,
      notes: typeof obj.notes === "string" && obj.notes.trim() ? obj.notes.trim().slice(0, 300) : null,
    });
    if (list.length >= 6) break;
  }
  return list;
}

export interface UniversalValidationContext {
  homeCountry: ResolvedCountry;
  destinationCountry: ResolvedCountry;
  homeCurrency: string;
  treatment: NormalizedTreatment;
  queryPlan: SearchQueryPlan;
  executedQueries: string[];
  stagesCompleted: string[];
  researchDateIso: string;
  latencyMs?: number;
  fxFetchFn?: typeof fetch;
}

export async function buildEstimatedComparisonResponse(
  rawParsed: unknown,
  ctx: UniversalValidationContext,
): Promise<ValidatedResearchResponse> {
  const root = (rawParsed && typeof rawParsed === "object" ? rawParsed : {}) as Record<
    string,
    unknown
  >;
  const rawTreatment = (root.treatment && typeof root.treatment === "object"
    ? root.treatment
    : {}) as Record<string, unknown>;
  const rawComparison = (root.comparison && typeof root.comparison === "object"
    ? root.comparison
    : {}) as Record<string, unknown>;
  const rawComparability = (root.comparability && typeof root.comparability === "object"
    ? root.comparability
    : {}) as Record<string, unknown>;

  const fallbackDate = ctx.researchDateIso.slice(0, 10);
  const rawHomeSide = (rawComparison.homeCountry && typeof rawComparison.homeCountry === "object"
    ? rawComparison.homeCountry
    : {}) as Record<string, unknown>;
  const rawDestSource = rawComparison.destinationCountry ?? rawComparison.india;
  const rawDestSide = (rawDestSource && typeof rawDestSource === "object"
    ? rawDestSource
    : {}) as Record<string, unknown>;

  const sanitizedHomeSources = sanitizeRawSources(
    rawHomeSide.sources,
    ctx.homeCountry.countryName,
    ctx.treatment.canonicalName,
    fallbackDate,
  );
  const sanitizedDestSources = sanitizeRawSources(
    rawDestSide.sources,
    ctx.destinationCountry.countryName,
    ctx.treatment.canonicalName,
    fallbackDate,
  );

  const fxLookup = (from: string, to: string) =>
    getVerifiedExchangeRate(from, to, ctx.fxFetchFn ?? fetch);

  const [homeDerived, destDerived] = await Promise.all([
    deriveCountryEstimate(
      sanitizedHomeSources,
      ctx.homeCountry,
      ctx.homeCurrency,
      fxLookup,
      typeof rawHomeSide.pricingScope === "string" ? rawHomeSide.pricingScope : undefined,
      typeof rawHomeSide.unavailableReason === "string" ? rawHomeSide.unavailableReason : null,
    ),
    deriveCountryEstimate(
      sanitizedDestSources,
      ctx.destinationCountry,
      ctx.destinationCountry.currencyCode,
      fxLookup,
      typeof rawDestSide.pricingScope === "string" ? rawDestSide.pricingScope : undefined,
      typeof rawDestSide.unavailableReason === "string" ? rawDestSide.unavailableReason : null,
    ),
  ]);

  const homeHasEstimate = homeDerived.minimum !== null && homeDerived.currency !== null;
  const destHasEstimate = destDerived.minimum !== null && destDerived.currency !== null;

  // Convert destination estimate into home currency if reliable FX rate exists (for transparent display)
  let fxRateForComparison: Awaited<ReturnType<typeof fxLookup>> = null;
  let convertedDest:
    | {
        currency: string;
        minimum: number;
        maximum: number;
        fxRate: number;
        fxSourceName: string;
        fxSourceUrl: string;
        fxAsOfDate: string;
      }
    | null = null;

  if (
    destHasEstimate &&
    destDerived.currency &&
    destDerived.minimum !== null &&
    destDerived.maximum !== null &&
    destDerived.currency !== ctx.homeCurrency
  ) {
    fxRateForComparison = await fxLookup(destDerived.currency, ctx.homeCurrency);
    if (fxRateForComparison && fxRateForComparison.rate > 0) {
      convertedDest = {
        currency: ctx.homeCurrency,
        minimum: Math.round(destDerived.minimum * fxRateForComparison.rate),
        maximum: Math.round(destDerived.maximum * fxRateForComparison.rate),
        fxRate: fxRateForComparison.rate,
        fxSourceName: fxRateForComparison.sourceName,
        fxSourceUrl: fxRateForComparison.sourceUrl,
        fxAsOfDate: fxRateForComparison.asOfDate,
      };
    }
  }

  const status: ValidatedResearchResponse["status"] =
    ctx.treatment.entryKind === "ambiguous"
      ? "clarification_required"
      : homeHasEstimate && destHasEstimate
        ? "success"
        : homeHasEstimate || destHasEstimate
          ? "partial"
          : "no_pricing_found";

  const rawCompStatus = rawComparability.status;
  const comparabilityStatus: ValidatedResearchResponse["comparability"]["status"] =
    status === "clarification_required" || status === "no_pricing_found"
      ? "insufficient_evidence"
      : status === "partial"
        ? "not_comparable"
        : rawCompStatus === "comparable" ||
            rawCompStatus === "partially_comparable" ||
            rawCompStatus === "not_comparable" ||
            rawCompStatus === "insufficient_evidence"
          ? rawCompStatus
          : "partially_comparable";

  const compNotes = Array.isArray(rawComparability.notes)
    ? rawComparability.notes.map((x) => String(x).trim()).filter(Boolean).slice(0, 8)
    : [];

  if (status === "partial") {
    const missingCountry = !homeHasEstimate
      ? ctx.homeCountry.countryName
      : ctx.destinationCountry.countryName;
    if (!compNotes.some((n) => n.toLowerCase().includes("insufficient") || n.toLowerCase().includes("unavailable"))) {
      compNotes.unshift(
        `Insufficient reliable pricing information was found for ${missingCountry}; an indicative cross-country difference cannot be calculated.`,
      );
    }
  } else if (status === "no_pricing_found" && compNotes.length === 0) {
    compNotes.push(
      `Insufficient reliable pricing information was found for ${ctx.homeCountry.countryName} or ${ctx.destinationCountry.countryName}.`,
    );
  }

  // Never compute exact savings or differences when scope is not comparable
  let potentialDifference: ValidatedResearchResponse["potentialDifference"] = null;
  let potentialSavingsPercentage: ValidatedResearchResponse["potentialSavingsPercentage"] = null;

  if (
    status === "success" &&
    comparabilityStatus === "comparable" &&
    homeDerived.minimum !== null &&
    homeDerived.maximum !== null &&
    homeDerived.currency !== null &&
    destDerived.minimum !== null &&
    destDerived.maximum !== null &&
    destDerived.currency !== null &&
    homeDerived.minimum > 0
  ) {
    if (homeDerived.currency === destDerived.currency) {
      if (homeDerived.maximum >= destDerived.maximum) {
        const minDiff = Math.round(homeDerived.minimum - destDerived.maximum);
        const maxDiff = Math.round(homeDerived.maximum - destDerived.minimum);
        const minPct = Math.max(
          0,
          Math.round(((homeDerived.minimum - destDerived.maximum) / homeDerived.minimum) * 100),
        );
        const maxPct = Math.max(
          0,
          Math.round(((homeDerived.maximum - destDerived.minimum) / homeDerived.maximum) * 100),
        );
        if (minDiff >= 0 && maxDiff >= minDiff) {
          potentialDifference = {
            currency: homeDerived.currency,
            minDifference: minDiff,
            maxDifference: maxDiff,
            fxConversion: null,
          };
          potentialSavingsPercentage = {
            minPercent: Math.min(minPct, maxPct),
            maxPercent: Math.max(minPct, maxPct),
          };
        }
      }
    } else if (convertedDest && fxRateForComparison) {
      if (homeDerived.minimum >= convertedDest.maximum) {
        const minDiff = Math.round(homeDerived.minimum - convertedDest.maximum);
        const maxDiff = Math.round(homeDerived.maximum - convertedDest.minimum);
        const minPct = Math.max(
          0,
          Math.round(((homeDerived.minimum - convertedDest.maximum) / homeDerived.minimum) * 100),
        );
        const maxPct = Math.max(
          0,
          Math.round(((homeDerived.maximum - convertedDest.minimum) / homeDerived.maximum) * 100),
        );
        potentialDifference = {
          currency: homeDerived.currency,
          minDifference: minDiff,
          maxDifference: maxDiff,
          fxConversion: {
            fromCurrency: fxRateForComparison.baseCurrency,
            toCurrency: fxRateForComparison.targetCurrency,
            rate: fxRateForComparison.rate,
            sourceName: fxRateForComparison.sourceName,
            sourceUrl: fxRateForComparison.sourceUrl,
            asOfDate: fxRateForComparison.asOfDate,
          },
        };
        potentialSavingsPercentage = {
          minPercent: Math.min(minPct, maxPct),
          maxPercent: Math.max(minPct, maxPct),
        };
      }
    }
  }

  const parsedPathways = sanitizePathways(rawTreatment.pathways);
  const generatedQueries = [
    ...ctx.queryPlan.homeCountry.primaryQueries,
    ...ctx.queryPlan.destinationCountry.primaryQueries,
  ].slice(0, 8);

  const candidate = {
    status,
    countries: {
      home: {
        countryCode: ctx.homeCountry.countryCode,
        countryName: ctx.homeCountry.countryName,
        currencyCode: ctx.homeCurrency,
      },
      destination: {
        countryCode: ctx.destinationCountry.countryCode,
        countryName: ctx.destinationCountry.countryName,
        currencyCode: ctx.destinationCountry.currencyCode,
      },
    },
    treatment: {
      name:
        typeof rawTreatment.name === "string" && rawTreatment.name.trim()
          ? rawTreatment.name.trim()
          : ctx.treatment.canonicalName,
      submittedQuery: ctx.treatment.rawQuery,
      condition:
        typeof rawTreatment.condition === "string" && rawTreatment.condition.trim()
          ? rawTreatment.condition.trim()
          : ctx.treatment.condition,
      specialty:
        typeof rawTreatment.specialty === "string" && rawTreatment.specialty.trim()
          ? rawTreatment.specialty.trim()
          : ctx.treatment.specialty,
      entryKind: ctx.treatment.entryKind,
      clarificationNeeded:
        ctx.treatment.clarificationNeeded || Boolean(rawTreatment.clarificationNeeded),
      clarificationNote:
        ctx.treatment.clarificationNote ||
        (typeof rawTreatment.clarificationNote === "string" && rawTreatment.clarificationNote.trim()
          ? rawTreatment.clarificationNote.trim().slice(0, 500)
          : null),
      clarificationOptions: ctx.treatment.clarificationOptions,
      pathways: parsedPathways,
    },
    comparison: {
      homeCountry: {
        ...homeDerived,
        status: homeHasEstimate ? ("estimated" as const) : ("unavailable" as const),
      },
      destinationCountry: {
        ...destDerived,
        status: destHasEstimate ? ("estimated" as const) : ("unavailable" as const),
        convertedToHomeCurrency: convertedDest,
      },
    },
    comparability: {
      status: comparabilityStatus,
      notes: compNotes,
    },
    potentialDifference,
    potentialSavingsPercentage,
    costFactors:
      Array.isArray(root.costFactors) && root.costFactors.length > 0
        ? root.costFactors.map((x) => String(x).trim()).filter(Boolean).slice(0, 10)
        : [
            "Hospital accreditation and facility tier",
            "Surgeon and anaesthetist fees",
            "Implant, prosthesis, or medication protocols",
            "Room category, ICU requirements, and inpatient stay length",
          ],
    searchMeta: {
      generatedQueries,
      executedQueries: ctx.executedQueries.slice(0, 16),
      searchScope: ctx.queryPlan.searchScope,
      stagesCompleted: ctx.stagesCompleted,
      ...(typeof ctx.latencyMs === "number" ? { latencyMs: ctx.latencyMs } : {}),
    },
    disclaimer: CAREGO_ESTIMATE_DISCLAIMER,
    researchDate: ctx.researchDateIso,
  };

  return ResearchResponseSchema.parse(candidate);
}

function parseErrorMessage(errBody: unknown, status: number): string {
  if (errBody && typeof errBody === "object") {
    const e = (errBody as { error?: string | { message?: string } }).error;
    if (typeof e === "string" && e.trim()) return e;
    if (e && typeof e === "object" && typeof e.message === "string" && e.message.trim()) {
      return e.message;
    }
  }
  return `Upstream GroqCloud API returned HTTP ${status}.`;
}

export function collectExecutedQueries(
  executedTools: Array<{ arguments?: string; output?: string }> | undefined,
): string[] {
  const queries: string[] = [];
  if (!Array.isArray(executedTools)) return queries;
  for (const tool of executedTools) {
    if (!tool.arguments) continue;
    try {
      const parsed = JSON.parse(tool.arguments) as { query?: string; url?: string };
      if (parsed.query && !queries.includes(parsed.query)) {
        queries.push(parsed.query);
      } else if (parsed.url && !queries.includes(`open:${parsed.url}`)) {
        queries.push(`open:${parsed.url}`);
      }
    } catch {
      const clean = tool.arguments.trim().slice(0, 140);
      if (clean && !queries.includes(clean)) queries.push(clean);
    }
  }
  return queries;
}

export function collectGroundedUrls(
  executedTools: Array<{ arguments?: string; output?: string }> | undefined,
): Set<string> {
  const urls = new Set<string>();
  if (!Array.isArray(executedTools)) return urls;
  for (const tool of executedTools) {
    const text = tool.output || "";
    const matches = text.match(/https?:\/\/[^\s\])>"'\\,]+/g) || [];
    for (const raw of matches) {
      const cleaned = raw.replace(/[.,;:!?]+$/, "");
      try {
        const parsed = new URL(cleaned);
        if (parsed.hostname !== "exa.ai" && !isUnsuitableDomain(parsed.hostname)) {
          urls.add(parsed.href);
        }
      } catch {
        // ignore invalid URLs
      }
    }
  }
  return urls;
}

export function isUrlGrounded(url: string, groundedUrls: Set<string>): boolean {
  if (groundedUrls.size === 0) return false;
  try {
    const target = new URL(url);
    for (const g of groundedUrls) {
      const candidate = new URL(g);
      if (candidate.href === target.href) return true;
      if (
        candidate.hostname.replace(/^www\./, "") === target.hostname.replace(/^www\./, "") &&
        candidate.pathname.replace(/\/+$/, "") === target.pathname.replace(/\/+$/, "")
      ) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

export function tryParseEmbeddedJson(text: string): unknown | null {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export interface RetryRuntimeOptions {
  fetchFn?: typeof fetch;
  fxFetchFn?: typeof fetch;
  sleepFn?: (ms: number, signal?: AbortSignal) => Promise<void>;
  randomFn?: () => number;
  nowFn?: () => number;
  maxRetries?: number;
  baseBackoffMs?: number;
  maxRetryDelayMs?: number;
  requestTimeoutMs?: number;
  groqApiKey?: string;
  groqConfigured?: boolean;
  groqBaseUrl?: string;
  groqModel?: string;
  groqFallbackModel?: string;
  groqExtractorModel?: string;
  maxOutputTokens?: number;
  enableSecondarySearchFallback?: boolean;
}

export function parseRetryAfterMs(
  headerValue: string | null | undefined,
  nowMs = Date.now(),
): number | null {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (!trimmed) return null;

  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) && seconds >= 0 ? Math.round(seconds * 1000) : null;
  }

  const parsedDateMs = Date.parse(trimmed);
  if (Number.isFinite(parsedDateMs)) {
    return Math.max(0, parsedDateMs - nowMs);
  }
  return null;
}

export function computeBackoffWithJitterMs(
  attempt: number,
  baseBackoffMs = 1500,
  maxDelayMs = 15000,
  randomFn: () => number = Math.random,
): number {
  const exponential = Math.min(maxDelayMs, baseBackoffMs * Math.pow(2, attempt));
  const jitterFactor = 0.75 + 0.5 * Math.min(1, Math.max(0, randomFn()));
  return Math.min(maxDelayMs, Math.round(exponential * jitterFactor));
}

export function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  options: RetryRuntimeOptions & { signal?: AbortSignal; deadlineMs?: number } = {},
): Promise<Response> {
  const fetchFn = options.fetchFn ?? fetch;
  const sleepFn = options.sleepFn ?? abortableSleep;
  const randomFn = options.randomFn ?? Math.random;
  const nowFn = options.nowFn ?? Date.now;
  const maxRetries = Math.min(3, Math.max(0, options.maxRetries ?? config.maxRetries));
  const baseBackoffMs = options.baseBackoffMs ?? 1500;
  const maxRetryDelayMs = options.maxRetryDelayMs ?? 15000;
  const deadlineMs =
    options.deadlineMs ?? nowFn() + (options.requestTimeoutMs ?? config.requestTimeoutMs);

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetchFn(url, { ...init, signal: options.signal });

    if (response.status !== 429) {
      return response;
    }

    const nowMs = nowFn();
    const retryAfterMs = parseRetryAfterMs(response.headers?.get?.("Retry-After"), nowMs);
    const retryAfterSeconds =
      retryAfterMs !== null ? Math.max(1, Math.ceil(retryAfterMs / 1000)) : undefined;

    if (attempt >= maxRetries) {
      throw new ResearchApiError(
        "Upstream GroqCloud rate limit reached after maximum retry attempts.",
        429,
        "groq_rate_limited",
        retryAfterSeconds,
      );
    }

    if (retryAfterMs !== null && retryAfterMs > maxRetryDelayMs) {
      throw new ResearchApiError(
        `Upstream GroqCloud rate limit active (retry after ${retryAfterSeconds}s).`,
        429,
        "groq_rate_limited",
        retryAfterSeconds,
      );
    }

    const backoffMs = computeBackoffWithJitterMs(attempt, baseBackoffMs, maxRetryDelayMs, randomFn);
    const delayMs = Math.min(maxRetryDelayMs, Math.max(backoffMs, retryAfterMs ?? 0));
    const remainingBudgetMs = deadlineMs - nowMs;

    if (remainingBudgetMs <= delayMs + 250) {
      throw new ResearchApiError(
        "Upstream GroqCloud rate limit retry skipped due to request timeout budget.",
        429,
        "groq_rate_limited",
        retryAfterSeconds ?? Math.max(1, Math.ceil(delayMs / 1000)),
      );
    }

    await sleepFn(delayMs, options.signal);
  }

  throw new ResearchApiError("Upstream GroqCloud rate limit reached.", 429, "groq_rate_limited");
}

function filterSideUrls(
  sideObj: Record<string, unknown> | undefined,
  groundedUrls: Set<string>,
): void {
  if (!sideObj || !Array.isArray(sideObj.sources)) return;
  sideObj.sources = sideObj.sources.filter((s) => {
    const url = (s as { url?: unknown })?.url;
    return typeof url === "string" && isUrlGrounded(url, groundedUrls);
  });
}

async function runSingleCountryFallback(
  treatment: NormalizedTreatment,
  countryPlan: SearchQueryPlan["homeCountry"],
  nowIso: string,
  signal: AbortSignal,
  deadlineMs: number,
  options: RetryRuntimeOptions,
): Promise<{ side: Record<string, unknown>; grounded: Set<string>; queries: string[] } | null> {
  const apiKey = options.groqApiKey ?? config.groqApiKey;
  const baseUrl = (options.groqBaseUrl ?? config.groqBaseUrl).replace(/\/+$/, "");
  const model = options.groqModel ?? config.groqModel;

  try {
    const res = await fetchWithRetry(
      `${baseUrl}/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          reasoning_effort: "low",
          messages: [
            { role: "system", content: RESEARCH_SYSTEM_PROMPT },
            { role: "user", content: buildSingleCountryRetryPrompt(treatment, countryPlan, nowIso) },
          ],
          tools: [{ type: "browser_search" }],
          tool_choice: "required",
          max_completion_tokens: 1800,
        }),
      },
      { ...options, signal, deadlineMs },
    );

    if (!res.ok) return null;
    const json = (await res.json()) as {
      choices?: Array<{
        message?: {
          content?: string;
          executed_tools?: Array<{ arguments?: string; output?: string }>;
        };
      }>;
    };
    const msg = json.choices?.[0]?.message;
    if (!msg?.content) return null;
    const parsed = tryParseEmbeddedJson(msg.content);
    if (!parsed || typeof parsed !== "object") return null;

    return {
      side: parsed as Record<string, unknown>,
      grounded: collectGroundedUrls(msg.executed_tools),
      queries: collectExecutedQueries(msg.executed_tools),
    };
  } catch {
    return null;
  }
}

export interface UniversalResearchInput {
  treatment: NormalizedTreatment;
  homeCountry: ResolvedCountry;
  homeCurrency: string;
  destinationCountry: ResolvedCountry;
  searchScope?: string;
}

export async function researchUniversalTreatmentCosts(
  input: UniversalResearchInput,
  fetchFnOrOptions: typeof fetch | RetryRuntimeOptions = fetch,
): Promise<ValidatedResearchResponse> {
  const options: RetryRuntimeOptions =
    typeof fetchFnOrOptions === "function" ? { fetchFn: fetchFnOrOptions } : fetchFnOrOptions;

  const startedAt = Date.now();
  const nowIso = new Date().toISOString();
  const stagesCompleted = ["stage_a_normalise_and_resolve"];

  // Stage B: Dynamic search query generation
  const queryPlan = buildDynamicSearchQueryPlan(
    input.treatment,
    input.homeCountry,
    input.homeCurrency,
    input.destinationCountry,
    input.destinationCountry.currencyCode,
    input.searchScope || "universal_v1",
  );
  stagesCompleted.push("stage_b_query_generation");

  if (input.treatment.entryKind === "ambiguous") {
    stagesCompleted.push("stage_h_clarification_required");
    return buildEstimatedComparisonResponse(
      {
        treatment: {
          name: input.treatment.canonicalName,
          condition: input.treatment.condition,
          specialty: input.treatment.specialty,
          clarificationNeeded: true,
          clarificationNote: input.treatment.clarificationNote,
          pathways: [],
        },
        comparison: {
          homeCountry: { sources: [] },
          destinationCountry: { sources: [] },
        },
        comparability: {
          status: "insufficient_evidence",
          notes: [
            input.treatment.clarificationNote ||
              "Clarification of the intended medical procedure is required before estimating treatment costs.",
          ],
        },
      },
      {
        homeCountry: input.homeCountry,
        destinationCountry: input.destinationCountry,
        homeCurrency: input.homeCurrency,
        treatment: input.treatment,
        queryPlan,
        executedQueries: [],
        stagesCompleted,
        researchDateIso: nowIso,
        latencyMs: Date.now() - startedAt,
        fxFetchFn: options.fxFetchFn ?? options.fetchFn,
      },
    );
  }

  const isConfigured = options.groqConfigured ?? config.groqConfigured;
  if (!isConfigured) {
    throw new ResearchApiError(
      "GROQ_API_KEY is not configured on the backend server.",
      503,
      "groq_not_configured",
    );
  }

  const timeoutMs = options.requestTimeoutMs ?? config.requestTimeoutMs;
  const nowFn = options.nowFn ?? Date.now;
  const deadlineMs = nowFn() + timeoutMs;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const apiKey = options.groqApiKey ?? config.groqApiKey;
  const baseUrl = (options.groqBaseUrl ?? config.groqBaseUrl).replace(/\/+$/, "");
  const primaryModel = options.groqModel ?? config.groqModel;
  const fallbackModel = options.groqFallbackModel ?? config.groqFallbackModel;
  const maxOutputTokens = options.maxOutputTokens ?? config.maxOutputTokens;
  const allowSecondaryFallback =
    options.enableSecondarySearchFallback ?? config.enableSecondarySearchFallback;

  const invokeSearch = (targetModel: string) =>
    fetchWithRetry(
      `${baseUrl}/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: targetModel,
          reasoning_effort: "low",
          messages: [
            { role: "system", content: RESEARCH_SYSTEM_PROMPT },
            {
              role: "user",
              content: buildUniversalResearchUserPrompt(input.treatment, queryPlan, nowIso),
            },
          ],
          tools: [{ type: "browser_search" }],
          tool_choice: "required",
          max_completion_tokens: Math.max(2800, maxOutputTokens),
        }),
      },
      { ...options, signal: controller.signal, deadlineMs },
    );

  try {
    let activeModel = primaryModel;
    let searchRes: Response;
    try {
      searchRes = await invokeSearch(primaryModel);
    } catch (err) {
      if (
        err instanceof ResearchApiError &&
        err.statusCode === 429 &&
        fallbackModel &&
        fallbackModel !== primaryModel &&
        deadlineMs - nowFn() > 5000
      ) {
        activeModel = fallbackModel;
        searchRes = await invokeSearch(fallbackModel);
      } else {
        throw err;
      }
    }

    if (!searchRes.ok) {
      let errMsg = `GroqCloud API returned HTTP ${searchRes.status}.`;
      try {
        errMsg = parseErrorMessage(await searchRes.json(), searchRes.status);
      } catch {
        // ignore parse failure
      }
      const isKeyError =
        searchRes.status === 401 ||
        searchRes.status === 403 ||
        /invalid api key|unauthorized/i.test(errMsg);
      if (
        !isKeyError &&
        activeModel !== fallbackModel &&
        fallbackModel &&
        deadlineMs - nowFn() > 5000
      ) {
        activeModel = fallbackModel;
        searchRes = await invokeSearch(fallbackModel);
      }
    }

    if (!searchRes.ok) {
      let errMsg = `GroqCloud API returned HTTP ${searchRes.status}.`;
      try {
        errMsg = parseErrorMessage(await searchRes.json(), searchRes.status);
      } catch {
        // ignore parse failure
      }
      const isKeyError =
        searchRes.status === 401 ||
        searchRes.status === 403 ||
        /invalid api key|unauthorized/i.test(errMsg);
      throw new ResearchApiError(
        errMsg,
        isKeyError ? 503 : searchRes.status === 429 ? 429 : 502,
        isKeyError
          ? "groq_invalid_key"
          : searchRes.status === 429
            ? "groq_rate_limited"
            : "groq_upstream_error",
      );
    }

    let searchJson = (await searchRes.json()) as {
      choices?: Array<{
        message?: {
          content?: string;
          executed_tools?: Array<{ arguments?: string; output?: string }>;
        };
      }>;
    };

    const collectToolOutputsText = (
      tools: Array<{ arguments?: string; output?: string }> | undefined,
    ): string => {
      if (!Array.isArray(tools) || tools.length === 0) return "";
      return tools
        .map((t, idx) => (t?.output ? `[Search Tool Output ${idx + 1}]\n${t.output}` : ""))
        .filter(Boolean)
        .join("\n\n")
        .slice(0, 14000);
    };

    let researchMessage = searchJson.choices?.[0]?.message;
    let researchText = researchMessage?.content?.trim() || "";
    let toolOutputsText = collectToolOutputsText(researchMessage?.executed_tools);

    if (!researchText && !toolOutputsText && fallbackModel && activeModel !== fallbackModel && deadlineMs - nowFn() > 6000) {
      activeModel = fallbackModel;
      const retryRes = await invokeSearch(fallbackModel);
      if (retryRes.ok) {
        searchJson = (await retryRes.json()) as typeof searchJson;
        researchMessage = searchJson.choices?.[0]?.message;
        researchText = researchMessage?.content?.trim() || "";
        toolOutputsText = collectToolOutputsText(researchMessage?.executed_tools);
      }
    }

    const effectiveResearchText = researchText || toolOutputsText;
    if (!effectiveResearchText) {
      throw new ResearchApiError(
        "GroqCloud browser_search did not return research content.",
        502,
        "missing_output_text",
      );
    }

    stagesCompleted.push("stage_c_home_search", "stage_d_destination_search");

    const groundedUrls = collectGroundedUrls(researchMessage?.executed_tools);
    const executedQueries = collectExecutedQueries(researchMessage?.executed_tools);
    let parsedJson: unknown | null = researchText ? tryParseEmbeddedJson(researchText) : null;

    if (!parsedJson) {
      const groundedList = [...groundedUrls].slice(0, 15).join("\n");
      const extractModel = options.groqExtractorModel ?? activeModel;
      const extractRes = await fetchWithRetry(
        `${baseUrl}/chat/completions`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: extractModel,
            messages: [
              {
                role: "system",
                content:
                  "Convert the healthcare cost research notes into valid JSON matching the requested schema. NEVER invent any price, hospital name, or URL not explicitly present in the research notes and grounded URL list.",
              },
              {
                role: "user",
                content: `Treatment: ${input.treatment.canonicalName}
Home Country: ${input.homeCountry.countryName}
Destination Country: ${input.destinationCountry.countryName}
Access Date: ${nowIso.slice(0, 10)}

Research notes:
${effectiveResearchText}

Grounded URLs:
${groundedList || "(None)"}

Return valid JSON matching: { "treatment", "comparison": { "homeCountry", "destinationCountry" }, "comparability", "costFactors" }.`,
              },
            ],
            response_format: { type: "json_object" },
            max_completion_tokens: Math.max(1800, maxOutputTokens),
          }),
        },
        { ...options, signal: controller.signal, deadlineMs },
      );

      if (!extractRes.ok) {
        let errMsg = `GroqCloud JSON extraction returned HTTP ${extractRes.status}.`;
        try {
          errMsg = parseErrorMessage(await extractRes.json(), extractRes.status);
        } catch {
          // ignore
        }
        throw new ResearchApiError(
          errMsg,
          extractRes.status === 429 ? 429 : 502,
          extractRes.status === 429 ? "groq_rate_limited" : "groq_upstream_error",
        );
      }

      const extractJson = (await extractRes.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const jsonText = extractJson.choices?.[0]?.message?.content?.trim();
      if (!jsonText) {
        throw new ResearchApiError("GroqCloud JSON extraction returned empty output.", 502, "missing_output_text");
      }
      try {
        parsedJson = JSON.parse(jsonText);
      } catch {
        throw new ResearchApiError("Extracted output was not valid JSON.", 502, "invalid_model_json");
      }
    }

    stagesCompleted.push("stage_e_extract_evidence");

    const parsedObj = (parsedJson && typeof parsedJson === "object" ? parsedJson : {}) as Record<
      string,
      unknown
    >;
    const comp = (parsedObj.comparison && typeof parsedObj.comparison === "object"
      ? parsedObj.comparison
      : {}) as Record<string, unknown>;
    if (!comp.destinationCountry && comp.india) {
      comp.destinationCountry = comp.india;
    }

    filterSideUrls(comp.homeCountry as Record<string, unknown> | undefined, groundedUrls);
    filterSideUrls(comp.destinationCountry as Record<string, unknown> | undefined, groundedUrls);

    const homeSources = (comp.homeCountry as { sources?: unknown[] } | undefined)?.sources || [];
    const destSources =
      (comp.destinationCountry as { sources?: unknown[] } | undefined)?.sources || [];

    // Trigger at most one targeted retry only when both/one side is empty & explicitly enabled
    if (allowSecondaryFallback && deadlineMs - nowFn() > 14000) {
      if (homeSources.length === 0) {
        const retryHome = await runSingleCountryFallback(
          input.treatment,
          queryPlan.homeCountry,
          nowIso,
          controller.signal,
          deadlineMs,
          { ...options, groqModel: activeModel },
        );
        if (retryHome) {
          retryHome.grounded.forEach((u) => groundedUrls.add(u));
          retryHome.queries.forEach((q) => {
            if (!executedQueries.includes(q)) executedQueries.push(q);
          });
          filterSideUrls(retryHome.side, groundedUrls);
          if (Array.isArray(retryHome.side.sources) && retryHome.side.sources.length > 0) {
            comp.homeCountry = retryHome.side;
          }
        }
      } else if (destSources.length === 0) {
        const retryDest = await runSingleCountryFallback(
          input.treatment,
          queryPlan.destinationCountry,
          nowIso,
          controller.signal,
          deadlineMs,
          { ...options, groqModel: activeModel },
        );
        if (retryDest) {
          retryDest.grounded.forEach((u) => groundedUrls.add(u));
          retryDest.queries.forEach((q) => {
            if (!executedQueries.includes(q)) executedQueries.push(q);
          });
          filterSideUrls(retryDest.side, groundedUrls);
          if (Array.isArray(retryDest.side.sources) && retryDest.side.sources.length > 0) {
            comp.destinationCountry = retryDest.side;
          }
        }
      }
    }

    stagesCompleted.push(
      "stage_f_deterministic_estimation",
      "stage_g_comparability",
      "stage_h_structured_response",
    );

    return await buildEstimatedComparisonResponse(parsedObj, {
      homeCountry: input.homeCountry,
      destinationCountry: input.destinationCountry,
      homeCurrency: input.homeCurrency,
      treatment: input.treatment,
      queryPlan,
      executedQueries,
      stagesCompleted,
      researchDateIso: nowIso,
      latencyMs: Date.now() - startedAt,
      fxFetchFn: options.fxFetchFn ?? options.fetchFn,
    });
  } catch (err) {
    if (err instanceof ResearchApiError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new ResearchApiError("Live research request timed out.", 504, "groq_timeout");
    }
    throw new ResearchApiError(
      err instanceof Error ? err.message : "Failed to reach GroqCloud research API.",
      502,
      "groq_network_error",
    );
  } finally {
    clearTimeout(timer);
  }
}
