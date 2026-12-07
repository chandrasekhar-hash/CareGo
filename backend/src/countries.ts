import worldCountriesRaw from "world-countries";

interface RawWorldCountry {
  cca2: string;
  cca3: string;
  flag?: string;
  name: { common: string; official: string };
  altSpellings?: string[];
  currencies?: Record<string, { name?: string; symbol?: string }>;
  languages?: Record<string, string>;
}

function flagFromCca2(cca2: string): string {
  const code = cca2.toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return "";
  return String.fromCodePoint(...[...code].map((ch) => 127397 + ch.charCodeAt(0)));
}

const worldCountries: RawWorldCountry[] = Array.isArray(worldCountriesRaw)
  ? (worldCountriesRaw as RawWorldCountry[])
  : ((worldCountriesRaw as { default?: RawWorldCountry[] }).default ?? []);

export interface ResolvedCountry {
  countryCode: string; // ISO 3166-1 alpha-2
  cca3: string; // ISO 3166-1 alpha-3
  flag: string;
  countryName: string; // Canonical common name
  officialName: string;
  currencyCode: string; // Primary ISO 4217 currency code
  availableCurrencies: string[];
  languages: string[];
  aliases: string[];
}

const EXTRA_ALIASES: Record<string, string[]> = {
  US: ["usa", "u.s.", "u.s.a.", "america", "united states of america", "states"],
  GB: ["uk", "u.k.", "britain", "great britain", "england", "scotland", "wales", "northern ireland"],
  AE: ["uae", "u.a.e.", "emirates", "dubai", "abu dhabi"],
  KR: ["south korea", "korea", "korea, republic of", "republic of korea", "roK"],
  KP: ["north korea", "dprk"],
  IN: ["india", "bharat"],
  TR: ["turkey", "turkiye", "türkiye"],
  CZ: ["czech republic", "czechia"],
  NL: ["holland", "the netherlands", "netherlands"],
  VN: ["viet nam", "vietnam"],
  MM: ["burma", "myanmar"],
  RU: ["russia", "russian federation"],
  IR: ["iran", "islamic republic of iran"],
  CD: ["dr congo", "drc", "democratic republic of the congo"],
  CG: ["republic of the congo", "congo"],
  CI: ["ivory coast", "cote d'ivoire", "côte d'ivoire"],
  TW: ["taiwan", "chinese taipei"],
  PS: ["palestine", "palestinian territories"],
  SA: ["saudi", "ksa", "saudi arabia"],
  ZA: ["rsa", "south africa"],
  CH: ["swiss", "switzerland"],
  TH: ["thailand", "siam"],
  DE: ["germany", "deutschland"],
  FR: ["france"],
  ES: ["spain", "espana", "españa"],
  JP: ["japan", "nippon"],
  CN: ["china", "prc"],
  BD: ["bangladesh"],
  NG: ["nigeria"],
  NP: ["nepal"],
  CA: ["canada"],
  AU: ["australia"],
  NZ: ["new zealand"],
};

function normalizeLookup(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[.,'’()]/g, " ")
    .replace(/\bthe\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

const COUNTRY_RECORDS: ResolvedCountry[] = worldCountries
  .map((c) => {
    const currencyCodes = Object.keys(c.currencies || {});
    const primaryCurrency = currencyCodes[0] || "USD";
    const langList = Object.values(c.languages || {}).filter(Boolean);
    const aliases = new Set<string>([
      c.name.common,
      c.name.official,
      c.cca2,
      c.cca3,
      ...(c.altSpellings || []),
      ...(EXTRA_ALIASES[c.cca2] || []),
    ]);
    return {
      countryCode: c.cca2,
      cca3: c.cca3,
      flag: c.flag || flagFromCca2(c.cca2),
      countryName: c.name.common,
      officialName: c.name.official,
      currencyCode: primaryCurrency,
      availableCurrencies: currencyCodes.length > 0 ? currencyCodes : ["USD"],
      languages: langList.length > 0 ? langList : ["English"],
      aliases: [...aliases].filter(Boolean),
    };
  })
  .sort((a, b) => a.countryName.localeCompare(b.countryName));

const EXACT_INDEX = new Map<string, ResolvedCountry>();
for (const country of COUNTRY_RECORDS) {
  for (const alias of country.aliases) {
    const key = normalizeLookup(alias);
    if (key && !EXACT_INDEX.has(key)) {
      EXACT_INDEX.set(key, country);
    }
  }
}

export function resolveCountry(rawCountry: string): ResolvedCountry | null {
  const normalized = normalizeLookup(rawCountry);
  if (!normalized || normalized.length < 2) return null;

  const exact = EXACT_INDEX.get(normalized);
  if (exact) return exact;

  // Handle "Korea, Republic of" comma-inverted style
  if (rawCountry.includes(",")) {
    const parts = rawCountry
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length === 2) {
      const reordered = normalizeLookup(`${parts[1]} ${parts[0]}`);
      const reorderedMatch = EXACT_INDEX.get(reordered);
      if (reorderedMatch) return reorderedMatch;
    }
  }

  // Safe fuzzy spelling fallback for longer names (>= 5 chars) within edit distance <= 2
  if (normalized.length >= 5) {
    let best: { country: ResolvedCountry; dist: number } | null = null;
    for (const country of COUNTRY_RECORDS) {
      const candidate = normalizeLookup(country.countryName);
      if (Math.abs(candidate.length - normalized.length) > 2) continue;
      const dist = levenshtein(normalized, candidate);
      const maxAllowed = normalized.length >= 7 ? 2 : 1;
      if (dist <= maxAllowed && (!best || dist < best.dist)) {
        best = { country, dist };
      }
    }
    if (best) return best.country;
  }

  return null;
}

const KNOWN_ISO_CURRENCIES = new Set<string>(
  COUNTRY_RECORDS.flatMap((c) => c.availableCurrencies).concat(["USD", "EUR", "GBP", "INR"]),
);

export function resolveCurrencyCode(
  requestedCurrency: string | undefined,
  country: ResolvedCountry,
): { valid: boolean; currencyCode: string; reason?: string } {
  if (!requestedCurrency || !requestedCurrency.trim()) {
    return { valid: true, currencyCode: country.currencyCode };
  }
  const clean = requestedCurrency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(clean) || !KNOWN_ISO_CURRENCIES.has(clean)) {
    return {
      valid: false,
      currencyCode: country.currencyCode,
      reason: `Unrecognised ISO currency code '${requestedCurrency}'. Expected a 3-letter ISO currency code such as ${country.currencyCode} or USD.`,
    };
  }
  return { valid: true, currencyCode: clean };
}

export function listAllCountries(): Array<{
  countryCode: string;
  cca2: string;
  cca3: string;
  flag: string;
  countryName: string;
  currencyCode: string;
  availableCurrencies: string[];
  aliases: string[];
  languages: string[];
}> {
  return COUNTRY_RECORDS.map((c) => ({
    countryCode: c.countryCode,
    cca2: c.countryCode,
    cca3: c.cca3,
    flag: c.flag,
    countryName: c.countryName,
    currencyCode: c.currencyCode,
    availableCurrencies: c.availableCurrencies,
    aliases: c.aliases.slice(0, 8),
    languages: c.languages,
  }));
}
