import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  RefreshCw,
  Settings,
  ShieldCheck,
  Wifi,
} from "lucide-react";
import apiClient from "@/api/client";
import { API_URL } from "@/config/env";
import { toast } from "@/lib/notify";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ConfigTab = "payment_methods";

interface WompiMethodItem {
  key: string;
  label: string;
  wompi_code: string;
  category: string;
  enabled: boolean;
  in_plan: boolean | null;
}

interface WompiConfigData {
  environment: "sandbox" | "production";
  is_enabled: boolean;
  public_key: string;
  has_private_key: boolean;
  private_key_masked: string;
  has_events_secret: boolean;
  events_secret_masked: string;
  has_integrity_secret: boolean;
  integrity_secret_masked: string;
  enabled_methods: Record<string, boolean>;
  plan_accepted_methods: string[];
  merchant_name: string;
  last_tested_at: string | null;
  last_test_ok: boolean;
  last_test_message: string;
  updated_at: string;
  methods_catalog: WompiMethodItem[];
}

const METHOD_LOGO: Record<string, string> = {
  visa: "/images/payments/visa.png",
  mastercard: "/images/payments/mastercard.png",
  amex: "/images/payments/amex.png",
  bancolombia_button: "/images/payments/bancolombia-button.png",
  qr_code: "/images/payments/qr-code.png",
  nequi: "/images/payments/nequi.png",
  bnpl: "/images/payments/bnpl.png",
  corresponsales: "/images/payments/corresponsales.png",
  pse: "/images/payments/pse.png",
  daviplata: "/images/payments/daviplata.png",
  supay: "/images/payments/supay.png",
};

const inputCls =
  "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 font-mono text-xs text-[#102F4B] outline-none transition focus:border-[#246FC1] focus:ring-2 focus:ring-[#4F9FF0]/20";

export function AdminConfigPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<ConfigTab>("payment_methods");

  const [environment, setEnvironment] = useState<"sandbox" | "production">("sandbox");
  const [isEnabled, setIsEnabled] = useState(false);
  const [publicKey, setPublicKey] = useState("");
  const [privateKey, setPrivateKey] = useState("");
  const [eventsSecret, setEventsSecret] = useState("");
  const [integritySecret, setIntegritySecret] = useState("");

  const [showPrivate, setShowPrivate] = useState(false);
  const [showEvents, setShowEvents] = useState(false);
  const [showIntegrity, setShowIntegrity] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const webhookUrl = useMemo(
    () => `${API_URL.replace(/\/+$/, "")}/webhooks/wompi/`,
    []
  );

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      toast.success("URL copiada", "Pégala en Wompi → Desarrolladores → URL de Eventos.");
      setTimeout(() => setCopiedWebhook(false), 2200);
    } catch {
      toast.error("No se pudo copiar", "Selecciona y copia la URL manualmente.");
    }
  };

  const configQuery = useQuery({
    queryKey: ["admin-wompi-config"],
    queryFn: async () => (await apiClient.get<WompiConfigData>("/billing/wompi-config/")).data,
  });

  useEffect(() => {
    const cfg = configQuery.data;
    if (!cfg) return;
    setEnvironment(cfg.environment);
    setIsEnabled(cfg.is_enabled);
    setPublicKey(cfg.public_key || "");
  }, [configQuery.data]);

  const prefixValidation = useMemo(() => {
    const isSandbox = environment === "sandbox";
    const expected = isSandbox
      ? { pub: "pub_test_", prv: "prv_test_", evt: "test_events_", int: "test_integrity_", label: "Sandbox" }
      : { pub: "pub_prod_", prv: "prv_prod_", evt: "prod_events_", int: "prod_integrity_", label: "Producción" };
    const errors: string[] = [];
    if (publicKey.trim() && !publicKey.trim().startsWith(expected.pub)) {
      errors.push(`La Llave Pública de ${expected.label} debe iniciar con "${expected.pub}".`);
    }
    if (privateKey.trim() && !privateKey.trim().startsWith(expected.prv)) {
      errors.push(`La Llave Privada de ${expected.label} debe iniciar con "${expected.prv}".`);
    }
    if (eventsSecret.trim() && !eventsSecret.trim().startsWith(expected.evt)) {
      errors.push(`El Secreto de Eventos de ${expected.label} debe iniciar con "${expected.evt}".`);
    }
    if (integritySecret.trim() && !integritySecret.trim().startsWith(expected.int)) {
      errors.push(`El Secreto de Integridad de ${expected.label} debe iniciar con "${expected.int}".`);
    }
    return errors;
  }, [environment, publicKey, privateKey, eventsSecret, integritySecret]);

  const saveMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.put<WompiConfigData>("/billing/wompi-config/", {
          environment,
          is_enabled: isEnabled,
          public_key: publicKey.trim(),
          ...(privateKey.trim() ? { private_key: privateKey.trim() } : {}),
          ...(eventsSecret.trim() ? { events_secret: eventsSecret.trim() } : {}),
          ...(integritySecret.trim() ? { integrity_secret: integritySecret.trim() } : {}),
        })
      ).data,
    onSuccess: (updated) => {
      queryClient.setQueryData(["admin-wompi-config"], updated);
      setPrivateKey("");
      setEventsSecret("");
      setIntegritySecret("");
      toast.success("Configuración guardada", `Credenciales de Wompi (${updated.environment}) cifradas y almacenadas.`);
    },
    onError: (err: any) => {
      toast.error("No se pudo guardar", err?.response?.data?.detail || "Verifica el formato de las llaves.");
    },
  });

  const testMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post<{ ok: boolean; latency_ms: number; message: string; config: WompiConfigData }>(
          "/billing/wompi-config/test/",
          { auto_enable_plan_methods: true }
        )
      ).data,
    onSuccess: (res) => {
      queryClient.setQueryData(["admin-wompi-config"], res.config);
      toast.success(
        "Conexión exitosa con Wompi",
        `${res.message} · Latencia ${res.latency_ms} ms. Medios del plan habilitados automáticamente.`
      );
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || err?.response?.data?.detail || "No se pudo conectar con Wompi.";
      if (err?.response?.data?.config) {
        queryClient.setQueryData(["admin-wompi-config"], err.response.data.config);
      }
      toast.error("Error de conexión Wompi", msg);
    },
  });

  const toggleGatewayMutation = useMutation({
    mutationFn: async (nextEnabled: boolean) =>
      (await apiClient.put<WompiConfigData>("/billing/wompi-config/", { is_enabled: nextEnabled })).data,
    onSuccess: (updated) => {
      queryClient.setQueryData(["admin-wompi-config"], updated);
      setIsEnabled(updated.is_enabled);
      toast.success(
        updated.is_enabled ? "Pasarela Wompi activada" : "Pasarela Wompi pausada",
        updated.is_enabled
          ? `Los medios habilitados (${updated.environment === "sandbox" ? "Sandbox" : "Producción"}) ya aparecen en /pago.`
          : "Los medios de pago ya no se mostrarán en /pago hasta reactivarla."
      );
    },
    onError: (err: any) => {
      toast.error("No se pudo cambiar el estado", err?.response?.data?.detail || "Intenta de nuevo.");
    },
  });

  const toggleMethodMutation = useMutation({
    mutationFn: async ({ method, enabled }: { method: string; enabled: boolean }) =>
      (await apiClient.post<WompiConfigData>("/billing/wompi-config/toggle-method/", { method, enabled })).data,
    onSuccess: (updated, vars) => {
      queryClient.setQueryData(["admin-wompi-config"], updated);
      const label = updated.methods_catalog.find((m) => m.key === vars.method)?.label || vars.method;
      toast.success(
        vars.enabled ? `${label} activado` : `${label} desactivado`,
        `El medio de pago quedó ${vars.enabled ? "habilitado" : "deshabilitado"} en Wompi.`
      );
    },
    onError: (err: any) => {
      toast.error("No se pudo actualizar el medio de pago", err?.response?.data?.detail || "Intenta de nuevo.");
    },
  });

  const cfg = configQuery.data;
  const enabledCount = useMemo(
    () => (cfg?.methods_catalog || []).filter((m) => m.enabled).length,
    [cfg?.methods_catalog]
  );

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[#E8F0FE] text-[#246FC1]">
            <Settings size={22} />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-[#102F4B]">Configuración de la plataforma</h1>
            <p className="text-xs text-[#526E85]">
              Administra pasarelas de pago, llaves cifradas y medios habilitados para cobros en NUVVI.
            </p>
          </div>
        </div>
      </header>

      {/* Pestañas de configuración */}
      <div role="tablist" className="inline-flex gap-1 rounded-2xl border border-[#D9ECFA] bg-[#F4F9FD] p-1">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "payment_methods"}
          onClick={() => setActiveTab("payment_methods")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition",
            activeTab === "payment_methods" ? "bg-white text-[#246FC1] shadow-sm" : "text-[#526E85] hover:text-[#102F4B]"
          )}
        >
          <CreditCard size={14} />
          Métodos de pago
        </button>
      </div>

      {configQuery.isLoading || !cfg ? (
        <div className="flex items-center justify-center gap-2 rounded-3xl border border-[#D9ECFA] bg-white py-14 text-sm text-[#526E85]">
          <Loader2 size={18} className="animate-spin text-[#246FC1]" />
          Cargando configuración de pasarela...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Tarjeta principal Wompi + Credenciales cifradas */}
          <section className="rounded-3xl border border-[#D9ECFA] bg-white p-5 shadow-[0_8px_24px_rgba(16,47,75,0.04)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EEF6FC] pb-5">
              <div className="flex items-center gap-4">
                <div className="flex h-12 items-center rounded-2xl border border-[#E5F0FA] bg-[#F8FCFF] px-4">
                  <img src="/images/payments/wompi.png" alt="Wompi" className="h-6 w-auto object-contain" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-extrabold text-[#102F4B]">Pasarela predeterminada · Wompi</h2>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold",
                        cfg.last_test_ok
                          ? "border-[#BFE6D7] bg-[#ECF9F3] text-[#147A5A]"
                          : "border-[#F5DFB0] bg-[#FFF8EA] text-[#8A5A12]"
                      )}
                    >
                      {cfg.last_test_ok ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                      {cfg.last_test_ok ? `Conectado${cfg.merchant_name ? ` · ${cfg.merchant_name}` : ""}` : "Sin verificar"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#526E85]">
                    Conecta tus llaves de <strong>wompi.co</strong>. Todas las llaves privadas y secretos se almacenan cifrados en el servidor.
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={isEnabled}
                disabled={toggleGatewayMutation.isPending}
                onClick={() => toggleGatewayMutation.mutate(!isEnabled)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition disabled:opacity-60",
                  isEnabled ? "border-[#BFE6D7] bg-[#ECF9F3] text-[#147A5A]" : "border-[#F5D487] bg-[#FFF8E6] text-[#946200]"
                )}
              >
                <span
                  className={cn(
                    "relative inline-flex h-4 w-7 items-center rounded-full transition-colors",
                    isEnabled ? "bg-[#178C68]" : "bg-[#B8C7D6]"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-3 w-3 transform rounded-full bg-white transition-transform",
                      isEnabled ? "translate-x-3.5" : "translate-x-0.5"
                    )}
                  />
                </span>
                {isEnabled ? "Pasarela activa" : "Pasarela pausada"}
              </button>
            </div>

            <div className="mt-5 space-y-4">
              {!isEnabled && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F5D487] bg-[#FFF8E6] px-4 py-3 text-xs font-semibold text-[#946200]">
                  <span className="flex items-center gap-2">
                    <AlertTriangle size={15} className="shrink-0" />
                    La pasarela está pausada. Activa el interruptor «Pasarela pausada» arriba para mostrar los medios en <strong>/pago</strong>.
                  </span>
                </div>
              )}
              {/* Selector de ambiente */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EEF6FC] bg-[#F8FCFF] p-3.5">
                <div>
                  <p className="text-xs font-extrabold text-[#102F4B]">Ambiente de operación</p>
                  <p className="text-[11px] text-[#526E85]">
                    Sandbox usa llaves <code>pub_test_</code> / <code>prv_test_</code>; Producción usa <code>pub_prod_</code> / <code>prv_prod_</code>.
                  </p>
                </div>
                <div className="inline-flex rounded-xl border border-[#D9ECFA] bg-white p-1 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setEnvironment("sandbox")}
                    className={cn(
                      "rounded-lg px-3.5 py-1.5 transition",
                      environment === "sandbox" ? "bg-[#246FC1] text-white" : "text-[#526E85] hover:text-[#102F4B]"
                    )}
                  >
                    Sandbox (Pruebas)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnvironment("production")}
                    className={cn(
                      "rounded-lg px-3.5 py-1.5 transition",
                      environment === "production" ? "bg-[#178C68] text-white" : "text-[#526E85] hover:text-[#102F4B]"
                    )}
                  >
                    Producción
                  </button>
                </div>
              </div>

              {/* Formulario de las 4 llaves Wompi */}
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="text-xs font-bold text-[#102F4B]">Llave Pública (Public Key)</label>
                  <input
                    value={publicKey}
                    onChange={(e) => setPublicKey(e.target.value)}
                    placeholder={environment === "sandbox" ? "pub_test_..." : "pub_prod_..."}
                    className={`${inputCls} mt-1`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[#102F4B]">Llave Privada (Private Key · Cifrada)</label>
                    {cfg.has_private_key && (
                      <span className="font-mono text-[10px] font-semibold text-[#147A5A]">{cfg.private_key_masked}</span>
                    )}
                  </div>
                  <div className="relative mt-1">
                    <input
                      type={showPrivate ? "text" : "password"}
                      value={privateKey}
                      onChange={(e) => setPrivateKey(e.target.value)}
                      placeholder={cfg.has_private_key ? "Dejar vacío para conservar la actual" : environment === "sandbox" ? "prv_test_..." : "prv_prod_..."}
                      className={`${inputCls} pr-9`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPrivate((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6C8398] hover:text-[#102F4B]"
                    >
                      {showPrivate ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[#102F4B]">Secreto de Eventos (Webhook · Cifrado)</label>
                    {cfg.has_events_secret && (
                      <span className="font-mono text-[10px] font-semibold text-[#147A5A]">{cfg.events_secret_masked}</span>
                    )}
                  </div>
                  <div className="relative mt-1">
                    <input
                      type={showEvents ? "text" : "password"}
                      value={eventsSecret}
                      onChange={(e) => setEventsSecret(e.target.value)}
                      placeholder={cfg.has_events_secret ? "Dejar vacío para conservar el actual" : environment === "sandbox" ? "test_events_..." : "prod_events_..."}
                      className={`${inputCls} pr-9`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowEvents((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6C8398] hover:text-[#102F4B]"
                    >
                      {showEvents ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[#102F4B]">Secreto de Integridad (Cifrado)</label>
                    {cfg.has_integrity_secret && (
                      <span className="font-mono text-[10px] font-semibold text-[#147A5A]">{cfg.integrity_secret_masked}</span>
                    )}
                  </div>
                  <div className="relative mt-1">
                    <input
                      type={showIntegrity ? "text" : "password"}
                      value={integritySecret}
                      onChange={(e) => setIntegritySecret(e.target.value)}
                      placeholder={cfg.has_integrity_secret ? "Dejar vacío para conservar el actual" : environment === "sandbox" ? "test_integrity_..." : "prod_integrity_..."}
                      className={`${inputCls} pr-9`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowIntegrity((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6C8398] hover:text-[#102F4B]"
                    >
                      {showIntegrity ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Seguimiento de transacciones — URL de Eventos (Webhook) */}
              <div className="rounded-2xl border border-[#BFDDFB] bg-[#F4F9FF] p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Link2 size={15} className="text-[#246FC1]" />
                    <span className="text-xs font-extrabold text-[#102F4B]">
                      Seguimiento de transacciones · URL de Eventos (Webhook)
                    </span>
                  </div>
                  <span className="rounded-full bg-white border border-[#D9ECFA] px-2.5 py-0.5 text-[10px] font-bold text-[#246FC1]">
                    POST · {environment === "sandbox" ? "Pruebas" : "Producción"}
                  </span>
                </div>
                <p className="text-[11px] text-[#39566F]">
                  Copia esta URL y pégala en tu panel de Wompi en{" "}
                  <strong>Desarrolladores → Seguimiento de transacciones → URL de Eventos</strong>{" "}
                  para que NUVVI confirme pagos, active suscripciones y cree facturas automáticamente.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    readOnly
                    value={webhookUrl}
                    onFocus={(e) => e.target.select()}
                    className="h-10 flex-1 rounded-xl border border-[#D9ECFA] bg-white px-3 font-mono text-xs font-semibold text-[#102F4B] outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopyWebhook}
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#246FC1] px-4 text-xs font-bold text-white transition hover:bg-[#1F5FA8]"
                  >
                    {copiedWebhook ? <Check size={14} /> : <Copy size={14} />}
                    {copiedWebhook ? "¡Copiada!" : "Copiar URL"}
                  </button>
                </div>
              </div>

              {prefixValidation.length > 0 && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
                  {prefixValidation.map((err, idx) => (
                    <p key={idx}>• {err}</p>
                  ))}
                </div>
              )}

              {cfg.last_test_message && (
                <div
                  className={cn(
                    "flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold",
                    cfg.last_test_ok
                      ? "border-[#BFE6D7] bg-[#ECF9F3] text-[#147A5A]"
                      : "border-[#F3C5CE] bg-[#FDEEEF] text-[#9B2C3F]"
                  )}
                >
                  <Wifi size={14} />
                  <span>{cfg.last_test_message}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#EEF6FC] pt-4">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!cfg.public_key || testMutation.isPending}
                  onClick={() => testMutation.mutate()}
                  className="gap-1.5 rounded-xl border-[#D9ECFA] bg-white text-[#246FC1] hover:bg-[#F1F8FF]"
                >
                  {testMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                  Probar conexión en tiempo real
                </Button>
                <Button
                  type="button"
                  disabled={prefixValidation.length > 0 || saveMutation.isPending}
                  onClick={() => saveMutation.mutate()}
                  className="gap-1.5 rounded-xl bg-[#246FC1] text-white hover:bg-[#1F5FA8]"
                >
                  {saveMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />}
                  Guardar credenciales
                </Button>
              </div>
            </div>
          </section>

          {/* Listado de medios de pago Wompi */}
          <section className="rounded-3xl border border-[#D9ECFA] bg-white p-5 shadow-[0_8px_24px_rgba(16,47,75,0.04)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF6FC] pb-4">
              <div>
                <h3 className="flex items-center gap-2 text-base font-extrabold text-[#102F4B]">
                  <ShieldCheck size={18} className="text-[#246FC1]" />
                  Medios de pago disponibles con Wompi
                </h3>
                <p className="mt-0.5 text-xs text-[#526E85]">
                  Todos aparecen desactivados por defecto. Al probar la conexión se detectan y habilitan los de tu plan, o puedes encender/apagar cada uno independientemente.
                </p>
              </div>
              <span className="rounded-full bg-[#F1F8FF] px-3 py-1 text-xs font-extrabold text-[#246FC1]">
                {enabledCount} de {cfg.methods_catalog.length} activos
              </span>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {cfg.methods_catalog.map((method) => (
                <div
                  key={method.key}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition",
                    method.enabled
                      ? "border-[#BFE6D7] bg-[#F8FCFA]"
                      : "border-[#E5F0FA] bg-white hover:border-[#CBE0F4]"
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-14 shrink-0 items-center justify-center rounded-xl border border-[#EEF6FC] bg-white p-1.5 shadow-sm">
                      <img
                        src={METHOD_LOGO[method.key]}
                        alt={method.label}
                        className="max-h-8 max-w-full object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-[#102F4B]">{method.label}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-[#526E85]">{method.category}</span>
                        {method.in_plan && (
                          <span className="rounded-full bg-[#ECF9F3] px-1.5 py-0.5 text-[9px] font-extrabold text-[#147A5A]">
                            En tu plan
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={method.enabled}
                    disabled={toggleMethodMutation.isPending}
                    onClick={() => toggleMethodMutation.mutate({ method: method.key, enabled: !method.enabled })}
                    className={cn(
                      "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50",
                      method.enabled ? "bg-[#178C68]" : "bg-[#CBD5E1]"
                    )}
                    aria-label={`${method.enabled ? "Desactivar" : "Activar"} ${method.label}`}
                  >
                    <span
                      className={cn(
                        "inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform",
                        method.enabled ? "translate-x-6" : "translate-x-1"
                      )}
                    />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
