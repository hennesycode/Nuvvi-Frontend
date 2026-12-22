import { useCallback, useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Bell,
  HelpCircle,
  KeyRound,
  Lock,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { Modal } from "@/components/ui/Modal";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { useNuvviPaySocket } from "@/hooks/useNuvviPaySocket";
import { useNuvviPayVoice } from "@/hooks/useNuvviPayVoice";
import { NuvviPayVoiceModal } from "@/components/nuvvipay/NuvviPayVoiceModal";
import { NuvviPayVoicePanel } from "@/components/nuvvipay/NuvviPayVoicePanel";
import {
  formatNuvviPayCop,
  formatNuvviPayDate,
  nuvvipayApi,
  relativeTime,
  type NuvviPayConfig,
  type NuvviPayContext,
  type NuvviPayDevice,
  type NuvviPayMovement,
  type NuvviPaySocketEvent,
} from "@/services/nuvvipayApi";
import {
  LiveConnectionPill,
  NuvviPayLockedCard,
  NuvviPayPageHeader,
  NuvviPaySourceBadge,
  PlatformIcon,
} from "@/components/nuvvipay/NuvviPayShared";
import { ApiIntegrationTab } from "@/components/nuvvipay/NuvviPayApiTab";
import { NuvviPayHelpModal } from "@/components/nuvvipay/NuvviPayHelpModal";
import { IosShortcutTab } from "@/components/nuvvipay/NuvviPayIosTab";
import { cn } from "@/lib/utils";

const CONFIG_ROWS: Array<{
  key: keyof Pick<NuvviPayConfig, "is_active" | "capture_notifications" | "capture_sms" | "local_alerts_enabled">;
  title: string;
  description: string;
  icon: typeof ShieldCheck;
}> = [
  {
    key: "is_active",
    title: "Monitoreo NuvviPay activo",
    description: "Permite que la app vinculada reporte movimientos a esta empresa en tiempo real.",
    icon: ShieldCheck,
  },
  {
    key: "capture_notifications",
    title: "Capturar notificaciones",
    description: "Lee notificaciones del teléfono para detectar ingresos de Nequi, Daviplata y Bancolombia.",
    icon: Bell,
  },
  {
    key: "capture_sms",
    title: "Capturar mensajes de texto",
    description: "Analiza SMS entrantes de Nequi, Daviplata y Bancolombia, incluso con la app cerrada.",
    icon: MessageSquare,
  },
  {
    key: "local_alerts_enabled",
    title: "Avisos y voz en vivo",
    description: "Habilita notificaciones y el anuncio neuronal en español cuando se detecta un pago.",
    icon: Volume2,
  },
];

export function NuvviPayConfigPage() {
  const { portal, isLoading: portalLoading } = useOutletContext<{ portal?: PortalContextData; isLoading: boolean }>();
  const companyId = portal?.active_company?.id;
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"general" | "iphone" | "api">("general");
  const [helpOpen, setHelpOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [deviceToRevoke, setDeviceToRevoke] = useState<NuvviPayDevice | null>(null);
  const [lastLiveMovement, setLastLiveMovement] = useState<NuvviPayMovement | null>(null);

  const contextQuery = useQuery({
    queryKey: ["nuvvipay-context", companyId],
    queryFn: () => nuvvipayApi.getContext(companyId as string),
    enabled: Boolean(companyId),
    refetchInterval: 30000,
    retry: 1,
  });
  const context = contextQuery.data;
  const subscriptionActive = Boolean(context?.subscription_active);

  const voice = useNuvviPayVoice({
    companyId,
    availableVoices: context?.voices,
    companyVoiceId: context?.config?.voice_id,
  });
  const voiceEnabledRef = useRef(true);
  voiceEnabledRef.current = Boolean(voice.preferences.enabled && (context?.config?.local_alerts_enabled ?? true));
  const enqueueMovementRef = useRef(voice.enqueueMovement);
  enqueueMovementRef.current = voice.enqueueMovement;

  const handleSocketEvent = useCallback(
    (event: NuvviPaySocketEvent) => {
      if (event.event === "movement.created") {
        setLastLiveMovement(event.movement);
        inventoryToast.success(
          `Nuevo pago ${event.movement.source_label}: ${formatNuvviPayCop(event.movement.amount_cop)}`,
        );
        if (voiceEnabledRef.current) {
          enqueueMovementRef.current(event.movement);
        }
        void queryClient.invalidateQueries({ queryKey: ["nuvvipay-context", companyId] });
        void queryClient.invalidateQueries({ queryKey: ["nuvvipay-movements", companyId] });
      } else if (event.event === "device.updated") {
        void queryClient.invalidateQueries({ queryKey: ["nuvvipay-context", companyId] });
      } else if (event.event === "config.updated") {
        queryClient.setQueryData<NuvviPayContext>(["nuvvipay-context", companyId], (old) =>
          old ? { ...old, config: event.config } : old,
        );
      } else if (event.event === "error" && event.code === "device_revoked") {
        inventoryToast.info("Un dispositivo fue desvinculado de NuvviPay.");
      }
    },
    [companyId, queryClient],
  );

  const socketState = useNuvviPaySocket({
    companyId,
    enabled: Boolean(companyId) && subscriptionActive,
    onEvent: handleSocketEvent,
  });

  const configMutation = useMutation({
    mutationFn: (payload: Partial<Pick<NuvviPayConfig, "is_active" | "capture_notifications" | "capture_sms" | "local_alerts_enabled" | "voice_id">>) =>
      nuvvipayApi.updateConfig(companyId as string, payload),
    onSuccess: (config) => {
      queryClient.setQueryData<NuvviPayContext>(["nuvvipay-context", companyId], (old) =>
        old ? { ...old, config } : old,
      );
      inventoryToast.success("Configuración actualizada y sincronizada en tiempo real.");
    },
    onError: () => inventoryToast.error("No se pudo actualizar la configuración."),
  });

  const revokeMutation = useMutation({
    mutationFn: (deviceId: string) => nuvvipayApi.revokeDevice(companyId as string, deviceId),
    onSuccess: () => {
      setDeviceToRevoke(null);
      inventoryToast.success("Dispositivo desvinculado correctamente.");
      void queryClient.invalidateQueries({ queryKey: ["nuvvipay-context", companyId] });
    },
    onError: () => inventoryToast.error("No se pudo desvincular el dispositivo."),
  });

  if (portalLoading) {
    return (
      <div className="mx-auto max-w-[1400px] space-y-4">
        <div className="h-24 animate-pulse rounded-3xl bg-white/80" />
        <div className="h-56 animate-pulse rounded-3xl bg-white/80" />
      </div>
    );
  }

  if (!companyId) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-[#D9ECFA] bg-white p-8 text-center">
        <p className="font-manrope text-lg font-extrabold text-[#102F4B]">Selecciona una empresa</p>
        <p className="mt-1 text-sm text-[#6C8398]">NuvviPay se configura por empresa. Elige una empresa activa en el selector superior.</p>
      </div>
    );
  }

  if (contextQuery.isLoading) {
    return (
      <div className="mx-auto max-w-[1400px] space-y-5">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 animate-pulse rounded-2xl bg-[#E6F1FA]" />
          <div className="space-y-2">
            <div className="h-6 w-44 animate-pulse rounded-lg bg-[#E6F1FA]" />
            <div className="h-3 w-72 animate-pulse rounded-lg bg-[#EEF6FC]" />
          </div>
        </div>
        <div className="h-56 animate-pulse rounded-3xl bg-white/85" />
        <div className="grid gap-5 xl:grid-cols-2">
          <div className="h-80 animate-pulse rounded-3xl bg-white/85" />
          <div className="h-80 animate-pulse rounded-3xl bg-white/85" />
        </div>
      </div>
    );
  }

  if (contextQuery.isError || !context) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-[#F8B4B4] bg-[#FEF2F2] p-8 text-center">
        <p className="font-manrope text-lg font-extrabold text-[#B91C1C]">No pudimos cargar NuvviPay</p>
        <p className="mt-1 text-sm text-[#8C3B45]">Revisa tu conexión e intenta nuevamente.</p>
        <button
          type="button"
          onClick={() => void contextQuery.refetch()}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#B91C1C] ring-1 ring-[#F8B4B4] hover:bg-[#FFF7F7]"
        >
          <RefreshCw size={14} /> Reintentar
        </button>
      </div>
    );
  }

  if (!context.subscription_active) {
    return <NuvviPayLockedCard subscription={context.subscription} />;
  }

  const { config, devices, stats, company, subscription } = context;
  const onlineDevices = devices.filter((device) => device.is_online).length;
  const canManage = ["Titular", "Owner", "Admin", "Administrador"].includes(
    portal?.active_company?.role_label || "",
  );

  const tabs: Array<{ id: "general" | "iphone" | "api"; label: string; icon: typeof Smartphone }> = [
    { id: "general", label: "General", icon: Smartphone },
    { id: "iphone", label: "iPhone · Atajos", icon: Smartphone },
    { id: "api", label: "API y Webhooks", icon: KeyRound },
  ];

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 animate-in fade-in duration-300">
      <NuvviPayPageHeader
        title="NuvviPay"
        subtitle="Recibe pagos de Nequi, Daviplata y Bancolombia en tiempo real desde la app móvil, Atajos de iPhone y la API."
        socketState={socketState}
        actions={[
          <button
            key="voice"
            type="button"
            onClick={() => {
              voice.unlockAudio();
              setVoiceModalOpen(true);
            }}
            className={cn(
              "inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1]",
              voice.preferences.enabled && (context?.config?.local_alerts_enabled ?? true)
                ? "border-[#A7E6D1] bg-[#EBFBF5] text-[#178C68] hover:bg-[#DCF6EC]"
                : "border-[#D9ECFA] bg-white text-[#6C8398] hover:bg-[#F8FCFF]",
            )}
          >
            {voice.preferences.enabled && (context?.config?.local_alerts_enabled ?? true) ? (
              <Volume2 size={14} />
            ) : (
              <VolumeX size={14} />
            )}
            Audio y voz
          </button>,
          <button
            key="help"
            type="button"
            onClick={() => setHelpOpen(true)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#BFDDFB] bg-[#F1F8FF] px-3.5 py-2 text-xs font-bold text-[#246FC1] transition hover:bg-[#E6F2FF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1]"
          >
            <HelpCircle size={14} />
            Ayuda
          </button>,
          <button
            key="refresh"
            type="button"
            onClick={() => void contextQuery.refetch()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3.5 py-2 text-xs font-bold text-[#39566F] transition hover:bg-[#F8FCFF] hover:text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1]"
          >
            <RefreshCw size={14} className={contextQuery.isFetching ? "animate-spin" : ""} />
            Actualizar
          </button>,
          <Link
            key="movements"
            to="/app/nuvvipay/movimientos"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#246FC1] px-3.5 py-2 text-xs font-bold text-white shadow-[0_8px_20px_rgba(36,111,193,0.24)] transition hover:bg-[#1B59A1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1]"
          >
            Ver movimientos <ArrowRight size={14} />
          </Link>,
        ]}
      />

      <div role="tablist" aria-label="Secciones de NuvviPay" className="inline-flex flex-wrap gap-1 rounded-2xl border border-[#D9ECFA] bg-white p-1.5 shadow-[0_6px_20px_rgba(16,47,75,0.04)]">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1]",
                selected
                  ? "bg-[#246FC1] text-white shadow-[0_6px_16px_rgba(36,111,193,0.22)]"
                  : "text-[#526E85] hover:bg-[#F1F8FF] hover:text-[#102F4B]",
              )}
            >
              <Icon size={14} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "general" && (
        <>
      {/* Hero en tiempo real */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#0B2944] via-[#102F4B] to-[#1B59A1] p-6 text-white shadow-[0_22px_60px_rgba(11,41,68,0.32)] sm:p-7">
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[#4F9FF0]/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-[#69AAF0]/20 blur-3xl" />
        <div className="relative grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold backdrop-blur-sm">
                <ShieldCheck size={12} className="text-[#6EE7B7]" /> Suscripción activa · {subscription.plan_name}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold backdrop-blur-sm">
                <span className="relative flex h-2 w-2">
                  {socketState === "connected" && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#6EE7B7] opacity-70" />}
                  <span className={cn("relative inline-flex h-2 w-2 rounded-full", socketState === "connected" ? "bg-[#6EE7B7]" : "bg-[#FCD34D]")} />
                </span>
                {socketState === "connected" ? "WebSocket en vivo" : "Conectando WebSocket…"}
              </span>
            </div>
            <h2 className="mt-4 font-manrope text-2xl font-extrabold tracking-tight sm:text-[26px]">
              Los pagos de tu negocio, conectados en tiempo real
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/70">
              La app Nuvvi Móvil, los Atajos de iPhone y las plataformas conectadas por API detectan los ingresos de Nequi, Daviplata y Bancolombia y los envían por WebSocket en tiempo real. Cada movimiento queda registrado, validado y disponible al instante para tu equipo.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
              <div className="rounded-2xl border border-white/10 bg-white/10 p-3.5 backdrop-blur-sm">
                <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">Hoy</p>
                <p className="mt-1 font-manrope text-xl font-extrabold tabular-nums">{formatNuvviPayCop(stats.today_total)}</p>
                <p className="text-[11px] font-semibold text-white/60">{stats.today_count} {stats.today_count === 1 ? "pago" : "pagos"}</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/10 p-3.5 backdrop-blur-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">Nequi hoy</p>
                  <NuvviPaySourceBadge source="nequi" size="sm" className="h-5 px-1.5" />
                </div>
                <p className="mt-1.5 font-manrope text-xl font-extrabold tabular-nums">{formatNuvviPayCop(stats.nequi_today_total)}</p>
                <p className="text-[11px] font-semibold text-white/60">{stats.nequi_today_count} recibidos</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/10 p-3.5 backdrop-blur-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">Daviplata hoy</p>
                  <NuvviPaySourceBadge source="daviplata" size="sm" className="h-5 px-1.5" />
                </div>
                <p className="mt-1.5 font-manrope text-xl font-extrabold tabular-nums">{formatNuvviPayCop(stats.daviplata_today_total)}</p>
                <p className="text-[11px] font-semibold text-white/60">{stats.daviplata_today_count} recibidos</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/10 p-3.5 backdrop-blur-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">Bancolombia hoy</p>
                  <NuvviPaySourceBadge source="bancolombia" size="sm" className="h-5 px-1.5" />
                </div>
                <p className="mt-1.5 font-manrope text-xl font-extrabold tabular-nums">{formatNuvviPayCop(stats.bancolombia_today_total)}</p>
                <p className="text-[11px] font-semibold text-white/60">{stats.bancolombia_today_count} recibidos</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/10 p-3.5 backdrop-blur-sm">
                <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">Dispositivos</p>
                <p className="mt-1 font-manrope text-xl font-extrabold tabular-nums">
                  {onlineDevices}/{stats.active_devices}
                  {subscription.limits?.max_devices !== null && subscription.limits?.max_devices !== undefined && (
                    <span className="ml-1 text-xs font-semibold text-white/60">
                      (máx. {subscription.limits.max_devices})
                    </span>
                  )}
                </p>
                <p className="text-[11px] font-semibold text-white/60">
                  {subscription.limits?.max_notifications_per_month !== null &&
                  subscription.limits?.max_notifications_per_month !== undefined
                    ? `${subscription.limits.used_notifications_month}/${subscription.limits.max_notifications_per_month} avisos mes`
                    : "en línea"}
                </p>
              </div>
            </div>
          </div>
          <div className="relative mx-auto hidden w-full max-w-[300px] xl:block">
            <div className="relative rounded-[28px] border border-white/15 bg-white/10 p-5 backdrop-blur-md">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white shadow-[0_16px_40px_rgba(0,0,0,0.25)]">
                <img src="/logo-favicon-nuvvi.png" alt="NuvviPay" className="h-11 w-11 object-contain" />
              </div>
              <div className="mt-4 space-y-2.5">
                {[
                  { source: "nequi", label: "Pago recibido", amount: "$ 50.000", color: "text-[#C4B5FD]" },
                  { source: "daviplata", label: "Transferencia", amount: "$ 120.500", color: "text-[#FCA5A5]" },
                  { source: "bancolombia", label: "Abono", amount: "$ 300.000", color: "text-[#FDE68A]" },
                  { source: "", label: "Sincronización WebSocket", amount: "En vivo", color: "text-[#6EE7B7]" },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B2944]/50 px-3 py-2.5">
                    {row.source ? (
                      <span className="flex items-center gap-2">
                        <NuvviPaySourceBadge source={row.source} size="sm" className="h-5 px-1.5" />
                        <span className="text-[10.5px] font-semibold text-white/75">{row.label}</span>
                      </span>
                    ) : (
                      <span className="text-[10.5px] font-semibold text-white/70">{row.label}</span>
                    )}
                    <span className={cn("shrink-0 font-manrope text-[11px] font-extrabold", row.color)}>{row.amount}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-center text-[10px] font-semibold text-white/45">Canal seguro autenticado con JWT</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        {[
          {
            title: "App Android",
            badge: "Automática",
            text: "Instala Nuvvi Móvil e inicia sesión con tu cuenta Nuvvi. El teléfono se vincula solo y envía notificaciones y SMS.",
            action: null as null | { label: string; tab: "iphone" | "api" },
            icon: Smartphone,
          },
          {
            title: "iPhone por Atajos",
            badge: "iOS 27+",
            text: "Conecta el iPhone con el enlace de esta página y automatizaciones de Atajos para Nequi, Daviplata, Bancolombia y SMS.",
            action: { label: "Configurar iPhone paso a paso", tab: "iphone" as const },
            icon: Smartphone,
          },
          {
            title: "API y Webhooks",
            badge: "Plataformas externas",
            text: "Conecta ERP, pasarelas o automatizaciones por API Key y recibe cada pago en tiempo real por webhook o WebSocket.",
            action: { label: "Ver API y documentación", tab: "api" as const },
            icon: KeyRound,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="flex flex-col rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-[0_6px_20px_rgba(16,47,75,0.04)]">
              <div className="flex items-center justify-between gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl border border-[#D9ECFA] bg-[#EDF8FF] text-[#246FC1]">
                  <Icon size={17} />
                </span>
                <span className="rounded-full border border-[#D9ECFA] bg-[#F8FCFF] px-2.5 py-0.5 text-[10px] font-bold text-[#526E85]">
                  {item.badge}
                </span>
              </div>
              <p className="mt-3 font-manrope text-sm font-extrabold text-[#102F4B]">{item.title}</p>
              <p className="mt-1 flex-1 text-[11.5px] leading-relaxed text-[#6C8398]">{item.text}</p>
              {item.action && (
                <button
                  type="button"
                  onClick={() => setActiveTab(item.action!.tab)}
                  className="mt-3 inline-flex items-center gap-1 self-start text-[11.5px] font-bold text-[#246FC1] hover:text-[#1B59A1]"
                >
                  {item.action.label} <ArrowRight size={13} />
                </button>
              )}
            </div>
          );
        })}
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        {/* Configuración */}
        <section className="rounded-3xl border border-[#D9ECFA] bg-white p-5 shadow-[0_10px_32px_rgba(16,47,75,0.05)] sm:p-6">
          <div className="flex items-start justify-between gap-3 border-b border-[#EEF6FC] pb-4">
            <div>
              <h2 className="font-manrope text-base font-extrabold text-[#102F4B]">Configuración del monitoreo</h2>
              <p className="mt-0.5 text-xs text-[#6C8398]">Los cambios se aplican a la app móvil y a esta vista en tiempo real.</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A7E6D1] bg-[#EBFBF5] px-2.5 py-1 text-[10px] font-bold text-[#178C68]">
              <ShieldCheck size={11} /> Sincronizado
            </span>
          </div>
          <div className="mt-4 space-y-2.5">
            {CONFIG_ROWS.map((row) => {
              const Icon = row.icon;
              const enabled = Boolean(config[row.key]);
              return (
                <div
                  key={row.key}
                  className="flex items-center gap-3 rounded-2xl border border-[#EEF6FC] bg-[#FBFDFF] p-3.5 transition hover:border-[#D9ECFA]"
                >
                  <span className={cn(
                    "grid h-11 w-11 shrink-0 place-items-center rounded-xl border",
                    enabled ? "border-[#D9ECFA] bg-[#EDF8FF] text-[#246FC1]" : "border-[#EEF6FC] bg-white text-[#8AA0B3]",
                  )}>
                    <Icon size={19} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-manrope text-[13px] font-extrabold text-[#102F4B]">{row.title}</p>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#6C8398]">{row.description}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={row.title}
                    disabled={configMutation.isPending}
                    onClick={() => configMutation.mutate({ [row.key]: !enabled })}
                    className={cn(
                      "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1] disabled:opacity-50",
                      enabled ? "border-[#246FC1] bg-[#246FC1]" : "border-[#BFDDFB] bg-[#DCEBF8]",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-block h-5 w-5 rounded-full bg-white shadow-[0_2px_6px_rgba(16,47,75,0.2)] transition-transform",
                        enabled ? "translate-x-6" : "translate-x-1",
                      )}
                    />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-3.5 text-[11px] leading-relaxed text-[#526E85]">
            <Lock size={14} className="mt-0.5 shrink-0 text-[#178C68]" />
            <span>
              Las notificaciones y SMS se analizan localmente en el teléfono. Solo los pagos detectados y su texto asociado viajan cifrados a NuvviPay mediante HTTPS/WSS y se asocian a tu empresa autenticada.
            </span>
          </div>
        </section>

        {/* Conectar app móvil */}
        <section className="rounded-3xl border border-[#D9ECFA] bg-white p-5 shadow-[0_10px_32px_rgba(16,47,75,0.05)] sm:p-6">
          <div className="flex items-start justify-between gap-3 border-b border-[#EEF6FC] pb-4">
            <div>
              <h2 className="font-manrope text-base font-extrabold text-[#102F4B]">Conecta Nuvvi Móvil</h2>
              <p className="mt-0.5 text-xs text-[#6C8398]">El dispositivo se vincula automáticamente al iniciar sesión con tu cuenta Nuvvi.</p>
            </div>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#EDF8FF] text-[#246FC1] ring-1 ring-[#D9ECFA]">
              <Smartphone size={20} />
            </span>
          </div>

          <ol className="mt-4 space-y-3">
            {[
              { title: "Instala Nuvvi Móvil", text: "Disponible para Android e iPhone. En Android detecta notificaciones y SMS; en iPhone usa registro manual o Atajos iOS 27." },
              { title: "Inicia sesión con tu cuenta Nuvvi", text: "La app valida que tu suscripción Nuvvi esté activa y vincula este dispositivo automáticamente a la empresa, sin códigos." },
            ].map((step, index) => (
              <li key={step.title} className="flex items-start gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-xl border border-[#D9ECFA] bg-[#EDF8FF] font-manrope text-[11px] font-extrabold text-[#246FC1]">
                  {index + 1}
                </span>
                <div>
                  <p className="font-manrope text-[12.5px] font-extrabold text-[#102F4B]">{step.title}</p>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#6C8398]">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#A7E6D1] bg-[#EBFBF5] px-3 py-2 text-[11px] font-bold text-[#178C68]">
              <ShieldCheck size={14} />
              {devices.length} {devices.length === 1 ? "dispositivo vinculado automáticamente" : "dispositivos vinculados automáticamente"}
            </span>
          </div>
        </section>
      </div>

      {/* Dispositivos */}
      <section className="rounded-3xl border border-[#D9ECFA] bg-white p-5 shadow-[0_10px_32px_rgba(16,47,75,0.05)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EEF6FC] pb-4">
          <div>
            <h2 className="font-manrope text-base font-extrabold text-[#102F4B]">Dispositivos vinculados</h2>
            <p className="mt-0.5 text-xs text-[#6C8398]">Equipos autorizados para reportar movimientos de esta empresa.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-[#D9ECFA] bg-[#F8FCFF] px-3 py-1 text-[11px] font-bold text-[#39566F]">
              {onlineDevices} en línea · {devices.length} total
            </span>
            <LiveConnectionPill state={socketState} />
          </div>
        </div>
        {devices.length === 0 ? (
          <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#BFDDFB] bg-[#F8FCFF] px-6 py-10 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-2xl border border-[#D9ECFA] bg-white text-[#246FC1]">
              <Smartphone size={24} />
            </span>
            <p className="mt-3 font-manrope text-sm font-extrabold text-[#102F4B]">Aún no hay dispositivos vinculados</p>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-[#6C8398]">
              Instala Nuvvi Móvil e inicia sesión con tu cuenta Nuvvi. El dispositivo se vinculará automáticamente a esta empresa y aparecerá aquí.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            {devices.map((device) => (
              <div
                key={device.id}
                className="flex flex-col gap-3 rounded-2xl border border-[#EEF6FC] bg-[#FBFDFF] p-4 transition hover:border-[#D9ECFA] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-[#D9ECFA] bg-white text-[#246FC1]">
                    <PlatformIcon platform={device.platform} />
                    <span className={cn(
                      "absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white",
                      device.is_online ? "bg-[#178C68]" : "bg-[#BFDDFB]",
                    )} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-manrope text-sm font-extrabold text-[#102F4B]">{device.name || device.device_uid}</p>
                      <span className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-bold",
                        device.is_online ? "bg-[#D8F5EB] text-[#178C68]" : "bg-[#EEF6FC] text-[#6C8398]",
                      )}>
                        {device.is_online ? "En línea" : "Desconectado"}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11.5px] text-[#6C8398]">
                      {device.platform_label} {device.app_version ? `· v${device.app_version}` : ""} · Última actividad: {relativeTime(device.last_seen_at)}
                      {" · Vinculado automáticamente"}
                    </p>
                    <p className="mt-0.5 text-[10.5px] font-medium text-[#8AA0B3]">
                      Vinculado el {formatNuvviPayDate(device.created_at)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDeviceToRevoke(device)}
                  className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#F8B4B4] bg-[#FEF2F2] px-3 py-2 text-[11px] font-bold text-[#B91C1C] transition hover:bg-[#FDE8E8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C94455]"
                >
                  <Trash2 size={13} /> Desvincular
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Configuración de voces neuronales (Mujeres y Hombres) */}
      <section className="rounded-3xl border border-[#D9ECFA] bg-white p-5 shadow-[0_10px_32px_rgba(16,47,75,0.05)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EEF6FC] pb-4">
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#0B2944] to-[#246FC1] text-white shadow-sm">
              <Volume2 size={20} />
            </span>
            <div>
              <h2 className="font-manrope text-base font-extrabold text-[#102F4B]">Voces y audio en tiempo real</h2>
              <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-[#6C8398]">
                Escucha y compara voces neuronales realistas (mujeres y hombres), prueba montos como $80, $10.000, $20.000
                o $45.000 y define cuál usará tu empresa para anunciar cada pago. El audio se genera al instante y se
                borra automáticamente a los 30 minutos.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A7E6D1] bg-[#EBFBF5] px-3 py-1 text-[10.5px] font-bold text-[#178C68]">
            {voice.voices.find((item) => item.id === (config.voice_id || voice.preferences.voice))?.name || "Salomé"} seleccionada
          </span>
        </div>
        <div className="mt-4">
          <NuvviPayVoicePanel
            voices={voice.voices}
            selectedCompanyVoice={config.voice_id}
            savingCompanyVoice={configMutation.isPending}
            onSaveCompanyVoice={(voiceId) => configMutation.mutate({ voice_id: voiceId })}
            preferences={voice.preferences}
            onUpdatePreferences={voice.updatePreferences}
            onPlayPreview={voice.playPreview}
            onStop={voice.stop}
            activeId={voice.activeId}
            loadingId={voice.loadingId}
            defaultDeviceName={devices[0]?.name || "iPhone Caja"}
            companyAlertsEnabled={config.local_alerts_enabled}
          />
        </div>
      </section>

      {subscription.current_period_end && (
        <p className="text-center text-[11px] font-medium text-[#8AA0B3]">
          NuvviPay activo para {company.legal_name} · Suscripción {subscription.plan_name} vigente hasta{" "}
          {new Date(subscription.current_period_end).toLocaleDateString("es-CO", { dateStyle: "long" })}
        </p>
      )}
        </>
      )}

      {activeTab === "iphone" && (
        <IosShortcutTab companyId={companyId} canManage={canManage} devices={devices} />
      )}

      {activeTab === "api" && (
        <ApiIntegrationTab
          companyId={companyId}
          canManage={canManage}
          companyName={company.legal_name}
          socketState={socketState}
          lastMovement={lastLiveMovement}
          selectedVoice={config.voice_id}
          voiceActiveId={voice.activeId}
          voiceLoadingId={voice.loadingId}
          onPlayMovement={voice.playMovementNow}
          onStopAudio={voice.stop}
        />
      )}

      <NuvviPayHelpModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        onGoToTab={(tab) => setActiveTab(tab)}
      />

      {/* Modal confirmar desvinculación */}
      <Modal
        open={Boolean(deviceToRevoke)}
        onClose={() => !revokeMutation.isPending && setDeviceToRevoke(null)}
        title="¿Desvincular este dispositivo?"
        description="El dispositivo dejará de reportar movimientos a NuvviPay inmediatamente."
        icon={<Trash2 size={20} />}
        size="sm"
        busy={revokeMutation.isPending}
        footer={
          <>
            <button
              type="button"
              disabled={revokeMutation.isPending}
              onClick={() => setDeviceToRevoke(null)}
              className="inline-flex min-h-10 items-center rounded-xl border border-[#D9ECFA] bg-white px-4 py-2 text-xs font-bold text-[#39566F] hover:bg-[#F8FCFF] disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={revokeMutation.isPending}
              onClick={() => deviceToRevoke && revokeMutation.mutate(deviceToRevoke.id)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#C94455] px-4 py-2 text-xs font-bold text-white hover:bg-[#B23646] disabled:opacity-50"
            >
              {revokeMutation.isPending ? <RefreshCw size={14} className="animate-spin" /> : <Trash2 size={14} />}
              {revokeMutation.isPending ? "Desvinculando…" : "Desvincular dispositivo"}
            </button>
          </>
        }
      >
        <div className="rounded-2xl border border-[#EEF6FC] bg-[#F8FCFF] p-4">
          <p className="font-manrope text-sm font-extrabold text-[#102F4B]">{deviceToRevoke?.name || "Dispositivo"}</p>
          <p className="mt-1 text-xs text-[#6C8398]">
            {deviceToRevoke?.platform_label} {deviceToRevoke?.app_version ? `· v${deviceToRevoke.app_version}` : ""} · Última actividad {relativeTime(deviceToRevoke?.last_seen_at)}
          </p>
          <p className="mt-3 text-xs leading-relaxed text-[#526E85]">
            Si deseas volver a conectarlo, inicia sesión nuevamente en la app o ejecuta de nuevo la señal de conexión del iPhone: el dispositivo se vinculará automáticamente.
          </p>
        </div>
      </Modal>

      <NuvviPayVoiceModal
        open={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
        voices={voice.voices}
        selectedCompanyVoice={config.voice_id}
        savingCompanyVoice={configMutation.isPending}
        onSaveCompanyVoice={(voiceId) => configMutation.mutate({ voice_id: voiceId })}
        preferences={voice.preferences}
        onUpdatePreferences={voice.updatePreferences}
        onPlayPreview={voice.playPreview}
        onStop={voice.stop}
        activeId={voice.activeId}
        loadingId={voice.loadingId}
        defaultDeviceName={devices[0]?.name || "iPhone Caja"}
        companyAlertsEnabled={config.local_alerts_enabled}
      />
    </div>
  );
}
