import path from "node:path";
import { fileURLToPath } from "node:url";
import express, { type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { config, getSafeConfigStatus } from "./config.ts";
import { ResearchCache } from "./cache.ts";
import { listAllCountries, resolveCountry, resolveCurrencyCode } from "./countries.ts";
import { DynamicKnowledgeStore } from "./database.ts";
import {
  CAREGO_SPECIALTIES,
  GOOGLE_PLACES_CLINICAL_NOTICE,
  GooglePlacesService,
  PlacesApiError,
} from "./googlePlaces.ts";
import { HospitalStore } from "./hospitalStore.ts";
import {
  ResearchApiError,
  researchUniversalTreatmentCosts,
  type UniversalResearchInput,
} from "./groqClient.ts";
import { SlidingWindowRateLimiter } from "./rateLimit.ts";
import { ResearchRequestSchema, type ValidatedResearchResponse } from "./schemas.ts";
import { createAuthHandlers, type AuthModuleDeps } from "./authRoutes.ts";
import { TreatmentCatalogueStore } from "./treatmentCatalogue.ts";
import { normalizeMedicalTreatment } from "./treatmentNormalizer.ts";
import { getVerifiedExchangeRate } from "./fxService.ts";

export const HOSPITAL_DIRECTORY_NOTICE =
  "Hospital information is compiled from public datasets and may change. Please confirm details directly with the hospital. Directory listings do not imply a CareGo partnership, endorsement or verification of clinical quality.";

export interface AppDependencies {
  cache?: ResearchCache;
  rateLimiter?: SlidingWindowRateLimiter;
  placesRateLimiter?: SlidingWindowRateLimiter;
  knowledgeStore?: DynamicKnowledgeStore;
  hospitalStore?: HospitalStore;
  googlePlacesService?: GooglePlacesService;
  catalogueStore?: TreatmentCatalogueStore;
  authDeps?: AuthModuleDeps;
  researchFn?: (input: UniversalResearchInput) => Promise<ValidatedResearchResponse>;
}

const PlacesSearchQuerySchema = z.object({
  city: z.string().max(120).optional(),
  state: z.string().max(120).optional(),
  q: z.string().max(160).optional(),
  specialty: z.string().max(120).optional(),
  hospitalType: z.string().max(120).optional(),
  accreditation: z.string().max(120).optional(),
  source: z.enum(["auto", "directory"]).optional(),
  sort: z
    .enum(["relevance", "rating", "reviews", "name", "name_asc", "name_desc", "distance"])
    .optional(),
  minRating: z
    .union([z.coerce.number().min(0).max(5), z.literal("")])
    .optional()
    .transform((v) => (typeof v === "number" && v > 0 ? v : null)),
  userLat: z
    .union([z.coerce.number().min(-90).max(90), z.literal("")])
    .optional()
    .transform((v) => (typeof v === "number" && Number.isFinite(v) ? v : null)),
  userLng: z
    .union([z.coerce.number().min(-180).max(180), z.literal("")])
    .optional()
    .transform((v) => (typeof v === "number" && Number.isFinite(v) ? v : null)),
  openNow: z
    .enum(["true", "false", "1", "0"])
    .optional()
    .transform((v) => v === "true" || v === "1"),
  page: z.coerce.number().int().min(1).max(20).optional().default(1),
  limit: z.coerce.number().int().min(1).max(24).optional().default(18),
});

function logUsage(event: Record<string, unknown>) {
  console.log(JSON.stringify({ timestamp: new Date().toISOString(), ...event }));
}

export function createApp(deps: AppDependencies = {}) {
  const app = express();
  app.set("trust proxy", 1);
  const cache = deps.cache ?? new ResearchCache();
  const rateLimiter = deps.rateLimiter ?? new SlidingWindowRateLimiter();
  const placesRateLimiter =
    deps.placesRateLimiter ?? new SlidingWindowRateLimiter(60_000, 60);
  const knowledgeStore = deps.knowledgeStore ?? new DynamicKnowledgeStore();
  const hospitalStore = deps.hospitalStore ?? new HospitalStore();
  const googlePlacesService = deps.googlePlacesService ?? new GooglePlacesService();
  const catalogueStore = deps.catalogueStore ?? new TreatmentCatalogueStore();
  const researchFn = deps.researchFn ?? researchUniversalTreatmentCosts;
  const authModule = createAuthHandlers(deps.authDeps);
  const inFlight = new Map<string, Promise<ValidatedResearchResponse>>();

  const configuredCorsOrigins = config.corsOrigin
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  const primaryCorsOrigin = configuredCorsOrigins[0] || "http://localhost:5173";

  app.use((req: Request, res: Response, next: NextFunction) => {
    const reqOrigin = req.headers.origin?.replace(/\/+$/, "");
    const allowOrigin =
      reqOrigin && configuredCorsOrigins.includes(reqOrigin) ? reqOrigin : primaryCorsOrigin;
    res.setHeader("Access-Control-Allow-Origin", allowOrigin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: config.maxBodyBytes }));
  app.use("/api", authModule.router);

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      status: "ok",
      service: "carego-universal-cost-comparison-api",
      ...getSafeConfigStatus(),
      knowledgeStore: knowledgeStore.getSummaryStats(),
    });
  });

  app.get("/api/countries", (_req: Request, res: Response) => {
    res.json({
      count: listAllCountries().length,
      countries: listAllCountries(),
    });
  });

  app.get("/api/exchange-rate", async (req: Request, res: Response) => {
    const from = typeof req.query.from === "string" ? req.query.from.trim().toUpperCase() : "";
    const to = typeof req.query.to === "string" ? req.query.to.trim().toUpperCase() : "";
    if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) {
      res.status(400).json({ error: "Valid 3-letter 'from' and 'to' ISO currency codes are required." });
      return;
    }
    const fx = await getVerifiedExchangeRate(from, to);
    if (!fx) {
      res.status(503).json({
        error: `Verified exchange rate from ${from} to ${to} is unavailable right now.`,
      });
      return;
    }
    res.json(fx);
  });

  app.get("/api/departments", (_req: Request, res: Response) => {
    const departments = catalogueStore.listDepartments();
    res.json({
      count: departments.length,
      departments,
      classificationInfo: catalogueStore.getClassificationInfo(),
    });
  });

  app.get("/api/treatment-catalogue", (req: Request, res: Response) => {
    const departmentId =
      typeof req.query.departmentId === "string" ? req.query.departmentId : undefined;
    const q = typeof req.query.q === "string" ? req.query.q : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 250;
    const searchResult = catalogueStore.searchCatalogue({ departmentId, q, limit });
    res.json({
      count: searchResult.entries.length,
      totalEntries: searchResult.totalEntries,
      entries: searchResult.entries,
      crossDepartmentSuggestion: searchResult.crossDepartmentSuggestion,
      classificationInfo: catalogueStore.getClassificationInfo(),
    });
  });

  app.get("/api/hospitals/meta", (_req: Request, res: Response) => {
    const meta = hospitalStore.getDirectoryMeta();
    res.json({
      ...meta,
      specialtiesCatalogue: CAREGO_SPECIALTIES,
      placesConfigured: config.googleMapsConfigured,
      transparencyNotice: HOSPITAL_DIRECTORY_NOTICE,
      clinicalDisclaimer: GOOGLE_PLACES_CLINICAL_NOTICE,
    });
  });

  app.get("/api/hospitals/maps-status", (_req: Request, res: Response) => {
    res.json({
      placesConfigured: config.googleMapsConfigured,
      clinicalDisclaimer: GOOGLE_PLACES_CLINICAL_NOTICE,
      transparencyNotice: HOSPITAL_DIRECTORY_NOTICE,
    });
  });

  app.get("/api/hospitals/search", async (req: Request, res: Response) => {
    const parsed = PlacesSearchQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid hospital search parameters.",
      });
      return;
    }

    const clientIp = (req.ip || req.socket.remoteAddress || "unknown").replace(/^::ffff:/, "");
    const rateCheck = placesRateLimiter.consume(clientIp);
    if (!rateCheck.allowed) {
      if (rateCheck.retryAfterSeconds) {
        res.setHeader("Retry-After", String(rateCheck.retryAfterSeconds));
      }
      res.status(429).json({
        code: "rate_limited",
        error: "Too many hospital searches from this client. Please wait a moment and try again.",
      });
      return;
    }

    const abortController = new AbortController();
    req.on("close", () => abortController.abort());

    const input = parsed.data;
    const isAllIndiaCity =
      !input.city?.trim() || /^all(\s+(cities|india))?$/i.test(input.city.trim());
    const cleanCity = isAllIndiaCity ? undefined : input.city?.trim();
    const isPinSearch = Boolean(input.q && /^\d{6}$/.test(input.q.trim()));
    const hasDirectoryOnlyFilters = Boolean(
      (input.hospitalType && !/^all/i.test(input.hospitalType.trim())) ||
        (input.accreditation && !/^all/i.test(input.accreditation.trim())) ||
        (input.state && !/^all/i.test(input.state.trim())) ||
        input.source === "directory" ||
        isPinSearch,
    );

    const buildDirectorySearchResponse = (
      mode: "public_directory" | "public_directory_fallback",
      placesErr?: PlacesApiError,
    ) => {
      const dirSort =
        input.sort === "name" ||
        input.sort === "name_asc" ||
        input.sort === "name_desc" ||
        input.sort === "relevance" ||
        input.sort === "distance"
          ? input.sort
          : "rating";
      const fallback = hospitalStore.queryHospitals({
        city: cleanCity,
        state: input.state,
        q: input.q,
        specialty: input.specialty,
        hospitalType: input.hospitalType,
        accreditation: input.accreditation,
        sort: dirSort,
        userLat: input.userLat,
        userLng: input.userLng,
        page: input.page,
        limit: input.limit,
      });

      const filteredFallback = fallback.hospitals.filter((h) =>
        input.minRating ? h.rating !== null && h.rating >= input.minRating : true,
      );

      return {
        hospitals: filteredFallback.map((h) => ({
          ...h,
          placeId: h.id,
          dataSource: "public_directory" as const,
          openNow: null,
          weekdayHours: [],
          googleMapsUri:
            h.latitude !== null && h.longitude !== null
              ? `https://www.google.com/maps/search/?api=1&query=${h.latitude},${h.longitude}`
              : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${h.name}, ${h.city}, India`)}`,
          distanceFromCenterKm: h.distanceFromCenterKm ?? null,
          distanceFromUserKm: h.distanceFromUserKm ?? null,
          matchedInCity: true,
          editorialSummary: null,
          photos: [],
          businessStatus: null,
        })),
        total: input.minRating ? filteredFallback.length : fallback.total,
        ratedCount: fallback.ratedCount,
        unratedCount: fallback.unratedCount,
        openNowCount: 0,
        page: fallback.page,
        limit: fallback.limit,
        totalPages: fallback.totalPages,
        appliedSort: input.sort || "relevance",
        cityCenter: cleanCity ? hospitalStore.getCityCentroid(cleanCity) : null,
        resolvedCity: cleanCity || null,
        dataSource: mode,
        ...(placesErr
          ? {
              placesError: {
                code: placesErr.code,
                message: placesErr.message,
              },
            }
          : {}),
        clinicalDisclaimer: GOOGLE_PLACES_CLINICAL_NOTICE,
        transparencyNotice: HOSPITAL_DIRECTORY_NOTICE,
        cacheHit: fallback.cacheHit,
      };
    };

    if (hasDirectoryOnlyFilters) {
      res.json(buildDirectorySearchResponse("public_directory"));
      return;
    }

    try {
      const result = await googlePlacesService.searchHospitals(
        {
          city: cleanCity,
          q: input.q,
          specialty: input.specialty,
          sort: input.sort,
          minRating: input.minRating,
          openNow: input.openNow,
          userLat: input.userLat,
          userLng: input.userLng,
          page: input.page,
          limit: input.limit,
        },
        {
          cityCentroidLookup: (c) => hospitalStore.getCityCentroid(c),
          signal: abortController.signal,
        },
      );
      res.json({
        ...result,
        transparencyNotice: HOSPITAL_DIRECTORY_NOTICE,
      });
    } catch (err) {
      if (abortController.signal.aborted) {
        return;
      }
      const apiErr =
        err instanceof PlacesApiError
          ? err
          : new PlacesApiError("network_error", "Live Google Places search is unavailable.");

      res.json(buildDirectorySearchResponse("public_directory_fallback", apiErr));
    }
  });

  app.get("/api/hospitals/place-photo", async (req: Request, res: Response) => {
    const name = typeof req.query.name === "string" ? req.query.name : "";
    const maxWidth = req.query.maxWidth ? Number(req.query.maxWidth) : 800;
    try {
      const photo = await googlePlacesService.fetchPlacePhoto(name, maxWidth);
      res.setHeader("Content-Type", photo.contentType);
      res.setHeader("Cache-Control", "public, max-age=1800");
      res.send(photo.buffer);
    } catch (err) {
      const status = err instanceof PlacesApiError ? err.statusCode : 502;
      const message = err instanceof PlacesApiError ? err.message : "Photo unavailable.";
      res.status(status).json({ error: message });
    }
  });

  app.get("/api/hospitals/places/:placeId", async (req: Request, res: Response) => {
    const placeId = String(req.params.placeId || "").trim();
    if (!placeId) {
      res.status(400).json({ error: "Place ID is required." });
      return;
    }
    try {
      const hospital = await googlePlacesService.getPlaceDetails(placeId);
      res.json({
        hospital,
        clinicalDisclaimer: GOOGLE_PLACES_CLINICAL_NOTICE,
        transparencyNotice: HOSPITAL_DIRECTORY_NOTICE,
      });
    } catch (err) {
      const status = err instanceof PlacesApiError ? err.statusCode : 502;
      const code = err instanceof PlacesApiError ? err.code : "network_error";
      const message = err instanceof PlacesApiError ? err.message : "Unable to load hospital details.";
      res.status(status).json({ code, error: message });
    }
  });

  app.get("/api/hospitals/:id", async (req: Request, res: Response) => {
    const id = String(req.params.id || "").trim();
    if (!id) {
      res.status(400).json({ error: "Hospital id is required." });
      return;
    }

    if (id.startsWith("gplace_")) {
      try {
        const hospital = await googlePlacesService.getPlaceDetails(id);
        res.json({
          hospital,
          clinicalDisclaimer: GOOGLE_PLACES_CLINICAL_NOTICE,
          transparencyNotice: HOSPITAL_DIRECTORY_NOTICE,
        });
        return;
      } catch (err) {
        const status = err instanceof PlacesApiError ? err.statusCode : 502;
        const message = err instanceof PlacesApiError ? err.message : "Hospital details unavailable.";
        res.status(status).json({ error: message });
        return;
      }
    }

    const hospital = hospitalStore.getHospitalById(id);
    if (!hospital) {
      res.status(404).json({ error: "Hospital record not found." });
      return;
    }
    res.json({
      hospital,
      clinicalDisclaimer: GOOGLE_PLACES_CLINICAL_NOTICE,
      transparencyNotice: HOSPITAL_DIRECTORY_NOTICE,
    });
  });

  app.get("/api/hospitals", (req: Request, res: Response) => {
    const sortParam = String(req.query.sort || "rating");
    const sort =
      sortParam === "relevance" ||
      sortParam === "name" ||
      sortParam === "name_asc" ||
      sortParam === "name_desc" ||
      sortParam === "beds" ||
      sortParam === "distance" ||
      sortParam === "rating"
        ? sortParam
        : "rating";
    const ratingParam = String(req.query.hasRating || "all");
    const hasRating =
      ratingParam === "rated" || ratingParam === "unrated" ? ratingParam : "all";
    const userLat = req.query.userLat ? Number(req.query.userLat) : null;
    const userLng = req.query.userLng ? Number(req.query.userLng) : null;

    const result = hospitalStore.queryHospitals({
      city: typeof req.query.city === "string" ? req.query.city : undefined,
      state: typeof req.query.state === "string" ? req.query.state : undefined,
      q: typeof req.query.q === "string" ? req.query.q : undefined,
      specialty: typeof req.query.specialty === "string" ? req.query.specialty : undefined,
      hospitalType: typeof req.query.hospitalType === "string" ? req.query.hospitalType : undefined,
      accreditation:
        typeof req.query.accreditation === "string" ? req.query.accreditation : undefined,
      sort,
      hasRating,
      userLat: userLat !== null && Number.isFinite(userLat) ? userLat : null,
      userLng: userLng !== null && Number.isFinite(userLng) ? userLng : null,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 24,
    });

    res.json({
      ...result,
      transparencyNotice: HOSPITAL_DIRECTORY_NOTICE,
    });
  });

  app.post("/api/cost-comparison/research", async (req: Request, res: Response) => {
    const startedAt = Date.now();
    const parsed = ResearchRequestSchema.safeParse(req.body);

    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`);
      logUsage({ event: "research_invalid_request", issuesCount: issues.length });
      res.status(400).json({
        status: "invalid_request",
        error: issues[0] || "Invalid cost comparison request.",
        issues,
      });
      return;
    }

    const input = parsed.data;
    const homeCountry =
      resolveCountry(input.homeCountry) ||
      (input.homeCountryCode ? resolveCountry(input.homeCountryCode) : null);
    if (!homeCountry) {
      res.status(400).json({
        status: "invalid_request",
        error: `Unrecognised home country '${input.homeCountry}'. Please provide a valid country name or ISO code.`,
      });
      return;
    }

    const destinationCountry =
      resolveCountry(input.destinationCountry) ||
      (input.destinationCountryCode ? resolveCountry(input.destinationCountryCode) : null);
    if (!destinationCountry) {
      res.status(400).json({
        status: "invalid_request",
        error: `Unrecognised destination country '${input.destinationCountry}'. Please provide a valid country name or ISO code.`,
      });
      return;
    }

    const currencyResolution = resolveCurrencyCode(
      input.currency || input.homeCurrency,
      homeCountry,
    );
    if (!currencyResolution.valid) {
      res.status(400).json({
        status: "invalid_request",
        error: currencyResolution.reason || "Invalid currency code.",
      });
      return;
    }

    const selectedDepartment = input.departmentId
      ? catalogueStore.getDepartmentById(input.departmentId)
      : null;
    const selectedCatalogueEntry = input.treatmentId
      ? catalogueStore.listAllTreatments(true).find((item) => item.treatmentId === input.treatmentId)
      : undefined;

    const resolvedDepartmentId =
      selectedDepartment?.departmentId || selectedCatalogueEntry?.departmentId || input.departmentId;
    const resolvedDepartmentName =
      selectedDepartment?.name || selectedCatalogueEntry?.departmentName || input.departmentName;

    const treatmentCheck = normalizeMedicalTreatment(input.treatment, input.condition, {
      departmentId: resolvedDepartmentId,
      departmentName: resolvedDepartmentName,
      treatmentId: selectedCatalogueEntry?.treatmentId || input.treatmentId,
      isCustomQuery: input.isCustomQuery,
      catalogueEntry: selectedCatalogueEntry,
    });
    if (!treatmentCheck.valid || !treatmentCheck.normalized) {
      res.status(400).json({
        status: "invalid_request",
        error: treatmentCheck.reason || "Invalid treatment or condition query.",
      });
      return;
    }

    const normalizedTreatment = treatmentCheck.normalized;
    const resolvedCurrency = currencyResolution.currencyCode;
    const searchScope = input.searchScope || "universal_v1";
    const departmentContext = {
      departmentId: resolvedDepartmentId || null,
      departmentName: resolvedDepartmentName || null,
      treatmentId: normalizedTreatment.treatmentId || null,
      isCustomQuery: Boolean(normalizedTreatment.isCustomQuery),
    };

    const cacheKey = ResearchCache.buildKey({
      treatment: normalizedTreatment.canonicalName,
      condition: normalizedTreatment.condition,
      homeCountryCode: homeCountry.countryCode,
      destinationCountryCode: destinationCountry.countryCode,
      currency: resolvedCurrency,
      searchScope: resolvedDepartmentId ? `${searchScope}:${resolvedDepartmentId}` : searchScope,
    });

    if (!input.forceRefresh && normalizedTreatment.entryKind !== "ambiguous") {
      const cached = cache.get(cacheKey);
      if (cached) {
        logUsage({
          event: "research_cache_hit",
          treatment: normalizedTreatment.canonicalName,
          homeCountry: homeCountry.countryName,
          destinationCountry: destinationCountry.countryName,
          latencyMs: Date.now() - startedAt,
        });
        res.json({
          ...cached,
          departmentContext,
          cacheInfo: {
            cached: true,
            cacheKey,
            ttlHours: config.cacheTtlHours,
          },
        });
        return;
      }
    }

    // Ambiguous queries bypass rate limits and return immediate clarification guidance
    const universalInput: UniversalResearchInput = {
      treatment: normalizedTreatment,
      homeCountry,
      homeCurrency: resolvedCurrency,
      destinationCountry,
      searchScope,
    };

    if (normalizedTreatment.entryKind === "ambiguous") {
      const clarificationResult = await researchFn(universalInput);
      res.json({
        ...clarificationResult,
        cacheInfo: {
          cached: false,
          cacheKey,
          ttlHours: config.cacheTtlHours,
        },
      });
      return;
    }

    const clientKey = req.ip || req.headers["x-forwarded-for"]?.toString() || "local";
    const rateResult = rateLimiter.consume(clientKey);
    if (!rateResult.allowed) {
      logUsage({
        event: "research_rate_limited",
        homeCountry: homeCountry.countryName,
        destinationCountry: destinationCountry.countryName,
        retryAfterSeconds: rateResult.retryAfterSeconds,
      });
      res.setHeader("Retry-After", String(rateResult.retryAfterSeconds));
      res.status(429).json({
        status: "rate_limited",
        code: "local_rate_limited",
        error: "Our research service is temporarily busy. Please try again shortly.",
        retryAfterSeconds: rateResult.retryAfterSeconds,
      });
      return;
    }

    try {
      let pending = inFlight.get(cacheKey);
      if (!pending) {
        pending = researchFn(universalInput);
        inFlight.set(cacheKey, pending);
      }

      const result = await pending;
      cache.set(cacheKey, result);
      knowledgeStore.recordResearchOutcome(
        homeCountry,
        destinationCountry,
        normalizedTreatment,
        resolvedCurrency,
        searchScope,
        result,
        result.searchMeta.executedQueries,
      );

      logUsage({
        event: "research_completed",
        treatment: normalizedTreatment.canonicalName,
        homeCountry: homeCountry.countryName,
        destinationCountry: destinationCountry.countryName,
        resultStatus: result.status,
        comparability: result.comparability.status,
        latencyMs: Date.now() - startedAt,
      });

      res.json({
        ...result,
        departmentContext,
        cacheInfo: {
          cached: false,
          cacheKey,
          ttlHours: config.cacheTtlHours,
        },
      });
    } catch (err) {
      const statusCode = err instanceof ResearchApiError ? err.statusCode : 502;
      const code = err instanceof ResearchApiError ? err.code : "research_failed";
      const retryAfterSeconds =
        err instanceof ResearchApiError ? err.retryAfterSeconds : undefined;

      logUsage({
        event: "research_error",
        treatment: normalizedTreatment.canonicalName,
        homeCountry: homeCountry.countryName,
        destinationCountry: destinationCountry.countryName,
        code,
        statusCode,
        retryAfterSeconds,
        diagnostic: err instanceof Error ? err.message.slice(0, 180) : "unknown_error",
        latencyMs: Date.now() - startedAt,
      });

      if (statusCode === 429) {
        if (retryAfterSeconds) {
          res.setHeader("Retry-After", String(retryAfterSeconds));
        }
        res.status(429).json({
          status: "rate_limited",
          code,
          error: "Our research service is temporarily busy. Please try again shortly.",
          ...(retryAfterSeconds ? { retryAfterSeconds } : {}),
        });
        return;
      }

      res.status(statusCode).json({
        status: "api_error",
        code,
        error: "Live price research is temporarily unavailable.",
      });
    } finally {
      inFlight.delete(cacheKey);
    }
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    res.status(400).json({
      status: "invalid_request",
      error: err.message || "Malformed JSON request.",
    });
  });

  return app;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = createApp();
  app.listen(config.port, "0.0.0.0", () => {
    const safeStatus = getSafeConfigStatus();
    console.log(
      `CareGo universal cost-comparison backend listening on http://localhost:${config.port}`,
      JSON.stringify(safeStatus),
    );
  });
}
