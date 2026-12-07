import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ChevronDown, LoaderCircle, X } from "lucide-react";
import {
  filterComboboxOptions,
  type ComboboxOption as BaseComboboxOption,
} from "../data/comboboxFilter";

export interface ComboboxOption extends BaseComboboxOption {
  prefixNode?: ReactNode;
}
export { filterComboboxOptions };

interface SearchComboboxProps {
  id: string;
  name: string;
  label: string;
  value: string;
  placeholder: string;
  options: ComboboxOption[];
  icon?: ReactNode;
  selectedPrefix?: string;
  selectedPrefixNode?: ReactNode;
  allowFreeText?: boolean;
  loading?: boolean;
  loadingText?: string;
  error?: string | null;
  emptyText?: string;
  maxResults?: number;
  onChange: (val: string) => void;
  onSelect: (val: string) => void;
  clearLabel?: string;
}

function highlightMatch(text: string, query: string) {
  const q = query.trim();
  if (!q) return text;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="city-match-highlight">{text.slice(idx, idx + q.length)}</mark>
      {text.slice(idx + q.length)}
    </>
  );
}

export function SearchCombobox({
  id,
  name,
  label,
  value,
  placeholder,
  options,
  icon,
  selectedPrefix,
  selectedPrefixNode,
  allowFreeText = true,
  loading = false,
  loadingText = "Loading options...",
  error = null,
  emptyText,
  maxResults = 300,
  onChange,
  onSelect,
  clearLabel = "Clear field",
}: SearchComboboxProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setIsFiltering(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  const filteredOptions = useMemo(
    () => filterComboboxOptions(options, value, isFiltering, maxResults),
    [options, value, isFiltering, maxResults],
  );

  useEffect(() => {
    if (!isOpen || activeIndex < 0 || !listRef.current) return;
    const item = listRef.current.querySelector<HTMLElement>(`[data-opt-idx="${activeIndex}"]`);
    item?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, isOpen]);

  const handleSelectOption = (optionValue: string) => {
    setIsFiltering(false);
    setIsOpen(false);
    setActiveIndex(-1);
    onSelect(optionValue);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!isOpen) {
        setIsFiltering(false);
        setIsOpen(true);
        setActiveIndex(0);
        return;
      }
      setActiveIndex((prev) => (filteredOptions.length ? (prev + 1) % filteredOptions.length : -1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!isOpen) {
        setIsFiltering(false);
        setIsOpen(true);
        setActiveIndex(Math.max(0, filteredOptions.length - 1));
        return;
      }
      setActiveIndex((prev) =>
        filteredOptions.length ? (prev <= 0 ? filteredOptions.length - 1 : prev - 1) : -1,
      );
    } else if (e.key === "Enter") {
      if (isOpen && activeIndex >= 0 && filteredOptions[activeIndex]) {
        e.preventDefault();
        handleSelectOption(filteredOptions[activeIndex].value);
      } else if (isOpen && isFiltering && filteredOptions.length === 1 && !allowFreeText) {
        e.preventDefault();
        handleSelectOption(filteredOptions[0].value);
      } else {
        setIsOpen(false);
        setIsFiltering(false);
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
      setIsFiltering(false);
      setActiveIndex(-1);
    }
  };

  const listboxId = `${id}-listbox`;
  const activeOptionId =
    isOpen && activeIndex >= 0 && filteredOptions[activeIndex]
      ? `${id}-opt-${activeIndex}`
      : undefined;

  return (
    <div className="cost-combobox" ref={wrapRef}>
      <label htmlFor={id}>{label}</label>
      <div className={`search-box cost-combobox-box ${isOpen ? "open" : ""}`}>
        {(selectedPrefixNode || selectedPrefix || icon) && (
          <span className="cost-combobox-icon" aria-hidden="true">
            {selectedPrefixNode ? (
              <span className="cost-selected-dept-icon">{selectedPrefixNode}</span>
            ) : selectedPrefix ? (
              <span className="cost-selected-flag">{selectedPrefix}</span>
            ) : (
              icon
            )}
          </span>
        )}
        <input
          ref={inputRef}
          id={id}
          name={name}
          type="text"
          value={value}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          autoComplete="new-password"
          autoCorrect="off"
          spellCheck={false}
          data-lpignore="true"
          data-1p-ignore="true"
          data-form-type="other"
          onFocus={() => {
            setIsFiltering(false);
            setIsOpen(true);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setIsFiltering(true);
            setIsOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
        />
        {value && (
          <button
            type="button"
            className="search-clear"
            aria-label={clearLabel}
            onClick={() => {
              onChange("");
              setIsFiltering(true);
              setIsOpen(true);
              setActiveIndex(-1);
              inputRef.current?.focus();
            }}
          >
            <X size={14} />
          </button>
        )}
        <button
          type="button"
          className="search-clear"
          aria-label={`Toggle ${label} suggestions`}
          onClick={() => {
            setIsFiltering(false);
            setIsOpen((prev) => !prev);
            inputRef.current?.focus();
          }}
        >
          <ChevronDown size={15} />
        </button>
      </div>

      {isOpen && (
        <div id={listboxId} ref={listRef} role="listbox" className="cost-combobox-panel">
          {loading && options.length === 0 ? (
            <div className="city-combobox-state" role="status">
              <LoaderCircle className="spin" size={15} />
              <span>{loadingText}</span>
            </div>
          ) : error && options.length === 0 ? (
            <div className="city-combobox-state error" role="alert">
              <span>{error}</span>
            </div>
          ) : filteredOptions.length === 0 ? (
            <div className="city-combobox-state">
              {emptyText ||
                (allowFreeText
                  ? `No preset match — press "Get Estimated Treatment Cost" to research "${value.trim()}" dynamically.`
                  : `No matching option for "${value.trim()}".`)}
            </div>
          ) : (
            filteredOptions.map((opt, idx) => {
              const isSelected = opt.value.toLowerCase() === value.trim().toLowerCase();
              const isActive = idx === activeIndex;
              return (
                <button
                  key={`${opt.value}-${opt.badge || idx}`}
                  id={`${id}-opt-${idx}`}
                  data-opt-idx={idx}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`city-combobox-option ${isActive ? "active" : ""} ${
                    isSelected ? "selected" : ""
                  }`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelectOption(opt.value);
                  }}
                >
                  {opt.prefixNode ? (
                    <span className="cost-option-icon-badge" aria-hidden="true">
                      {opt.prefixNode}
                    </span>
                  ) : (
                    opt.prefix && (
                      <span className="cost-option-prefix" aria-hidden="true">
                        {opt.prefix}
                      </span>
                    )
                  )}
                  <div className="city-option-main">
                    <strong>{highlightMatch(opt.value, isFiltering ? value : "")}</strong>
                    {opt.subtitle && <small>{opt.subtitle}</small>}
                  </div>
                  {opt.badge && <span className="city-count-badge">{opt.badge}</span>}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
