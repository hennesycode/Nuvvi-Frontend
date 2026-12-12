import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, PlugZap, RefreshCw, RotateCcw, Save, ShieldCheck, Trash2, XCircle } from "lucide-react";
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
  if (!value) return "Sin datos registrados";
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  return new Intl.DateTimeFormat(
    "es-CO",
    dateOnly ? { dateStyle: "medium", timeZone: "UTC" } : { dateStyle: "medium", timeStyle: "short" },
  ).format(new Date(dateOnly ? `${value}T00:00:00Z` : value));
}

function formatCalendarDate(value?: string | null) {
  if (!value) return "Sin datos registrados";
  const date = /^\d{4}-\d{2}-\d{2}/.exec(value)?.[0];
  return date
    ? new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`))
    : formatDate(value);
}

const statusLabels: Record<string, string> = {
  CONNECTED: "Conectado",
  DISCONNECTED: "Desconectado",
  READY_TO_REGISTER_COMPANIES: "Conexión y acceso multiempresa verificados",
  CATALOGS_NOT_SYNCHRONIZED: "Catálogos pendientes de sincronización",
  CATALOGS_PENDING: "Sincronización pendiente",
  CATALOGS_PARTIAL: "Sincronización parcial",
  DISABLED: "Integración desactivada",
  NOT_CONFIGURED: "Sin configurar",
  TESTING: "Verificando conexión",
  INACTIVE: "Inactivo",
  PAT_REQUIRED: "Se requiere un token PAT",
  PAT_VALID: "Token PAT válido",
  PAT_ENDPOINT_NOT_FOUND: "No se encontró el servicio de tokens",
  PAT_VALIDATION_ERROR: "Error al validar el token PAT",
  MULTICOMPANY_VERIFIED: "Acceso multiempresa verificado",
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
  return statusLabels[value] || value.replace(/_/g, " ").toLowerCase().replace(/^\p{L}/u, (letter: string) => letter.toLocaleUpperCase("es-CO"));
}

function statusStyle(status: string) {
  if (["CONNECTED", "READY_TO_REGISTER_COMPANIES", "PAT_VALID", "MULTICOMPANY_VERIFIED", "synced"].includes(status)) return "bg-[#D8F5EB] text-[#178C68]";
  if (["DISABLED", "NOT_CONFIGURED", "TESTING", "INACTIVE", "PAT_REQUIRED", "PAT_ENDPOINT_NOT_FOUND", "PAT_VALIDATION_ERROR", "CATALOGS_PENDING", "CATALOGS_PARTIAL", "DISCONNECTED", "pending", "partial", "CATALOGS_NOT_SYNCHRONIZED"].includes(status)) return "bg-[#FFF3E0] text-[#B97812]";
  return "bg-[#FDE8E8] text-[#C94455]";
}

function tokenExpiryLabel(value?: string | null) {
  if (!value) return "Vigencia no devuelta por MATIAS";
  const days = Math.ceil((new Date(value).getTime() - Date.now()) / 86400000);
  if (days < 0) return "PAT vencido";
  if ([30, 15, 7].some((limit) => days <= limit)) return `PAT vence en ${days} días`;
  return `PAT vigente hasta ${formatDate(value)}`;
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
  return <span className={cn("inline-flex items-center rounded-full px-3 py-1 text-xs font-bold", statusStyle(value))}>{humanizeStatus(value)}</span>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-[0_2px_12px_rgba(79,159,240,0.04)] sm:p-6">
      <h2 className="mb-4 text-sm font-extrabold uppercase tracking-wide text-[#102F4B] font-manrope">{title}</h2>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="space-y-1.5"><span className="text-xs font-semibold text-[#39566F]">{label}</span>{children}</label>;
}

function ConfirmDialog({ config, onClose }: { config: ConfirmConfig; onClose: () => void }) {
  const danger = config.tone === "danger";
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#102F4B]/35 p-4 backdrop-blur-sm"><div className="w-full max-w-lg rounded-3xl border border-[#D9ECFA] bg-white p-5 shadow-2xl"><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-extrabold text-[#102F4B] font-manrope">{config.title}</h2><button onClick={onClose} className="rounded-xl p-2 text-[#6C8398] hover:bg-[#F8FCFF]">×</button></div><div className={cn("rounded-2xl p-4 text-sm font-semibold", danger ? "bg-[#FDE8E8] text-[#C94455]" : "bg-[#E8F0FE] text-[#246FC1]")}>{config.message}</div><div className="mt-6 flex justify-end gap-2"><Button variant="outline" onClick={onClose} className="rounded-xl border-[#D9ECFA] bg-white text-[#39566F]">Cancelar</Button><Button onClick={() => { config.onConfirm(); onClose(); }} className={cn("rounded-xl", danger && "bg-[#C94455] hover:bg-[#A83342]")}>{config.confirmLabel}</Button></div></div></div>;
}

const inputClass = "h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] outline-none transition-all focus:ring-2 focus:ring-[#4F9FF0]/20";

export function ProviderConnectionPage() {
  const queryClient = useQueryClient();
  const [selectedEnvironment, setSelectedEnvironment] = useState<"sandbox" | "production">("sandbox");
  const [form, setForm] = useState<FormState>(emptyForm);
  const [newToken, setNewToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [selectedCatalog, setSelectedCatalog] = useState<string | null>(null);
  const [confirmConfig, setConfirmConfig] = useState<ConfirmConfig | null>(null);
  const [generateForm, setGenerateForm] = useState({ email: "", password: "", token_name: "Integracion Nuvvi Sandbox", description: "Token principal del servidor de facturacion", expires_in_days: 90 });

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
    queryFn: async () => (await apiClient.get<MatiasCatalogData>("/matias/catalogs/", { params: { environment: selectedEnvironment, catalog: selectedCatalog } })).data,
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
      token_name: current.token_name || connection.token_name || "Integracion Nuvvi Sandbox",
    }));
  }, [connection]);

  const saveMutation = useMutation<MatiasConnection, unknown, boolean>({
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
      toast.success(testAfter ? "Configuración guardada y prueba ejecutada correctamente" : "Configuración MATIAS guardada correctamente");
    },
    onError: (error: any) => toast.error(getApiErrorMessage(error, "No se pudo guardar la configuración MATIAS.")),
  });

  const tokenMutation = useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.post<MatiasConnection>("/matias/token/", { environment: form.environment, access_token: newToken, token_name: form.token_name, account_email: form.account_email });
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(["matias-connection", data.environment], data);
      setNewToken("");
      toast.success("PAT validado y reemplazado correctamente");
    },
    onError: (error: any) => toast.error(getApiErrorMessage(error, "No se pudo guardar el PAT de MATIAS.")),
  });

  const testMutation = useMutation({
    mutationFn: async () => (await apiClient.post<MatiasConnection>("/matias/test/", { environment: form.environment })).data,
    onSuccess: (data) => { queryClient.setQueryData(["matias-connection", data.environment], data); toast.success("Prueba de conexión finalizada y registrada en actividad"); },
    onError: (error: any) => toast.error(getApiErrorMessage(error, "No se pudo probar la conexión MATIAS.")),
  });

  const syncMutation = useMutation({
    mutationFn: async () => (await apiClient.post<MatiasConnection>("/matias/sync-catalogs/", { environment: form.environment })).data,
    onSuccess: (data) => { queryClient.setQueryData(["matias-connection", data.environment], data); queryClient.invalidateQueries({ queryKey: ["matias-catalog-data", data.environment] }); if (data.catalogs_status === "synced") toast.success("Los 20 catálogos se sincronizaron correctamente"); else toast.warning(`Sincronización parcial: ${data.catalogs_synced_count}/${data.catalogs_total_count} catálogos disponibles`); },
    onError: (error: any) => toast.error(getApiErrorMessage(error, "No se pudieron sincronizar los catálogos MATIAS.")),
  });

  const generateMutation = useMutation({
    mutationFn: async () => (await apiClient.post<MatiasConnection>("/matias/generate-pat/", { ...generateForm, environment: form.environment })).data,
    onSuccess: (data) => { queryClient.setQueryData(["matias-connection", data.environment], data); setGenerateForm((current) => ({ ...current, password: "" })); toast.success("PAT nuevo generado y validado. Si el PAT anterior sigue activo, revócalo desde MATIAS cuando confirmes que NUVVI ya usa el nuevo."); },
    onError: (error: any) => toast.error(getApiErrorMessage(error, "No se pudo generar el PAT de MATIAS.")),
  });

  const revokeMutation = useMutation({
    mutationFn: async () => (await apiClient.post<MatiasConnection>("/matias/revoke-token/", { environment: form.environment })).data,
    onSuccess: (data) => { queryClient.setQueryData(["matias-connection", data.environment], data); toast.success("PAT actual revocado correctamente"); },
    onError: (error: any) => toast.error(getApiErrorMessage(error, "No se pudo revocar el PAT actual.")),
  });

  const canAct = !!connection && !connectionQuery.isLoading;
  const busy = saveMutation.isPending || tokenMutation.isPending || testMutation.isPending || syncMutation.isPending || generateMutation.isPending || revokeMutation.isPending;
  const testResults = connection?.last_test_results ?? [];
  const membershipStatus = connection?.membership_status ? humanizeStatus(connection.membership_status) : (connection?.membership_plan || connection?.membership_expires_at ? "Información parcial recibida" : "MATIAS no informó el estado");
  const hasValidPat = !!connection && connection.token_preview !== "Sin configurar" && (!connection.token_expires_at || new Date(connection.token_expires_at).getTime() > Date.now());
  const membershipSummary = connection?.membership_summary ?? {};
  const membershipUnlimited = membershipSummary.is_unlimited === true;
  const membershipLimit = typeof membershipSummary.limit === "number" ? membershipSummary.limit : null;
  const dailyLimit = membershipSummary.daily_limit;
  const dailyRemaining = dailyLimit && typeof dailyLimit === "object" && "remaining" in dailyLimit && typeof dailyLimit.remaining === "number"
    ? dailyLimit.remaining
    : null;
  const assignedQuotas = membershipSummary.assigned_quotas;
  const assignedQuotasCount = assignedQuotas && typeof assignedQuotas === "object" && "total" in assignedQuotas && typeof assignedQuotas.total === "number"
    ? assignedQuotas.total
    : null;

  const rotatePat = () => {
    if (!hasValidPat) {
      toast.error("No hay un PAT vigente para rotar. Genera uno nuevo desde el panel de MATIAS.");
      return;
    }
    if (!generateForm.email || !generateForm.password) {
      toast.info("Para rotar el PAT, confirma el correo de la cuenta MATIAS e ingresa su contraseña en el panel Generar token MATIAS.");
      return;
    }
    generateMutation.mutate();
  };

  const changeEnvironment = (environment: "sandbox" | "production") => {
    const applyChange = () => {
      setSelectedEnvironment(environment);
      setForm((current) => ({ ...current, environment, base_url: defaultUrls[environment], token_generation_endpoint: defaultTokenEndpoints[environment] }));
      setGenerateForm((current) => ({
        ...current,
        email: "",
        password: "",
        token_name: `Integracion Nuvvi ${environment === "sandbox" ? "Sandbox" : "Produccion"}`,
      }));
    };
    if (environment !== form.environment && form.environment === "production") {
      setConfirmConfig({ title: "Cambiar a Sandbox", message: "Vas a cambiar de Producción a Sandbox. Confirma que entiendes el impacto operativo antes de continuar.", confirmLabel: "Cambiar a Sandbox", tone: "info", onConfirm: applyChange });
      return;
    }
    if (environment !== form.environment && environment === "production") {
      setConfirmConfig({ title: "Cambiar a Producción", message: "Producción tiene efectos reales en MATIAS. Confirma que deseas operar con credenciales y endpoints productivos.", confirmLabel: "Cambiar a Producción", tone: "danger", onConfirm: applyChange });
      return;
    }
    applyChange();
  };

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.25, 0.1, 0.25, 1] }} className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#102F4B] font-manrope">Conexión proveedor</h1>
          <p className="mt-1 text-sm text-[#6C8398]">MATIAS se valida con solicitudes HTTP usando Authorization: Bearer PAT; no mantiene una conexión permanente.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => saveMutation.mutate(true)} disabled={!canAct || busy} className="h-11 rounded-xl bg-[#4F9FF0] hover:bg-[#246FC1]"><Save size={16} className="mr-2" />Guardar y probar</Button>
          <Button variant="outline" onClick={() => syncMutation.mutate()} disabled={!canAct || busy} className="h-11 rounded-xl border-[#D9ECFA] bg-white text-[#39566F] hover:bg-[#F8FCFF] disabled:text-[#6C8398]"><RefreshCw size={16} className="mr-2" />Sincronizar catálogos</Button>
        </div>
      </div>

      {connectionQuery.isLoading && <div role="status" className="flex items-center gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-4 text-sm text-[#39566F]"><Loader2 size={18} className="animate-spin text-[#246FC1]" />Consultando el estado de conexión del ambiente seleccionado.</div>}
      {connectionQuery.isError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F5C8C8] bg-[#FFF6F6] p-4 text-sm text-[#A63E4B]"><div><p className="font-bold">No se pudo consultar la conexión MATIAS.</p><p className="mt-1">{getApiErrorMessage(connectionQuery.error, "Revisa tu acceso y vuelve a intentarlo.")}</p></div><Button variant="outline" onClick={() => void connectionQuery.refetch()} className="min-h-11 rounded-xl border-[#F2C2C7] bg-white text-[#A63E4B]">Reintentar consulta</Button></div>}

      <section className="overflow-hidden rounded-3xl border border-[#D9ECFA] bg-white shadow-[0_2px_18px_rgba(79,159,240,0.08)]">
        <div className="bg-gradient-to-br from-[#0C1E33] to-[#246FC1] p-5 text-white sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/12"><PlugZap size={25} /></div>
              <div>
                <h2 className="text-xl font-extrabold font-manrope">MATIAS API</h2>
                <p className="text-sm text-white/75">{humanizeStatus(connection?.environment || "sandbox")} · Token PAT {connection?.token_preview === "Sin configurar" ? "pendiente" : "configurado"} · {humanizeStatus(connection?.operational_status)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-full bg-white/12 px-4 py-2 text-sm font-bold"><span className={cn("h-2.5 w-2.5 rounded-full", connection?.connection_status === "CONNECTED" ? "bg-[#66E3B4]" : "bg-[#FFB4B4]")} />{humanizeStatus(connection?.connection_status || "DISCONNECTED")}</div>
          </div>
        </div>
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4 lg:p-6">
          <Info label="Ambiente" value={humanizeStatus(connection?.environment || "sandbox")} />
          <Info label="Autenticación" value={connection?.token_preview === "Sin configurar" ? "PAT pendiente" : tokenExpiryLabel(connection?.token_expires_at)} />
          <Info label="Cuenta principal" value={connection?.external_company_name || "No detectada"} />
          <Info label="NIT" value={connection?.external_company_nit || "-"} />
          <Info label="UUID empresa principal" value={connection?.parent_company_uuid ? `${connection.parent_company_uuid.slice(0, 8)}-****-****` : "-"} />
          <Info label="Listado de clientes MATIAS" value={connection?.multicompany_verified ? "Accesible" : "Pendiente de verificación"} />
          <Info label="Catálogos" value={`${connection?.catalogs_synced_count || 0}/${connection?.catalogs_total_count || 20} sincronizados`} />
          <Info label="Tiempo respuesta" value={connection?.last_response_time_ms ? `${connection.last_response_time_ms} ms` : "-"} />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <div className="space-y-6">
          <Section title="1. Estado general">
            <div className="grid gap-3 sm:grid-cols-2"><Info label="Estado técnico" value={<StatusPill value={connection?.connection_status || "DISCONNECTED"} />} /><Info label="Estado operativo" value={<StatusPill value={connection?.operational_status || "CATALOGS_NOT_SYNCHRONIZED"} />} /><Info label="Última prueba" value={formatDate(connection?.last_test_at)} /><Info label="Última conexión exitosa" value={formatDate(connection?.last_success_at)} /></div>
          </Section>

          <Section title="2. Configuración del ambiente">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Integración activa"><button type="button" onClick={() => setForm((c) => ({ ...c, enabled: !c.enabled }))} className={cn("flex h-11 w-full items-center justify-between rounded-xl border px-3 text-sm font-bold", form.enabled ? "border-[#178C68] bg-[#D8F5EB] text-[#178C68]" : "border-[#D9ECFA] bg-[#F8FCFF] text-[#6C8398]")}><span>{form.enabled ? "Activa" : "Desactivada"}</span><span className={cn("h-6 w-11 rounded-full p-1 transition", form.enabled ? "bg-[#178C68]" : "bg-[#B8CBDC]")}><span className={cn("block h-4 w-4 rounded-full bg-white transition", form.enabled && "translate-x-5")} /></span></button></Field>
              <Field label="Ambiente"><div className="grid grid-cols-2 gap-2"><button onClick={() => changeEnvironment("sandbox")} className={cn("rounded-xl border p-3 text-left text-sm font-semibold text-[#102F4B]", form.environment === "sandbox" ? "border-[#4F9FF0] bg-[#E8F0FE] text-[#246FC1]" : "border-[#D9ECFA] bg-white hover:bg-[#F8FCFF]")}>Sandbox<p className="mt-1 text-xs font-normal text-[#6C8398]">No envía documentos reales.</p></button><button onClick={() => changeEnvironment("production")} className={cn("rounded-xl border p-3 text-left text-sm font-semibold text-[#102F4B]", form.environment === "production" ? "border-[#C94455] bg-[#FDE8E8] text-[#C94455]" : "border-[#D9ECFA] bg-white hover:bg-[#F8FCFF]")}>Producción<p className="mt-1 text-xs font-normal text-[#6C8398]">Tiene efectos reales.</p></button></div></Field>
               <Field label={form.environment === "sandbox" ? "URL oficial de Sandbox" : "URL de Producción asignada por MATIAS"}><input value={form.base_url} readOnly={form.environment === "sandbox"} onChange={(e) => setForm((c) => ({ ...c, base_url: e.target.value }))} placeholder={form.environment === "production" ? "Ingresa la URL exacta de tu contrato MATIAS" : undefined} className={cn(inputClass, form.environment === "sandbox" && "bg-[#F8FCFF]")} /><p className="text-xs text-[#6C8398]">{form.environment === "sandbox" ? "Fija según la documentación oficial; las credenciales son independientes de Producción." : "MATIAS entrega esta URL por contrato. No se propone un valor predeterminado; sin la URL asignada no es posible guardar ni probar Producción."}</p></Field>
              <div className="flex items-end">{form.environment === "sandbox" && <button onClick={() => setForm((c) => ({ ...c, base_url: defaultUrls[c.environment] }))} className="h-11 rounded-xl border border-[#D9ECFA] px-4 text-sm font-semibold text-[#39566F] hover:bg-[#F8FCFF]"><RotateCcw size={15} className="mr-2 inline" />Restablecer URL oficial</button>}</div>
              <Field label="Tiempo máximo de espera (segundos)"><input type="number" min={5} max={120} value={form.timeout_seconds} onChange={(e) => setForm((c) => ({ ...c, timeout_seconds: Number(e.target.value) }))} className={inputClass} /><p className="text-xs text-[#6C8398]">Tiempo límite de cada petición a MATIAS. Ejemplo: 20 segundos.</p></Field>
            </div>
          </Section>

          <Section title="3. Autenticación">
            <div className="grid gap-4 md:grid-cols-2"><Field label="Método"><input readOnly value="Personal Access Token — PAT" className="h-11 w-full rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-3 text-sm font-bold text-[#102F4B]" /></Field><Field label="Correo de la cuenta"><input value={form.account_email} onChange={(e) => setForm((c) => ({ ...c, account_email: e.target.value }))} className={inputClass} /></Field><Field label="Nombre del token"><input value={form.token_name} onChange={(e) => setForm((c) => ({ ...c, token_name: e.target.value }))} className={inputClass} /></Field><Field label="ID externo del token"><div className="min-h-11 break-all whitespace-normal rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-3 py-2 text-sm font-semibold text-[#102F4B]">{connection?.token_external_id || "MATIAS no devolvió el ID; NUVVI lo buscará al revocar"}</div></Field><Field label="Fecha de expiración"><div className="flex h-11 items-center rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-3 text-sm font-semibold text-[#102F4B]">{tokenExpiryLabel(connection?.token_expires_at)}</div></Field><Field label="Token actual"><div className="flex h-11 items-center rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-3 text-sm font-semibold text-[#102F4B]">{connection?.token_preview || "Sin configurar"}</div></Field></div>
            <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto]"><input type={showToken ? "text" : "password"} value={newToken} onChange={(e) => setNewToken(e.target.value)} placeholder="Pegar PAT existente para validarlo" className={inputClass} /><div className="flex gap-2"><button onClick={() => setShowToken((v) => !v)} className="h-11 rounded-xl border border-[#D9ECFA] px-4 text-[#39566F]">{showToken ? <EyeOff size={16} /> : <Eye size={16} />}</button><Button onClick={() => tokenMutation.mutate()} disabled={!newToken || busy} className="h-11 rounded-xl">Validar y reemplazar PAT</Button></div></div>
            <div className="mt-3 flex flex-wrap gap-2"><Button variant="outline" onClick={rotatePat} disabled={busy || !hasValidPat} title="Crear un PAT nuevo requiere confirmar la contraseña de MATIAS" className="h-10 rounded-xl border-[#D9ECFA] bg-white text-[#39566F] hover:bg-[#F8FCFF]"><RefreshCw size={15} className="mr-2" />Rotar PAT</Button><Button variant="outline" onClick={() => setConfirmConfig({ title: "Revocar PAT actual", message: "Esta acción revoca el PAT que NUVVI está usando y detendrá la conexión hasta configurar otro. NUVVI buscará el ID en el listado oficial de MATIAS; si hay varios tokens indistinguibles, no revocará ninguno y te pedirá hacerlo desde el portal.", confirmLabel: "Revocar PAT", tone: "danger", onConfirm: () => revokeMutation.mutate() })} disabled={busy || !hasValidPat} title="NUVVI buscará el ID del PAT en el listado oficial de MATIAS" className="h-10 rounded-xl border-[#F4B8C0] bg-white text-[#C94455] hover:bg-[#FDE8E8]"><Trash2 size={15} className="mr-2" />Revocar PAT actual</Button></div>
          </Section>

          <Section title="4. Cuenta Casa de Software">
            <div className="grid gap-4 md:grid-cols-2"><Info label="UUID empresa principal (detectado)" value={connection?.parent_company_uuid || "Se detectará al probar la conexión"} /><Info label="Empresa autenticada" value={connection?.external_company_name || "No detectada"} /><Info label="NIT" value={connection?.external_company_nit || "-"} /><Info label="Correo" value={connection?.account_main_email || connection?.account_email || "-"} /><Info label="Acceso al listado de clientes" value={connection?.multicompany_verified ? "Endpoint accesible" : "Pendiente de validación"} /><Info label="Empresas vinculadas" value={String(connection?.linked_companies_count || 0)} /></div>
            <p className="mt-3 text-xs text-[#6C8398]">La prueba comprueba el acceso a la cuenta y al listado de clientes. La capacidad de crear subcuentas se confirma al registrar la primera empresa cliente.</p>
            <Button onClick={() => testMutation.mutate()} disabled={busy} className="mt-4 h-11 rounded-xl"><ShieldCheck size={16} className="mr-2" />Probar cuenta y permisos</Button>
          </Section>

          <Section title="Plan y consumo"><div className="grid gap-4 md:grid-cols-2"><Info label="Plan MATIAS" value={connection?.membership_plan || "No detectado"} /><Info label="Consulta de membresía" value={membershipStatus} /><Info label="Vigencia hasta" value={formatCalendarDate(connection?.membership_expires_at)} /><Info label="Límite de documentos" value={membershipUnlimited ? "Ilimitado" : String(membershipLimit ?? "-")} /><Info label="Documentos disponibles" value={membershipUnlimited ? "Ilimitado" : String(connection?.membership_documents_available ?? "-")} /><Info label="Documentos consumidos" value={String(connection?.membership_documents_consumed ?? "-")} />{dailyRemaining !== null && <Info label="Disponibles hoy (plan FREE)" value={String(dailyRemaining)} />}<Info label="Cuotas asignadas a clientes" value={String(assignedQuotasCount ?? "-")} /></div><p className="mt-3 text-xs leading-relaxed text-[#6C8398]">Plan, vigencia y consumo provienen del resumen de membresía MATIAS. La disponibilidad se calcula como límite menos consumo; el endpoint no devuelve un campo separado de saldo disponible.</p></Section>
        </div>

        <aside className="space-y-6">
          <Section title="Generar token MATIAS"><div className="space-y-3"><input placeholder="Correo" value={generateForm.email} onChange={(e) => setGenerateForm((c) => ({ ...c, email: e.target.value }))} className={inputClass} /><input type="password" placeholder="Contraseña temporal (no se guarda)" value={generateForm.password} onChange={(e) => setGenerateForm((c) => ({ ...c, password: e.target.value }))} className={inputClass} /><div><input placeholder="Nombre del token" value={generateForm.token_name} onChange={(e) => setGenerateForm((c) => ({ ...c, token_name: e.target.value }))} className={inputClass} /><p className="mt-1 text-xs text-[#6C8398]">MATIAS solo acepta letras sin tilde, números, espacios, guiones, guiones bajos y puntos.</p></div><input placeholder="Descripción" value={generateForm.description} onChange={(e) => setGenerateForm((c) => ({ ...c, description: e.target.value }))} className={inputClass} /><label className="block space-y-1.5"><span className="text-xs font-semibold text-[#39566F]">Vigencia del PAT (1–90 días; predeterminado: 90 días)</span><input type="number" min={1} max={90} aria-label="Vigencia del PAT en días (1–90)" value={generateForm.expires_in_days} onChange={(e) => setGenerateForm((c) => ({ ...c, expires_in_days: Math.min(90, Number(e.target.value)) }))} className={inputClass} /></label>{hasValidPat && <p className="rounded-xl bg-[#D8F5EB] px-3 py-2 text-xs font-semibold text-[#178C68]">Ya existe un PAT válido para este ambiente. Conserva el token actual hasta su vencimiento; usa Rotar PAT solo si necesitas reemplazarlo antes.</p>}<Button onClick={() => generateMutation.mutate()} disabled={hasValidPat || busy || !generateForm.email || !generateForm.password} className="h-11 w-full rounded-xl"><KeyRound size={16} className="mr-2" />Iniciar sesión y generar token</Button></div></Section>

          <Section title="5. Catálogos DIAN y MATIAS"><div className="space-y-3"><div className="rounded-2xl bg-[#F8FCFF] p-4"><p className="text-sm font-bold text-[#102F4B]">Catálogos: {connection?.catalogs_synced_count || 0}/{connection?.catalogs_total_count || 20} sincronizados</p><p className="mt-1 text-xs text-[#6C8398]">Endpoints públicos; no requieren PAT. Los catálogos sincronizados quedan guardados por ambiente y disponibles para formularios. Último intento: {formatDate(connection?.catalogs_last_attempt_at)} · Último éxito completo: {formatDate(connection?.catalogs_last_synced_at)}</p></div><Button onClick={() => syncMutation.mutate()} disabled={busy} className="h-11 w-full rounded-xl"><RefreshCw size={16} className="mr-2" />Sincronizar los 20 catálogos</Button><div className="max-h-96 overflow-y-auto rounded-2xl border border-[#D9ECFA]">{(connection?.catalogs_detail || []).map((item) => <div key={item.endpoint} className="border-b border-[#EEF6FC] px-3 py-2 last:border-0"><div className="flex items-center justify-between gap-3"><div><p className="text-sm font-semibold text-[#102F4B]">{item.name}</p><p className="text-xs text-[#6C8398]">{item.endpoint} · HTTP {item.http_status ?? "-"} · {item.response_time_ms ?? "-"} ms</p></div><div className="flex items-center gap-2"><StatusPill value={item.status === "Sincronizado" ? "synced" : item.status === "Pendiente" ? "pending" : "error"} /><button type="button" onClick={() => setSelectedCatalog(item.endpoint.replace(/^\//, ""))} disabled={item.status !== "Sincronizado" && !item.last_synced_at} className="text-xs font-bold text-[#246FC1] disabled:text-[#9AAABA]">Ver datos</button></div></div><p className="mt-1 text-xs text-[#6C8398]">{item.records ?? "—"} registros · Último éxito: {formatDate(item.last_synced_at || null)}</p>{item.error && <p className="mt-1 text-xs font-semibold text-[#C94455]">{item.error} {item.last_synced_at ? "Se conserva el último catálogo válido." : ""}</p>}</div>)}</div></div></Section>

          <Section title="6. Diagnóstico y registros"><div className="space-y-3"><Info label="Última prueba" value={formatDate(connection?.last_test_at)} /><Info label="Último error" value={connection?.last_error_message || "Ninguno"} /><Info label="Ambiente detectado" value={humanizeStatus(connection?.environment_detected)} /><Button variant="outline" onClick={() => setShowDiagnostics((v) => !v)} className="h-11 w-full rounded-xl border-[#D9ECFA] bg-white text-[#39566F] hover:bg-[#F8FCFF]">{showDiagnostics ? "Ocultar diagnóstico" : "Ver diagnóstico"}</Button>{showDiagnostics && <div className="overflow-hidden rounded-2xl border border-[#D9ECFA]">{testResults.map((result) => <div key={`${result.label}-${result.endpoint}`} className="grid gap-2 border-b border-[#EEF6FC] px-3 py-2 text-xs last:border-0 sm:grid-cols-[1fr_1fr_70px_80px_90px]"><div className="flex items-center gap-2 font-bold text-[#102F4B]">{result.status === "success" ? <CheckCircle2 className="text-[#178C68]" size={15} /> : result.status === "warning" ? <AlertTriangle className="text-[#B97812]" size={15} /> : <XCircle className="text-[#C94455]" size={15} />}{result.label}</div><div className="text-[#6C8398]">{result.endpoint || "-"}</div><div className="text-[#6C8398]">HTTP {result.http_status ?? "-"}</div><div className="text-[#6C8398]">{result.response_time_ms ?? "-"} ms</div><div><StatusPill value={result.status === "success" ? "synced" : result.status === "warning" ? "partial" : "error"} /></div><p className="text-[#6C8398] sm:col-span-5">{result.detail}</p>{result.json_keys?.length ? <p className="text-[#6C8398] sm:col-span-5">Campos recibidos: {result.json_keys.join(", ")}</p> : null}{result.payload_sanitized ? <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-[#F8FCFF] p-2 text-[11px] text-[#39566F] sm:col-span-5">{JSON.stringify(result.payload_sanitized, null, 2)}</pre> : null}</div>)}</div>}</div></Section>
        </aside>
      </div>

      {confirmConfig && <ConfirmDialog config={confirmConfig} onClose={() => setConfirmConfig(null)} />}
      {selectedCatalog && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#102F4B]/35 p-4 backdrop-blur-sm"><section className="w-full max-w-3xl rounded-3xl bg-white p-5 shadow-2xl"><div className="mb-4 flex items-center justify-between gap-4"><div><h2 className="text-lg font-extrabold text-[#102F4B]">{catalogDataQuery.data?.name || selectedCatalog}</h2><p className="text-xs text-[#6C8398]">{catalogDataQuery.data?.records_count ?? 0} registros · {selectedEnvironment} · último éxito {formatDate(catalogDataQuery.data?.last_synced_at)}</p></div><button type="button" onClick={() => setSelectedCatalog(null)} className="rounded-xl px-3 py-2 text-sm font-bold text-[#39566F] hover:bg-[#F8FCFF]">Cerrar</button></div>{catalogDataQuery.isLoading ? <p className="py-8 text-center text-sm text-[#6C8398]">Cargando datos sincronizados…</p> : catalogDataQuery.isError ? <p className="rounded-xl bg-[#FDE8E8] p-4 text-sm text-[#C94455]">No se pudo cargar el contenido de este catálogo.</p> : <>{catalogDataQuery.data?.error_message && <p className="mb-3 rounded-xl bg-[#FFF3E0] p-3 text-sm text-[#B97812]">La última sincronización falló; se muestran los últimos datos válidos guardados.</p>}<pre className="max-h-[65vh] overflow-auto rounded-2xl bg-[#F8FCFF] p-4 text-xs text-[#39566F]">{JSON.stringify(catalogDataQuery.data?.results || [], null, 2)}</pre></>}</section></div>}
      {busy && <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-2xl bg-[#102F4B] px-4 py-3 text-sm font-semibold text-white shadow-2xl"><Loader2 size={16} className="animate-spin" />Procesando acción MATIAS...</div>}
    </motion.div>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="rounded-2xl bg-[#F8FCFF] p-4"><p className="text-xs font-bold uppercase tracking-wide text-[#6C8398]">{label}</p><div className="mt-1 break-words text-sm font-semibold text-[#102F4B]">{value}</div></div>;
}
