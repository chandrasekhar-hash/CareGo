import rawCountries from "world-countries";

export interface CountryDirectoryItem {
  countryCode: string;
  cca2: string;
  cca3: string;
  flag: string;
  dialCode: string;
  countryName: string;
  officialName: string;
  currencyCode: string;
  currencyName: string;
  availableCurrencies: string[];
  aliases: string[];
}

export interface CurrencyDirectoryItem {
  code: string;
  name: string;
  countriesLabel: string;
}

const EXTRA_ALIASES: Record<string, string[]> = {
  AE: ["UAE", "U.A.E.", "Emirates", "Dubai", "Abu Dhabi", "Sharjah"],
  GB: ["UK", "U.K.", "Britain", "Great Britain", "England", "Scotland", "Wales", "Northern Ireland"],
  US: ["USA", "U.S.A.", "U.S.", "America", "United States of America"],
  TR: ["Turkey", "Turkiye", "Türkiye"],
  KR: ["South Korea", "Republic of Korea", "Korea"],
  KP: ["North Korea"],
  CZ: ["Czech Republic"],
  NL: ["Holland"],
  NZ: ["Aotearoa"],
  CD: ["DRC", "DR Congo", "Congo-Kinshasa"],
  CG: ["Republic of the Congo", "Congo-Brazzaville"],
  CI: ["Ivory Coast", "Cote d'Ivoire"],
  VN: ["Viet Nam"],
  RU: ["Russia"],
  TW: ["Taiwan"],
  HK: ["Hong Kong"],
  PS: ["Palestine"],
  SZ: ["Swaziland"],
  MK: ["Macedonia"],
  VA: ["Vatican"],
};

const PREFERRED_PRIMARY_CURRENCIES: Record<string, string> = {
  SO: "USD",
};

const PRIORITY_CURRENCY_CODES = [
  "USD",
  "GBP",
  "EUR",
  "INR",
  "AUD",
  "CAD",
  "AED",
  "SGD",
  "JPY",
  "CHF",
  "NZD",
  "SAR",
  "QAR",
  "ZAR",
  "BDT",
  "NPR",
  "NGN",
  "KES",
  "THB",
  "MYR",
  "BRL",
];

function flagFromCca2(cca2: string): string {
  const upper = cca2.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return "";
  return String.fromCodePoint(
    upper.charCodeAt(0) + 127397,
    upper.charCodeAt(1) + 127397,
  );
}

function extractDialCode(idd?: { root?: string; suffixes?: string[] }): string {
  const root = idd?.root?.trim() || "";
  if (!root) return "";
  const suffixes = idd?.suffixes || [];
  if (suffixes.length === 1 && suffixes[0]) {
    return `${root}${suffixes[0]}`;
  }
  return root;
}

const currencyCountriesMap = new Map<string, { name: string; countries: string[] }>();

export const WORLD_COUNTRIES: CountryDirectoryItem[] = rawCountries
  .map((c) => {
    const cca2 = c.cca2.toUpperCase();
    const cca3 = c.cca3.toUpperCase();
    const currencyEntries = Object.entries(c.currencies || {});
    const availableCurrencies = currencyEntries.map(([code]) => code.toUpperCase());
    const preferred = PREFERRED_PRIMARY_CURRENCIES[cca2];
    const primaryCode =
      (preferred && availableCurrencies.includes(preferred) ? preferred : availableCurrencies[0]) ||
      "USD";
    const primaryName = c.currencies?.[primaryCode]?.name || primaryCode;

    currencyEntries.forEach(([code, info]) => {
      const upperCode = code.toUpperCase();
      const existing = currencyCountriesMap.get(upperCode);
      if (existing) {
        if (existing.countries.length < 3) {
          existing.countries.push(c.name.common);
        }
      } else {
        currencyCountriesMap.set(upperCode, {
          name: info?.name || upperCode,
          countries: [c.name.common],
        });
      }
    });

    const aliasSet = new Set<string>([
      c.name.common,
      c.name.official,
      cca2,
      cca3,
      ...(c.altSpellings || []),
      ...(EXTRA_ALIASES[cca2] || []),
    ]);

    return {
      countryCode: cca2,
      cca2,
      cca3,
      flag: c.flag || flagFromCca2(cca2),
      dialCode: extractDialCode(c.idd),
      countryName: c.name.common,
      officialName: c.name.official,
      currencyCode: primaryCode,
      currencyName: primaryName,
      availableCurrencies: availableCurrencies.length > 0 ? availableCurrencies : [primaryCode],
      aliases: [...aliasSet].filter(Boolean),
    };
  })
  .sort((a, b) => a.countryName.localeCompare(b.countryName));

export const ALL_ISO_CURRENCIES: CurrencyDirectoryItem[] = [...currencyCountriesMap.entries()]
  .map(([code, meta]) => ({
    code,
    name: meta.name,
    countriesLabel: meta.countries.join(", "),
  }))
  .sort((a, b) => {
    const aIdx = PRIORITY_CURRENCY_CODES.indexOf(a.code);
    const bIdx = PRIORITY_CURRENCY_CODES.indexOf(b.code);
    if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
    if (aIdx !== -1) return -1;
    if (bIdx !== -1) return 1;
    return a.code.localeCompare(b.code);
  });

export function findCountry(
  countries: CountryDirectoryItem[],
  query: string,
): CountryDirectoryItem | undefined {
  const needle = query.trim().toLowerCase();
  if (!needle) return undefined;

  return countries.find(
    (c) =>
      c.countryName.toLowerCase() === needle ||
      c.officialName.toLowerCase() === needle ||
      c.cca2.toLowerCase() === needle ||
      c.cca3.toLowerCase() === needle ||
      c.countryCode.toLowerCase() === needle ||
      c.aliases.some((alias) => alias.toLowerCase() === needle),
  );
}

export function mergeCountries(
  baseCountries: CountryDirectoryItem[],
  remoteCountries?: Array<Partial<CountryDirectoryItem>>,
): CountryDirectoryItem[] {
  if (!remoteCountries || remoteCountries.length === 0) return baseCountries;
  const byCode = new Map<string, CountryDirectoryItem>();

  baseCountries.forEach((c) => {
    byCode.set(c.cca2.toUpperCase(), c);
  });

  remoteCountries.forEach((r) => {
    const code = (r.cca2 || r.countryCode || "").toUpperCase();
    if (!code) return;
    const existing = byCode.get(code);
    if (existing) {
      byCode.set(code, {
        ...existing,
        currencyCode: r.currencyCode || existing.currencyCode,
        availableCurrencies:
          r.availableCurrencies && r.availableCurrencies.length > 0
            ? r.availableCurrencies
            : existing.availableCurrencies,
        aliases:
          r.aliases && r.aliases.length > 0
            ? [...new Set([...existing.aliases, ...r.aliases])]
            : existing.aliases,
      });
    } else if (r.countryName) {
      byCode.set(code, {
        countryCode: code,
        cca2: code,
        cca3: (r.cca3 || code).toUpperCase(),
        flag: r.flag || flagFromCca2(code),
        dialCode: r.dialCode || "",
        countryName: r.countryName,
        officialName: r.officialName || r.countryName,
        currencyCode: r.currencyCode || "USD",
        currencyName: r.currencyName || r.currencyCode || "USD",
        availableCurrencies: r.availableCurrencies || [r.currencyCode || "USD"],
        aliases: r.aliases || [r.countryName, code],
      });
    }
  });

  return [...byCode.values()].sort((a, b) => a.countryName.localeCompare(b.countryName));
}
