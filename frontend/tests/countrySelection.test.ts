import fs from "node:fs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { filterComboboxOptions, type ComboboxOption } from "../src/data/comboboxFilter.ts";
import {
  COST_ESTIMATE_ACTION_LABEL,
  COST_ESTIMATE_DISCLAIMER,
  COST_ESTIMATE_VISIBLE_NOTICE,
  CUSTOM_TREATMENT_HELPER_MESSAGE,
  CUSTOM_TREATMENT_LISTBOX_MESSAGE,
  DEPARTMENT_DISCOVERY_PROMPT,
  EMPTY_COMPARISON_BODY,
  EMPTY_COMPARISON_HEADING,
  INDICATIVE_RANGE_LABEL,
  POPULAR_TREATMENT_SEARCHES,
  POTENTIAL_DIFFERENCE_LABEL,
  TREATMENT_SEARCH_PLACEHOLDER,
  TREATMENT_VALIDATION_MESSAGE,
  doesResultMatchSelection,
  resolveInitialComparisonState,
  validateTreatmentQuery,
} from "../src/data/comparisonState.ts";
import {
  findCrossDepartmentMatch,
  findDepartmentByInput,
  resolveSelectedCatalogueEntry,
  searchCatalogueEntries,
  type MedicalDepartment,
  type TreatmentCatalogueEntry,
} from "../src/data/treatmentCatalogue.ts";
import {
  ALL_ISO_CURRENCIES,
  WORLD_COUNTRIES,
  findCountry,
  mergeCountries,
} from "../src/data/countries.ts";
import { getCostEntry } from "../src/data/pricing.ts";

describe("Frontend worldwide country selection & pricing isolation", () => {
  it("loads complete ISO 3166-1 country dataset with codes, flags, and currencies", () => {
    assert.ok(WORLD_COUNTRIES.length >= 245, `Expected 245+ ISO entries, got ${WORLD_COUNTRIES.length}`);
    assert.ok(ALL_ISO_CURRENCIES.length >= 100);

    const names = [
      "India",
      "United Kingdom",
      "United States",
      "United Arab Emirates",
      "Australia",
      "Canada",
      "Germany",
      "France",
      "Japan",
      "Singapore",
      "Nepal",
      "Bangladesh",
      "Nigeria",
      "South Africa",
      "Saudi Arabia",
      "Qatar",
      "New Zealand",
      "Brazil",
    ];

    for (const n of names) {
      const hit = findCountry(WORLD_COUNTRIES, n);
      assert.ok(hit, `Missing ${n}`);
      assert.equal(hit.cca2.length, 2);
      assert.equal(hit.cca3.length, 3);
      assert.ok(hit.flag.length > 0, `Missing flag emoji for ${n}`);
      assert.ok(hit.currencyCode.length === 3);
    }

    assert.equal(findCountry(WORLD_COUNTRIES, "uk")?.cca2, "GB");
    assert.equal(findCountry(WORLD_COUNTRIES, "usa")?.cca2, "US");
    assert.equal(findCountry(WORLD_COUNTRIES, "uae")?.cca2, "AE");
    assert.equal(findCountry(WORLD_COUNTRIES, "IND")?.countryName, "India");
    assert.equal(findCountry(WORLD_COUNTRIES, "jpn")?.currencyCode, "JPY");
  });

  it("never reuses United Kingdom pricing for other selected countries", () => {
    const ukEntry = getCostEntry("United Kingdom", "knee-replacement");
    assert.equal(ukEntry.verificationStatus, "Verified Public Source");
    assert.equal(ukEntry.currency, "GBP");

    for (const c of ["Australia", "Canada", "Germany", "Nepal", "Japan", "Nigeria", "United Arab Emirates"]) {
      const entry = getCostEntry(c, "knee-replacement");
      assert.equal(entry.country, c);
      assert.equal(entry.verificationStatus, "Unavailable");
      assert.equal(entry.minPrice, null);
      assert.equal(entry.maxPrice, null);
    }
  });

  it("merges backend metadata cleanly while keeping all 250 ISO entries intact", () => {
    const merged = mergeCountries(WORLD_COUNTRIES, [
      { cca2: "US", currencyCode: "USD", aliases: ["America"] },
    ]);
    assert.equal(merged.length, WORLD_COUNTRIES.length);
  });

  it("shows all 250 countries on open when input holds United Kingdom, and filters partially when typing", () => {
    const options: ComboboxOption[] = WORLD_COUNTRIES.map((c) => ({
      value: c.countryName,
      prefix: c.flag,
      subtitle: `${c.cca2} · ${c.cca3}`,
      badge: c.currencyCode,
      aliases: c.aliases,
    }));

    // Opening dropdown when "United Kingdom" is already populated must show ALL countries, not just UK!
    const onOpenAll = filterComboboxOptions(options, "United Kingdom", false);
    assert.equal(onOpenAll.length, WORLD_COUNTRIES.length);

    // Partial & case-insensitive matching while typing
    const partialUnit = filterComboboxOptions(options, "unit", true);
    assert.ok(partialUnit.some((o) => o.value === "United Kingdom"));
    assert.ok(partialUnit.some((o) => o.value === "United States"));
    assert.ok(partialUnit.some((o) => o.value === "United Arab Emirates"));

    // Alias matching (UAE -> United Arab Emirates)
    const uae = filterComboboxOptions(options, "uae", true);
    assert.equal(uae[0]?.value, "United Arab Emirates");

    // Partial matching for other countries
    assert.ok(filterComboboxOptions(options, "nep", true).some((o) => o.value === "Nepal"));
    assert.ok(filterComboboxOptions(options, "jap", true).some((o) => o.value === "Japan"));
  });

  it("starts Cost Comparison empty on first visit, validates blank submissions, preserves history, and blocks stale results", () => {
    // 1. Fresh session starts empty
    const fresh = resolveInitialComparisonState({});
    assert.equal(fresh.treatmentQuery, "");
    assert.equal(fresh.destinationCountry, "India");
    assert.equal(fresh.restoredResults, null);

    // Placeholder & empty-state copy
    assert.equal(DEPARTMENT_DISCOVERY_PROMPT, "Which medical department are you exploring?");
    assert.equal(TREATMENT_SEARCH_PLACEHOLDER, "Search any condition, treatment or procedure...");
    assert.equal(
      CUSTOM_TREATMENT_LISTBOX_MESSAGE,
      "Not in our suggested list? You can still search for it.",
    );
    assert.equal(
      CUSTOM_TREATMENT_HELPER_MESSAGE,
      "Your treatment isn't in our suggested list. You can still continue with your search.",
    );
    assert.equal(
      EMPTY_COMPARISON_HEADING,
      "Understand your treatment options and compare estimated costs.",
    );
    assert.equal(
      EMPTY_COMPARISON_BODY,
      "Search for a condition, treatment or procedure to explore indicative costs in your home country and India.",
    );

    // 2. Popular search suggestions
    assert.deepEqual([...POPULAR_TREATMENT_SEARCHES], [
      "Heart Bypass Surgery",
      "Knee Replacement",
      "IVF Treatment",
      "Cancer Treatment",
      "Dental Implants",
      "Hip Replacement",
    ]);

    // 3. Validation on empty query; custom query passes
    assert.equal(validateTreatmentQuery(""), TREATMENT_VALIDATION_MESSAGE);
    assert.equal(validateTreatmentQuery("   "), TREATMENT_VALIDATION_MESSAGE);
    assert.equal(validateTreatmentQuery("Custom Robotic Valve Repair"), null);

    // 4. Browser back navigation / saved snapshot restoration
    const fakeResult = { id: "saved" };
    const restored = resolveInitialComparisonState({
      search: "?treatment=IVF+Treatment&home=Australia&dest=India&currency=AUD",
      historySnapshot: {
        treatmentQuery: "IVF Treatment",
        homeCountry: "Australia",
        destinationCountry: "India",
        currency: "AUD",
        results: fakeResult,
        savedAt: "2026-12-02T04:40:00Z",
      },
    });
    assert.equal(restored.treatmentQuery, "IVF Treatment");
    assert.equal(restored.homeCountry, "Australia");
    assert.equal(restored.currency, "AUD");
    assert.deepEqual(restored.restoredResults, fakeResult);

    // 5. Stale cached result prevention
    assert.equal(
      doesResultMatchSelection(
        {
          submittedQuery: "Knee Replacement",
          normalizedName: "Total Knee Replacement",
          homeCountry: "United Kingdom",
          destinationCountry: "India",
          homeCurrency: "GBP",
        },
        {
          treatmentQuery: "Knee Replacement",
          homeCountry: "United Kingdom",
          destinationCountry: "India",
          currency: "GBP",
        },
      ),
      true,
    );
    assert.equal(
      doesResultMatchSelection(
        {
          submittedQuery: "Knee Replacement",
          normalizedName: "Total Knee Replacement",
          homeCountry: "United Kingdom",
          destinationCountry: "India",
          homeCurrency: "GBP",
        },
        {
          treatmentQuery: "IVF Treatment",
          homeCountry: "United Kingdom",
          destinationCountry: "India",
          currency: "GBP",
        },
      ),
      false,
    );
    assert.equal(
      doesResultMatchSelection(
        {
          submittedQuery: "Knee Replacement",
          normalizedName: "Total Knee Replacement",
          homeCountry: "United Kingdom",
          destinationCountry: "India",
          homeCurrency: "GBP",
        },
        {
          treatmentQuery: "Knee Replacement",
          homeCountry: "Australia",
          destinationCountry: "India",
          currency: "AUD",
        },
      ),
      false,
    );
  });

  it("supports 24 departments, rich catalogue search, synonyms, cross-dept hints, and custom rare treatments", () => {
    const seed = JSON.parse(
      fs.readFileSync(new URL("../../shared/medicalCatalogue.json", import.meta.url), "utf8"),
    ) as {
      departments: MedicalDepartment[];
      treatments: TreatmentCatalogueEntry[];
    };

    assert.equal(seed.departments.length, 24);
    assert.ok(seed.treatments.length >= 100);

    // Every department has treatments
    for (const dept of seed.departments) {
      const deptItems = searchCatalogueEntries(seed.treatments, {
        departmentId: dept.departmentId,
      });
      assert.ok(deptItems.length >= 2, `Expected treatments in ${dept.name}`);
      assert.ok(dept.shortDescription.length > 10);
      assert.ok(dept.iconName.length > 0);
    }

    // 1. Cardiology -> CABG synonym
    const cardCabg = searchCatalogueEntries(seed.treatments, {
      departmentId: "cardiology-cardiac-surgery",
      query: "CABG",
    });
    assert.equal(cardCabg[0]?.treatmentName, "Coronary Artery Bypass Grafting (CABG)");

    // 2. Orthopaedics -> Knee Replacement
    const orthoKnee = searchCatalogueEntries(seed.treatments, {
      departmentId: "orthopaedics",
      query: "Knee Replacement",
    });
    assert.equal(orthoKnee[0]?.treatmentName, "Total Knee Replacement");

    // 3. Oncology -> Breast Cancer Treatment
    const oncBreast = searchCatalogueEntries(seed.treatments, {
      departmentId: "oncology",
      query: "Breast Cancer Treatment",
    });
    assert.equal(oncBreast[0]?.treatmentName, "Breast Cancer Treatment");

    // 4. Fertility -> IVF
    const fertIvf = searchCatalogueEntries(seed.treatments, {
      departmentId: "fertility-reproductive-medicine",
      query: "IVF",
    });
    assert.equal(fertIvf[0]?.treatmentName, "IVF");

    // 5 & 6. Rare/custom treatment absent from catalogue
    const rareMatches = searchCatalogueEntries(seed.treatments, {
      departmentId: "cardiology-cardiac-surgery",
      query: "Hyperbaric Oxygen Wound Therapy",
    });
    assert.equal(rareMatches.length, 0);
    assert.equal(
      resolveSelectedCatalogueEntry(
        seed.treatments,
        "Hyperbaric Oxygen Wound Therapy",
        "cardiology-cardiac-surgery",
      ),
      null,
    );

    // 7. Cross-department suggestion when changing/mismatched department
    const crossHint = findCrossDepartmentMatch(seed.treatments, "CABG", "orthopaedics");
    assert.equal(crossHint?.departmentId, "cardiology-cardiac-surgery");
    assert.equal(findDepartmentByInput(seed.departments, "Dentistry")?.departmentId, "dentistry");
  });

  it("uses indicative estimate terminology, notice, and hospital confirmation disclaimer consistently", () => {
    assert.equal(COST_ESTIMATE_ACTION_LABEL, "Get Estimated Treatment Cost");
    assert.equal(INDICATIVE_RANGE_LABEL, "Indicative Estimated Range");
    assert.equal(POTENTIAL_DIFFERENCE_LABEL, "Potential Estimated Difference");
    assert.equal(
      COST_ESTIMATE_VISIBLE_NOTICE,
      "All prices shown are indicative estimates based on available published information. They are not exact prices or confirmed hospital quotations.",
    );
    assert.equal(
      COST_ESTIMATE_DISCLAIMER,
      "Actual treatment costs may vary depending on the hospital, doctor, diagnosis, procedure complexity, implants, medicines, room category and length of stay. Final treatment costs must be confirmed directly with the hospital.",
    );
  });
});
