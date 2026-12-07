export interface ClassificationStandardInfo {
  standard: string;
  scope: string;
  license: string;
  status: string;
}

export interface MedicalDepartment {
  departmentId: string;
  name: string;
  shortDescription: string;
  iconName: string;
  displayOrder: number;
  active: boolean;
  treatmentCount?: number;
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

function scoreEntry(entry: TreatmentCatalogueEntry, q: string): number {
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
}

export function searchCatalogueEntries(
  entries: TreatmentCatalogueEntry[],
  {
    departmentId,
    query = "",
    limit = 200,
  }: {
    departmentId?: string | null;
    query?: string;
    limit?: number;
  } = {},
): TreatmentCatalogueEntry[] {
  const q = query.trim().toLowerCase();
  const scoped =
    departmentId && departmentId !== "other-not-sure"
      ? entries.filter((e) => e.active && e.departmentId === departmentId)
      : entries.filter((e) => e.active);

  if (!q) {
    return scoped.slice(0, limit);
  }

  return scoped
    .map((entry) => ({ entry, score: scoreEntry(entry, q) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.treatmentName.localeCompare(b.entry.treatmentName))
    .slice(0, limit)
    .map((item) => item.entry);
}

export function resolveSelectedCatalogueEntry(
  entries: TreatmentCatalogueEntry[],
  query: string,
  departmentId?: string | null,
): TreatmentCatalogueEntry | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;

  const active = entries.filter((e) => e.active);
  const exactInDept = departmentId
    ? active.find(
        (e) =>
          e.departmentId === departmentId &&
          (e.treatmentName.toLowerCase() === q ||
            e.synonyms.some((s) => s.toLowerCase() === q)),
      )
    : undefined;
  if (exactInDept) return exactInDept;

  return (
    active.find(
      (e) =>
        e.treatmentName.toLowerCase() === q ||
        e.synonyms.some((s) => s.toLowerCase() === q),
    ) || null
  );
}

export function findCrossDepartmentMatch(
  entries: TreatmentCatalogueEntry[],
  query: string,
  currentDepartmentId?: string | null,
): TreatmentCatalogueEntry | null {
  const q = query.trim().toLowerCase();
  if (q.length < 2 || !currentDepartmentId || currentDepartmentId === "other-not-sure") {
    return null;
  }

  const inCurrentDept = searchCatalogueEntries(entries, {
    departmentId: currentDepartmentId,
    query: q,
    limit: 1,
  });
  if (inCurrentDept.length > 0) return null;

  const otherBest = entries
    .filter((e) => e.active && e.departmentId !== currentDepartmentId)
    .map((entry) => ({ entry, score: scoreEntry(entry, q) }))
    .filter((x) => x.score >= 40)
    .sort((a, b) => b.score - a.score || a.entry.treatmentName.localeCompare(b.entry.treatmentName));

  return otherBest[0]?.entry ?? null;
}

export function findDepartmentByInput(
  departments: MedicalDepartment[],
  input: string,
): MedicalDepartment | undefined {
  const q = input.trim().toLowerCase();
  if (!q) return undefined;
  return departments.find(
    (d) => d.departmentId.toLowerCase() === q || d.name.toLowerCase() === q,
  );
}
