import { useCallback, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  Bell,
  Check,
  Copy,
  KeyRound,
  Lock,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Webhook,
} from "lucide-react";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { ApiKeysSection } from "@/components/config/ApiKeysSection";
import { Modal } from "@/components/ui/Modal";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { env } from "@/config/env";
import { useNuvviPaySocket } from "@/hooks/useNuvviPaySocket";
import {
  formatNuvviPayCop,
  formatNuvviPayDate,
  nuvvipayApi,
  relativeTime,
  type NuvviPayConfig,
  type NuvviPayContext,
  type NuvviPayDevice,
  type NuvviPayShortcutTokenResponse,
  type NuvviPaySocketEvent,
} from "@/services/nuvvipayApi";
import { LiveConnectionPill, NuvviPayLockedCard, NuvviPayPageHeader, PlatformIcon } from "@/components/nuvvipay/NuvviPayShared";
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
    title: "Avisos locales en la app",
    description: "Muestra una notificación en el teléfono cuando la app detecta un pago.",
    icon: Activity,
  },
];

export function NuvviPayConfigPage() {
  const { portal, isLoading: portalLoading } = useOutletContext<{ portal?: PortalContextData; isLoading: boolean }>();
  const companyId = portal?.active_company?.id;
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"general" | "iphone" | "api">("general");
  const [deviceToRevoke, setDeviceToRevoke] = useState<NuvviPayDevice | null>(null);

  const contextQuery = useQuery({
    queryKey: ["nuvvipay-context", companyId],
    queryFn: () => nuvvipayApi.getContext(companyId as string),
    enabled: Boolean(companyId),
    refetchInterval: 30000,
    retry: 1,
  });
  const context = contextQuery.data;
  const subscriptionActive = Boolean(context?.subscription_active);

  const handleSocketEvent = useCallback(
    (event: NuvviPaySocketEvent) => {
      if (event.event === "movement.created") {
        inventoryToast.success(
          `Nuevo pago ${event.movement.source_label}: ${formatNuvviPayCop(event.movement.amount_cop)}`,
        );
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
    mutationFn: (payload: Partial<Pick<NuvviPayConfig, "is_active" | "capture_notifications" | "capture_sms" | "local_alerts_enabled">>) =>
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
                <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">Nequi hoy</p>
                <p className="mt-1 font-manrope text-xl font-extrabold tabular-nums">{formatNuvviPayCop(stats.nequi_today_total)}</p>
                <p className="text-[11px] font-semibold text-white/60">{stats.nequi_today_count} recibidos</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/10 p-3.5 backdrop-blur-sm">
                <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">Daviplata hoy</p>
                <p className="mt-1 font-manrope text-xl font-extrabold tabular-nums">{formatNuvviPayCop(stats.daviplata_today_total)}</p>
                <p className="text-[11px] font-semibold text-white/60">{stats.daviplata_today_count} recibidos</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/10 p-3.5 backdrop-blur-sm">
                <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">Bancolombia hoy</p>
                <p className="mt-1 font-manrope text-xl font-extrabold tabular-nums">{formatNuvviPayCop(stats.bancolombia_today_total)}</p>
                <p className="text-[11px] font-semibold text-white/60">{stats.bancolombia_today_count} recibidos</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/10 p-3.5 backdrop-blur-sm">
                <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">Dispositivos</p>
                <p className="mt-1 font-manrope text-xl font-extrabold tabular-nums">{onlineDevices}/{stats.active_devices}</p>
                <p className="text-[11px] font-semibold text-white/60">en línea</p>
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
                  { label: "Nequi · Pago recibido", amount: "$ 50.000", color: "text-[#C4B5FD]" },
                  { label: "Daviplata · Transferencia", amount: "$ 120.500", color: "text-[#FCA5A5]" },
                  { label: "Bancolombia · Abono", amount: "$ 300.000", color: "text-[#FDE68A]" },
                  { label: "Sincronización WebSocket", amount: "En vivo", color: "text-[#6EE7B7]" },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B2944]/50 px-3 py-2.5">
                    <span className="text-[10.5px] font-semibold text-white/70">{row.label}</span>
                    <span className={cn("font-manrope text-[11px] font-extrabold", row.color)}>{row.amount}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-center text-[10px] font-semibold text-white/45">Canal seguro autenticado con JWT</p>
            </div>
          </div>
        </div>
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
        <ApiIntegrationTab companyId={companyId} canManage={canManage} companyName={company.legal_name} />
      )}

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
    </div>
  );
}

function IosShortcutTab({
  companyId,
  canManage,
  devices,
}: {
  companyId: string;
  canManage: boolean;
  devices: NuvviPayDevice[];
}) {
  const queryClient = useQueryClient();
  const [revealOpen, setRevealOpen] = useState(false);
  const [reveal, setReveal] = useState<NuvviPayShortcutTokenResponse | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const statusQuery = useQuery({
    queryKey: ["nuvvipay-shortcut", companyId],
    queryFn: () => nuvvipayApi.getShortcutStatus(companyId),
    refetchInterval: 15000,
    retry: 1,
  });

  const generateMutation = useMutation({
    mutationFn: () => nuvvipayApi.createShortcutToken(companyId),
    onSuccess: async (data) => {
      setReveal(data);
      setRevealOpen(true);
      await queryClient.invalidateQueries({ queryKey: ["nuvvipay-shortcut", companyId] });
      await queryClient.invalidateQueries({ queryKey: ["nuvvipay-context", companyId] });
    },
    onError: () => inventoryToast.error("No se pudo generar el enlace de conexión para iPhone."),
  });

  const revokeMutation = useMutation({
    mutationFn: () => nuvvipayApi.revokeShortcutToken(companyId),
    onSuccess: async () => {
      setReveal(null);
      await queryClient.invalidateQueries({ queryKey: ["nuvvipay-shortcut", companyId] });
      inventoryToast.success("Token de iPhone revocado", "Los Atajos existentes dejarán de enviar eventos.");
    },
    onError: () => inventoryToast.error("No se pudo revocar el token de iPhone."),
  });

  const copyText = async (text: string, key: string, message = "Copiado al portapapeles.") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      inventoryToast.success(message);
      window.setTimeout(() => setCopied((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      inventoryToast.error("No se pudo copiar", "Selecciona el texto manualmente y presiona Ctrl+C.");
    }
  };

  const status = statusQuery.data;
  const iosDevices = status?.ios_devices?.length
    ? status.ios_devices
    : devices.filter((device) => device.platform === "ios");
  const configured = Boolean(status?.configured);
  const connected = Boolean(status?.connected) || iosDevices.some((device) => device.is_online);
  const ingestUrl = status?.ingest_url || `${env.API_BASE_URL.replace(/\/+$/, "")}/api/nuvvipay/shortcuts/ingest/`;
  const sampleConnection = reveal?.sample_connection || {
    type: "connection",
    device_name: "iPhone del negocio",
    device_platform: "ios",
    app_version: "Atajos iOS",
  };
  const sampleNotification = reveal?.sample_notification || {
    type: "notification",
    device_name: "iPhone del negocio",
    text: "Nequi: Recibiste $50.000 de Juan Pérez",
  };
  const connectionJson = JSON.stringify(sampleConnection, null, 2);
  const notificationJson = JSON.stringify(sampleNotification, null, 2);

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-[#D9ECFA] bg-white p-5 shadow-[0_10px_32px_rgba(16,47,75,0.05)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EEF6FC] pb-4">
          <div className="flex items-start gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#0B2944] to-[#246FC1] text-white shadow-sm">
              <Smartphone size={22} />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-manrope text-base font-extrabold text-[#102F4B]">Conexión iPhone por Atajos</h2>
                <span
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold",
                    connected
                      ? "border-[#A7E6D1] bg-[#EBFBF5] text-[#178C68]"
                      : configured
                        ? "border-[#F5D487] bg-[#FFF8E6] text-[#946200]"
                        : "border-[#D9ECFA] bg-[#F8FCFF] text-[#6C8398]",
                  )}
                >
                  {connected ? "iPhone conectado" : configured ? "Esperando señal del iPhone" : "Sin configurar"}
                </span>
              </div>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#526E85]">
                Conecta el iPhone por medio de Atajos para que envíe una señal de conexión y las notificaciones o SMS de
                Nequi, Daviplata, Bancolombia y Mensajes. NuvviPay analiza cada aviso y registra automáticamente los
                ingresos recibidos en tiempo real.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canManage && !configured && (
              <button
                type="button"
                disabled={generateMutation.isPending || statusQuery.isLoading}
                onClick={() => generateMutation.mutate()}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white shadow-[0_8px_20px_rgba(36,111,193,0.22)] transition hover:bg-[#1B59A1] disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1]"
              >
                {generateMutation.isPending ? <RefreshCw size={14} className="animate-spin" /> : <Smartphone size={14} />}
                Generar enlace de conexión
              </button>
            )}
            {canManage && configured && (
              <>
                <button
                  type="button"
                  disabled={generateMutation.isPending || revokeMutation.isPending}
                  onClick={() => generateMutation.mutate()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3.5 py-2 text-xs font-bold text-[#102F4B] transition hover:bg-[#F1F8FF] disabled:opacity-50"
                >
                  {generateMutation.isPending ? <RefreshCw size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                  Regenerar enlace
                </button>
                <button
                  type="button"
                  disabled={revokeMutation.isPending || generateMutation.isPending}
                  onClick={() => revokeMutation.mutate()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#F8B4B4] bg-[#FEF2F2] px-3.5 py-2 text-xs font-bold text-[#B91C1C] transition hover:bg-[#FDE8E8] disabled:opacity-50"
                >
                  {revokeMutation.isPending ? <RefreshCw size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  Revocar token
                </button>
              </>
            )}
          </div>
        </div>

        {!canManage && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#F5DFB0] bg-[#FFF8EA] p-3.5 text-xs text-[#7D5508]">
            <Lock size={15} className="mt-0.5 shrink-0" />
            <span>Solo el propietario o administrador principal puede generar o revocar la conexión iPhone.</span>
          </div>
        )}

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
            <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#6C8398]">Estado de la conexión</p>
            {statusQuery.isLoading ? (
              <div className="mt-3 h-5 w-40 animate-pulse rounded-lg bg-[#E6F1FA]" />
            ) : (
              <>
                <p className="mt-2 font-manrope text-sm font-extrabold text-[#102F4B]">
                  {connected ? "iPhone conectado y enviando en tiempo real" : configured ? "Enlace listo, ejecuta el atajo en el iPhone" : "Genera el enlace para conectar el iPhone"}
                </p>
                {configured && (
                  <p className="mt-1 text-[11.5px] text-[#526E85]">
                    Token: <code className="font-mono font-bold text-[#102F4B]">{status?.token_masked}</code>
                    {status?.created_at ? ` · Creado ${formatNuvviPayDate(status.created_at)}` : ""}
                    {status?.last_used_at ? ` · Última señal ${relativeTime(status.last_used_at)}` : ""}
                  </p>
                )}
                <div className="mt-3 rounded-xl border border-[#D9ECFA] bg-white p-3">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#6C8398]">Webhook de ingesta</p>
                  <div className="mt-1 flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate font-mono text-[11px] font-bold text-[#246FC1]">{ingestUrl}</code>
                    <button
                      type="button"
                      onClick={() => void copyText(ingestUrl, "base-url", "URL del webhook copiada.")}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D9ECFA] bg-white px-2 py-1 text-[10px] font-bold text-[#39566F] hover:bg-[#F8FCFF]"
                    >
                      {copied === "base-url" ? <Check size={12} /> : <Copy size={12} />}
                      Copiar
                    </button>
                  </div>
                  <p className="mt-1 text-[10.5px] text-[#6C8398]">
                    El enlace definitivo incluye el token. También puedes enviar el encabezado{" "}
                    <code className="font-mono font-bold">X-NuvviPay-Key</code>.
                  </p>
                </div>
              </>
            )}
          </div>

          <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#6C8398]">iPhones vinculados</p>
            {iosDevices.length === 0 ? (
              <p className="mt-2 text-xs leading-relaxed text-[#6C8398]">
                Aún no hay un iPhone vinculado. Genera el enlace y ejecuta el atajo de conexión; aparecerá aquí con su
                nombre y estado en línea.
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {iosDevices.map((device) => (
                  <div key={device.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#EEF6FC] bg-[#FBFDFF] p-3">
                    <div className="min-w-0">
                      <p className="truncate font-manrope text-xs font-extrabold text-[#102F4B]">{device.name || "iPhone"}</p>
                      <p className="mt-0.5 text-[10.5px] text-[#6C8398]">
                        {device.platform_label || "iOS"} {device.app_version ? `· ${device.app_version}` : ""} · {relativeTime(device.last_seen_at)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold",
                        device.is_online ? "bg-[#D8F5EB] text-[#178C68]" : "bg-[#EEF6FC] text-[#6C8398]",
                      )}
                    >
                      {device.is_online ? "En línea" : "Desconectado"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <div className="rounded-2xl border border-[#EEF6FC] bg-[#FBFDFF] p-4">
            <p className="font-manrope text-sm font-extrabold text-[#102F4B]">Configuración en Atajos</p>
            <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-[#526E85]">
              <li><strong className="text-[#102F4B]">1.</strong> Genera el enlace y cópialo. El token solo se muestra completo una vez.</li>
              <li><strong className="text-[#102F4B]">2.</strong> Abre Atajos → crea un atajo → agrega <strong>Obtener contenido de URL</strong> con método <strong>POST</strong> y pega el enlace. En Cuerpo elige JSON y usa la señal de conexión. Ejecútalo una vez.</li>
              <li><strong className="text-[#102F4B]">3.</strong> Crea una automatización por app (Notificación para Nequi, Daviplata y Bancolombia; Mensajes para SMS) con la acción <strong>Obtener contenido de URL</strong> POST al mismo enlace.</li>
              <li><strong className="text-[#102F4B]">4.</strong> En el cuerpo JSON envía <code className="font-mono font-bold text-[#102F4B]">text</code> con el contenido de la notificación o mensaje y <code className="font-mono font-bold text-[#102F4B]">device_name</code> con el nombre del iPhone. Activa ejecutar inmediatamente y permitir con el iPhone bloqueado.</li>
            </ol>
            <p className="mt-3 rounded-xl border border-[#F5DFB0] bg-[#FFF8EA] p-3 text-[11px] leading-relaxed text-[#7D5508]">
              La automatización de Notificaciones por Atajos requiere iOS 27 o superior. NuvviPay reconoce Nequi,
              Daviplata y Bancolombia; los avisos que no sean ingresos recibidos se ignoran automáticamente.
            </p>
          </div>

          <div className="space-y-3">
            <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-manrope text-xs font-extrabold text-[#102F4B]">JSON · señal de conexión</p>
                <button
                  type="button"
                  onClick={() => void copyText(connectionJson, "connection-json", "JSON de conexión copiado.")}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D9ECFA] px-2 py-1 text-[10px] font-bold text-[#39566F] hover:bg-[#F8FCFF]"
                >
                  {copied === "connection-json" ? <Check size={12} /> : <Copy size={12} />}
                  Copiar
                </button>
              </div>
              <pre className="mt-2 overflow-x-auto rounded-xl bg-[#0B2944] p-3 font-mono text-[10.5px] leading-relaxed text-[#D7ECFF]">{connectionJson}</pre>
            </div>
            <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-manrope text-xs font-extrabold text-[#102F4B]">JSON · notificación o SMS</p>
                <button
                  type="button"
                  onClick={() => void copyText(notificationJson, "notification-json", "JSON de notificación copiado.")}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D9ECFA] px-2 py-1 text-[10px] font-bold text-[#39566F] hover:bg-[#F8FCFF]"
                >
                  {copied === "notification-json" ? <Check size={12} /> : <Copy size={12} />}
                  Copiar
                </button>
              </div>
              <pre className="mt-2 overflow-x-auto rounded-xl bg-[#0B2944] p-3 font-mono text-[10.5px] leading-relaxed text-[#D7ECFF]">{notificationJson}</pre>
            </div>
          </div>
        </div>
      </section>

      <Modal
        open={revealOpen && Boolean(reveal)}
        onClose={() => setRevealOpen(false)}
        title="Conexión iPhone lista"
        description="Copia el enlace y configúralo en Atajos. Por seguridad el token no se mostrará completo de nuevo."
        icon={<Smartphone size={20} />}
        size="md"
        busy={false}
        footer={
          <button
            type="button"
            onClick={() => setRevealOpen(false)}
            className="inline-flex min-h-10 items-center rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white hover:bg-[#1B59A1]"
          >
            Listo, ya copié el enlace
          </button>
        }
      >
        {reveal && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#A7E6D1] bg-[#EBFBF5] p-4">
              <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#178C68]">Enlace webhook (POST)</p>
              <code className="mt-1 block break-all rounded-xl bg-white p-3 font-mono text-[11px] font-bold text-[#102F4B] ring-1 ring-[#A7E6D1]">
                {reveal.webhook_url}
              </code>
              <button
                type="button"
                onClick={() => void copyText(reveal.webhook_url, "webhook-url", "Enlace webhook copiado.")}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-[#A7E6D1] bg-white px-3 py-2 text-[11px] font-bold text-[#178C68] hover:bg-[#F4FFFB]"
              >
                {copied === "webhook-url" ? <Check size={13} /> : <Copy size={13} />}
                {copied === "webhook-url" ? "Copiado" : "Copiar enlace webhook"}
              </button>
            </div>
            <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
              <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#6C8398]">Token de conexión</p>
              <code className="mt-1 block break-all rounded-xl border border-[#D9ECFA] bg-white p-3 font-mono text-[11px] font-bold text-[#246FC1]">
                {reveal.token}
              </code>
              <p className="mt-2 text-[11px] text-[#526E85]">
                Encabezado opcional:{" "}
                <code className="font-mono font-bold text-[#102F4B]">{reveal.header_name}: {reveal.token}</code>
              </p>
              <button
                type="button"
                onClick={() => void copyText(reveal.token, "token", "Token copiado.")}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-[11px] font-bold text-[#39566F] hover:bg-[#F8FCFF]"
              >
                {copied === "token" ? <Check size={13} /> : <Copy size={13} />}
                {copied === "token" ? "Copiado" : "Copiar token"}
              </button>
            </div>
            <div className="rounded-2xl border border-[#F5DFB0] bg-[#FFF8EA] p-3 text-[11px] leading-relaxed text-[#7D5508]">
              Guarda el enlace en tus Atajos antes de cerrar esta ventana. Si lo pierdes, genera un enlace nuevo y
              actualiza los atajos existentes.
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function ApiIntegrationTab({
  companyId,
  canManage,
  companyName,
}: {
  companyId: string;
  canManage: boolean;
  companyName?: string;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const apiBase = `${env.API_BASE_URL.replace(/\/+$/, "")}/api/v1/nuvvipay`;
  const copyText = async (text: string, key: string, message = "Copiado al portapapeles.") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      inventoryToast.success(message);
      window.setTimeout(() => setCopied((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      inventoryToast.error("No se pudo copiar", "Selecciona el texto manualmente y presiona Ctrl+C.");
    }
  };
  const endpoints = [
    { method: "POST", path: "/events/", title: "Ingresar conexión o pago", text: "Recibe señal de conexión o el texto/estructura de una notificación, SMS o evento." },
    { method: "GET", path: "/movements/", title: "Listar movimientos", text: "Consulta pagos recibidos con filtros por medio, tipo, búsqueda y paginación." },
    { method: "GET", path: "/devices/", title: "Listar dispositivos", text: "Consulta los dispositivos vinculados y su estado de conexión." },
    { method: "GET", path: "/status/", title: "Estado de la integración", text: "Verifica suscripción, configuración, estadísticas y catálogo de eventos." },
  ];
  const requestExample = JSON.stringify(
    {
      type: "notification",
      client_event_id: "erp-pago-0001",
      device_uid: "erp-webhook-1",
      device_name: "ERP Webhook",
      device_platform: "unknown",
      text: "Nequi: Recibiste $50.000 de Juan Pérez",
    },
    null,
    2,
  );
  const structuredExample = JSON.stringify(
    {
      type: "event",
      client_event_id: "erp-pago-0002",
      source: "bancolombia",
      amount_cop: 300000,
      sender_name: "Cliente ERP",
      title: "Transferencia Bancolombia",
    },
    null,
    2,
  );
  const curlExample = `curl -X POST "${apiBase}/events/" \\\n  -H "Content-Type: application/json" \\\n  -H "X-API-Public-Key: <TU_PUBLIC_KEY>" \\\n  -H "X-API-Secret-Key: <TU_SECRET_KEY>" \\\n  -d '${JSON.stringify({ type: "notification", text: "Nequi: Recibiste $50.000 de Juan Pérez" })}'`;

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-[#D9ECFA] bg-white p-5 shadow-[0_10px_32px_rgba(16,47,75,0.05)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EEF6FC] pb-4">
          <div className="flex items-start gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#0B2944] to-[#246FC1] text-white shadow-sm">
              <Webhook size={22} />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-manrope text-base font-extrabold text-[#102F4B]">API NuvviPay en tiempo real</h2>
                <span className="rounded-full border border-[#D9ECFA] bg-[#F8FCFF] px-2.5 py-0.5 text-[10.5px] font-bold text-[#246FC1]">
                  API v1 · HTTPS / WSS
                </span>
              </div>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#526E85]">
                Conecta ERP, plataformas de cobro, automatizaciones o webhooks con {companyName || "tu empresa"}. Envía
                notificaciones o eventos estructurados para que NuvviPay identifique si ingresó dinero por Nequi,
                Daviplata o Bancolombia y lo publique en tiempo real.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {endpoints.map((endpoint) => (
            <div key={endpoint.path} className="rounded-2xl border border-[#EEF6FC] bg-[#FBFDFF] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={cn(
                    "rounded-lg px-2 py-1 font-mono text-[10px] font-extrabold",
                    endpoint.method === "POST" ? "bg-[#EBFBF5] text-[#178C68]" : "bg-[#EDF8FF] text-[#246FC1]",
                  )}>
                    {endpoint.method}
                  </span>
                  <code className="truncate font-mono text-[11px] font-bold text-[#102F4B]">{apiBase}{endpoint.path}</code>
                </div>
                <button
                  type="button"
                  onClick={() => void copyText(`${apiBase}${endpoint.path}`, `ep-${endpoint.path}`, "URL del endpoint copiada.")}
                  className="shrink-0 rounded-lg border border-[#D9ECFA] bg-white p-1.5 text-[#39566F] hover:bg-[#F8FCFF]"
                  aria-label={`Copiar URL de ${endpoint.path}`}
                >
                  {copied === `ep-${endpoint.path}` ? <Check size={12} /> : <Copy size={12} />}
                </button>
              </div>
              <p className="mt-1.5 font-manrope text-xs font-extrabold text-[#102F4B]">{endpoint.title}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[#6C8398]">{endpoint.text}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
          <p className="font-manrope text-xs font-extrabold text-[#102F4B]">Autenticación</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-[#526E85]">
            Usa una API Key de la empresa con los encabezados{" "}
            <code className="font-mono font-bold text-[#102F4B]">X-API-Public-Key</code> y{" "}
            <code className="font-mono font-bold text-[#102F4B]">X-API-Secret-Key</code>, o{" "}
            <code className="font-mono font-bold text-[#102F4B]">Authorization: ApiKey &lt;public&gt;:&lt;secret&gt;</code>.
            Las API Keys y los webhooks salientes se administran en la sección inferior.
          </p>
        </div>

        <div className="mt-4 grid gap-4 xl:grid-cols-2">
          <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-manrope text-xs font-extrabold text-[#102F4B]">Ejemplo · notificación de texto o SMS</p>
              <button
                type="button"
                onClick={() => void copyText(requestExample, "req-example", "Ejemplo copiado.")}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D9ECFA] px-2 py-1 text-[10px] font-bold text-[#39566F] hover:bg-[#F8FCFF]"
              >
                {copied === "req-example" ? <Check size={12} /> : <Copy size={12} />} Copiar
              </button>
            </div>
            <pre className="mt-2 overflow-x-auto rounded-xl bg-[#0B2944] p-3 font-mono text-[10.5px] leading-relaxed text-[#D7ECFF]">{requestExample}</pre>
          </div>
          <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-manrope text-xs font-extrabold text-[#102F4B]">Ejemplo · evento estructurado</p>
              <button
                type="button"
                onClick={() => void copyText(structuredExample, "structured-example", "Ejemplo copiado.")}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D9ECFA] px-2 py-1 text-[10px] font-bold text-[#39566F] hover:bg-[#F8FCFF]"
              >
                {copied === "structured-example" ? <Check size={12} /> : <Copy size={12} />} Copiar
              </button>
            </div>
            <pre className="mt-2 overflow-x-auto rounded-xl bg-[#0B2944] p-3 font-mono text-[10.5px] leading-relaxed text-[#D7ECFF]">{structuredExample}</pre>
          </div>
          <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4 xl:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-manrope text-xs font-extrabold text-[#102F4B]">Ejemplo cURL</p>
              <button
                type="button"
                onClick={() => void copyText(curlExample, "curl-example", "cURL copiado.")}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D9ECFA] px-2 py-1 text-[10px] font-bold text-[#39566F] hover:bg-[#F8FCFF]"
              >
                {copied === "curl-example" ? <Check size={12} /> : <Copy size={12} />} Copiar
              </button>
            </div>
            <pre className="mt-2 overflow-x-auto rounded-xl bg-[#0B2944] p-3 font-mono text-[10.5px] leading-relaxed text-[#D7ECFF]">{curlExample}</pre>
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-[#A7E6D1] bg-[#EBFBF5] p-4">
          <p className="font-manrope text-xs font-extrabold text-[#102F4B]">Webhooks salientes en tiempo real</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-[#39566F]">
            Suscribe un endpoint HTTPS desde la sección inferior para recibir eventos firmados con HMAC-SHA256 en{" "}
            <code className="font-mono font-bold">X-Nuvvi-Signature</code>:{" "}
            <code className="font-mono font-bold">nuvvipay.movement.created</code>,{" "}
            <code className="font-mono font-bold">nuvvipay.device.connected</code>,{" "}
            <code className="font-mono font-bold">nuvvipay.device.updated</code> y{" "}
            <code className="font-mono font-bold">nuvvipay.config.updated</code>. También puedes escuchar los
            movimientos por WebSocket autenticado con JWT.
          </p>
        </div>
      </section>

      <ApiKeysSection
        companyId={companyId}
        canManage={canManage}
        companyName={companyName}
        sectionBadge="NuvviPay · Integración API"
        title="API NuvviPay · API Keys y Webhooks"
        description={
          <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-[#526E85]">
            Crea credenciales seguras (<strong className="text-[#102F4B]">API Key Public</strong> y{" "}
            <strong className="text-[#102F4B]">API Key Secret</strong>) para plataformas externas y configura{" "}
            <strong className="text-[#102F4B]">Webhooks</strong> firmados con HMAC-SHA256 que reciben los pagos de
            NuvviPay en tiempo real.
          </p>
        }
        docsLink={null}
        webhookEventFilter={(event) => event.code === "*" || event.code.startsWith("nuvvipay.")}
        webhookIntroText="Recibe en tu servidor cada pago detectado por NuvviPay, las conexiones de dispositivos y los cambios de configuración en tiempo real."
      />
    </div>
  );
}
