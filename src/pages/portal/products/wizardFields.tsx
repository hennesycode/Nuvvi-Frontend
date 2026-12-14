import type { ReactNode } from "react";
import { AlertCircle, Check, Info, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AvailabilitySnapshot } from "./productForm";

export const INPUT =
  "h-10 w-full rounded-xl border bg-white px-3 text-sm text-[#102F4B] outline-none transition-all placeholder:text-[#8AA0B3] focus:border-[#246FC1] focus:ring-2 focus:ring-[#4F9FF0]/25";
export const INPUT_OK = "border-[#D9ECFA] hover:border-[#B6D8F4]";
export const INPUT_ERROR = "border-[#E3A6AE] ring-2 ring-[#C94455]/15";

export function FormSection({
  icon,
  title,
  description,
  children,
  actions,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-[#EAF3FB] bg-white p-4 shadow-[0_1px_2px_rgba(16,47,75,0.03)] sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          {icon && (
            <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#EEF6FF] text-[#246FC1]">
              {icon}
            </span>
          )}
          <div>
            <h3 className="text-sm font-extrabold text-[#102F4B]">{title}</h3>
            {description && <p className="mt-0.5 text-xs leading-snug text-[#6C8398]">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function FieldInfo({ text }: { text: string }) {
  return (
    <span className="group relative inline-flex align-middle">
      <button
        type="button"
        aria-label="Información sobre este campo"
        className="rounded-full p-0.5 text-[#6C8398] transition-colors hover:text-[#246FC1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]"
      >
        <Info size={13} />
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute left-0 top-full z-[120] mt-1.5 w-64 max-w-[calc(100vw-3rem)] rounded-xl bg-[#102F4B] px-3 py-2 text-[11px] font-normal leading-snug text-white opacity-0 shadow-[0_10px_28px_rgba(16,47,75,0.28)] transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
      >
        {text}
      </span>
    </span>
  );
}

export function Field({
  label,
  htmlFor,
  required = false,
  hint,
  error,
  counter,
  tooltip,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  counter?: string;
  tooltip?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <label htmlFor={htmlFor} className="text-xs font-bold text-[#39566F]">
            {label}
            {required && (
              <span className="ml-0.5 text-[#C94455]" aria-hidden="true">
                *
              </span>
            )}
          </label>
          {tooltip && <FieldInfo text={tooltip} />}
        </div>
        {counter && <span className="text-[10px] font-medium text-[#8AA0B3]">{counter}</span>}
      </div>
      {children}
      {error ? (
        <p
          id={htmlFor ? `${htmlFor}-error` : undefined}
          role="alert"
          className="flex items-start gap-1 text-xs font-medium text-[#B23A48]"
        >
          <AlertCircle size={13} className="mt-0.5 shrink-0" />
          {error}
        </p>
      ) : hint ? (
        <p className="text-[11px] leading-snug text-[#6C8398]">{hint}</p>
      ) : null}
    </div>
  );
}

export function TextInput({
  id,
  value,
  onChange,
  onBlur,
  placeholder,
  maxLength,
  type = "text",
  inputMode,
  invalid = false,
  disabled = false,
  readOnly = false,
  availability,
  describedBy,
  prefix,
  suffix,
  ariaLabel,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  maxLength?: number;
  type?: string;
  inputMode?: "text" | "numeric" | "decimal" | "tel" | "search";
  invalid?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  availability?: AvailabilitySnapshot;
  describedBy?: string;
  prefix?: string;
  suffix?: string;
  ariaLabel?: string;
}) {
  const status = availability?.status;
  const showIcon = status === "checking" || status === "available" || status === "taken";
  return (
    <div className="relative">
      {prefix && (
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#6C8398]">
          {prefix}
        </span>
      )}
      <input
        id={id}
        name={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        maxLength={maxLength}
        inputMode={inputMode}
        disabled={disabled}
        readOnly={readOnly}
        aria-invalid={invalid || status === "taken" || undefined}
        aria-describedby={describedBy}
        aria-label={ariaLabel}
        className={cn(
          INPUT,
          invalid || status === "taken" ? INPUT_ERROR : INPUT_OK,
          prefix && "pl-7",
          (suffix || showIcon) && "pr-10",
          disabled && "cursor-not-allowed bg-[#F8FCFF] text-[#8AA0B3]",
          readOnly && "bg-[#F8FCFF]"
        )}
      />
      {suffix && !showIcon && (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#6C8398]">
          {suffix}
        </span>
      )}
      {showIcon && (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
          {status === "checking" && <Loader2 size={15} className="animate-spin text-[#6C8398]" />}
          {status === "available" && <Check size={15} className="text-[#178C68]" />}
          {status === "taken" && <AlertCircle size={15} className="text-[#B23A48]" />}
        </span>
      )}
    </div>
  );
}

export function MoneyInput({
  id,
  value,
  onChange,
  onBlur,
  placeholder = "0",
  invalid = false,
  disabled = false,
  readOnly = false,
  describedBy,
  ariaLabel,
}: {
  id: string;
  value: string;
  onChange: (rawValue: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  invalid?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  describedBy?: string;
  ariaLabel?: string;
}) {
  const formatThousands = (raw: string): string => {
    if (!raw) return "";
    const cleaned = String(raw).replace(/[^\d.]/g, "");
    if (!cleaned) return "";
    const [intPart, decPart] = cleaned.split(".");
    const formattedInt = (intPart || "0").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return decPart !== undefined ? `${formattedInt},${decPart}` : formattedInt;
  };

  const normalizeInput = (text: string): string => {
    const cleaned = text.replace(/\./g, "").replace(/[^\d,]/g, "");
    if (!cleaned) return "";
    const [intPart, ...rest] = cleaned.split(",");
    const digits = intPart.replace(/^0+(?=\d)/, "");
    if (rest.length > 0) {
      const dec = rest.join("").slice(0, 4);
      return `${digits || "0"}.${dec}`;
    }
    return digits;
  };

  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#6C8398]">
        $
      </span>
      <input
        id={id}
        name={id}
        type="text"
        inputMode="numeric"
        value={formatThousands(value)}
        onChange={(event) => onChange(normalizeInput(event.target.value))}
        onBlur={onBlur}
        placeholder={placeholder}
        disabled={disabled}
        readOnly={readOnly}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        aria-label={ariaLabel}
        className={cn(
          INPUT,
          invalid ? INPUT_ERROR : INPUT_OK,
          "pl-7",
          disabled && "cursor-not-allowed bg-[#F8FCFF] text-[#8AA0B3]",
          readOnly && "bg-[#F8FCFF]"
        )}
      />
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  compact = false,
  disabledNote,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  compact?: boolean;
  disabledNote?: string;
}) {
  const control = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1] disabled:cursor-not-allowed disabled:opacity-60",
        !compact && "mt-0.5",
        checked ? "bg-[#246FC1]" : "bg-[#CBDDEB]"
      )}
    >
      <span
        className={cn(
          "absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform",
          checked ? "translate-x-[22px]" : "translate-x-0.5"
        )}
      />
    </button>
  );
  if (compact) return control;
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-3 rounded-xl border border-[#EAF3FB] bg-[#FBFDFF] px-3.5 py-3",
        disabled && "bg-[#F8FCFF]"
      )}
    >
      <div className="min-w-0">
        <p className="text-xs font-bold text-[#102F4B]">{label}</p>
        {description && <p className="mt-0.5 text-[11px] leading-snug text-[#6C8398]">{description}</p>}
        {disabled && disabledNote && <p className="mt-0.5 text-[11px] font-medium text-[#8A5A12]">{disabledNote}</p>}
      </div>
      {control}
    </div>
  );
}

export interface WizardStepMeta {
  id: string;
  label: string;
  shortLabel: string;
}

export function WizardStepper({
  steps,
  current,
  reached,
  onSelect,
}: {
  steps: WizardStepMeta[];
  current: number;
  reached: number;
  onSelect: (index: number) => void;
}) {
  return (
    <nav aria-label="Pasos del asistente de producto" className="w-full">
      <ol className="flex min-w-0 items-stretch gap-1 overflow-x-auto rounded-2xl border border-[#EAF3FB] bg-white p-1.5 [scrollbar-width:thin]">
        {steps.map((step, index) => {
          const isCurrent = index === current;
          const isComplete = index < reached && index !== current;
          const disabled = index > reached && index !== current;
          return (
            <li key={step.id} className="min-w-0 shrink-0">
              <button
                type="button"
                onClick={() => !disabled && onSelect(index)}
                disabled={disabled}
                aria-current={isCurrent ? "step" : undefined}
                title={step.label}
                className={cn(
                  "flex h-11 items-center gap-2 rounded-xl px-2.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1] disabled:cursor-not-allowed disabled:opacity-50 sm:px-3",
                  isCurrent
                    ? "bg-[#E8F0FE] text-[#246FC1]"
                    : isComplete
                    ? "text-[#178C68] hover:bg-[#ECFAF4]"
                    : "text-[#526E85] hover:bg-[#F8FCFF]"
                )}
              >
                <span
                  className={cn(
                    "grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[11px] font-extrabold",
                    isCurrent
                      ? "border-[#246FC1] bg-[#246FC1] text-white"
                      : isComplete
                      ? "border-[#B9E6D6] bg-[#ECFAF4] text-[#178C68]"
                      : "border-[#D9ECFA] bg-white text-[#8AA0B3]"
                  )}
                >
                  {isComplete ? <Check size={12} /> : index + 1}
                </span>
                <span className="hidden truncate text-xs font-bold sm:block lg:hidden xl:block">{step.label}</span>
                <span className="truncate text-xs font-bold sm:hidden">{step.shortLabel}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function InlineAlert({
  tone = "error",
  children,
  action,
}: {
  tone?: "error" | "warning" | "info" | "success";
  children: ReactNode;
  action?: ReactNode;
}) {
  const tones = {
    error: "border-[#F2C9D0] bg-[#FFF6F7] text-[#9B2C3F]",
    warning: "border-[#F0D9A8] bg-[#FFF8E8] text-[#8A5A12]",
    info: "border-[#CFE3F7] bg-[#EEF6FF] text-[#1D4F86]",
    success: "border-[#B9E6D6] bg-[#ECFAF4] text-[#178C68]",
  };
  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-2 rounded-xl border p-3 text-xs font-medium",
        tones[tone]
      )}
      role={tone === "error" ? "alert" : "status"}
    >
      <span className="flex min-w-0 items-start gap-2">
        <AlertCircle size={14} className="mt-0.5 shrink-0" />
        <span className="min-w-0 leading-snug">{children}</span>
      </span>
      {action}
    </div>
  );
}
