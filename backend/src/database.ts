import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { config } from "./config.ts";
import type { ResolvedCountry } from "./countries.ts";
import type { NormalizedTreatment } from "./treatmentNormalizer.ts";
import type { ValidatedResearchResponse } from "./schemas.ts";

export interface CountryEntity {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  aliases: string[];
  languages: string[];
  updatedAt: string;
}

export interface TreatmentEntity {
  treatmentId: string;
  canonicalName: string;
  condition: string;
  specialty: string;
  procedureType: string;
  aliases: string[];
  description: string;
  updatedAt: string;
}

export interface PriceResearchRecord {
  researchId: string;
  treatmentId: string;
  treatment: string;
  homeCountry: string;
  homeCountryCode: string;
  destinationCountry: string;
  destinationCountryCode: string;
  currency: string;
  searchScope: string;
  researchDate: string;
  status: ValidatedResearchResponse["status"];
  comparabilityStatus: ValidatedResearchResponse["comparability"]["status"];
  executedQueries: string[];
}

export interface PriceEvidenceRecord {
  evidenceId: string;
  researchId: string;
  sourceName: string;
  sourceUrl: string;
  country: string;
  city: string | null;
  treatment: string;
  minimumPrice: number | null;
  maximumPrice: number | null;
  currency: string | null;
  pricingType: string;
  sourceTier: string;
  evidenceQuality: string;
  inclusions: string[];
  exclusions: string[];
  publicationDate: string | null;
  accessedAt: string;
  isCurrent: boolean;
  verificationStatus: "evidence_backed" | "unverified";
}

interface KnowledgeStoreState {
  countries: Record<string, CountryEntity>;
  treatments: Record<string, TreatmentEntity>;
  successfulResearch: PriceResearchRecord[];
  incompleteOrFailedResearch: PriceResearchRecord[];
  priceEvidence: PriceEvidenceRecord[];
}

function slugifyId(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export class DynamicKnowledgeStore {
  private state: KnowledgeStoreState = {
    countries: {},
    treatments: {},
    successfulResearch: [],
    incompleteOrFailedResearch: [],
    priceEvidence: [],
  };
  private filePath: string;
  private persistToDisk: boolean;

  constructor(
    filePath = path.resolve(path.dirname(config.cacheFilePath), "knowledge-store.json"),
    persistToDisk = true,
  ) {
    this.filePath = filePath;
    this.persistToDisk = persistToDisk;
    if (this.persistToDisk) {
      this.load();
    }
  }

  upsertCountry(country: ResolvedCountry): CountryEntity {
    const now = new Date().toISOString();
    const entity: CountryEntity = {
      countryCode: country.countryCode,
      countryName: country.countryName,
      currencyCode: country.currencyCode,
      aliases: country.aliases.slice(0, 12),
      languages: country.languages,
      updatedAt: now,
    };
    this.state.countries[country.countryCode] = entity;
    this.save();
    return entity;
  }

  upsertTreatment(treatment: NormalizedTreatment): TreatmentEntity {
    const now = new Date().toISOString();
    const treatmentId = slugifyId(treatment.canonicalName) || "treatment";
    const existing = this.state.treatments[treatmentId];
    const mergedAliases = Array.from(
      new Set([...(existing?.aliases || []), treatment.rawQuery, ...treatment.searchSynonyms]),
    ).slice(0, 16);

    const entity: TreatmentEntity = {
      treatmentId,
      canonicalName: treatment.canonicalName,
      condition: treatment.condition,
      specialty: treatment.specialty,
      procedureType: treatment.entryKind,
      aliases: mergedAliases,
      description:
        treatment.clarificationNote ||
        `Dynamic treatment entity for ${treatment.canonicalName} (${treatment.specialty}).`,
      updatedAt: now,
    };
    this.state.treatments[treatmentId] = entity;
    this.save();
    return entity;
  }

  recordResearchOutcome(
    home: ResolvedCountry,
    destination: ResolvedCountry,
    treatment: NormalizedTreatment,
    currency: string,
    searchScope: string,
    result: ValidatedResearchResponse,
    executedQueries: string[],
  ): string {
    this.upsertCountry(home);
    this.upsertCountry(destination);
    const treatmentEntity = this.upsertTreatment(treatment);

    const researchId = crypto.randomUUID();
    const record: PriceResearchRecord = {
      researchId,
      treatmentId: treatmentEntity.treatmentId,
      treatment: result.treatment.name,
      homeCountry: home.countryName,
      homeCountryCode: home.countryCode,
      destinationCountry: destination.countryName,
      destinationCountryCode: destination.countryCode,
      currency,
      searchScope,
      researchDate: result.researchDate,
      status: result.status,
      comparabilityStatus: result.comparability.status,
      executedQueries: executedQueries.slice(0, 12),
    };

    if (result.status === "success") {
      this.state.successfulResearch.unshift(record);
      this.state.successfulResearch = this.state.successfulResearch.slice(0, 200);
    } else {
      this.state.incompleteOrFailedResearch.unshift(record);
      this.state.incompleteOrFailedResearch = this.state.incompleteOrFailedResearch.slice(0, 200);
    }

    const sides = [result.comparison.homeCountry, result.comparison.destinationCountry];
    for (const side of sides) {
      for (const src of side.sources) {
        this.state.priceEvidence.unshift({
          evidenceId: crypto.randomUUID(),
          researchId,
          sourceName: src.sourceName,
          sourceUrl: src.url,
          country: side.country,
          city: src.city,
          treatment: result.treatment.name,
          minimumPrice: src.priceMinimum,
          maximumPrice: src.priceMaximum,
          currency: src.currency,
          pricingType: src.pricingType,
          sourceTier: src.sourceTier,
          evidenceQuality: src.evidenceQuality,
          inclusions: src.inclusions,
          exclusions: src.exclusions,
          publicationDate: src.publicationDate,
          accessedAt: src.dateAccessed,
          isCurrent: src.isCurrent,
          verificationStatus: src.verificationStatus,
        });
      }
    }
    this.state.priceEvidence = this.state.priceEvidence.slice(0, 1000);
    this.save();
    return researchId;
  }

  getSummaryStats() {
    return {
      countriesCount: Object.keys(this.state.countries).length,
      treatmentsCount: Object.keys(this.state.treatments).length,
      successfulResearchCount: this.state.successfulResearch.length,
      incompleteOrFailedCount: this.state.incompleteOrFailedResearch.length,
      evidenceCount: this.state.priceEvidence.length,
    };
  }

  private load() {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = fs.readFileSync(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<KnowledgeStoreState>;
      this.state = {
        countries: parsed.countries || {},
        treatments: parsed.treatments || {},
        successfulResearch: Array.isArray(parsed.successfulResearch) ? parsed.successfulResearch : [],
        incompleteOrFailedResearch: Array.isArray(parsed.incompleteOrFailedResearch)
          ? parsed.incompleteOrFailedResearch
          : [],
        priceEvidence: Array.isArray(parsed.priceEvidence) ? parsed.priceEvidence : [],
      };
    } catch {
      // Ignore corrupt store and start clean
    }
  }

  private save() {
    if (!this.persistToDisk) return;
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), "utf8");
    } catch {
      // Non-fatal
    }
  }
}
