import type { ResolvedCountry } from "./countries.ts";
import type { NormalizedTreatment } from "./treatmentNormalizer.ts";

export interface CountryQueryPlan {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  languages: string[];
  primaryQueries: string[];
  fallbackQueries: string[];
  localLanguageHint: string | null;
}

export interface SearchQueryPlan {
  homeCountry: CountryQueryPlan;
  destinationCountry: CountryQueryPlan;
  searchScope: string;
}

const LOCAL_LANGUAGE_COST_TERMS: Record<string, string> = {
  German: "Kosten Preis Krankenhaus Behandlung",
  Arabic: "تكلفة سعر مستشفى علاج عملية",
  French: "tarif coût prix hôpital chirurgie",
  Spanish: "costo precio hospital cirugía tratamiento",
  Portuguese: "preço custo hospital cirurgia tratamento",
  Turkish: "fiyatı maliyeti hastane ameliyat",
  Russian: "стоимость цена больница операция лечение",
  Italian: "costo prezzo ospedale intervento",
  Dutch: "kosten prijs ziekenhuis behandeling",
  Polish: "koszt cena szpital zabieg",
  Thai: "ค่าใช้จ่าย ราคา โรงพยาบาล ผ่าตัด",
  Japanese: "費用 手術 病院 料金",
  Korean: "수술 비용 병원 가격",
};

function buildCountryQueries(
  treatment: NormalizedTreatment,
  country: ResolvedCountry,
  currencyCode: string,
  role: "home" | "destination",
): CountryQueryPlan {
  const proc = treatment.canonicalName;
  const altTerm = treatment.searchSynonyms[0];
  const isIndia = country.countryCode === "IN";

  const primaryQueries = [
    `${proc} cost ${country.countryName} hospital package ${currencyCode}`,
    isIndia
      ? `${proc} surgery package price India official hospital tariff ${currencyCode}`
      : `${proc} published price tariff hospital self-pay ${country.countryName} ${currencyCode}`,
  ];

  const fallbackQueries: string[] = [];
  if (altTerm && altTerm.toLowerCase() !== proc.toLowerCase()) {
    fallbackQueries.push(`${altTerm} cost ${country.countryName} ${currencyCode}`);
  }
  if (treatment.condition && treatment.condition.toLowerCase() !== proc.toLowerCase()) {
    fallbackQueries.push(`${treatment.condition} ${proc} price range ${country.countryName}`);
  }
  if (role === "destination") {
    fallbackQueries.push(
      `${proc} international patient package hospital ${country.countryName} ${currencyCode}`,
    );
  } else {
    fallbackQueries.push(
      `${proc} healthcare cost report government tariff ${country.countryName}`,
    );
  }

  let localLanguageHint: string | null = null;
  for (const lang of country.languages) {
    if (lang !== "English" && LOCAL_LANGUAGE_COST_TERMS[lang]) {
      localLanguageHint = `${lang} (${LOCAL_LANGUAGE_COST_TERMS[lang]})`;
      fallbackQueries.push(
        `${proc} ${LOCAL_LANGUAGE_COST_TERMS[lang].split(" ").slice(0, 2).join(" ")} ${country.countryName}`,
      );
      break;
    }
  }

  return {
    countryCode: country.countryCode,
    countryName: country.countryName,
    currencyCode,
    languages: country.languages,
    primaryQueries,
    fallbackQueries,
    localLanguageHint,
  };
}

export function buildDynamicSearchQueryPlan(
  treatment: NormalizedTreatment,
  homeCountry: ResolvedCountry,
  homeCurrency: string,
  destinationCountry: ResolvedCountry,
  destinationCurrency: string,
  searchScope = "universal_v1",
): SearchQueryPlan {
  return {
    homeCountry: buildCountryQueries(treatment, homeCountry, homeCurrency, "home"),
    destinationCountry: buildCountryQueries(
      treatment,
      destinationCountry,
      destinationCurrency,
      "destination",
    ),
    searchScope,
  };
}
