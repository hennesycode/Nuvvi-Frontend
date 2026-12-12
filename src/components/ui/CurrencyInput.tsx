import { cn } from "@/lib/utils";

interface CurrencyInputProps {
  value: string;
  onChange: (rawValue: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}

function formatThousands(raw: string): string {
  if (!raw) return "";
  const [intPart, decPart] = raw.split(".");
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return decPart !== undefined ? `${formattedInt},${decPart}` : formattedInt;
}

function normalizeInput(text: string): string {
  // Strip dots (thousands separators), allow digits and a single comma/decimal if entered
  const cleaned = text.replace(/\./g, "").replace(/[^\d,]/g, "");
  const [intPart, ...rest] = cleaned.split(",");
  const digits = intPart.replace(/^0+(?=\d)/, "");
  if (rest.length > 0) {
    const dec = rest.join("").slice(0, 2);
    return `${digits || "0"}.${dec}`;
  }
  return digits;
}

export function CurrencyInput({
  value,
  onChange,
  placeholder = "0",
  required = false,
  disabled = false,
  className,
}: CurrencyInputProps) {
  const displayValue = formatThousands(value);

  return (
    <div className="relative w-full">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[#6C8398]">
        $
      </span>
      <input
        type="text"
        inputMode="numeric"
        required={required}
        disabled={disabled}
        value={displayValue}
        onChange={(e) => onChange(normalizeInput(e.target.value))}
        placeholder={placeholder}
        className={cn(
          "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white pl-7 pr-3 text-sm font-semibold text-[#102F4B] placeholder:font-normal placeholder:text-[#8AA0B3] outline-none transition-all focus:border-[#246FC1] focus:ring-2 focus:ring-[#4F9FF0]/25",
          disabled && "cursor-not-allowed bg-[#F8FCFF] opacity-60",
          className
        )}
      />
    </div>
  );
}
