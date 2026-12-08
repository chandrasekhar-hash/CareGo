import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/server.ts";
import { ResearchCache } from "../src/cache.ts";
import { listAllCountries, resolveCountry, resolveCurrencyCode } from "../src/countries.ts";
import { DynamicKnowledgeStore } from "../src/database.ts";
import { deriveCountryEstimate } from "../src/estimator.ts";
import {
  buildEstimatedComparisonResponse,
  classifySourceTier,
  computeBackoffWithJitterMs,
  fetchWithRetry,
  parseRetryAfterMs,
  researchUniversalTreatmentCosts,
  sanitizeRawSources,
} from "../src/groqClient.ts";
import { buildDynamicSearchQueryPlan } from "../src/queryBuilder.ts";
import { SlidingWindowRateLimiter } from "../src/rateLimit.ts";
import { TreatmentCatalogueStore } from "../src/treatmentCatalogue.ts";
import { normalizeMedicalTreatment } from "../src/treatmentNormalizer.ts";

async function postResearch(baseUrl: string, body: unknown) {
  const res = await fetch(`${baseUrl}/api/cost-comparison/research`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as Record<string, unknown>;
  return { status: res.status, data };
}

describe("CareGo Universal Treatment Cost Estimation Engine", () => {
  it("resolves global countries, aliases, spelling variants, and currencies dynamically", () => {
    assert.ok(listAllCountries().length >= 200);
    assert.equal(resolveCountry("USA")?.countryCode, "US");
    assert.equal(resolveCountry("Britain")?.countryCode, "GB");
    assert.equal(resolveCountry("UAE")?.countryCode, "AE");
    assert.equal(resolveCountry("South Africa")?.currencyCode, "ZAR");
    assert.equal(resolveCountry("Nepal")?.currencyCode, "NPR");
    assert.equal(resolveCountry("Germnay")?.countryCode, "DE");
    assert.equal(resolveCountry("Atlantis"), null);

    const ca = resolveCountry("Canada")!;
    assert.equal(resolveCurrencyCode("USD", ca).currencyCode, "USD");
    assert.equal(resolveCurrencyCode("BAD!", ca).valid, false);
  });

  it("derives deterministic country estimates across Cases A-E, deduplicates, normalises currencies, and flags outliers", async () => {
    const ca = resolveCountry("Canada")!;
    const fxFn = async (from: string, to: string) =>
      from === "USD" && to === "CAD"
        ? {
            baseCurrency: "USD",
            targetCurrency: "CAD",
            rate: 1.4,
            sourceName: "FX",
            sourceUrl: "https://open.er-api.com",
            asOfDate: "2026-12-01",
          }
        : null;

    // Case E: Insufficient information
    const caseE = await deriveCountryEstimate([], ca, "CAD", fxFn);
    assert.equal(caseE.estimateLabel, "Insufficient information");
    assert.equal(caseE.confidence, "none");
    assert.equal(caseE.minimum, null);

    // Case B: Single isolated point figure -> never invents range, low confidence
    const singlePointSources = sanitizeRawSources(
      [
        {
          sourceName: "Medstar Hospital",
          url: "https://www.medstarhospitals.com/pkg",
          priceMinimum: 20000,
          priceMaximum: null,
          currency: "CAD",
          pricingType: "Official published hospital package",
          dateAccessed: "2026-12-01",
        },
      ],
      "Canada",
      "Knee Replacement",
      "2026-12-01",
    );
    const caseB = await deriveCountryEstimate(singlePointSources, ca, "CAD", fxFn);
    assert.equal(caseB.estimateLabel, "Limited evidence");
    assert.equal(caseB.confidence, "low");
    assert.equal(caseB.minimum, 20000);
    assert.equal(caseB.maximum, 20000);

    // Case D: Broad market estimate only
    const broadSources = sanitizeRawSources(
      [
        {
          sourceName: "Market Report",
          url: "https://www.examplehealthportal.org/report",
          priceMinimum: 18000,
          priceMaximum: 35000,
          currency: "CAD",
          pricingType: "General market estimate",
          dateAccessed: "2026-12-01",
        },
      ],
      "Canada",
      "Knee Replacement",
      "2026-12-01",
    );
    const caseD = await deriveCountryEstimate(broadSources, ca, "CAD", fxFn);
    assert.equal(caseD.estimateLabel, "Broad market estimate");
    assert.equal(caseD.confidence, "low");

    // Case A + C + deduplication + USD->CAD currency normalisation + outlier flagging
    const multiSources = sanitizeRawSources(
      [
        {
          sourceName: "Clinic A",
          url: "https://www.clinica.ca/knee",
          priceMinimum: 20000,
          priceMaximum: 25000,
          currency: "CAD",
          pricingType: "Official published hospital package",
          dateAccessed: "2026-12-01",
        },
        {
          // Duplicate normalized URL
          sourceName: "Clinic A Dup",
          url: "https://clinica.ca/knee/",
          priceMinimum: 20000,
          priceMaximum: 25000,
          currency: "CAD",
          pricingType: "General market estimate",
          dateAccessed: "2026-12-01",
        },
        {
          sourceName: "Clinic B (USD quoted -> converted x1.4 => 21000..28000 CAD)",
          url: "https://www.clinicb.ca/knee",
          priceMinimum: 15000,
          priceMaximum: 20000,
          currency: "USD",
          pricingType: "Third-party reported price",
          dateAccessed: "2026-12-01",
        },
        {
          sourceName: "Clinic C",
          url: "https://www.clinicc.ca/knee",
          priceMinimum: 22000,
          priceMaximum: 30000,
          currency: "CAD",
          pricingType: "Official published hospital package",
          dateAccessed: "2026-12-01",
        },
        {
          // Outlier (>3x median ~24500 -> 150000 flagged!)
          sourceName: "Outlier Concierge Suite",
          url: "https://www.outlierclinic.ca/knee",
          priceMinimum: 140000,
          priceMaximum: 180000,
          currency: "CAD",
          pricingType: "Advertised starting price",
          dateAccessed: "2026-12-01",
        },
      ],
      "Canada",
      "Knee Replacement",
      "2026-12-01",
    );
    const caseA = await deriveCountryEstimate(multiSources, ca, "CAD", fxFn);
    assert.equal(caseA.estimateLabel, "Indicative estimate");
    assert.equal(caseA.confidence, "high");
    assert.equal(caseA.outliersFlagged, 1);
    assert.equal(caseA.usefulSourcesCount, 3);
    assert.equal(caseA.minimum, 21000); // median of [20000, 21000, 22000]
    assert.equal(caseA.maximum, 28000); // median of [25000, 28000, 30000]
  });

  it("suppresses savings when comparability != comparable while exposing converted destination currency", async () => {
    const za = resolveCountry("South Africa")!;
    const th = resolveCountry("Thailand")!;
    const tr = normalizeMedicalTreatment("Dental Implants").normalized!;
    const plan = buildDynamicSearchQueryPlan(tr, za, "ZAR", th, "THB");

    const built = await buildEstimatedComparisonResponse(
      {
        comparison: {
          homeCountry: {
            sources: [
              {
                sourceName: "SA Dental",
                url: "https://www.sadental.co.za/implants",
                priceMinimum: 18000,
                priceMaximum: 30000,
                currency: "ZAR",
                pricingType: "Official published hospital package",
                dateAccessed: "2026-12-01",
              },
            ],
          },
          destinationCountry: {
            sources: [
              {
                sourceName: "Thai Dental",
                url: "https://www.bumrungrad.com/dental",
                priceMinimum: 30000,
                priceMaximum: 40000,
                currency: "THB",
                pricingType: "Official published hospital package",
                dateAccessed: "2026-12-01",
              },
            ],
          },
        },
        comparability: { status: "partially_comparable", notes: ["Different implant brands."] },
      },
      {
        homeCountry: za,
        destinationCountry: th,
        homeCurrency: "ZAR",
        treatment: tr,
        queryPlan: plan,
        executedQueries: [],
        stagesCompleted: ["stage_f_deterministic_estimation"],
        researchDateIso: new Date().toISOString(),
        fxFetchFn: async () =>
          new Response(
            JSON.stringify({
              result: "success",
              time_last_update_utc: "2026-12-01T00:00:00Z",
              rates: { ZAR: 0.5 },
            }),
            { status: 200 },
          ),
      },
    );

    assert.equal(built.status, "success");
    assert.equal(built.comparison.homeCountry.status, "estimated");
    assert.equal(built.comparison.destinationCountry.convertedToHomeCurrency?.currency, "ZAR");
    assert.equal(built.comparison.destinationCountry.convertedToHomeCurrency?.minimum, 15000);
    // Partially comparable -> must NOT compute exact savings/percentage
    assert.equal(built.potentialDifference, null);
    assert.equal(built.potentialSavingsPercentage, null);
  });

  it("handles 429 fail-fast on large Retry-After, exponential backoff on short waits, cache keys, and API flow", async () => {
    assert.equal(
      classifySourceTier("https://www.nhs.uk/conditions/knee", "NHS", "General market estimate")
        .sourceTier,
      "Tier 1 - Official / Government",
    );
    assert.equal(parseRetryAfterMs("3", 1000), 3000);
    assert.equal(computeBackoffWithJitterMs(1, 1000, 15000, () => 0), 1500);

    // Fail-fast when Retry-After > maxRetryDelayMs (e.g., 600s daily cooldown)
    let calls = 0;
    await assert.rejects(
      () =>
        fetchWithRetry(
          "https://api.groq.com/openai/v1/chat/completions",
          { method: "POST" },
          {
            maxRetries: 3,
            maxRetryDelayMs: 15000,
            fetchFn: async () => {
              calls++;
              return new Response("busy", { status: 429, headers: { "Retry-After": "600" } });
            },
          },
        ),
      (err: unknown) => err instanceof Error && err.message.includes("retry after 600s"),
    );
    assert.equal(calls, 1);

    // Universal end-to-end app routing & caching check
    const cacheKey = ResearchCache.buildKey({
      treatment: "Robotic Prostatectomy",
      condition: "Prostate Cancer",
      homeCountryCode: "AU",
      destinationCountryCode: "IN",
      currency: "AUD",
    });
    assert.equal(cacheKey, "robotic prostatectomy|prostate cancer|au|in|aud");

    const cache = new ResearchCache(24, false);
    const store = new DynamicKnowledgeStore("", false);
    const app = createApp({
      cache,
      knowledgeStore: store,
      rateLimiter: new SlidingWindowRateLimiter(60_000, 20),
      researchFn: async (input) =>
        researchUniversalTreatmentCosts(input, {
          groqConfigured: true,
          groqApiKey: "gsk_test",
          enableSecondarySearchFallback: false,
          fxFetchFn: async () =>
            new Response(
              JSON.stringify({
                result: "success",
                time_last_update_utc: "2026-12-01T00:00:00Z",
                rates: { USD: 0.012 },
              }),
              { status: 200 },
            ),
          fetchFn: async () =>
            new Response(
              JSON.stringify({
                choices: [
                  {
                    message: {
                      executed_tools: [
                        {
                          arguments: JSON.stringify({ query: "Knee Replacement USA India" }),
                          output:
                            "https://www.medicare.gov/knee https://www.fortishealthcare.com/knee",
                        },
                      ],
                      content: JSON.stringify({
                        treatment: {
                          name: "Total Knee Replacement",
                          condition: "Knee Osteoarthritis",
                          specialty: "Orthopaedics",
                          clarificationNeeded: false,
                          clarificationNote: null,
                          pathways: [],
                        },
                        comparison: {
                          homeCountry: {
                            pricingScope: "Medicare ASC & HOPD outpatient lookup",
                            sources: [
                              {
                                sourceName: "Medicare.gov",
                                hospitalOrPublisher: "CMS",
                                url: "https://www.medicare.gov/knee",
                                priceMinimum: 10552,
                                priceMaximum: 14275,
                                currency: "USD",
                                pricingType: "Official published hospital package",
                                dateAccessed: "2026-12-01",
                              },
                            ],
                          },
                          destinationCountry: {
                            pricingScope: "Private hospital unilateral knee replacement package",
                            sources: [
                              {
                                sourceName: "Fortis Healthcare",
                                hospitalOrPublisher: "Fortis Healthcare",
                                city: "Gurugram",
                                url: "https://www.fortishealthcare.com/knee",
                                priceMinimum: 150000,
                                priceMaximum: 250000,
                                currency: "INR",
                                pricingType: "Official published hospital package",
                                dateAccessed: "2026-12-01",
                              },
                            ],
                          },
                        },
                        comparability: {
                          status: "comparable",
                          notes: ["Both quote primary unilateral knee replacement."],
                        },
                        costFactors: ["Implant choice"],
                      }),
                    },
                  },
                ],
              }),
              { status: 200 },
            ),
        }),
    });

    const server = app.listen(0);
    const { port } = server.address() as AddressInfo;
    try {
      const first = await postResearch(`http://127.0.0.1:${port}`, {
        treatment: "Total Knee Replacement",
        condition: "Knee Osteoarthritis",
        homeCountry: "USA",
        destinationCountry: "India",
      });
      assert.equal(first.status, 200);
      assert.equal(first.data.status, "success");
      const homeEst = (first.data.comparison as Record<string, Record<string, unknown>>).homeCountry;
      assert.equal(homeEst.estimateLabel, "Limited evidence");
      assert.equal((first.data.cacheInfo as Record<string, unknown>).cached, false);

      const second = await postResearch(`http://127.0.0.1:${port}`, {
        treatment: "Total Knee Replacement",
        condition: "Knee Osteoarthritis",
        homeCountry: "United States",
        destinationCountry: "India",
      });
      assert.equal(second.status, 200);
      assert.equal((second.data.cacheInfo as Record<string, unknown>).cached, true);
    } finally {
      server.close();
    }
  });

  it("handles currency conversion failure, one/neither estimate available, query preservation, and timeout cleanly", async () => {
    const au = resolveCountry("Australia")!;
    const india = resolveCountry("India")!;
    const tr = normalizeMedicalTreatment("Robotic Knee Resurfacing").normalized!;
    const plan = buildDynamicSearchQueryPlan(tr, au, "AUD", india, "INR");

    // Currency conversion failure (FX feed returns 503): keeps original currencies & withholds savings
    const fxFail = await buildEstimatedComparisonResponse(
      {
        comparison: {
          homeCountry: {
            sources: [
              {
                sourceName: "AU Source",
                url: "https://www.health.gov.au/knee",
                priceMinimum: 22000,
                priceMaximum: 28000,
                currency: "AUD",
                pricingType: "Official published hospital package",
                dateAccessed: "2026-12-01",
              },
            ],
          },
          destinationCountry: {
            sources: [
              {
                sourceName: "IN Source",
                url: "https://www.fortishealthcare.com/knee",
                priceMinimum: 180000,
                priceMaximum: 260000,
                currency: "INR",
                pricingType: "Official published hospital package",
                dateAccessed: "2026-12-01",
              },
            ],
          },
        },
        comparability: { status: "comparable", notes: ["Both comparable."] },
      },
      {
        homeCountry: au,
        destinationCountry: india,
        homeCurrency: "AUD",
        treatment: tr,
        queryPlan: plan,
        executedQueries: [],
        stagesCompleted: ["stage_f_deterministic_estimation"],
        researchDateIso: new Date().toISOString(),
        fxFetchFn: async () => new Response("down", { status: 503 }),
      },
    );
    assert.equal(fxFail.treatment.submittedQuery, "Robotic Knee Resurfacing");
    assert.equal(fxFail.comparison.destinationCountry.convertedToHomeCurrency, null);
    assert.equal(fxFail.potentialDifference, null);

    // Neither estimate available -> no_pricing_found + exact insufficient message
    const neither = await buildEstimatedComparisonResponse(
      {
        comparison: {
          homeCountry: { sources: [] },
          destinationCountry: { sources: [] },
        },
      },
      {
        homeCountry: au,
        destinationCountry: india,
        homeCurrency: "AUD",
        treatment: tr,
        queryPlan: plan,
        executedQueries: [],
        stagesCompleted: ["stage_f_deterministic_estimation"],
        researchDateIso: new Date().toISOString(),
      },
    );
    assert.equal(neither.status, "no_pricing_found");
    assert.equal(
      neither.comparison.homeCountry.unavailableReason,
      "Reliable published pricing information is currently insufficient for this treatment and country.",
    );

    // Request API timeout -> HTTP 504 sanitized
    await assert.rejects(
      () =>
        researchUniversalTreatmentCosts(
          {
            treatment: tr,
            homeCountry: au,
            homeCurrency: "AUD",
            destinationCountry: india,
          },
          {
            groqConfigured: true,
            groqApiKey: "gsk_test",
            requestTimeoutMs: 5000,
            fetchFn: async (_u, init) =>
              new Promise((_resolve, reject) => {
                init?.signal?.addEventListener("abort", () => {
                  reject(Object.assign(new Error("Timed out"), { name: "AbortError" }));
                });
                setTimeout(() => {
                  reject(Object.assign(new Error("Timed out"), { name: "AbortError" }));
                }, 20);
              }),
          },
        ),
      (err: unknown) =>
        err instanceof Error && "statusCode" in err && (err as { statusCode: number }).statusCode === 504,
    );
  });

  it("exposes complete ISO 3166-1 metadata (cca2, cca3, flag, currency) and accepts homeCountryCode", async () => {
    const all = listAllCountries();
    assert.ok(all.length >= 245, `Expected full ISO 3166-1 country dataset, got ${all.length}`);

    const requiredExamples = [
      ["India", "IN", "IND", "INR"],
      ["United Kingdom", "GB", "GBR", "GBP"],
      ["United States", "US", "USA", "USD"],
      ["United Arab Emirates", "AE", "ARE", "AED"],
      ["Australia", "AU", "AUS", "AUD"],
      ["Canada", "CA", "CAN", "CAD"],
      ["Germany", "DE", "DEU", "EUR"],
      ["France", "FR", "FRA", "EUR"],
      ["Japan", "JP", "JPN", "JPY"],
      ["Singapore", "SG", "SGP", "SGD"],
      ["Nepal", "NP", "NPL", "NPR"],
      ["Bangladesh", "BD", "BGD", "BDT"],
      ["Nigeria", "NG", "NGA", "NGN"],
      ["South Africa", "ZA", "ZAF", "ZAR"],
      ["Saudi Arabia", "SA", "SAU", "SAR"],
      ["Qatar", "QA", "QAT", "QAR"],
      ["New Zealand", "NZ", "NZL", "NZD"],
      ["Brazil", "BR", "BRA", "BRL"],
    ] as const;

    for (const [name, cca2, cca3, currency] of requiredExamples) {
      const resolved = resolveCountry(name);
      assert.ok(resolved, `Missing country ${name}`);
      assert.equal(resolved.countryCode, cca2);
      assert.equal(resolved.cca3, cca3);
      assert.ok(resolved.flag.length > 0, `Missing flag for ${name}`);
      if (currency) assert.equal(resolved.currencyCode, currency);
      assert.equal(resolveCountry(cca3)?.countryCode, cca2);
    }

    const app = createApp({
      cache: new ResearchCache(24, false),
      knowledgeStore: new DynamicKnowledgeStore("", false),
      rateLimiter: new SlidingWindowRateLimiter(60_000, 20),
      researchFn: async (input) =>
        researchUniversalTreatmentCosts(input, {
          groqConfigured: true,
          groqApiKey: "gsk_test",
          enableSecondarySearchFallback: false,
          fxFetchFn: async () =>
            new Response(
              JSON.stringify({
                result: "success",
                time_last_update_utc: "2026-12-01T00:00:00Z",
                rates: { JPY: 1.75 },
              }),
              { status: 200 },
            ),
          fetchFn: async () =>
            new Response(
              JSON.stringify({
                choices: [
                  {
                    message: {
                      executed_tools: [
                        {
                          arguments: JSON.stringify({ query: "Heart Bypass Japan India" }),
                          output:
                            "https://example.jp/cabg https://www.narayanahealth.org/cabg",
                        },
                      ],
                      content: JSON.stringify({
                        treatment: {
                          name: "Heart Bypass Surgery (CABG)",
                          condition: "Coronary Artery Disease",
                          specialty: "Cardiac Surgery",
                          clarificationNeeded: false,
                          clarificationNote: null,
                          pathways: [],
                        },
                        comparison: {
                          homeCountry: {
                            pricingScope: "Private surgical estimate",
                            sources: [
                              {
                                sourceName: "Tokyo Cardiac Centre",
                                hospitalOrPublisher: "Tokyo Cardiac Centre",
                                city: "Tokyo",
                                url: "https://example.jp/cabg",
                                priceMinimum: 2800000,
                                priceMaximum: 4200000,
                                currency: "JPY",
                                pricingType: "Private hospital estimate",
                                dateAccessed: "2026-12-01",
                              },
                            ],
                          },
                          destinationCountry: {
                            pricingScope: "Private cardiac package",
                            sources: [
                              {
                                sourceName: "Narayana Health",
                                hospitalOrPublisher: "Narayana Health",
                                city: "Bengaluru",
                                url: "https://www.narayanahealth.org/cabg",
                                priceMinimum: 240000,
                                priceMaximum: 390000,
                                currency: "INR",
                                pricingType: "Official published hospital package",
                                dateAccessed: "2026-12-01",
                              },
                            ],
                          },
                        },
                        comparability: {
                          status: "comparable",
                          notes: ["Both quote CABG surgical packages."],
                        },
                        costFactors: ["Hospital tier"],
                      }),
                    },
                  },
                ],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            ),
        }),
    });

    const server = app.listen(0);
    try {
      const { port } = server.address() as AddressInfo;
      const baseUrl = `http://127.0.0.1:${port}`;
      const countriesRes = await fetch(`${baseUrl}/api/countries`);
      const countriesPayload = (await countriesRes.json()) as {
        countries: Array<{ countryCode: string; cca3: string; flag: string }>;
      };
      assert.ok(countriesPayload.countries.length >= 245);
      assert.ok(countriesPayload.countries.every((c) => c.countryCode && c.cca3 && c.flag));

      const res = await postResearch(baseUrl, {
        treatment: "Heart Bypass",
        homeCountry: "Japan",
        homeCountryCode: "JP",
        destinationCountry: "India",
        destinationCountryCode: "IN",
        currency: "JPY",
      });
      assert.equal(res.status, 200);
      const comparison = res.data.comparison as {
        homeCountry: { country: string; currency: string };
        destinationCountry: { country: string };
      };
      assert.equal(comparison.homeCountry.country, "Japan");
      assert.equal(comparison.homeCountry.currency, "JPY");
      assert.equal(comparison.destinationCountry.country, "India");
    } finally {
      server.close();
    }
  });

  it("supports extensible SQLite 24-department treatment catalogue, cross-dept hints, and verbatim custom queries", async () => {
    const catalogueStore = new TreatmentCatalogueStore(":memory:");
    const departments = catalogueStore.listDepartments();
    assert.equal(departments.length, 24);
    assert.ok(catalogueStore.listAllTreatments().length >= 100);

    // Search synonym within Cardiology -> finds CABG
    const cabgSearch = catalogueStore.searchCatalogue({
      departmentId: "cardiology-cardiac-surgery",
      q: "CABG",
    });
    assert.equal(
      cabgSearch.entries[0]?.treatmentName,
      "Coronary Artery Bypass Grafting (CABG)",
    );

    // Searching CABG while in Orthopaedics gives cross-department suggestion
    const mismatchSearch = catalogueStore.searchCatalogue({
      departmentId: "orthopaedics",
      q: "CABG",
    });
    assert.equal(mismatchSearch.entries.length, 0);
    assert.equal(mismatchSearch.crossDepartmentSuggestion?.departmentId, "cardiology-cardiac-surgery");

    // Runtime SQLite extensibility without frontend/code rebuild
    catalogueStore.upsertTreatments([
      {
        treatmentId: "onc-proton-therapy-custom-test",
        treatmentName: "Proton Beam Therapy",
        departmentId: "oncology",
        category: "Therapeutic Procedure",
        synonyms: ["Proton Radiotherapy"],
        description: "Pencil-beam proton radiotherapy for tumours near critical structures.",
        procedureType: "Interventional",
        standardClassification: "ICD-10-PCS: D Section",
        active: true,
      },
    ]);
    const extended = catalogueStore.searchCatalogue({ departmentId: "oncology", q: "Proton" });
    assert.equal(extended.entries[0]?.treatmentName, "Proton Beam Therapy");

    // Custom rare treatment preserves exact user query + receives department context
    let capturedPrompt = "";
    const app = createApp({
      cache: new ResearchCache(24, false),
      knowledgeStore: new DynamicKnowledgeStore("", false),
      catalogueStore,
      rateLimiter: new SlidingWindowRateLimiter(60_000, 20),
      researchFn: async (input) => {
        capturedPrompt = `${input.treatment.canonicalName}|${input.treatment.departmentName}|${input.treatment.isCustomQuery}`;
        return researchUniversalTreatmentCosts(input, {
          groqConfigured: true,
          groqApiKey: "gsk_test",
          enableSecondarySearchFallback: false,
          fxFetchFn: async () => new Response(JSON.stringify({ rates: { AUD: 0.018 } }), { status: 200 }),
          fetchFn: async () =>
            new Response(
              JSON.stringify({
                choices: [
                  {
                    message: {
                      executed_tools: [
                        {
                          arguments: JSON.stringify({ query: "Robotic Single-Port Thymectomy" }),
                          output: "https://www.medicare.gov/thymectomy https://www.fortishealthcare.com/thymectomy",
                        },
                      ],
                      content: JSON.stringify({
                        treatment: {
                          name: input.treatment.canonicalName,
                          condition: "Thymoma",
                          specialty: input.treatment.departmentName || "Thoracic Surgery",
                          clarificationNeeded: false,
                          clarificationNote: null,
                          pathways: [],
                        },
                        comparison: {
                          homeCountry: {
                            pricingScope: "Published surgical schedule",
                            sources: [
                              {
                                sourceName: "Medicare Benefits",
                                hospitalOrPublisher: "Australian Dept of Health",
                                url: "https://www.medicare.gov/thymectomy",
                                priceMinimum: 14000,
                                priceMaximum: 22000,
                                currency: "AUD",
                                pricingType: "Official published hospital package",
                                dateAccessed: "2026-12-01",
                              },
                            ],
                          },
                          destinationCountry: {
                            pricingScope: "Private robotic package",
                            sources: [
                              {
                                sourceName: "Fortis Healthcare",
                                hospitalOrPublisher: "Fortis Healthcare",
                                url: "https://www.fortishealthcare.com/thymectomy",
                                priceMinimum: 350000,
                                priceMaximum: 520000,
                                currency: "INR",
                                pricingType: "Official published hospital package",
                                dateAccessed: "2026-12-01",
                              },
                            ],
                          },
                        },
                        comparability: { status: "comparable", notes: ["Both quote robotic thymectomy."] },
                        costFactors: ["Hospital tier"],
                      }),
                    },
                  },
                ],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            ),
        });
      },
    });

    const server = app.listen(0);
    try {
      const { port } = server.address() as AddressInfo;
      const baseUrl = `http://127.0.0.1:${port}`;

      const deptsRes = await fetch(`${baseUrl}/api/departments`);
      const deptsJson = (await deptsRes.json()) as { count: number };
      assert.equal(deptsJson.count, 24);

      const catRes = await fetch(`${baseUrl}/api/treatment-catalogue?departmentId=oncology&q=Proton`);
      const catJson = (await catRes.json()) as { entries: Array<{ treatmentName: string }> };
      assert.equal(catJson.entries[0]?.treatmentName, "Proton Beam Therapy");

      const customRes = await postResearch(baseUrl, {
        treatment: "Robotic Single-Port Thymectomy",
        departmentId: "pulmonology-respiratory-medicine",
        departmentName: "Pulmonology and Respiratory Medicine",
        isCustomQuery: true,
        homeCountry: "Australia",
        homeCountryCode: "AU",
        destinationCountry: "India",
        destinationCountryCode: "IN",
        currency: "AUD",
      });
      assert.equal(customRes.status, 200);
      assert.equal(
        capturedPrompt,
        "Robotic Single-Port Thymectomy|Pulmonology and Respiratory Medicine|true",
      );
      const deptCtx = customRes.data.departmentContext as {
        departmentId: string;
        isCustomQuery: boolean;
      };
      assert.equal(deptCtx.departmentId, "pulmonology-respiratory-medicine");
      assert.equal(deptCtx.isCustomQuery, true);
    } finally {
      server.close();
    }
  });

  it("recovers cleanly when GroqCloud browser_search returns empty message.content with executed_tools results", async () => {
    const app = createApp({
      cache: new ResearchCache(24, false),
      rateLimiter: new SlidingWindowRateLimiter(60_000, 10),
      knowledgeStore: new DynamicKnowledgeStore(":memory:"),
      catalogueStore: new TreatmentCatalogueStore(":memory:"),
      researchFn: (universalInput) => {
        let callCount = 0;
        return researchUniversalTreatmentCosts(universalInput, {
          groqConfigured: true,
          groqApiKey: "test-key",
          enableSecondarySearchFallback: false,
          fxFetchFn: async () =>
            new Response(
              JSON.stringify({ result: "success", rates: { GBP: 0.009 } }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            ),
          fetchFn: async (_url, init) => {
            callCount++;
            const body = JSON.parse(String(init?.body || "{}")) as { model?: string };
            if (callCount === 1) {
              // 1st call returns HTTP 200 with empty content AND empty tools -> should retry fallback model
              return new Response(
                JSON.stringify({ choices: [{ message: { content: "", executed_tools: [] } }] }),
                { status: 200, headers: { "Content-Type": "application/json" } },
              );
            }
            if (callCount === 2) {
              assert.equal(body.model, "openai/gpt-oss-120b");
              // Fallback returns empty content BUT executed_tools contains grounded search results
              return new Response(
                JSON.stringify({
                  choices: [
                    {
                      message: {
                        content: "",
                        executed_tools: [
                          {
                            arguments: JSON.stringify({ query: "Angioplasty private cost UK GBP" }),
                            output: "Spire Healthcare UK coronary angioplasty package: £5500-£7200 https://www.spirehealthcare.com/angioplasty",
                          },
                          {
                            arguments: JSON.stringify({ query: "Angioplasty cost India hospital INR" }),
                            output: "Apollo Hospitals Chennai PTCA package: ₹140000-₹220000 https://www.apollohospitals.com/angioplasty",
                          },
                        ],
                      },
                    },
                  ],
                }),
                { status: 200, headers: { "Content-Type": "application/json" } },
              );
            }
            // 3rd call is the structured JSON extraction over executed_tools text
            return new Response(
              JSON.stringify({
                choices: [
                  {
                    message: {
                      content: JSON.stringify({
                        treatment: { name: "Coronary Angioplasty", condition: "CAD", specialty: "Cardiology" },
                        comparison: {
                          homeCountry: {
                            pricingScope: "Private hospital package",
                            sources: [
                              {
                                sourceName: "Spire Healthcare",
                                hospitalOrPublisher: "Spire Healthcare",
                                url: "https://www.spirehealthcare.com/angioplasty",
                                priceMinimum: 5500,
                                priceMaximum: 7200,
                                currency: "GBP",
                                pricingType: "Official published hospital package",
                                dateAccessed: "2026-12-08",
                              },
                            ],
                          },
                          destinationCountry: {
                            pricingScope: "Hospital cardiology package",
                            sources: [
                              {
                                sourceName: "Apollo Hospitals",
                                hospitalOrPublisher: "Apollo Hospitals",
                                url: "https://www.apollohospitals.com/angioplasty",
                                priceMinimum: 140000,
                                priceMaximum: 220000,
                                currency: "INR",
                                pricingType: "Official published hospital package",
                                dateAccessed: "2026-12-08",
                              },
                            ],
                          },
                        },
                        comparability: { status: "comparable", notes: ["Both quote private angioplasty."] },
                        costFactors: ["Stent selection"],
                      }),
                    },
                  },
                ],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            );
          },
        });
      },
    });

    const server = app.listen(0);
    try {
      const { port } = server.address() as AddressInfo;
      const res = await postResearch(`http://127.0.0.1:${port}`, {
        treatment: "Angioplasty",
        homeCountry: "United Kingdom",
        destinationCountry: "India",
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.status, "success");
    } finally {
      server.close();
    }
  });
});
