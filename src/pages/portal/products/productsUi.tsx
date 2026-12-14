import { AlertCircle, Building2, Cloud, Loader2, Package, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { PortalCompany } from "@/components/layout/PortalLayout";
import { cn } from "@/lib/utils";
import { useAuthenticatedImage, useSignedImage } from "./useProductImage";
import type { AvailabilitySnapshot } from "./productForm";
import type { SignedImageUrls } from "./productTypes";

export function ProductStatusPill({ active }: { active: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold",
        active
          ? "border-[#B9E6D6] bg-[#ECFAF4] text-[#178C68]"
          : "border-[#E3EBF2] bg-[#F4F7FA] text-[#6C8398]"
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", active ? "bg-[#178C68]" : "bg-[#8AA0B3]")} />
      {active ? "Activo" : "Inactivo"}
    </span>
  );
}

export function IconAction({
  label,
  icon,
  onClick,
  disabled = false,
  tone = "blue",
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: "blue" | "amber" | "red";
}) {
  const tones = {
    blue: "text-[#526E85] hover:bg-[#EEF6FF] hover:text-[#246FC1]",
    amber: "text-[#526E85] hover:bg-[#FFF8E8] hover:text-[#8A5A12]",
    red: "text-[#526E85] hover:bg-[#FFF1F3] hover:text-[#B23A48]",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn(
        "grid h-8 w-8 place-items-center rounded-lg transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1] disabled:cursor-not-allowed disabled:opacity-40",
        tones[tone]
      )}
    >
      {icon}
    </button>
  );
}

export function ProductAvailabilityHint({ state }: { state: AvailabilitySnapshot }) {
  if (state.status === "idle") return null;
  if (state.status === "checking") {
    return (
      <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#526E85]" role="status">
        <Loader2 size={12} className="animate-spin" /> Verificando disponibilidad…
      </p>
    );
  }
  if (state.status === "available") {
    return (
      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#178C68]" role="status">
        <ShieldCheck size={12} /> Disponible
      </p>
    );
  }
  if (state.status === "taken") {
    return (
      <p className="flex items-start gap-1.5 text-[11px] font-semibold text-[#B23A48]" role="alert">
        <AlertCircle size={12} className="mt-0.5 shrink-0" /> {state.message || "Este valor ya está en uso."}
      </p>
    );
  }
  return (
    <p className="flex items-start gap-1.5 text-[11px] font-medium text-[#8A5A12]" role="status">
      {state.message || "No se pudo verificar; se validará al guardar."}
    </p>
  );
}

export function ProductThumb({
  companyId,
  productId,
  imageId,
  name,
  size = "md",
  variant,
  urls,
  className,
}: {
  companyId: string;
  productId: number | string;
  imageId?: number | null;
  name: string;
  size?: "sm" | "md" | "lg";
  variant?: "thumbnail" | "medium" | "full";
  urls?: SignedImageUrls;
  className?: string;
}) {
  const resolvedVariant = variant || (size === "lg" ? "full" : "thumbnail");
  const { direct, onError } = useSignedImage(companyId, productId, imageId, resolvedVariant, urls);
  const { url, loading, error } = useAuthenticatedImage(
    companyId,
    productId,
    imageId,
    resolvedVariant,
    !direct
  );
  const source = direct?.url || url;
  const widths: Record<string, number> = { thumbnail: 160, medium: 640, full: 1600 };
  const srcSet = direct && urls
    ? Object.entries(urls)
        .map(([keyName, value]) => `${value.url} ${widths[keyName] || 1600}w`)
        .join(", ")
    : undefined;
  const sizes = size === "lg" ? "(max-width: 640px) 160px, 176px" : "48px";
  const dimensions = size === "sm" ? "h-10 w-10" : size === "lg" ? "h-full w-full" : "h-12 w-12";
  const iconSize = size === "sm" ? 16 : size === "lg" ? 34 : 18;
  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-xl border border-[#EAF3FB] bg-[#F4F9FD] text-[#8AA0B3]",
        dimensions,
        className
      )}
      aria-hidden={source ? undefined : true}
    >
      {source ? (
        <img
          src={source}
          srcSet={srcSet}
          sizes={srcSet ? sizes : undefined}
          alt={`Imagen de ${name}`}
          className="h-full w-full object-cover"
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={direct ? onError : undefined}
        />
      ) : loading ? (
        <span className="h-full w-full animate-pulse bg-[#EAF3FB]" role="status" aria-label="Cargando imagen" />
      ) : (
        <span title={error ? "No se pudo cargar la imagen" : "Sin imagen"}>
          <Package size={iconSize} />
        </span>
      )}
    </span>
  );
}

export function CompanyChips({
  company,
  roleLabel,
  canManage,
}: {
  company: PortalCompany | null;
  roleLabel: string;
  canManage: boolean;
}) {
  if (!company) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D9ECFA] bg-white px-2.5 py-1 text-[#39566F]">
        <Building2 size={12} className="text-[#246FC1]" /> {company.legal_name}
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D9ECFA] bg-white px-2.5 py-1 text-[#39566F]">
        <Cloud size={12} className="text-[#246FC1]" /> {company.environment === "production" ? "Producción" : "Sandbox"}
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D9ECFA] bg-white px-2.5 py-1 text-[#39566F]">
        <ShieldCheck size={12} className="text-[#246FC1]" /> {roleLabel || "Portal empresarial"}
      </span>
      {!canManage && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F0D9A8] bg-[#FFF8E8] px-2.5 py-1 text-[#8A5A12]">
          Solo lectura
        </span>
      )}
    </div>
  );
}

const STAT_TONES: Record<string, { wrap: string; icon: string }> = {
  blue: { wrap: "border-[#D9ECFA] bg-white", icon: "bg-[#E8F0FE] text-[#246FC1]" },
  teal: { wrap: "border-[#CDEDE2] bg-white", icon: "bg-[#ECFAF4] text-[#178C68]" },
  amber: { wrap: "border-[#F0E2C4] bg-white", icon: "bg-[#FFF8E8] text-[#8A5A12]" },
  slate: { wrap: "border-[#E3EBF2] bg-white", icon: "bg-[#F4F7FA] text-[#6C8398]" },
};

export function ProductStatTile({
  label,
  hint,
  value,
  icon: Icon,
  tone,
  loading,
}: {
  label: string;
  hint: string;
  value?: number;
  icon: LucideIcon;
  tone: keyof typeof STAT_TONES;
  loading: boolean;
}) {
  const colors = STAT_TONES[tone] || STAT_TONES.blue;
  return (
    <article className={cn("flex items-start gap-3 rounded-2xl border p-4 shadow-[0_1px_3px_rgba(16,47,75,0.04)]", colors.wrap)}>
      <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", colors.icon)}>
        <Icon size={18} />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">{label}</p>
        {loading ? (
          <span className="mt-1.5 block h-6 w-14 animate-pulse rounded bg-[#EEF6FC]" aria-label={`Cargando ${label}`} />
        ) : (
          <p className="mt-0.5 text-2xl font-extrabold leading-tight text-[#102F4B]">
            {typeof value === "number" ? new Intl.NumberFormat("es-CO").format(value) : "—"}
          </p>
        )}
        <p className="mt-0.5 text-[11px] text-[#8AA0B3]">{hint}</p>
      </div>
    </article>
  );
}

export function StockBadge({ value }: { value?: string | number | null }) {
  const quantity = Number(value ?? 0);
  const hasStock = Number.isFinite(quantity) && quantity > 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums",
        hasStock ? "bg-[#E8F0FE] text-[#246FC1]" : "bg-[#FDEBED] text-[#9B2C3F]"
      )}
      title={hasStock ? "Existencias disponibles" : "Sin unidades disponibles"}
    >
      {hasStock
        ? new Intl.NumberFormat("es-CO", { minimumFractionDigits: 0, maximumFractionDigits: 3 }).format(quantity)
        : "Sin existencias"}
    </span>
  );
}
