import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Loader2, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SearchableSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  group?: string;
  keywords?: string;
  disabled?: boolean;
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
  clearable?: boolean;
  searchable?: boolean;
  invalid?: boolean;
  id?: string;
  name?: string;
  ariaLabel?: string;
  className?: string;
  triggerClassName?: string;
  menuClassName?: string;
}

interface MenuPosition {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = "Seleccionar…",
  searchPlaceholder = "Buscar…",
  emptyText = "Sin resultados",
  disabled = false,
  loading = false,
  clearable = false,
  searchable = true,
  invalid = false,
  id,
  name,
  ariaLabel,
  className,
  triggerClassName,
  menuClassName,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const generatedId = useId();
  const listId = `${id || generatedId}-listbox`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(() => options.find((opt) => opt.value === value), [options, value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !searchable) return options;
    return options.filter((opt) => {
      const haystack = `${opt.label} ${opt.sublabel || ""} ${opt.group || ""} ${opt.keywords || ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [options, query, searchable]);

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

  const flatOptions = useMemo(() => grouped.flatMap((section) => section.items), [grouped]);

  const close = (restoreFocus = true) => {
    setOpen(false);
    setQuery("");
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
  };

  const select = (option: SearchableSelectOption) => {
    if (option.disabled) return;
    onChange(option.value);
    close();
  };

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const spaceBelow = window.innerHeight - rect.bottom - 16;
      const spaceAbove = rect.top - 16;
      const openAbove = spaceBelow < 180 && spaceAbove > spaceBelow;
      const maxHeight = Math.min(288, openAbove ? spaceAbove : spaceBelow);
      setPosition({
        top: openAbove ? undefined : rect.bottom + 6,
        bottom: openAbove ? window.innerHeight - rect.top + 6 : undefined,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 240) - 8)),
        width: Math.max(rect.width, 240),
        maxHeight: Math.max(140, maxHeight),
      });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (containerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close();
      }
    };
    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("touchstart", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("touchstart", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery("");
      const selectedIndex = Math.max(
        0,
        options.findIndex((opt) => opt.value === value)
      );
      setActiveIndex(selectedIndex);
      requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
    }
  }, [open, options, value]);

  // El popover se monta cuando ya hay posición; enfocar entonces el buscador permite elegir con teclado.
  useEffect(() => {
    if (!open || !position) return;
    const frame = requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [open, position]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open || !flatOptions.length) return;
    if (activeIndex > flatOptions.length - 1) setActiveIndex(flatOptions.length - 1);
  }, [activeIndex, flatOptions.length, open]);

  useEffect(() => {
    if (!open) return;
    const active = popoverRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    active?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || loading) return;
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      setOpen(true);
    }
  };

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!flatOptions.length) return;
      setActiveIndex((index) => {
        const delta = event.key === "ArrowDown" ? 1 : -1;
        return (index + delta + flatOptions.length) % flatOptions.length;
      });
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(Math.max(0, flatOptions.length - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const option = flatOptions[activeIndex];
      if (option) select(option);
    } else if (event.key === "Tab") {
      event.preventDefault();
      close();
    }
  };

  const displayValue = loading
    ? "Cargando opciones…"
    : selectedOption
    ? `${selectedOption.label}${selectedOption.sublabel ? ` · ${selectedOption.sublabel}` : ""}`
    : placeholder;

  let optionIndex = -1;

  return (
    <div ref={containerRef} className={cn("relative w-full", className)}>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        name={name}
        disabled={disabled || loading}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-invalid={invalid || undefined}
        aria-label={ariaLabel}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-xl border bg-white pl-3 text-left text-sm leading-none outline-none transition-all",
          clearable && selectedOption ? "pr-16" : "pr-9",
          invalid
            ? "border-[#E3A6AE] ring-2 ring-[#C94455]/15"
            : open
            ? "border-[#246FC1] ring-2 ring-[#4F9FF0]/25"
            : "border-[#D9ECFA] hover:border-[#B6D8F4]",
          (disabled || loading) && "cursor-not-allowed bg-[#F8FCFF] text-[#8AA0B3]",
          triggerClassName
        )}
      >
        <span className={cn("truncate", selectedOption ? "font-semibold text-[#102F4B]" : "text-[#6C8398]")}>
          {displayValue}
        </span>
        <span className="pointer-events-none absolute right-3 top-1/2 flex -translate-y-1/2 items-center text-[#6C8398]">
          {loading ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <ChevronDown size={16} className={cn("transition-transform duration-150", open && "rotate-180 text-[#246FC1]")} />
          )}
        </span>
      </button>
      {clearable && selectedOption && !disabled && !loading && (
        <button
          type="button"
          aria-label="Limpiar selección"
          onClick={(event) => {
            event.stopPropagation();
            onChange("");
          }}
          className="absolute right-8 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#6C8398] transition-colors hover:bg-[#EEF6FC] hover:text-[#102F4B]"
        >
          <X size={13} />
        </button>
      )}

      {open &&
        position &&
        createPortal(
          <div
            ref={popoverRef}
            data-inventory-select-open="true"
            className={cn(
              "fixed z-[100] overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white shadow-[0_18px_44px_rgba(16,47,75,0.16)]",
              menuClassName
            )}
            style={{
              top: position.top,
              bottom: position.bottom,
              left: position.left,
              width: position.width,
            }}
          >
            {searchable && (
              <div className="border-b border-[#EEF6FC] bg-[#F8FCFF] p-2">
                <div className="relative">
                  <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6C8398]" />
                  <input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={handleSearchKeyDown}
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder}
                    aria-controls={listId}
                    className="h-9 w-full rounded-lg border border-[#D9ECFA] bg-white pl-8 pr-8 text-xs text-[#102F4B] placeholder:text-[#8AA0B3] outline-none focus:border-[#246FC1] focus:ring-2 focus:ring-[#4F9FF0]/20"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        inputRef.current?.focus();
                      }}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#6C8398] hover:text-[#102F4B]"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div
              id={listId}
              role="listbox"
              aria-label={placeholder}
              className="overflow-y-auto p-1.5"
              style={{ maxHeight: position.maxHeight }}
            >
              {grouped.length === 0 ? (
                <div className="px-3 py-7 text-center">
                  <p className="text-xs font-semibold text-[#526E85]">{emptyText}</p>
                  <p className="mt-1 text-[11px] text-[#8AA0B3]">Prueba con otro término de búsqueda.</p>
                </div>
              ) : (
                grouped.map((section) => (
                  <div key={section.group || "__default__"} className="mb-1 last:mb-0">
                    {section.group && (
                      <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6C8398]">
                        {section.group}
                      </div>
                    )}
                    {section.items.map((item) => {
                      optionIndex += 1;
                      const index = optionIndex;
                      const isSelected = item.value === value;
                      const isActive = index === activeIndex;
                      return (
                        <button
                          key={item.value}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          data-index={index}
                          disabled={item.disabled}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => select(item)}
                          className={cn(
                            "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors",
                            item.disabled && "cursor-not-allowed opacity-45",
                            isSelected
                              ? "bg-[#E8F0FE] text-[#246FC1]"
                              : isActive
                              ? "bg-[#F1F8FF] text-[#102F4B]"
                              : "text-[#102F4B]"
                          )}
                        >
                          <span className="min-w-0">
                            <span className={cn("block truncate text-xs", isSelected ? "font-bold" : "font-semibold")}>
                              {item.label}
                            </span>
                            {item.sublabel && (
                              <span className="block truncate text-[11px] text-[#6C8398]">{item.sublabel}</span>
                            )}
                          </span>
                          {isSelected && <Check size={15} className="shrink-0 text-[#246FC1]" />}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            {flatOptions.length > 5 && (
              <div className="flex items-center justify-between gap-2 border-t border-[#EEF6FC] bg-[#FBFDFF] px-3 py-1.5 text-[10px] font-medium text-[#8AA0B3]">
                <span>↑ ↓ navegar</span>
                <span>Enter seleccionar · Esc cerrar</span>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
