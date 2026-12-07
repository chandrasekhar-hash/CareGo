import { z } from "zod";

export const ResearchRequestSchema = z
  .object({
    treatment: z
      .string()
      .trim()
      .min(2, "Treatment or condition name must be at least 2 characters.")
      .max(140, "Treatment or condition name must be under 140 characters."),
    condition: z
      .string()
      .trim()
      .max(140, "Condition name must be under 140 characters.")
      .optional()
      .default(""),
    homeCountry: z
      .string()
      .trim()
      .min(2, "Home country is required.")
      .max(100, "Home country name is too long."),
    homeCountryCode: z.string().trim().min(2).max(4).optional(),
    destinationCountry: z
      .string()
      .trim()
      .min(2, "Destination country name is too short.")
      .max(100, "Destination country name is too long.")
      .optional()
      .default("India"),
    destinationCountryCode: z.string().trim().min(2).max(4).optional(),
    currency: z.string().trim().min(3).max(6).optional(),
    homeCurrency: z.string().trim().min(3).max(6).optional(),
    departmentId: z.string().trim().max(80).optional(),
    departmentName: z.string().trim().max(120).optional(),
    treatmentId: z.string().trim().max(100).optional(),
    isCustomQuery: z.boolean().optional().default(false),
    searchScope: z.string().trim().max(40).optional().default("universal_v1"),
    forceRefresh: z.boolean().optional().default(false),
  })
  .strict();

export type ResearchRequest = z.infer<typeof ResearchRequestSchema>;

export const PricingCategorySchema = z.enum([
  "Official published hospital package",
  "Advertised starting price",
  "Third-party reported price",
  "General market estimate",
]);

export const SourceTierSchema = z.enum([
  "Tier 1 - Official / Government",
  "Tier 2 - Healthcare Research / Institution",
  "Tier 3 - Reputable Medical Directory",
]);

export const EvidenceQualitySchema = z.enum(["high", "medium", "low"]);

export const EstimateLabelSchema = z.enum([
  "Indicative estimate",
  "Limited evidence",
  "Broad market estimate",
  "Insufficient information",
]);

export const ConfidenceLevelSchema = z.enum(["high", "medium", "low", "none"]);

export const SourceItemSchema = z.object({
  sourceName: z.string().trim().min(1).max(160),
  hospitalOrPublisher: z.string().trim().min(1).max(160),
  country: z.string().trim().min(1).max(100),
  city: z.string().trim().max(80).nullable(),
  treatmentName: z.string().trim().min(1).max(140),
  url: z.string().url(),
  priceMinimum: z.number().nonnegative().nullable(),
  priceMaximum: z.number().nonnegative().nullable(),
  currency: z.string().trim().min(3).max(6).nullable(),
  pricingType: PricingCategorySchema,
  sourceTier: SourceTierSchema,
  evidenceQuality: EvidenceQualitySchema,
  isCurrent: z.boolean(),
  verificationStatus: z.enum(["evidence_backed", "unverified"]),
  publicationDate: z.string().trim().max(60).nullable(),
  dateAccessed: z.string().trim().min(4).max(40),
  inclusions: z.array(z.string().trim().max(240)).max(8),
  exclusions: z.array(z.string().trim().max(240)).max(8),
  notes: z.string().trim().max(400).nullable(),
});

export const CountryComparisonSideSchema = z.object({
  country: z.string().trim().min(1),
  countryCode: z.string().trim().min(2).max(4),
  currency: z.string().trim().min(3).max(6).nullable(),
  minimum: z.number().nonnegative().nullable(),
  maximum: z.number().nonnegative().nullable(),
  status: z.enum(["estimated", "unavailable"]),
  estimateLabel: EstimateLabelSchema,
  confidence: ConfidenceLevelSchema,
  usefulSourcesCount: z.number().int().nonnegative(),
  outliersFlagged: z.number().int().nonnegative(),
  estimationNotes: z.array(z.string().trim().max(350)).max(8),
  unavailableReason: z.string().trim().max(400).nullable(),
  pricingScope: z.string().trim().max(300),
  sources: z.array(SourceItemSchema).max(8),
  convertedToHomeCurrency: z
    .object({
      currency: z.string(),
      minimum: z.number(),
      maximum: z.number(),
      fxRate: z.number(),
      fxSourceName: z.string(),
      fxSourceUrl: z.string(),
      fxAsOfDate: z.string(),
    })
    .nullable()
    .optional(),
});

export const TreatmentPathwayItemSchema = z.object({
  pathwayName: z.string().trim().min(1).max(140),
  clinicalScope: z.string().trim().max(240),
  homeCountryRange: z.string().trim().max(120).nullable(),
  destinationCountryRange: z.string().trim().max(120).nullable(),
  notes: z.string().trim().max(300).nullable(),
});

export const ResearchResponseSchema = z.object({
  status: z.enum(["success", "partial", "no_pricing_found", "clarification_required"]),
  countries: z.object({
    home: z.object({
      countryCode: z.string(),
      countryName: z.string(),
      currencyCode: z.string(),
    }),
    destination: z.object({
      countryCode: z.string(),
      countryName: z.string(),
      currencyCode: z.string(),
    }),
  }),
  treatment: z.object({
    name: z.string().trim().min(1),
    submittedQuery: z.string().trim().min(1).optional(),
    condition: z.string().trim(),
    specialty: z.string().trim().min(1),
    entryKind: z.enum(["procedure", "condition", "ambiguous"]),
    clarificationNeeded: z.boolean(),
    clarificationNote: z.string().trim().max(500).nullable(),
    clarificationOptions: z.array(z.string().trim().max(120)).max(6),
    pathways: z.array(TreatmentPathwayItemSchema).max(6),
  }),
  comparison: z.object({
    homeCountry: CountryComparisonSideSchema,
    destinationCountry: CountryComparisonSideSchema,
  }),
  comparability: z.object({
    status: z.enum([
      "comparable",
      "partially_comparable",
      "not_comparable",
      "insufficient_evidence",
    ]),
    notes: z.array(z.string().trim().max(350)).max(8),
  }),
  potentialDifference: z
    .object({
      currency: z.string(),
      minDifference: z.number(),
      maxDifference: z.number(),
      fxConversion: z
        .object({
          fromCurrency: z.string(),
          toCurrency: z.string(),
          rate: z.number(),
          sourceName: z.string(),
          sourceUrl: z.string(),
          asOfDate: z.string(),
        })
        .nullable(),
    })
    .nullable(),
  potentialSavingsPercentage: z
    .object({
      minPercent: z.number(),
      maxPercent: z.number(),
    })
    .nullable(),
  costFactors: z.array(z.string().trim().max(240)).max(10),
  searchMeta: z.object({
    generatedQueries: z.array(z.string()).max(12),
    executedQueries: z.array(z.string()).max(16),
    searchScope: z.string(),
    stagesCompleted: z.array(z.string()),
    latencyMs: z.number().nonnegative().optional(),
  }),
  disclaimer: z.string().trim().min(1),
  researchDate: z.string().trim().min(1),
  cacheInfo: z
    .object({
      cached: z.boolean(),
      cacheKey: z.string(),
      ttlHours: z.number(),
    })
    .optional(),
});

export type ValidatedResearchResponse = z.infer<typeof ResearchResponseSchema>;
export type SourceItem = z.infer<typeof SourceItemSchema>;
export type TreatmentPathwayItem = z.infer<typeof TreatmentPathwayItemSchema>;

export const CAREGO_ESTIMATE_DISCLAIMER =
  "These figures are indicative treatment cost estimates based on available published information. Actual costs may vary depending on the hospital, doctor, diagnosis, procedure complexity, implants, medicines, room category and length of stay. Final quotations must be obtained directly from the hospital.";
