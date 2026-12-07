export interface ComboboxOption {
  value: string;
  prefix?: string;
  subtitle?: string;
  badge?: string;
  aliases?: string[];
}

export function filterComboboxOptions<T extends ComboboxOption>(
  options: T[],
  query: string,
  isFiltering: boolean,
  maxResults = 300,
): T[] {
  if (!isFiltering) {
    return options.slice(0, maxResults);
  }

  const q = query.trim().toLowerCase();
  if (!q) {
    return options.slice(0, maxResults);
  }

  return options
    .filter((opt) => {
      if (opt.value.toLowerCase().includes(q)) return true;
      if (opt.subtitle?.toLowerCase().includes(q)) return true;
      if (opt.badge?.toLowerCase().includes(q)) return true;
      return Boolean(opt.aliases?.some((a) => a.toLowerCase().includes(q)));
    })
    .sort((a, b) => {
      const aLower = a.value.toLowerCase();
      const bLower = b.value.toLowerCase();
      const aExact =
        aLower === q
          ? 3
          : a.aliases?.some((al) => al.toLowerCase() === q)
            ? 2
            : aLower.startsWith(q)
              ? 1
              : 0;
      const bExact =
        bLower === q
          ? 3
          : b.aliases?.some((al) => al.toLowerCase() === q)
            ? 2
            : bLower.startsWith(q)
              ? 1
              : 0;
      return bExact - aExact || a.value.localeCompare(b.value);
    })
    .slice(0, maxResults);
}
