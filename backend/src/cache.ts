import fs from "node:fs";
import path from "node:path";
import { config } from "./config.ts";
import type { ValidatedResearchResponse } from "./schemas.ts";

interface CacheEntry {
  storedAtMs: number;
  ttlMs: number;
  data: ValidatedResearchResponse;
}

export interface CacheKeyParts {
  treatment: string;
  condition?: string;
  homeCountryCode: string;
  destinationCountryCode: string;
  currency: string;
  searchScope?: string;
}

export class ResearchCache {
  private successful = new Map<string, CacheEntry>();
  private incomplete = new Map<string, CacheEntry>();
  private successTtlMs: number;
  private incompleteTtlMs: number;
  private persistToDisk: boolean;

  constructor(ttlHours = config.cacheTtlHours, persistToDisk = true, incompleteTtlHours = 2) {
    this.successTtlMs = ttlHours * 60 * 60 * 1000;
    this.incompleteTtlMs = incompleteTtlHours * 60 * 60 * 1000;
    this.persistToDisk = persistToDisk;
    if (this.persistToDisk) {
      this.loadFromDisk();
    }
  }

  static buildKey(parts: CacheKeyParts): string {
    const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
    return [
      norm(parts.treatment),
      norm(parts.condition || ""),
      norm(parts.homeCountryCode),
      norm(parts.destinationCountryCode),
      norm(parts.currency),
    ].join("|");
  }

  get(key: string): ValidatedResearchResponse | null {
    const now = Date.now();
    const successEntry = this.successful.get(key);
    if (successEntry) {
      if (now - successEntry.storedAtMs <= successEntry.ttlMs) {
        return successEntry.data;
      }
      this.successful.delete(key);
      this.saveToDisk();
    }

    const incompleteEntry = this.incomplete.get(key);
    if (incompleteEntry) {
      if (now - incompleteEntry.storedAtMs <= incompleteEntry.ttlMs) {
        return incompleteEntry.data;
      }
      this.incomplete.delete(key);
      this.saveToDisk();
    }

    return null;
  }

  set(key: string, data: ValidatedResearchResponse): void {
    // Clarification responses are immediate deterministic prompts and don't need disk cache bloat,
    // while successful vs partial/no_pricing_found are stored in separate maps with distinct TTLs.
    if (data.status === "clarification_required") return;

    const now = Date.now();
    if (data.status === "success") {
      this.incomplete.delete(key);
      this.successful.set(key, { storedAtMs: now, ttlMs: this.successTtlMs, data });
    } else {
      this.incomplete.set(key, { storedAtMs: now, ttlMs: this.incompleteTtlMs, data });
    }

    if (this.persistToDisk) {
      this.saveToDisk();
    }
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(config.cacheFilePath)) return;
      const raw = fs.readFileSync(config.cacheFilePath, "utf8");
      const parsed = JSON.parse(raw) as {
        successful?: Record<string, CacheEntry>;
        incomplete?: Record<string, CacheEntry>;
      };
      const now = Date.now();

      if (parsed.successful) {
        for (const [k, v] of Object.entries(parsed.successful)) {
          if (v && typeof v.storedAtMs === "number" && now - v.storedAtMs <= (v.ttlMs || this.successTtlMs)) {
            this.successful.set(k, { ...v, ttlMs: v.ttlMs || this.successTtlMs });
          }
        }
      }
      if (parsed.incomplete) {
        for (const [k, v] of Object.entries(parsed.incomplete)) {
          if (v && typeof v.storedAtMs === "number" && now - v.storedAtMs <= (v.ttlMs || this.incompleteTtlMs)) {
            this.incomplete.set(k, { ...v, ttlMs: v.ttlMs || this.incompleteTtlMs });
          }
        }
      }
    } catch {
      // Ignore corrupt cache files and rebuild cleanly
    }
  }

  private saveToDisk(): void {
    try {
      fs.mkdirSync(path.dirname(config.cacheFilePath), { recursive: true });
      const payload = {
        successful: Object.fromEntries(this.successful.entries()),
        incomplete: Object.fromEntries(this.incomplete.entries()),
      };
      fs.writeFileSync(config.cacheFilePath, JSON.stringify(payload, null, 2), "utf8");
    } catch {
      // Non-fatal
    }
  }
}
