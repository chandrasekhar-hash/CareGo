import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { LoaderCircle, MapPin, X } from "lucide-react";

export interface CityDirectoryOption {
  city: string;
  state: string;
  count: number;
}

interface CityAutocompleteProps {
  value: string;
  cities: CityDirectoryOption[];
  totalHospitalsCount?: number;
  allOptionLabel?: string;
  loading?: boolean;
  error?: string | null;
  onChange: (nextValue: string) => void;
  onSelectCity: (city: string) => void;
}

function renderHighlightedText(text: string, needle: string) {
  const cleanNeedle = needle.trim();
  if (!cleanNeedle || /^all(\s+(cities|india))?$/i.test(cleanNeedle)) return text;
  const idx = text.toLowerCase().indexOf(cleanNeedle.toLowerCase());
  if (idx === -1) return text;
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + cleanNeedle.length);
  const after = text.slice(idx + cleanNeedle.length);
  return (
    <>
      {before}
      <mark className="city-match-highlight">{match}</mark>
      {after}
    </>
  );
}

export function CityAutocomplete({
  value,
  cities,
  totalHospitalsCount = 0,
  allOptionLabel = "All cities",
  loading = false,
  error = null,
  onChange,
  onSelectCity,
}: CityAutocompleteProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [debouncedQuery, setDebouncedQuery] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(value), 80);
    return () => clearTimeout(timer);
  }, [value]);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  const suggestions: Array<
    CityDirectoryOption & { isAllOption?: boolean; isCustomQuery?: boolean }
  > = useMemo(() => {
    const cleanRaw = debouncedQuery.trim();
    const q = cleanRaw.toLowerCase();
    const isDefaultOrAll = !q || q === "all" || q === "all cities" || q === "all india";

    const list: Array<CityDirectoryOption & { isAllOption?: boolean; isCustomQuery?: boolean }> = [];
    if (isDefaultOrAll || allOptionLabel.toLowerCase().includes(q) || "all cities".includes(q)) {
      list.push({
        city: allOptionLabel,
        state: "All states & territories",
        count: totalHospitalsCount,
        isAllOption: true,
      });
    }

    const matchingCities = (isDefaultOrAll
      ? cities
      : cities.filter(
          (c) =>
            c.city.toLowerCase().includes(q) ||
            c.state.toLowerCase().includes(q),
        )
    )
      .slice()
      .sort((a, b) => {
        if (q && !isDefaultOrAll) {
          const aStarts = a.city.toLowerCase().startsWith(q) ? 1 : 0;
          const bStarts = b.city.toLowerCase().startsWith(q) ? 1 : 0;
          if (aStarts !== bStarts) return bStarts - aStarts;
        }
        return b.count - a.count || a.city.localeCompare(b.city);
      })
      .slice(0, 60);

    const hasExactMatch = matchingCities.some((c) => c.city.toLowerCase() === q);
    if (cleanRaw.length >= 2 && !isDefaultOrAll && !hasExactMatch) {
      list.push({
        city: cleanRaw,
        state: "Search hospitals in this Indian city",
        count: 0,
        isCustomQuery: true,
      });
    }

    return [...list, ...matchingCities];
  }, [cities, debouncedQuery, totalHospitalsCount]);

  useEffect(() => {
    if (!isOpen || activeIndex < 0 || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, isOpen]);

  const handleSelect = (cityName: string) => {
    onSelectCity(cityName);
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const handleClear = () => {
    onChange("");
    setDebouncedQuery("");
    setIsOpen(true);
    setActiveIndex(0);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setActiveIndex(0);
        return;
      }
      setActiveIndex((prev) => (suggestions.length ? (prev + 1) % suggestions.length : -1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setActiveIndex(Math.max(0, suggestions.length - 1));
        return;
      }
      setActiveIndex((prev) =>
        suggestions.length ? (prev <= 0 ? suggestions.length - 1 : prev - 1) : -1,
      );
    } else if (e.key === "Enter") {
      if (isOpen && activeIndex >= 0 && suggestions[activeIndex]) {
        e.preventDefault();
        handleSelect(suggestions[activeIndex].city);
      } else {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

  const listboxId = "carego-location-listbox";
  const activeOptionId =
    isOpen && activeIndex >= 0 && suggestions[activeIndex]
      ? `carego-location-option-${activeIndex}`
      : undefined;

  return (
    <div className="city-combobox" ref={containerRef}>
      <div className={`search-box city-combobox-input-wrap ${isOpen ? "open" : ""}`}>
        <MapPin size={18} aria-hidden="true" />
        <input
          ref={inputRef}
          id="hospital-location-lookup"
          name="hospital-city-search"
          type="text"
          inputMode="search"
          value={value}
          role="combobox"
          aria-label="Filter hospitals by city"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          autoComplete="new-password"
          autoCorrect="off"
          autoCapitalize="words"
          spellCheck={false}
          data-lpignore="true"
          data-1p-ignore="true"
          data-form-type="other"
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setIsOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Any Indian city (e.g. Delhi, Mumbai, Kochi)"
        />
        {value && (
          <button
            type="button"
            className="search-clear"
            onClick={handleClear}
            aria-label="Clear city search"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {isOpen && (
        <div
          id={listboxId}
          ref={listRef}
          role="listbox"
          aria-label="Indian cities with hospital listings"
          className="city-combobox-panel"
        >
          {loading ? (
            <div className="city-combobox-state">
              <LoaderCircle className="spin" size={16} />
              <span>Loading cities from hospital directory...</span>
            </div>
          ) : error ? (
            <div className="city-combobox-state error">{error}</div>
          ) : suggestions.length === 0 ? (
            <div className="city-combobox-state">
              No cities matching “{value.trim()}” in the current directory.
            </div>
          ) : (
            suggestions.map((item, idx) => {
              const isSelected = value.trim().toLowerCase() === item.city.toLowerCase();
              const isActive = idx === activeIndex;
              return (
                <button
                  key={`${item.city}-${item.state}`}
                  id={`carego-location-option-${idx}`}
                  data-option-index={idx}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`city-combobox-option ${isActive ? "active" : ""} ${
                    isSelected ? "selected" : ""
                  }`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => {
                    // Trigger before input blur
                    e.preventDefault();
                    handleSelect(item.city);
                  }}
                >
                  <div className="city-option-main">
                    <strong>{renderHighlightedText(item.city, value)}</strong>
                    <small>
                      {item.isAllOption || item.isCustomQuery
                        ? item.state
                        : `${item.state}, India`}
                    </small>
                  </div>
                  <span className="city-count-badge">
                    {item.isCustomQuery
                      ? "Live search"
                      : `${item.count.toLocaleString()} ${item.count === 1 ? "hospital" : "hospitals"}`}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
