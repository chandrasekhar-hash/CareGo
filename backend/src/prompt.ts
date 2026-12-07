import type { SearchQueryPlan } from "./queryBuilder.ts";
import type { NormalizedTreatment } from "./treatmentNormalizer.ts";

export const RESEARCH_SYSTEM_PROMPT = `You gather published medical treatment cost sources using browser_search so CareGo's backend can compute indicative price estimates.

Rules:
- Keep searches tight (1-2 concise browser_search queries per country; aim for 2-3 reliable sources per country). Use local-language search if English returns sparse results.
- Prefer Tier 1 (official hospital packages, hospital tariffs, government schedules) and Tier 2 (health cost studies/institutions), then reputable Tier 3 cost directories. NEVER cite forums (Reddit/Quora) or invent URLs/prices.
- Return raw source prices as published (with original currency and exact URL seen in browser_search). Do NOT average or invent ranges.
- Distinguish package prices ("Official published hospital package"), starting prices ("Advertised starting price"), third-party reports, or "General market estimate".
- If a broad condition has multiple distinct clinical pathways, list them separately in treatment.pathways.
- Output ONLY one concise JSON object inside \`\`\`json ... \`\`\`.`;

export function buildUniversalResearchUserPrompt(
  treatment: NormalizedTreatment,
  queryPlan: SearchQueryPlan,
  accessDateIso: string,
): string {
  const accessDate = accessDateIso.slice(0, 10);
  const home = queryPlan.homeCountry;
  const dest = queryPlan.destinationCountry;
  const dept = treatment.departmentName ? `\nDepartment: ${treatment.departmentName}` : "";
  const cond = treatment.condition ? `\nCondition: ${treatment.condition}` : "";
  const pathwayNote = treatment.multiPathwayCondition
    ? `\nSeparate pathways: ${treatment.suggestedPathways.join("; ") || "surgical vs non-surgical"}`
    : "";
  const homeLang = home.localLanguageHint ? ` | local terms: ${home.localLanguageHint}` : "";
  const destLang = dest.localLanguageHint ? ` | local terms: ${dest.localLanguageHint}` : "";

  return `Treatment: ${treatment.canonicalName}${dept}${cond}${pathwayNote}
Home: ${home.countryName} (${home.currencyCode}${homeLang}) -> search: ${home.primaryQueries[0]}
Destination: ${dest.countryName} (${dest.currencyCode}${destLang}) -> search: ${dest.primaryQueries[0]}
Date: ${accessDate}

JSON shape:
{
  "treatment": { "name": string, "condition": string, "specialty": string, "clarificationNeeded": boolean, "clarificationNote": string|null, "pathways": [{ "pathwayName": string, "clinicalScope": string, "homeCountryRange": string|null, "destinationCountryRange": string|null, "notes": string|null }] },
  "comparison": {
    "homeCountry": { "pricingScope": string, "unavailableReason": string|null, "sources": [{ "sourceName": string, "hospitalOrPublisher": string, "city": string|null, "treatmentName": string, "url": string, "priceMinimum": number|null, "priceMaximum": number|null, "currency": string|null, "pricingType": "Official published hospital package"|"Advertised starting price"|"Third-party reported price"|"General market estimate", "publicationDate": string|null, "dateAccessed": "${accessDate}", "inclusions": string[], "exclusions": string[], "notes": string|null }] },
    "destinationCountry": { "pricingScope": string, "unavailableReason": string|null, "sources": [...] }
  },
  "comparability": { "status": "comparable"|"partially_comparable"|"not_comparable"|"insufficient_evidence", "notes": string[] },
  "costFactors": string[]
}`;
}

export function buildSingleCountryRetryPrompt(
  treatment: NormalizedTreatment,
  countryPlan: SearchQueryPlan["homeCountry"],
  accessDateIso: string,
): string {
  const accessDate = accessDateIso.slice(0, 10);
  const queries = [...countryPlan.primaryQueries, ...countryPlan.fallbackQueries]
    .slice(0, 2)
    .join(" | ");

  return `Search published cost estimates for "${treatment.canonicalName}" in ${countryPlan.countryName} (${countryPlan.currencyCode}).
Try: ${queries}
Return ONLY \`\`\`json ... \`\`\`:
{
  "pricingScope": string,
  "unavailableReason": string|null,
  "sources": [{ "sourceName": string, "hospitalOrPublisher": string, "city": string|null, "treatmentName": string, "url": string, "priceMinimum": number|null, "priceMaximum": number|null, "currency": string|null, "pricingType": "Official published hospital package"|"Advertised starting price"|"Third-party reported price"|"General market estimate", "publicationDate": string|null, "dateAccessed": "${accessDate}", "inclusions": string[], "exclusions": string[], "notes": string|null }]
}`;
}
