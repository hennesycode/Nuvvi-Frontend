import { Info } from "lucide-react";

interface FieldLabelProps {
  label: string;
  hint: string;
  required?: boolean;
}

export function FieldLabel({ label, hint, required }: FieldLabelProps) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">
        {label}
        {required && <span className="ml-0.5 text-[#C94455]">*</span>}
      </span>
      <span className="group/tip relative inline-flex items-center">
        <button
          type="button"
          tabIndex={0}
          aria-label={`Información sobre ${label}`}
          className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[#8AA0B3] transition-colors hover:bg-[#E8F0FE] hover:text-[#246FC1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1]"
        >
          <Info size={13} />
        </button>
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-[70] mb-2 w-64 -translate-x-1/2 translate-y-1 rounded-xl border border-[#D9ECFA] bg-[#102F4B] px-3 py-2.5 text-[11px] font-medium leading-relaxed text-white opacity-0 shadow-xl transition-all duration-150 group-hover/tip:translate-y-0 group-hover/tip:opacity-100 group-focus-within/tip:translate-y-0 group-focus-within/tip:opacity-100"
        >
          {hint}
          <span className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#102F4B]" />
        </span>
      </span>
    </div>
  );
}
