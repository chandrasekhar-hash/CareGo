import rawSeed from "../../../shared/medicalCatalogue.json";
import type {
  ClassificationStandardInfo,
  MedicalDepartment,
  TreatmentCatalogueEntry,
} from "./treatmentCatalogue";

const typedSeed = rawSeed as {
  catalogueVersion: string;
  classificationStandards: ClassificationStandardInfo[];
  departments: MedicalDepartment[];
  treatments: TreatmentCatalogueEntry[];
};

const countsByDept = new Map<string, number>();
for (const t of typedSeed.treatments) {
  if (t.active) {
    countsByDept.set(t.departmentId, (countsByDept.get(t.departmentId) || 0) + 1);
  }
}

const deptNameById = new Map<string, string>(
  typedSeed.departments.map((d) => [d.departmentId, d.name]),
);

export const SEED_DEPARTMENTS: MedicalDepartment[] = typedSeed.departments
  .filter((d) => d.active)
  .map((d) => ({
    ...d,
    treatmentCount: countsByDept.get(d.departmentId) || 0,
  }));

export const SEED_TREATMENTS: TreatmentCatalogueEntry[] = typedSeed.treatments
  .filter((t) => t.active)
  .map((t) => ({
    ...t,
    departmentName: deptNameById.get(t.departmentId) || t.departmentId,
  }));

export const SEED_CLASSIFICATION_STANDARDS: ClassificationStandardInfo[] =
  typedSeed.classificationStandards;
