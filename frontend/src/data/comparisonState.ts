export const POPULAR_TREATMENT_SEARCHES = [
  "Heart Bypass Surgery",
  "Knee Replacement",
  "IVF Treatment",
  "Cancer Treatment",
  "Dental Implants",
  "Hip Replacement",
] as const;

export const DEPARTMENT_DISCOVERY_PROMPT =
  "Which medical department are you exploring?";

export const DEPARTMENT_DISCOVERY_INTRO =
  "Choose a medical department, then explore conditions, treatments and procedures to compare indicative costs across countries.";

export const TREATMENT_SEARCH_PLACEHOLDER =
  "Search any condition, treatment or procedure...";

export const TREATMENT_VALIDATION_MESSAGE =
  "Please enter a condition, treatment or procedure to continue.";

export const CUSTOM_TREATMENT_LISTBOX_MESSAGE =
  "Not in our suggested list? You can still search for it.";

export const CUSTOM_TREATMENT_HELPER_MESSAGE =
  "Your treatment isn't in our suggested list. You can still continue with your search.";

export const EMPTY_COMPARISON_HEADING =
  "Understand your treatment options and compare estimated costs.";

export const EMPTY_COMPARISON_BODY =
  "Search for a condition, treatment or procedure to explore indicative costs in your home country and India.";

export const COST_ESTIMATE_VISIBLE_NOTICE =
  "All prices shown are indicative estimates based on available published information. They are not exact prices or confirmed hospital quotations.";

export const COST_ESTIMATE_DISCLAIMER =
  "Actual treatment costs may vary depending on the hospital, doctor, diagnosis, procedure complexity, implants, medicines, room category and length of stay. Final treatment costs must be confirmed directly with the hospital.";

export const COST_ESTIMATE_ACTION_LABEL = "Get Estimated Treatment Cost";
export const INDICATIVE_RANGE_LABEL = "Indicative Estimated Range";
export const POTENTIAL_DIFFERENCE_LABEL = "Potential Estimated Difference";

export interface SavedComparisonSnapshot<TData = unknown> {
  departmentId?: string;
  departmentName?: string;
  treatmentQuery: string;
  homeCountry: string;
  destinationCountry: string;
  currency: string;
  results: TData;
  savedAt: string;
}

export interface InitialComparisonStateOptions<TData = unknown> {
  defaultTreatmentName?: string;
  defaultTreatmentLabel?: string;
  search?: string;
  historySnapshot?: SavedComparisonSnapshot<TData> | null;
}

export function resolveInitialComparisonState<TData = unknown>({
  defaultTreatmentName,
  defaultTreatmentLabel,
  search = "",
  historySnapshot = null,
}: InitialComparisonStateOptions<TData>): {
  departmentId: string;
  departmentName: string;
  homeCountry: string;
  destinationCountry: string;
  currency: string;
  treatmentQuery: string;
  restoredResults: TData | null;
} {
  const params = new URLSearchParams(search);
  const urlDept = params.get("dept")?.trim() || "";
  const urlTreatment = params.get("treatment")?.trim() || "";
  const urlHome = params.get("home")?.trim() || "";
  const urlDest = params.get("dest")?.trim() || "";
  const urlCurrency = params.get("currency")?.trim().toUpperCase() || "";

  if (
    historySnapshot &&
    historySnapshot.treatmentQuery.trim() &&
    (!urlTreatment ||
      urlTreatment.toLowerCase() === historySnapshot.treatmentQuery.trim().toLowerCase())
  ) {
    return {
      departmentId: historySnapshot.departmentId || urlDept || "",
      departmentName: historySnapshot.departmentName || "",
      homeCountry: historySnapshot.homeCountry || urlHome || "United Kingdom",
      destinationCountry: historySnapshot.destinationCountry || urlDest || "India",
      currency: historySnapshot.currency || urlCurrency || "GBP",
      treatmentQuery: historySnapshot.treatmentQuery,
      restoredResults: historySnapshot.results ?? null,
    };
  }

  if (urlTreatment || urlDept) {
    return {
      departmentId: urlDept,
      departmentName: "",
      homeCountry: urlHome || "United Kingdom",
      destinationCountry: urlDest || "India",
      currency: urlCurrency || "GBP",
      treatmentQuery: urlTreatment,
      restoredResults: null,
    };
  }

  if (defaultTreatmentName || defaultTreatmentLabel) {
    return {
      departmentId: "",
      departmentName: "",
      homeCountry: "United Kingdom",
      destinationCountry: "India",
      currency: "GBP",
      treatmentQuery: defaultTreatmentName || defaultTreatmentLabel || "",
      restoredResults: null,
    };
  }

  return {
    departmentId: "",
    departmentName: "",
    homeCountry: "United Kingdom",
    destinationCountry: "India",
    currency: "GBP",
    treatmentQuery: "",
    restoredResults: null,
  };
}

export function validateTreatmentQuery(treatmentQuery: string): string | null {
  return treatmentQuery.trim().length === 0 ? TREATMENT_VALIDATION_MESSAGE : null;
}

export function doesResultMatchSelection(
  result: {
    submittedQuery?: string | null;
    normalizedName?: string | null;
    homeCountry: string;
    destinationCountry: string;
    homeCurrency: string;
  },
  current: {
    treatmentQuery: string;
    homeCountry: string;
    destinationCountry: string;
    currency: string;
  },
): boolean {
  const activeQuery = current.treatmentQuery.trim().toLowerCase();
  if (!activeQuery) return false;

  const resultQuery = (result.submittedQuery || result.normalizedName || "").trim().toLowerCase();
  const normalizedName = (result.normalizedName || "").trim().toLowerCase();
  const treatmentMatches =
    activeQuery === resultQuery || activeQuery === normalizedName;

  if (!treatmentMatches) return false;

  const homeMatches =
    result.homeCountry.trim().toLowerCase() === current.homeCountry.trim().toLowerCase();
  const destMatches =
    result.destinationCountry.trim().toLowerCase() ===
    current.destinationCountry.trim().toLowerCase();
  const currencyMatches =
    !current.currency.trim() ||
    result.homeCurrency.trim().toUpperCase() === current.currency.trim().toUpperCase();

  return homeMatches && destMatches && currencyMatches;
}
