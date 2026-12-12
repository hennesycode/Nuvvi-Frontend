import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Eye,
  EyeOff,
  FlaskConical,
  Globe,
  KeyRound,
  Loader2,
  PlugZap,
  RefreshCw,
  Rocket,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "@/lib/notify";
import apiClient from "@/api/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { MatiasCatalogData, MatiasConnection } from "@/types";

const defaultUrls = {
  sandbox: "https://sandbox-api.matias-api.com/api/ubl2.1",
  production: "",
};

const defaultTokenEndpoints = {
  sandbox: "/tokens",
  production: "/tokens",
};

type FormState = {
  enabled: boolean;
  environment: "sandbox" | "production";
  base_url: string;
  timeout_seconds: number;
  retry_attempts: number;
  token_generation_endpoint: string;
  account_email: string;
  token_name: string;
  parent_company_uuid: string;
};

type ConfirmConfig = {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: "danger" | "info";
  onConfirm: () => void;
};

const emptyForm: FormState = {
  enabled: false,
  environment: "sandbox",
  base_url: defaultUrls.sandbox,
  timeout_seconds: 20,
  retry_attempts: 2,
  token_generation_endpoint: defaultTokenEndpoints.sandbox,
  account_email: "",
  token_name: "",
  parent_company_uuid: "",
};

function formatDate(value?: string | null) {
  if (!value) return "Sin registro";
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  return new Intl.DateTimeFormat(
    "es-CO",
    dateOnly ? { dateStyle: "medium", timeZone: "UTC" } : { dateStyle: "medium", timeStyle: "short" }
  ).format(new Date(dateOnly ? `${value}T00:00:00Z` : value));
}

function formatCalendarDate(value?: string | null) {
  if (!value) return "Sin registro";
  const date = /^\d{4}-\d{2}-\d{2}/.exec(value)?.[0];
  return date
    ? new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`))
    : formatDate(value);
}

const statusLabels: Record<string, string> = {
  CONNECTED: "Conectado",
  DISCONNECTED: "Desconectado",
  READY_TO_REGISTER_COMPANIES: "Listo para operar",
  CATALOGS_NOT_SYNCHRONIZED: "Catálogos pendientes",
  CATALOGS_PENDING: "Sincronización pendiente",
  CATALOGS_PARTIAL: "Sincronización parcial",
  DISABLED: "Desactivada",
  NOT_CONFIGURED: "Sin configurar",
  TESTING: "Verificando",
  INACTIVE: "Inactivo",
  PAT_REQUIRED: "Requiere token PAT",
  PAT_VALID: "Token PAT válido",
  PAT_ENDPOINT_NOT_FOUND: "Endpoint de tokens no encontrado",
  PAT_VALIDATION_ERROR: "Error validando PAT",
  MULTICOMPANY_VERIFIED: "Multiempresa verificada",
  synced: "Sincronizado",
  pending: "Pendiente",
  partial: "Parcial",
  error: "Error",
  success: "Correcto",
  warning: "Advertencia",
  sandbox: "Sandbox",
  production: "Producción",
  active: "Activa",
  activo: "Activa",
  valid: "Vigente",
  vigente: "Vigente",
  expired: "Vencida",
  vencido: "Vencida",
};

function humanizeStatus(value?: string | null) {
  if (!value) return "Sin diagnóstico";
  return (
    statusLabels[value] ||
    value
      .replace(/_/g, " ")
      .toLowerCase()
      .replace(/^\p{L}/u, (letter: string) => letter.toLocaleUpperCase("es-CO"))
  );
}

function statusStyle(status: string) {
  if (["CONNECTED", "READY_TO_REGISTER_COMPANIES", "PAT_VALID", "MULTICOMPANY_VERIFIED", "synced"].includes(status)) {
    return "bg-[#D8F5EB] text-[#178C68]";
  }
  if (
    [
      "DISABLED",
      "NOT_CONFIGURED",
      "TESTING",
      "INACTIVE",
      "PAT_REQUIRED",
      "PAT_ENDPOINT_NOT_FOUND",
      "PAT_VALIDATION_ERROR",
      "CATALOGS_PENDING",
      "CATALOGS_PARTIAL",
      "DISCONNECTED",
      "pending",
      "partial",
      "CATALOGS_NOT_SYNCHRONIZED",
    ].includes(status)
  ) {
    return "bg-[#FFF3E0] text-[#B97812]";
  }
  return "bg-[#FDE8E8] text-[#C94455]";
}

function tokenExpiryLabel(value?: string | null) {
  if (!value) return "Vigencia activa";
  const days = Math.ceil((new Date(value).getTime() - Date.now()) / 86400000);
  if (days < 0) return "PAT vencido";
  if (days <= 30) return `Vence en ${days} días`;
  return `Vigente hasta ${formatDate(value)}`;
}

function getApiErrorMessage(error: any, fallback: string) {
  const data = error?.response?.data;
  if (!data) return fallback;
  if (typeof data.detail === "string") return data.detail;
  const firstField = Object.keys(data)[0];
  const firstMessage = firstField ? data[firstField] : null;
  if (Array.isArray(firstMessage)) return firstMessage[0];
  if (typeof firstMessage === "string") return firstMessage;
  return fallback;
}

function StatusPill({ value }: { value: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-3 py-1 text-xs font-bold", statusStyle(value))}>
      {humanizeStatus(value)}
    </span>
  );
}

function ConfirmDialog({ config, onClose }: { config: ConfirmConfig; onClose: () => void }) {
  const danger = config.tone === "danger";
  return (
    <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-[#102F4B]/35 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border border-[#D9ECFA] bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[#102F4B] font-manrope">{config.title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-[#6C8398] hover:bg-[#F8FCFF]"
            aria-label="Cerrar"
          >
            ×
          </button>
        </div>
        <div
          className={cn(
            "rounded-2xl p-4 text-sm font-semibold leading-relaxed",
            danger ? "bg-[#FDE8E8] text-[#C94455]" : "bg-[#E8F0FE] text-[#246FC1]"
          )}
        >
          {config.message}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} className="rounded-xl border-[#D9ECFA] bg-white text-[#39566F]">
            Cancelar
          </Button>
          <Button
            onClick={() => {
              config.onConfirm();
              onClose();
            }}
            className={cn("rounded-xl", danger && "bg-[#C94455] hover:bg-[#A83342]")}
          >
            {config.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

const inputClass =
  "h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3.5 text-sm text-[#102F4B] outline-none transition-all focus:ring-2 focus:ring-[#4F9FF0]/25";

export function ProviderConnectionPage() {
  const queryClient = useQueryClient();
  const [selectedEnvironment, setSelectedEnvironment] = useState<"sandbox" | "production">("sandbox");
  const [form, setForm] = useState<FormState>(emptyForm);
  const [newToken, setNewToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [showGenerator, setShowGenerator] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [selectedCatalog, setSelectedCatalog] = useState<string | null>(null);
  const [catalogSearch, setCatalogSearch] = useState("");
  const [confirmConfig, setConfirmConfig] = useState<ConfirmConfig | null>(null);
  const [generateForm, setGenerateForm] = useState({
    email: "",
    password: "",
    token_name: "Integracion Nuvvi Sandbox",
    description: "Token principal Casa de Software Nuvvi",
    expires_in_days: 90,
  });

  const connectionQuery = useQuery({
    queryKey: ["matias-connection", selectedEnvironment],
    queryFn: async () => {
      const { data } = await apiClient.get<MatiasConnection>(`/matias/connection/?environment=${selectedEnvironment}`);
      return data;
    },
  });

  const connection = connectionQuery.data;

  const catalogDataQuery = useQuery({
    queryKey: ["matias-catalog-data", selectedEnvironment, selectedCatalog],
    enabled: !!selectedCatalog,
    queryFn: async () =>
      (
        await apiClient.get<MatiasCatalogData>("/matias/catalogs/", {
          params: { environment: selectedEnvironment, catalog: selectedCatalog },
        })
      ).data,
  });

  useEffect(() => {
    if (!connection) return;
    setForm({
      enabled: connection.enabled,
      environment: connection.environment,
      base_url: connection.base_url || connection.default_base_url || defaultUrls[connection.environment],
      timeout_seconds: connection.timeout_seconds,
      retry_attempts: connection.retry_attempts,
      token_generation_endpoint: connection.token_generation_endpoint || defaultTokenEndpoints[connection.environment],
      account_email: connection.account_email || "",
      token_name: connection.token_name || "",
      parent_company_uuid: connection.parent_company_uuid || "",
    });
    setGenerateForm((current) => ({
      ...current,
      email: current.email || connection.account_email || "",
      token_name:
        current.token_name ||
        connection.token_name ||
        `Integracion Nuvvi ${connection.environment === "sandbox" ? "Sandbox" : "Produccion"}`,
    }));
  }, [connection]);

  const saveAndTestMutation = useMutation<MatiasConnection, unknown, boolean>({
    mutationFn: async (testAfter = false) => {
      const { data } = await apiClient.put<MatiasConnection>("/matias/connection/", form);
      if (testAfter) {
        const tested = await apiClient.post<MatiasConnection>("/matias/test/", { environment: form.environment });
        return tested.data;
      }
      return data;
    },
    onSuccess: (data, testAfter) => {
      queryClient.setQueryData(["matias-connection", data.environment], data);
      toast.success(
        testAfter ? "Conexión verificada" : "Configuración guardada",
        testAfter ? "Ambiente guardado y probado correctamente con MATIAS." : "Los ajustes del ambiente se guardaron."
      );
    },
    onError: (error: any) =>
      toast.error("Error de configuración", getApiErrorMessage(error, "No se pudo guardar la configuración MATIAS.")),
  });

  // Direct PAT flow: saves base config (auto-enabling integration) and validates the pasted PAT in one click
  const connectWithPatMutation = useMutation({
    mutationFn: async () => {
      const trimmed = newToken.trim();
      if (!trimmed) throw new Error("Pega tu Token PAT de MATIAS para validarlo.");
      if (form.environment === "production" && !form.base_url.trim()) {
        throw new Error("Ingresa primero la URL de Producción asignada por MATIAS.");
      }
      await apiClient.put<MatiasConnection>("/matias/connection/", {
        ...form,
        enabled: true,
      });
      const { data } = await apiClient.post<MatiasConnection>("/matias/token/", {
        environment: form.environment,
        access_token: trimmed,
        token_name:
          form.token_name || `Nuvvi ${form.environment === "sandbox" ? "Sandbox" : "Produccion"} PAT`,
        account_email: form.account_email,
      });
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(["matias-connection", data.environment], data);
      queryClient.invalidateQueries({ queryKey: ["company-provider-status"] });
      setNewToken("");
      toast.success(
        "Token PAT conectado",
        `${data.external_company_name || "Casa de Software"} verificada en ${
          data.environment === "sandbox" ? "Sandbox" : "Producción"
        }.`
      );
    },
    onError: (error: any) =>
      toast.error("PAT inválido o rechazado", getApiErrorMessage(error, error?.message || "No se pudo validar el PAT.")),
  });

  const testMutation = useMutation({
    mutationFn: async () => (await apiClient.post<MatiasConnection>("/matias/test/", { environment: form.environment })).data,
    onSuccess: (data) => {
      queryClient.setQueryData(["matias-connection", data.environment], data);
      if (data.connection_status === "CONNECTED") {
        toast.success("Conexión activa", `${data.external_company_name || "MATIAS"} respondió en ${data.last_response_time_ms ?? "-"} ms.`);
      } else {
        toast.warning("Conexión con observaciones", data.last_error_message || "Revisa el diagnóstico técnico.");
      }
    },
    onError: (error: any) =>
      toast.error("Error de prueba", getApiErrorMessage(error, "No se pudo probar la conexión MATIAS.")),
  });

  const syncMutation = useMutation({
    mutationFn: async () =>
      (await apiClient.post<MatiasConnection>("/matias/sync-catalogs/", { environment: form.environment })).data,
    onSuccess: (data) => {
      queryClient.setQueryData(["matias-connection", data.environment], data);
      queryClient.invalidateQueries({ queryKey: ["matias-catalog-data", data.environment] });
      if (data.catalogs_status === "synced") {
        toast.success("Catálogos sincronizados", "Los 20 catálogos DIAN y MATIAS quedaron actualizados.");
      } else {
        toast.warning(
          "Sincronización parcial",
          `${data.catalogs_synced_count}/${data.catalogs_total_count} catálogos disponibles.`
        );
      }
    },
    onError: (error: any) =>
      toast.error("Error en catálogos", getApiErrorMessage(error, "No se pudieron sincronizar los catálogos MATIAS.")),
  });

  const generateMutation = useMutation({
    mutationFn: async () =>
      (await apiClient.post<MatiasConnection>("/matias/generate-pat/", { ...generateForm, environment: form.environment })).data,
    onSuccess: (data) => {
      queryClient.setQueryData(["matias-connection", data.environment], data);
      setGenerateForm((current) => ({ ...current, password: "" }));
      setShowGenerator(false);
      toast.success("PAT generado y conectado", "El nuevo token quedó guardado y validado para este ambiente.");
    },
    onError: (error: any) =>
      toast.error("No se pudo generar PAT", getApiErrorMessage(error, "Verifica tus credenciales de MATIAS.")),
  });

  const revokeMutation = useMutation({
    mutationFn: async () =>
      (await apiClient.post<MatiasConnection>("/matias/revoke-token/", { environment: form.environment })).data,
    onSuccess: (data) => {
      queryClient.setQueryData(["matias-connection", data.environment], data);
      toast.success("PAT revocado", "El token actual fue revocado en MATIAS y limpiado en NUVVI.");
    },
    onError: (error: any) =>
      toast.error("Error al revocar", getApiErrorMessage(error, "No se pudo revocar el PAT actual.")),
  });

  const canAct = !!connection && !connectionQuery.isLoading;
  const busy =
    saveAndTestMutation.isPending ||
    connectWithPatMutation.isPending ||
    testMutation.isPending ||
    syncMutation.isPending ||
    generateMutation.isPending ||
    revokeMutation.isPending;

  const hasValidPat =
    !!connection &&
    connection.token_preview !== "Sin configurar" &&
    (!connection.token_expires_at || new Date(connection.token_expires_at).getTime() > Date.now());

  const testResults = connection?.last_test_results ?? [];
  const membershipSummary = connection?.membership_summary ?? {};
  const membershipUnlimited = membershipSummary.is_unlimited === true;
  const membershipLimit = typeof membershipSummary.limit === "number" ? membershipSummary.limit : null;
  const dailyLimit = membershipSummary.daily_limit;
  const dailyRemaining =
    dailyLimit && typeof dailyLimit === "object" && "remaining" in dailyLimit && typeof dailyLimit.remaining === "number"
      ? dailyLimit.remaining
      : null;

  const catalogsSynced = connection?.catalogs_synced_count || 0;
  const catalogsTotal = connection?.catalogs_total_count || 20;
  const catalogsPercent = catalogsTotal > 0 ? Math.round((catalogsSynced / catalogsTotal) * 100) : 0;

  const filteredCatalogs = (connection?.catalogs_detail || []).filter((item) => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return true;
    return item.name.toLowerCase().includes(q) || item.endpoint.toLowerCase().includes(q);
  });

  const changeEnvironment = (environment: "sandbox" | "production") => {
    if (environment === selectedEnvironment) return;
    const applyChange = () => {
      setSelectedEnvironment(environment);
      setNewToken("");
      setForm((current) => ({
        ...current,
        environment,
        base_url: defaultUrls[environment],
        token_generation_endpoint: defaultTokenEndpoints[environment],
      }));
      setGenerateForm((current) => ({
        ...current,
        password: "",
        token_name: `Integracion Nuvvi ${environment === "sandbox" ? "Sandbox" : "Produccion"}`,
      }));
    };

    if (environment === "production") {
      setConfirmConfig({
        title: "Cambiar a Producción",
        message:
          "Estás pasando al entorno de Producción. Cada ambiente mantiene su propio Token PAT, URL y catálogos independientes.",
        confirmLabel: "Ver Producción",
        tone: "danger",
        onConfirm: applyChange,
      });
      return;
    }
    applyChange();
  };

  const isProd = selectedEnvironment === "production";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.25, 0.1, 0.25, 1] }}
      className="space-y-6"
    >
      {/* Top Header + Environment Switcher */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#102F4B] font-manrope">Conexión proveedor · MATIAS API</h1>
          <p className="mt-1 text-sm text-[#6C8398]">
            Configura tu cuenta de <b>Casa de Software</b> por ambiente usando un Personal Access Token (PAT) generado en MATIAS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Segmented Environment Selector */}
          <div className="inline-flex rounded-2xl border border-[#D9ECFA] bg-white p-1 shadow-sm">
            <button
              type="button"
              onClick={() => changeEnvironment("sandbox")}
              className={cn(
                "flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition-all",
                !isProd ? "bg-[#246FC1] text-white shadow-sm" : "text-[#526579] hover:bg-[#F8FCFF]"
              )}
            >
              <FlaskConical size={14} /> Sandbox (Pruebas)
            </button>
            <button
              type="button"
              onClick={() => changeEnvironment("production")}
              className={cn(
                "flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition-all",
                isProd ? "bg-[#C94455] text-white shadow-sm" : "text-[#526579] hover:bg-[#F8FCFF]"
              )}
            >
              <Rocket size={14} /> Producción (Real)
            </button>
          </div>

          <Button
            variant="outline"
            onClick={() => syncMutation.mutate()}
            disabled={!canAct || busy}
            className="h-10 rounded-xl border-[#D9ECFA] bg-white px-4 text-xs font-bold text-[#39566F] hover:bg-[#F8FCFF]"
          >
            <RefreshCw size={14} className={cn("mr-1.5", syncMutation.isPending && "animate-spin")} />
            Sincronizar catálogos
          </Button>
        </div>
      </div>

      {connectionQuery.isLoading && (
        <div role="status" className="flex items-center gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-4 text-sm text-[#39566F]">
          <Loader2 size={18} className="animate-spin text-[#246FC1]" />
          Consultando configuración de {isProd ? "Producción" : "Sandbox"}…
        </div>
      )}

      {connectionQuery.isError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F5C8C8] bg-[#FFF6F6] p-4 text-sm text-[#A63E4B]">
          <div>
            <p className="font-bold">No se pudo consultar la conexión MATIAS.</p>
            <p className="mt-0.5 text-xs">{getApiErrorMessage(connectionQuery.error, "Revisa tu acceso y vuelve a intentarlo.")}</p>
          </div>
          <Button variant="outline" onClick={() => void connectionQuery.refetch()} className="rounded-xl border-[#F2C2C7] bg-white text-[#A63E4B]">
            Reintentar
          </Button>
        </div>
      )}

      {/* Hero Casa de Software Summary */}
      <section className="overflow-hidden rounded-3xl border border-[#D9ECFA] bg-white shadow-[0_4px_24px_rgba(16,47,75,0.06)]">
        <div
          className={cn(
            "p-5 text-white sm:p-6",
            isProd ? "bg-gradient-to-r from-[#102F4B] via-[#3B2638] to-[#8F293A]" : "bg-gradient-to-r from-[#0C1E33] via-[#173D66] to-[#246FC1]"
          )}
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm">
                <PlugZap size={24} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-extrabold font-manrope">
                    {connection?.external_company_name || "Casa de Software · MATIAS"}
                  </h2>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide">
                    {isProd ? "Producción" : "Sandbox"}
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-white/80">
                  {connection?.external_company_nit ? `NIT ${connection.external_company_nit} · ` : ""}
                  {humanizeStatus(connection?.operational_status)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-xs font-extrabold backdrop-blur-sm">
                <span
                  className={cn(
                    "h-2.5 w-2.5 rounded-full",
                    connection?.connection_status === "CONNECTED" ? "bg-[#66E3B4]" : "bg-[#FFB4B4]"
                  )}
                />
                {humanizeStatus(connection?.connection_status || "DISCONNECTED")}
              </span>
              <Button
                type="button"
                onClick={() => testMutation.mutate()}
                disabled={!canAct || busy || !hasValidPat}
                className="h-9 rounded-full bg-white/20 px-4 text-xs font-bold text-white hover:bg-white/30"
              >
                <ShieldCheck size={14} className="mr-1.5" /> Probar conexión
              </Button>
            </div>
          </div>
        </div>

        <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            icon={<KeyRound size={16} />}
            label="Token PAT"
            value={connection?.token_preview === "Sin configurar" ? "Pendiente" : connection?.token_preview || "Pendiente"}
            sub={connection?.token_preview === "Sin configurar" ? "Pega tu token abajo" : tokenExpiryLabel(connection?.token_expires_at)}
            ok={hasValidPat}
          />
          <KpiCard
            icon={<Building2 size={16} />}
            label="UUID Casa de Software"
            value={connection?.parent_company_uuid ? `${connection.parent_company_uuid.slice(0, 12)}…` : "Sin detectar"}
            sub={connection?.multicompany_verified ? `${connection.linked_companies_count || 0} clientes en MATIAS` : "Se detecta al conectar PAT"}
            ok={!!connection?.parent_company_uuid}
          />
          <KpiCard
            icon={<Database size={16} />}
            label="Catálogos DIAN"
            value={`${catalogsSynced} / ${catalogsTotal}`}
            sub={catalogsSynced === catalogsTotal ? "Completos y listos" : "Haz clic en Sincronizar"}
            ok={catalogsSynced === catalogsTotal}
          />
          <KpiCard
            icon={<Activity size={16} />}
            label="Plan y respuesta"
            value={connection?.membership_plan || "Sin plan"}
            sub={connection?.last_response_time_ms ? `Latencia: ${connection.last_response_time_ms} ms` : "Sin prueba reciente"}
            ok={connection?.connection_status === "CONNECTED"}
          />
        </div>
      </section>

      {/* Main 2-Column Workspace */}
      <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        {/* Left Column: Direct PAT Connection + Casa de Software Details */}
        <div className="space-y-6">
          {/* Card 1: Conectar con Token PAT */}
          <section className="rounded-3xl border border-[#D9ECFA] bg-white p-6 shadow-[0_2px_16px_rgba(79,159,240,0.06)]">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F0FE] px-3 py-1 text-[11px] font-extrabold text-[#246FC1]">
                  <Sparkles size={12} /> Conexión directa recomendada
                </span>
                <h3 className="mt-2 text-lg font-extrabold text-[#102F4B] font-manrope">
                  1. Conectar Token PAT ({isProd ? "Producción" : "Sandbox"})
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#6C8398]">
                  Genera tu Personal Access Token en el portal de MATIAS y pégalo aquí. NUVVI validará automáticamente tu identidad de Casa de Software y habilitará este ambiente.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  const next = !form.enabled;
                  setForm((c) => ({ ...c, enabled: next }));
                }}
                className={cn(
                  "flex items-center gap-2.5 rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition-all",
                  form.enabled
                    ? "border-[#178C68]/30 bg-[#D8F5EB] text-[#178C68]"
                    : "border-[#D9ECFA] bg-[#F8FCFF] text-[#6C8398]"
                )}
              >
                <span>{form.enabled ? "Integración activa" : "Integración pausada"}</span>
                <span className={cn("h-4 w-7 rounded-full p-0.5 transition", form.enabled ? "bg-[#178C68]" : "bg-[#B8CBDC]")}>
                  <span className={cn("block h-3 w-3 rounded-full bg-white transition", form.enabled && "translate-x-3")} />
                </span>
              </button>
            </div>

            <div className="space-y-4">
              {/* Base URL */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-bold text-[#39566F]">
                    URL API MATIAS ({isProd ? "Producción" : "Sandbox"})
                  </label>
                  <span className="text-[11px] font-semibold text-[#6C8398]">
                    {isProd ? "Asignada por contrato" : "URL oficial fija"}
                  </span>
                </div>
                <div className="relative">
                  <Globe size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8EA3B5]" />
                  <input
                    value={form.base_url}
                    readOnly={!isProd}
                    onChange={(e) => setForm((c) => ({ ...c, base_url: e.target.value }))}
                    placeholder={isProd ? "https://tu-instancia.matias-api.com/api/ubl2.1" : undefined}
                    className={cn(inputClass, "pl-9", !isProd && "bg-[#F8FCFF] text-[#526579]")}
                  />
                </div>
              </div>

              {/* Paste PAT */}
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                  Personal Access Token (PAT) de {isProd ? "Producción" : "Sandbox"}
                </label>
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <div className="relative flex-1">
                    <KeyRound size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8EA3B5]" />
                    <input
                      type={showToken ? "text" : "password"}
                      value={newToken}
                      onChange={(e) => setNewToken(e.target.value)}
                      placeholder={
                        hasValidPat
                          ? "Pega un nuevo PAT aquí solo si deseas reemplazar el actual"
                          : "Pega aquí tu Bearer Token PAT de MATIAS"
                      }
                      className={cn(inputClass, "pl-9 pr-10")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowToken((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6C8398] hover:text-[#102F4B]"
                      aria-label="Mostrar u ocultar token"
                    >
                      {showToken ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <Button
                    type="button"
                    onClick={() => connectWithPatMutation.mutate()}
                    disabled={!newToken.trim() || busy}
                    className="h-11 shrink-0 rounded-xl bg-[#246FC1] px-5 font-bold text-white hover:bg-[#1B5AA0]"
                  >
                    {connectWithPatMutation.isPending ? (
                      <>
                        <Loader2 size={15} className="mr-2 animate-spin" /> Validando…
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={15} className="mr-2" /> Validar y conectar PAT
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {/* Current PAT status bar */}
              {hasValidPat && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#BCEBD9] bg-[#F2FBF7] px-4 py-3">
                  <div className="flex items-center gap-2.5 text-xs">
                    <CheckCircle2 size={17} className="shrink-0 text-[#178C68]" />
                    <div>
                      <p className="font-bold text-[#102F4B]">
                        Token activo: <span className="font-mono">{connection?.token_preview}</span>
                      </p>
                      <p className="text-[#526579]">{tokenExpiryLabel(connection?.token_expires_at)}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setConfirmConfig({
                        title: "Revocar PAT actual",
                        message:
                          "Se revocará el PAT actual en MATIAS y se detendrá la conexión de este ambiente hasta que pegues uno nuevo.",
                        confirmLabel: "Revocar PAT",
                        tone: "danger",
                        onConfirm: () => revokeMutation.mutate(),
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#F4B8C0] bg-white px-3 py-1.5 text-xs font-bold text-[#C94455] hover:bg-[#FDE8E8]"
                  >
                    <Trash2 size={13} /> Revocar PAT
                  </button>
                </div>
              )}

              {/* Save environment settings button */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF6FC] pt-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setShowGenerator((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-3 py-2 text-xs font-bold text-[#39566F] hover:bg-[#E8F0FE] hover:text-[#246FC1]"
                  >
                    {showGenerator ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    Generar PAT con usuario y clave
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAdvanced((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-3 py-2 text-xs font-bold text-[#39566F] hover:bg-[#E8F0FE] hover:text-[#246FC1]"
                  >
                    {showAdvanced ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    Ajustes avanzados
                  </button>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => saveAndTestMutation.mutate(true)}
                  disabled={!canAct || busy}
                  className="h-10 rounded-xl border-[#D9ECFA] bg-white px-4 text-xs font-bold text-[#246FC1] hover:bg-[#E8F0FE]"
                >
                  <Save size={14} className="mr-1.5" /> Guardar y probar
                </Button>
              </div>

              {/* Optional: Generate PAT with email/password */}
              {showGenerator && (
                <div className="space-y-3 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
                  <p className="text-xs font-bold text-[#102F4B]">
                    Alternativa: iniciar sesión en MATIAS para generar un PAT (la contraseña no se guarda)
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      type="email"
                      placeholder="Correo cuenta MATIAS"
                      value={generateForm.email}
                      onChange={(e) => setGenerateForm((c) => ({ ...c, email: e.target.value }))}
                      className={inputClass}
                    />
                    <input
                      type="password"
                      placeholder="Contraseña MATIAS"
                      value={generateForm.password}
                      onChange={(e) => setGenerateForm((c) => ({ ...c, password: e.target.value }))}
                      className={inputClass}
                    />
                    <input
                      placeholder="Nombre del token (sin tildes)"
                      value={generateForm.token_name}
                      onChange={(e) => setGenerateForm((c) => ({ ...c, token_name: e.target.value }))}
                      className={inputClass}
                    />
                    <input
                      type="number"
                      min={1}
                      max={365}
                      placeholder="Vigencia en días (ej. 90)"
                      value={generateForm.expires_in_days}
                      onChange={(e) =>
                        setGenerateForm((c) => ({
                          ...c,
                          expires_in_days: Math.max(1, Math.min(365, Number(e.target.value) || 90)),
                        }))
                      }
                      className={inputClass}
                    />
                  </div>
                  <Button
                    type="button"
                    onClick={() => generateMutation.mutate()}
                    disabled={busy || !generateForm.email || !generateForm.password}
                    className="h-10 rounded-xl bg-[#102F4B] px-4 text-xs font-bold text-white hover:bg-[#19466E]"
                  >
                    <KeyRound size={14} className="mr-1.5" /> Generar y conectar PAT
                  </Button>
                </div>
              )}

              {/* Optional: Advanced parameters */}
              {showAdvanced && (
                <div className="grid gap-3 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4 sm:grid-cols-3">
                  <label className="space-y-1">
                    <span className="text-[11px] font-bold text-[#39566F]">Timeout HTTP (seg)</span>
                    <input
                      type="number"
                      min={5}
                      max={120}
                      value={form.timeout_seconds}
                      onChange={(e) => setForm((c) => ({ ...c, timeout_seconds: Number(e.target.value) }))}
                      className={inputClass}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-bold text-[#39566F]">Correo referencia</span>
                    <input
                      value={form.account_email}
                      onChange={(e) => setForm((c) => ({ ...c, account_email: e.target.value }))}
                      placeholder="dev@nuvvi.cloud"
                      className={inputClass}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-bold text-[#39566F]">Etiqueta del token</span>
                    <input
                      value={form.token_name}
                      onChange={(e) => setForm((c) => ({ ...c, token_name: e.target.value }))}
                      placeholder="Nuvvi PAT"
                      className={inputClass}
                    />
                  </label>
                </div>
              )}
            </div>
          </section>

          {/* Card 2: Casa de Software + Membership */}
          <section className="rounded-3xl border border-[#D9ECFA] bg-white p-6 shadow-[0_2px_16px_rgba(79,159,240,0.06)]">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-[#102F4B] font-manrope">2. Cuenta Casa de Software y consumo</h3>
                <p className="text-xs text-[#6C8398]">Información detectada automáticamente desde MATIAS al validar tu PAT.</p>
              </div>
              <StatusPill value={connection?.operational_status || "PAT_REQUIRED"} />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Info label="Empresa principal" value={connection?.external_company_name || "No detectada"} />
              <Info label="NIT" value={connection?.external_company_nit || "-"} />
              <Info label="UUID padre (parent_company_uuid)" value={connection?.parent_company_uuid || "Pendiente de prueba"} />
              <Info label="Correo principal MATIAS" value={connection?.account_main_email || connection?.account_email || "-"} />
              <Info label="Plan MATIAS" value={connection?.membership_plan || "No detectado"} />
              <Info label="Vigencia membresía" value={formatCalendarDate(connection?.membership_expires_at)} />
              <Info
                label="Documentos disponibles"
                value={membershipUnlimited ? "Ilimitado" : String(connection?.membership_documents_available ?? "-")}
              />
              <Info
                label="Documentos consumidos / límite"
                value={`${connection?.membership_documents_consumed ?? "-"} / ${
                  membershipUnlimited ? "Ilimitado" : String(membershipLimit ?? "-")
                }${dailyRemaining !== null ? ` (Hoy disp: ${dailyRemaining})` : ""}`}
              />
            </div>
          </section>
        </div>

        {/* Right Column: Catalogs & Diagnostics */}
        <aside className="space-y-6">
          {/* Card 3: Catalogs */}
          <section className="rounded-3xl border border-[#D9ECFA] bg-white p-6 shadow-[0_2px_16px_rgba(79,159,240,0.06)]">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-[#102F4B] font-manrope">3. Catálogos DIAN y MATIAS</h3>
                <p className="text-xs text-[#6C8398]">
                  {catalogsSynced} de {catalogsTotal} sincronizados · Último éxito: {formatDate(connection?.catalogs_last_synced_at)}
                </p>
              </div>
              <span className="rounded-full bg-[#E8F0FE] px-3 py-1 text-xs font-extrabold text-[#246FC1]">
                {catalogsPercent}%
              </span>
            </div>

            <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-[#EEF6FC]">
              <div
                className="h-full rounded-full bg-[#246FC1] transition-all duration-300"
                style={{ width: `${catalogsPercent}%` }}
              />
            </div>

            <div className="mb-3 flex gap-2">
              <input
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Filtrar catálogos (ej: cities, documents)…"
                className="h-10 flex-1 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-3 text-xs text-[#102F4B] outline-none"
              />
              <Button
                type="button"
                onClick={() => syncMutation.mutate()}
                disabled={busy}
                className="h-10 shrink-0 rounded-xl bg-[#246FC1] px-4 text-xs font-bold text-white hover:bg-[#1B5AA0]"
              >
                <RefreshCw size={13} className={cn("mr-1.5", syncMutation.isPending && "animate-spin")} />
                Sincronizar
              </Button>
            </div>

            <div className="max-h-[420px] divide-y divide-[#EEF6FC] overflow-y-auto rounded-2xl border border-[#D9ECFA]">
              {filteredCatalogs.map((item) => (
                <div key={item.endpoint} className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-[#F8FCFF]">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#102F4B]">{item.name}</p>
                    <p className="truncate text-[11px] text-[#6C8398]">
                      {item.endpoint} · {item.records ?? "—"} reg. · {item.response_time_ms ?? "-"} ms
                    </p>
                    {item.error && <p className="mt-0.5 text-[11px] font-semibold text-[#C94455]">{item.error}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StatusPill value={item.status === "Sincronizado" ? "synced" : item.status === "Pendiente" ? "pending" : "error"} />
                    <button
                      type="button"
                      onClick={() => setSelectedCatalog(item.endpoint.replace(/^\//, ""))}
                      disabled={item.status !== "Sincronizado" && !item.last_synced_at}
                      className="text-xs font-bold text-[#246FC1] hover:underline disabled:text-[#9AAABA]"
                    >
                      Ver
                    </button>
                  </div>
                </div>
              ))}
              {!filteredCatalogs.length && (
                <p className="px-4 py-6 text-center text-xs text-[#6C8398]">Sin catálogos para mostrar.</p>
              )}
            </div>
          </section>

          {/* Card 4: Technical Diagnostics */}
          <section className="rounded-3xl border border-[#D9ECFA] bg-white p-6 shadow-[0_2px_16px_rgba(79,159,240,0.06)]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold uppercase tracking-wide text-[#102F4B] font-manrope">
                  Diagnóstico técnico
                </h3>
                <p className="mt-0.5 text-xs text-[#6C8398]">
                  Última prueba: {formatDate(connection?.last_test_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDiagnostics((v) => !v)}
                className="rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-3 py-1.5 text-xs font-bold text-[#246FC1] hover:bg-[#E8F0FE]"
              >
                {showDiagnostics ? "Ocultar" : "Ver detalle"}
              </button>
            </div>

            {connection?.last_error_message && (
              <div className="mt-3 rounded-2xl bg-[#FFF6F6] p-3 text-xs font-semibold text-[#A63E4B]">
                Último error: {connection.last_error_message}
              </div>
            )}

            {showDiagnostics && (
              <div className="mt-4 divide-y divide-[#EEF6FC] overflow-hidden rounded-2xl border border-[#D9ECFA]">
                {testResults.map((result) => (
                  <div key={`${result.label}-${result.endpoint}`} className="space-y-1 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-bold text-[#102F4B]">
                        {result.status === "success" ? (
                          <CheckCircle2 className="text-[#178C68]" size={14} />
                        ) : result.status === "warning" ? (
                          <AlertTriangle className="text-[#B97812]" size={14} />
                        ) : (
                          <XCircle className="text-[#C94455]" size={14} />
                        )}
                        {result.label}
                      </span>
                      <span className="text-[11px] text-[#6C8398]">
                        HTTP {result.http_status ?? "-"} · {result.response_time_ms ?? "-"} ms
                      </span>
                    </div>
                    <p className="text-[11px] text-[#526579]">{result.detail}</p>
                  </div>
                ))}
                {!testResults.length && (
                  <p className="p-4 text-center text-xs text-[#6C8398]">Aún no hay pruebas registradas.</p>
                )}
              </div>
            )}
          </section>
        </aside>
      </div>

      {confirmConfig && <ConfirmDialog config={confirmConfig} onClose={() => setConfirmConfig(null)} />}

      {selectedCatalog && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-[#102F4B]/35 p-4 backdrop-blur-sm">
          <section className="w-full max-w-3xl rounded-3xl border border-[#D9ECFA] bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-extrabold text-[#102F4B]">{catalogDataQuery.data?.name || selectedCatalog}</h2>
                <p className="text-xs text-[#6C8398]">
                  {catalogDataQuery.data?.records_count ?? 0} registros · {isProd ? "Producción" : "Sandbox"} · último éxito{" "}
                  {formatDate(catalogDataQuery.data?.last_synced_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCatalog(null)}
                className="rounded-xl px-3 py-2 text-sm font-bold text-[#39566F] hover:bg-[#F8FCFF]"
              >
                Cerrar
              </button>
            </div>
            {catalogDataQuery.isLoading ? (
              <p className="py-8 text-center text-sm text-[#6C8398]">Cargando datos sincronizados…</p>
            ) : catalogDataQuery.isError ? (
              <p className="rounded-xl bg-[#FDE8E8] p-4 text-sm text-[#C94455]">No se pudo cargar el contenido de este catálogo.</p>
            ) : (
              <pre className="max-h-[65vh] overflow-auto rounded-2xl bg-[#F8FCFF] p-4 text-xs text-[#39566F]">
                {JSON.stringify(catalogDataQuery.data?.results || [], null, 2)}
              </pre>
            )}
          </section>
        </div>
      )}

      {busy && (
        <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-2xl bg-[#102F4B] px-4 py-3 text-sm font-semibold text-white shadow-2xl">
          <Loader2 size={16} className="animate-spin" />
          Procesando con MATIAS…
        </div>
      )}
    </motion.div>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-[#F8FCFF] p-3.5">
      <p className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">{label}</p>
      <div className="mt-1 break-words text-sm font-semibold text-[#102F4B]">{value}</div>
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  sub,
  ok,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  ok: boolean;
}) {
  return (
    <div className="rounded-2xl border border-[#EEF6FC] bg-[#F8FCFF] p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">
          {icon} {label}
        </span>
        <span className={cn("h-2 w-2 rounded-full", ok ? "bg-[#178C68]" : "bg-[#B97812]")} />
      </div>
      <p className="mt-1.5 truncate text-sm font-extrabold text-[#102F4B]">{value}</p>
      <p className="mt-0.5 truncate text-[11px] text-[#6C8398]">{sub}</p>
    </div>
  );
}
