import { Link } from "react-router-dom";
import { ArrowUpRight, CheckCircle2, LockKeyhole, Radio, RefreshCw, Smartphone, Wifi, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NuvviPaySocketState } from "@/hooks/useNuvviPaySocket";
import type { NuvviPaySubscription } from "@/services/nuvvipayApi";

export function NuvviPayBrandMark({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const dimensions = size === "sm" ? "h-9 w-9 text-[11px]" : size === "lg" ? "h-12 w-12 text-sm" : "h-10 w-10 text-xs";
  return (
    <span className={cn("relative grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#4F9FF0] to-[#1B59A1] font-extrabold text-white shadow-[0_8px_20px_rgba(36,111,193,0.28)]", dimensions)}>
      <span className="font-manrope tracking-tight">NP</span>
      <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#178C68]" />
    </span>
  );
}

export function LiveConnectionPill({ state }: { state: NuvviPaySocketState }) {
  const config = {
    connected: { label: "Tiempo real conectado", className: "border-[#A7E6D1] bg-[#EBFBF5] text-[#178C68]", dot: "bg-[#178C68]", icon: Wifi },
    connecting: { label: "Conectando…", className: "border-[#D9ECFA] bg-[#F8FCFF] text-[#246FC1]", dot: "bg-[#246FC1]", icon: RefreshCw },
    reconnecting: { label: "Reconectando…", className: "border-[#F5D487] bg-[#FFF8E6] text-[#946200]", dot: "bg-[#B97812]", icon: RefreshCw },
    disconnected: { label: "Sin conexión en vivo", className: "border-[#D9ECFA] bg-[#F8FCFF] text-[#6C8398]", dot: "bg-[#8AA0B3]", icon: WifiOff },
    unauthorized: { label: "Sesión vencida", className: "border-[#F8B4B4] bg-[#FEF2F2] text-[#B91C1C]", dot: "bg-[#C94455]", icon: WifiOff },
    subscription_required: { label: "Suscripción requerida", className: "border-[#F5D487] bg-[#FFF8E6] text-[#946200]", dot: "bg-[#B97812]", icon: LockKeyhole },
  }[state];
  const Icon = config.icon;
  return (
    <span className={cn("inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-bold", config.className)}>
      <span className="relative flex h-2 w-2">
        {state === "connected" && <span className={cn("absolute inline-flex h-full w-full animate-ping rounded-full opacity-60", config.dot)} />}
        <span className={cn("relative inline-flex h-2 w-2 rounded-full", config.dot)} />
      </span>
      <Icon size={12} className={state === "connecting" || state === "reconnecting" ? "animate-spin" : ""} />
      {config.label}
    </span>
  );
}

export function NuvviPayLockedCard({
  subscription,
  loadingSubscription,
}: {
  subscription?: NuvviPaySubscription | null;
  loadingSubscription?: boolean;
}) {
  return (
    <div className="mx-auto max-w-[900px] space-y-5">
      <section className="overflow-hidden rounded-3xl border border-[#D9ECFA] bg-white shadow-[0_18px_50px_rgba(16,47,75,0.08)]">
        <div className="relative bg-gradient-to-br from-[#0B2944] via-[#102F4B] to-[#1B59A1] px-6 py-8 text-white sm:px-9 sm:py-10">
          <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[#4F9FF0]/30 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-10 h-52 w-52 rounded-full bg-[#69AAF0]/20 blur-3xl" />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold backdrop-blur-sm">
                <LockKeyhole size={12} /> NUVVIPAY
              </span>
              <h1 className="mt-4 font-manrope text-2xl font-extrabold tracking-tight sm:text-3xl">
                NuvviPay requiere una suscripción activa
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-white/75">
                Para iniciar sesión en Nuvvi Móvil y recibir los pagos de tu negocio por Nequi y Daviplata en tiempo real, tu suscripción Nuvvi debe estar activa.
              </p>
            </div>
            <div className="grid h-20 w-20 shrink-0 place-items-center rounded-3xl border border-white/15 bg-white/10 backdrop-blur-md">
              <NuvviPayBrandMark size="lg" />
            </div>
          </div>
        </div>
        <div className="grid gap-4 p-6 sm:grid-cols-2 sm:p-8">
          <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6C8398]">Estado de tu suscripción</p>
            {loadingSubscription ? (
              <div className="mt-3 h-6 w-40 animate-pulse rounded-lg bg-[#E6F1FA]" />
            ) : (
              <>
                <p className="mt-2 font-manrope text-lg font-extrabold text-[#102F4B]">
                  {subscription?.plan_name || "Sin suscripción registrada"}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className={cn(
                    "rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                    subscription?.is_active ? "bg-[#D8F5EB] text-[#178C68]" : "bg-[#FFF8E6] text-[#946200]",
                  )}>
                    {subscription?.is_active ? "Activa" : subscription?.status_label || "No activa"}
                  </span>
                  {subscription?.current_period_end && (
                    <span className="text-[11px] font-semibold text-[#6C8398]">
                      Vigencia hasta {new Date(subscription.current_period_end).toLocaleDateString("es-CO", { dateStyle: "medium" })}
                    </span>
                  )}
                </div>
                <p className="mt-3 text-xs leading-relaxed text-[#526E85]">
                  {subscription?.reason || "Regulariza tu suscripción para habilitar NuvviPay."}
                </p>
              </>
            )}
            <Link
              to="/app/suscripcion"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#246FC1] px-4 py-2.5 text-xs font-bold text-white shadow-[0_8px_20px_rgba(36,111,193,0.25)] transition hover:bg-[#1B59A1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1]"
            >
              Ir a mi suscripción <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="rounded-2xl border border-[#D9ECFA] bg-white p-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6C8398]">Lo que desbloqueas con NuvviPay</p>
            <ul className="mt-3 space-y-2.5 text-xs text-[#39566F]">
              {[
                "Vinculación segura de la app móvil con código temporal.",
                "Detección de pagos Nequi y Daviplata desde notificaciones y SMS en Android.",
                "Recepción de movimientos en tiempo real por WebSocket.",
                "Configuración de monitoreo y dispositivos desde la web.",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[#178C68]" />
                  <span className="leading-relaxed">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <div className="flex items-center justify-center gap-2 text-[11px] font-semibold text-[#6C8398]">
        <Radio size={13} className="text-[#246FC1]" />
        La conexión en tiempo real se habilita automáticamente cuando tu suscripción queda activa.
      </div>
    </div>
  );
}

export function NuvviPayPageHeader({
  title,
  subtitle,
  socketState,
  actions,
}: {
  title: string;
  subtitle: string;
  socketState?: NuvviPaySocketState;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
      <div className="flex items-start gap-3">
        <NuvviPayBrandMark />
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-manrope text-2xl font-extrabold tracking-tight text-[#102F4B]">{title}</h1>
            {socketState && <LiveConnectionPill state={socketState} />}
          </div>
          <p className="mt-1 max-w-2xl text-sm text-[#6C8398]">{subtitle}</p>
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PlatformIcon({ platform }: { platform: string }) {
  if (platform === "ios") return <Smartphone size={16} className="text-[#246FC1]" />;
  return <Smartphone size={16} className="text-[#178C68]" />;
}

type NuvviPaySourceKey = "nequi" | "daviplata" | "bancolombia";

const SOURCE_META: Record<
  NuvviPaySourceKey,
  {
    label: string;
    logoSrc: string;
    alt: string;
    badgeBorder: string;
    softBg: string;
    text: string;
    heightClass: Record<"sm" | "md" | "lg", string>;
  }
> = {
  nequi: {
    label: "Nequi",
    logoSrc: "/images/nuvvipay/nequi.svg",
    alt: "Logo de Nequi",
    badgeBorder: "border-[#DDD1FF]",
    softBg: "bg-[#F3EEFF]",
    text: "text-[#5B21B6]",
    heightClass: { sm: "h-3", md: "h-3.5", lg: "h-4" },
  },
  daviplata: {
    label: "Daviplata",
    logoSrc: "/images/nuvvipay/daviplata.webp",
    alt: "Logo de DaviPlata",
    badgeBorder: "border-[#FBCFD3]",
    softBg: "bg-[#FDECEE]",
    text: "text-[#B91C1C]",
    heightClass: { sm: "h-3", md: "h-3.5", lg: "h-4" },
  },
  bancolombia: {
    label: "Bancolombia",
    logoSrc: "/images/nuvvipay/bancolombia.webp",
    alt: "Logo de Bancolombia",
    badgeBorder: "border-[#FDE68A]",
    softBg: "bg-[#FFFBEB]",
    text: "text-[#92400E]",
    heightClass: { sm: "h-2.5", md: "h-3", lg: "h-3.5" },
  },
};

export function resolveNuvviPaySourceMeta(source: string) {
  const key = (source || "").toLowerCase();
  if (key === "nequi" || key === "daviplata" || key === "bancolombia") {
    return SOURCE_META[key];
  }
  return null;
}

export function NuvviPaySourceBadge({
  source,
  label,
  size = "md",
  className,
}: {
  source: string;
  label?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const meta = resolveNuvviPaySourceMeta(source);
  if (!meta) {
    return (
      <span className={cn("inline-flex items-center rounded-full border border-[#D9ECFA] bg-white px-2.5 py-1 text-[10.5px] font-extrabold text-[#39566F]", className)}>
        {label || source || "Pago"}
      </span>
    );
  }
  const padClass = size === "sm" ? "h-6 px-2" : size === "lg" ? "h-8 px-3" : "h-7 px-2.5";
  return (
    <span
      title={label || meta.label}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full border bg-white shadow-[0_1px_2px_rgba(16,47,75,0.04)]",
        meta.badgeBorder,
        padClass,
        className,
      )}
    >
      <img
        src={meta.logoSrc}
        alt={meta.alt}
        className={cn("w-auto max-w-[96px] object-contain", meta.heightClass[size])}
        loading="lazy"
      />
    </span>
  );
}

export function NuvviPaySourceLogo({
  source,
  size = "md",
  className,
}: {
  source: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const meta = resolveNuvviPaySourceMeta(source);
  if (!meta) return null;
  return (
    <img
      src={meta.logoSrc}
      alt={meta.alt}
      className={cn("w-auto object-contain", meta.heightClass[size], className)}
      loading="lazy"
    />
  );
}
