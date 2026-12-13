import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface DatePickerProps {
  value: string; // YYYY-MM-DD
  onChange: (value: string) => void;
  min?: string; // YYYY-MM-DD
  placeholder?: string;
  disabled?: boolean;
}

const WEEKDAYS = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"];
const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

function parseYmd(value: string): Date | null {
  if (!value) return null;
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDisplay(value: string): string {
  const d = parseYmd(value);
  if (!d) return "";
  return new Intl.DateTimeFormat("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function DatePicker({
  value,
  onChange,
  min,
  placeholder = "Selecciona fecha",
  disabled = false,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const selected = useMemo(() => parseYmd(value), [value]);
  const [viewDate, setViewDate] = useState<Date>(() => selected || new Date());
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selected) {
      setViewDate(new Date(selected.getFullYear(), selected.getMonth(), 1));
    }
  }, [selected]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const closeEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", closeOutside);
    document.addEventListener("keydown", closeEsc);
    return () => {
      document.removeEventListener("mousedown", closeOutside);
      document.removeEventListener("keydown", closeEsc);
    };
  }, [open]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const todayStr = toYmd(new Date());

  const cells = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1);
    // Monday = 0 ... Sunday = 6
    const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();

    const list: Array<{ ymd: string; day: number; inMonth: boolean }> = [];
    for (let i = startOffset - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthDays - i);
      list.push({ ymd: toYmd(d), day: d.getDate(), inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(year, month, d);
      list.push({ ymd: toYmd(date), day: d, inMonth: true });
    }
    const remaining = (7 - (list.length % 7)) % 7;
    for (let d = 1; d <= remaining; d++) {
      const date = new Date(year, month + 1, d);
      list.push({ ymd: toYmd(date), day: d, inMonth: false });
    }
    return list;
  }, [year, month]);

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-xl border bg-white px-3 text-sm transition-all outline-none",
          open
            ? "border-[#246FC1] ring-2 ring-[#4F9FF0]/25"
            : "border-[#D9ECFA] hover:border-[#B6D8F4]",
          disabled && "cursor-not-allowed bg-[#F8FCFF] opacity-60"
        )}
      >
        <span className={cn("truncate", value ? "font-semibold text-[#102F4B]" : "text-[#6C8398]")}>
          {value ? formatDisplay(value) : placeholder}
        </span>
        <CalendarIcon size={16} className={cn("shrink-0", open ? "text-[#246FC1]" : "text-[#6C8398]")} />
      </button>

      {open && (
        <div className="absolute right-0 z-[60] mt-1.5 w-[280px] rounded-2xl border border-[#D9ECFA] bg-white p-3.5 shadow-[0_14px_34px_rgba(16,47,75,0.16)]">
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month - 1, 1))}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#39566F] transition-colors hover:bg-[#F8FCFF] hover:text-[#102F4B]"
              aria-label="Mes anterior"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="text-xs font-extrabold text-[#102F4B]">
              {MONTHS[month]} {year}
            </span>
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month + 1, 1))}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#39566F] transition-colors hover:bg-[#F8FCFF] hover:text-[#102F4B]"
              aria-label="Mes siguiente"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="mb-1.5 grid grid-cols-7 text-center">
            {WEEKDAYS.map((day) => (
              <span key={day} className="text-[10px] font-bold uppercase text-[#8AA0B3]">
                {day}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell) => {
              const isSelected = cell.ymd === value;
              const isToday = cell.ymd === todayStr;
              const isDisabled = Boolean(min && cell.ymd < min);
              return (
                <button
                  key={cell.ymd}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => {
                    onChange(cell.ymd);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex h-8 w-full items-center justify-center rounded-lg text-xs font-semibold transition-all",
                    isSelected
                      ? "bg-[#246FC1] font-bold text-white shadow-sm"
                      : isToday
                      ? "border border-[#246FC1]/40 bg-[#E8F0FE] font-bold text-[#246FC1]"
                      : cell.inMonth
                      ? "text-[#102F4B] hover:bg-[#F8FCFF]"
                      : "text-[#A0B3C4] hover:bg-[#F8FCFF]",
                    isDisabled && "cursor-not-allowed opacity-35 hover:bg-transparent"
                  )}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[#EEF6FC] pt-2.5">
            <button
              type="button"
              onClick={() => {
                if (!min || todayStr >= min) {
                  onChange(todayStr);
                  setOpen(false);
                }
              }}
              className="text-xs font-bold text-[#246FC1] hover:underline"
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-[#6C8398] hover:text-[#102F4B]"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
