import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { config } from "./config.ts";

export interface ClassificationStandardInfo {
  standard: string;
  scope: string;
  license: string;
  status: string;
}

export interface MedicalDepartmentRecord {
  departmentId: string;
  name: string;
  shortDescription: string;
  iconName: string;
  displayOrder: number;
  active: boolean;
  treatmentCount: number;
}

export interface TreatmentCatalogueEntry {
  treatmentId: string;
  treatmentName: string;
  departmentId: string;
  departmentName?: string;
  category: string;
  synonyms: string[];
  description: string;
  procedureType: string | null;
  standardClassification?: string | null;
  active: boolean;
}

interface RawCatalogueSeed {
  catalogueVersion: string;
  classificationStandards: ClassificationStandardInfo[];
  departments: Array<{
    departmentId: string;
    name: string;
    shortDescription: string;
    iconName: string;
    displayOrder: number;
    active: boolean;
  }>;
  treatments: Array<{
    treatmentId: string;
    treatmentName: string;
    departmentId: string;
    category: string;
    synonyms: string[];
    description: string;
    procedureType: string | null;
    standardClassification?: string | null;
    active: boolean;
  }>;
}

function loadSeedCatalogue(): RawCatalogueSeed {
  const seedUrl = new URL("../../shared/medicalCatalogue.json", import.meta.url);
  const raw = fs.readFileSync(seedUrl, "utf8");
  return JSON.parse(raw) as RawCatalogueSeed;
}

export class TreatmentCatalogueStore {
  private db: DatabaseSync;
  private catalogueVersion: string;
  private classificationStandards: ClassificationStandardInfo[];

  constructor(
    dbPath = path.resolve(path.dirname(config.cacheFilePath), "treatment-catalogue.sqlite"),
  ) {
    if (dbPath !== ":memory:") {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.initSchema();

    const seed = loadSeedCatalogue();
    this.catalogueVersion = seed.catalogueVersion;
    this.classificationStandards = seed.classificationStandards;
    this.seedFromJson(seed);
  }

  private initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS departments (
        department_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        short_description TEXT NOT NULL,
        icon_name TEXT NOT NULL,
        display_order INTEGER NOT NULL DEFAULT 100,
        active INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS treatment_catalogue (
        treatment_id TEXT PRIMARY KEY,
        treatment_name TEXT NOT NULL,
        department_id TEXT NOT NULL,
        category TEXT NOT NULL,
        synonyms_json TEXT NOT NULL DEFAULT '[]',
        description TEXT NOT NULL,
        procedure_type TEXT,
        standard_classification TEXT,
        active INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (department_id) REFERENCES departments(department_id)
      );

      CREATE INDEX IF NOT EXISTS idx_tc_dept_active
        ON treatment_catalogue (department_id, active);
    `);
  }

  private seedFromJson(seed: RawCatalogueSeed) {
    const upsertDept = this.db.prepare(`
      INSERT INTO departments (
        department_id, name, short_description, icon_name, display_order, active
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(department_id) DO UPDATE SET
        name = excluded.name,
        short_description = excluded.short_description,
        icon_name = excluded.icon_name,
        display_order = excluded.display_order,
        active = excluded.active
    `);

    const upsertTreatment = this.db.prepare(`
      INSERT INTO treatment_catalogue (
        treatment_id, treatment_name, department_id, category, synonyms_json,
        description, procedure_type, standard_classification, active, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(treatment_id) DO UPDATE SET
        treatment_name = excluded.treatment_name,
        department_id = excluded.department_id,
        category = excluded.category,
        synonyms_json = excluded.synonyms_json,
        description = excluded.description,
        procedure_type = excluded.procedure_type,
        standard_classification = excluded.standard_classification,
        active = excluded.active,
        updated_at = excluded.updated_at
    `);

    const now = new Date().toISOString();
    this.db.exec("BEGIN");
    try {
      for (const d of seed.departments) {
        upsertDept.run(
          d.departmentId,
          d.name,
          d.shortDescription,
          d.iconName,
          d.displayOrder,
          d.active ? 1 : 0,
        );
      }
      for (const t of seed.treatments) {
        upsertTreatment.run(
          t.treatmentId,
          t.treatmentName,
          t.departmentId,
          t.category,
          JSON.stringify(t.synonyms || []),
          t.description,
          t.procedureType,
          t.standardClassification || null,
          t.active ? 1 : 0,
          now,
        );
      }
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }

  /** Allows expanding or updating treatments in SQLite at runtime without frontend changes. */
  upsertTreatments(entries: TreatmentCatalogueEntry[]): number {
    const stmt = this.db.prepare(`
      INSERT INTO treatment_catalogue (
        treatment_id, treatment_name, department_id, category, synonyms_json,
        description, procedure_type, standard_classification, active, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(treatment_id) DO UPDATE SET
        treatment_name = excluded.treatment_name,
        department_id = excluded.department_id,
        category = excluded.category,
        synonyms_json = excluded.synonyms_json,
        description = excluded.description,
        procedure_type = excluded.procedure_type,
        standard_classification = excluded.standard_classification,
        active = excluded.active,
        updated_at = excluded.updated_at
    `);
    const now = new Date().toISOString();
    this.db.exec("BEGIN");
    try {
      for (const entry of entries) {
        stmt.run(
          entry.treatmentId,
          entry.treatmentName,
          entry.departmentId,
          entry.category,
          JSON.stringify(entry.synonyms || []),
          entry.description,
          entry.procedureType,
          entry.standardClassification || null,
          entry.active === false ? 0 : 1,
          now,
        );
      }
      this.db.exec("COMMIT");
      return entries.length;
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }

  getClassificationInfo() {
    return {
      catalogueVersion: this.catalogueVersion,
      classificationStandards: this.classificationStandards,
      extensible: true,
      storageEngine: "sqlite",
    };
  }

  listDepartments(includeInactive = false): MedicalDepartmentRecord[] {
    const whereClause = includeInactive ? "" : "WHERE d.active = 1";
    const rows = this.db
      .prepare(
        `SELECT d.department_id, d.name, d.short_description, d.icon_name, d.display_order, d.active,
                COUNT(tc.treatment_id) AS treatment_count
         FROM departments d
         LEFT JOIN treatment_catalogue tc
           ON tc.department_id = d.department_id AND tc.active = 1
         ${whereClause}
         GROUP BY d.department_id
         ORDER BY d.display_order ASC, d.name ASC`,
      )
      .all() as Array<{
      department_id: string;
      name: string;
      short_description: string;
      icon_name: string;
      display_order: number;
      active: number;
      treatment_count: number;
    }>;

    return rows.map((r) => ({
      departmentId: r.department_id,
      name: r.name,
      shortDescription: r.short_description,
      iconName: r.icon_name,
      displayOrder: r.display_order,
      active: Boolean(r.active),
      treatmentCount: Number(r.treatment_count || 0),
    }));
  }

  getDepartmentById(departmentId: string): MedicalDepartmentRecord | null {
    const all = this.listDepartments(true);
    return all.find((d) => d.departmentId === departmentId) ?? null;
  }

  private mapRow(r: {
    treatment_id: string;
    treatment_name: string;
    department_id: string;
    department_name: string;
    category: string;
    synonyms_json: string;
    description: string;
    procedure_type: string | null;
    standard_classification: string | null;
    active: number;
  }): TreatmentCatalogueEntry {
    let synonyms: string[] = [];
    try {
      synonyms = JSON.parse(r.synonyms_json) as string[];
    } catch {
      synonyms = [];
    }
    return {
      treatmentId: r.treatment_id,
      treatmentName: r.treatment_name,
      departmentId: r.department_id,
      departmentName: r.department_name,
      category: r.category,
      synonyms,
      description: r.description,
      procedureType: r.procedure_type,
      standardClassification: r.standard_classification,
      active: Boolean(r.active),
    };
  }

  listAllTreatments(activeOnly = true): TreatmentCatalogueEntry[] {
    const whereClause = activeOnly ? "WHERE tc.active = 1" : "";
    const rows = this.db
      .prepare(
        `SELECT tc.*, d.name AS department_name
         FROM treatment_catalogue tc
         JOIN departments d ON d.department_id = tc.department_id
         ${whereClause}
         ORDER BY d.display_order ASC, tc.treatment_name ASC`,
      )
      .all() as Array<Parameters<TreatmentCatalogueStore["mapRow"]>[0]>;
    return rows.map((r) => this.mapRow(r));
  }

  searchCatalogue(params: {
    departmentId?: string;
    q?: string;
    limit?: number;
  }): {
    entries: TreatmentCatalogueEntry[];
    crossDepartmentSuggestion: TreatmentCatalogueEntry | null;
    totalEntries: number;
  } {
    const allActive = this.listAllTreatments(true);
    const deptId = params.departmentId?.trim() || undefined;
    const query = params.q?.trim().toLowerCase() || "";
    const limit = Math.min(Math.max(params.limit ?? 200, 1), 500);

    const scoreMatch = (entry: TreatmentCatalogueEntry, q: string): number => {
      if (!q) return 1;
      const name = entry.treatmentName.toLowerCase();
      const syns = entry.synonyms.map((s) => s.toLowerCase());
      const desc = entry.description.toLowerCase();
      const cat = entry.category.toLowerCase();

      if (name === q) return 100;
      if (syns.some((s) => s === q)) return 90;
      if (name.startsWith(q)) return 70;
      if (syns.some((s) => s.startsWith(q))) return 60;
      if (name.includes(q)) return 50;
      if (syns.some((s) => s.includes(q))) return 40;
      if (cat.includes(q) || desc.includes(q)) return 20;
      return 0;
    };

    const scopedPool =
      deptId && deptId !== "other-not-sure"
        ? allActive.filter((e) => e.departmentId === deptId)
        : allActive;

    const matched = scopedPool
      .map((entry) => ({ entry, score: scoreMatch(entry, query) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.entry.treatmentName.localeCompare(b.entry.treatmentName))
      .slice(0, limit)
      .map((x) => x.entry);

    let crossDepartmentSuggestion: TreatmentCatalogueEntry | null = null;
    if (query.length >= 2 && deptId && deptId !== "other-not-sure" && matched.length === 0) {
      const otherMatches = allActive
        .filter((e) => e.departmentId !== deptId)
        .map((entry) => ({ entry, score: scoreMatch(entry, query) }))
        .filter((x) => x.score >= 40)
        .sort((a, b) => b.score - a.score || a.entry.treatmentName.localeCompare(b.entry.treatmentName));
      crossDepartmentSuggestion = otherMatches[0]?.entry ?? null;
    }

    return {
      entries: matched,
      crossDepartmentSuggestion,
      totalEntries: allActive.length,
    };
  }
}
