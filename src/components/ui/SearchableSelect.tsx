import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SearchableSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  group?: string;
  keywords?: string;
}

interface SearchableSelectProps {
  options: SearchableSelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
}

export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = "Seleccionar...",
  searchPlaceholder = "Buscar...",
  emptyText = "Sin resultados",
  disabled = false,
  loading = false,
  className,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const haystack = `${opt.label} ${opt.sublabel || ""} ${opt.group || ""} ${opt.keywords || ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [options, query]);

  const grouped = useMemo(() => {
    const groups: Array<{ group: string | null; items: SearchableSelectOption[] }> = [];
    const indexByGroup = new Map<string | null, number>();
    for (const item of filtered) {
      const key = item.group ?? null;
      const existingIndex = indexByGroup.get(key);
      if (existingIndex === undefined) {
        indexByGroup.set(key, groups.length);
        groups.push({ group: key, items: [item] });
      } else {
        groups[existingIndex].items.push(item);
      }
    }
    return groups;
  }, [filtered]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery("");
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  return (
    <div ref={containerRef} className={cn("relative w-full", className)}>
      <button
        type="button"
        disabled={disabled || loading}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-xl border bg-white px-3 text-left text-sm transition-all outline-none",
          open
            ? "border-[#246FC1] ring-2 ring-[#4F9FF0]/25"
            : "border-[#D9ECFA] hover:border-[#B6D8F4]",
          (disabled || loading) && "cursor-not-allowed bg-[#F8FCFF] opacity-60"
        )}
      >
        <span className={cn("truncate", selectedOption ? "font-semibold text-[#102F4B]" : "text-[#6C8398]")}>
          {loading
            ? "Cargando opciones..."
            : selectedOption
            ? `${selectedOption.label}${selectedOption.sublabel ? ` · ${selectedOption.sublabel}` : ""}`
            : placeholder}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[#6C8398]">
          {selectedOption && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Limpiar selección"
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
              }}
              className="rounded-md p-0.5 hover:bg-[#EEF6FC] hover:text-[#102F4B]"
            >
              <X size={14} />
            </span>
          )}
          <ChevronDown size={16} className={cn("transition-transform duration-150", open && "rotate-180 text-[#246FC1]")} />
        </span>
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-xl border border-[#D9ECFA] bg-white shadow-[0_12px_32px_rgba(16,47,75,0.14)]">
          <div className="border-b border-[#EEF6FC] bg-[#F8FCFF] p-2">
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6C8398]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-9 w-full rounded-lg border border-[#D9ECFA] bg-white pl-8 pr-7 text-xs text-[#102F4B] placeholder:text-[#8AA0B3] outline-none focus:border-[#246FC1] focus:ring-2 focus:ring-[#4F9FF0]/20"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6C8398] hover:text-[#102F4B]"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto p-1.5">
            {grouped.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs font-medium text-[#6C8398]">{emptyText}</p>
            ) : (
              grouped.map((section) => (
                <div key={section.group || "__default__"} className="mb-1 last:mb-0">
                  {section.group && (
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6C8398]">
                      {section.group}
                    </div>
                  )}
                  {section.items.map((item) => {
                    const isSelected = item.value === value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => {
                          onChange(item.value);
                          setOpen(false);
                        }}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors",
                          isSelected
                            ? "bg-[#E8F0FE] text-[#246FC1]"
                            : "text-[#102F4B] hover:bg-[#F8FCFF]"
                        )}
                      >
                        <div className="min-w-0">
                          <p className={cn("truncate text-xs", isSelected ? "font-bold" : "font-semibold")}>
                            {item.label}
                          </p>
                          {item.sublabel && (
                            <p className="truncate text-[11px] text-[#6C8398]">{item.sublabel}</p>
                          )}
                        </div>
                        {isSelected && <Check size={15} className="shrink-0 text-[#246FC1]" />}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
