import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, Building2, CheckCircle2, CircleHelp, Copy, CreditCard, ExternalLink, Eye, FileCheck2, Loader2, MoreVertical, Pencil, Power, PowerOff, RefreshCw, Search, Settings, ShieldCheck, Trash2, Users, X } from "lucide-react";
import { toast } from "@/lib/notify";
import apiClient from "@/api/client";
import { Button } from "@/components/ui/button";
import { isSuperAdmin, useCurrentUser } from "@/hooks/use-auth";
import { startClientImpersonation } from "@/lib/impersonation";
import { cn } from "@/lib/utils";
import type { Company } from "@/types";
import { CreateClientWizardModal, emptyClientForm, type ClientFormState, type Environment, type TenantOption as Tenant, type CatalogItem } from "./CreateClientWizardModal";
import { ClientDetailModal, EditClientModal } from "./ClientDetailAndEditModals";
import { AssignPlanModal } from "./AssignPlanModal";
import { AdminDianPanel } from "./AdminDianPanel";



type RestorePromptData = {
  existing_name?: string;
  existing_email?: string;
  existing_nit?: string;
  in_matias?: boolean;
  matias_disabled?: boolean;
  in_nuvvi_archived?: boolean;
};

type ConfirmConfig = {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: "danger" | "info";
  onConfirm: () => void;
};

const inputClass = "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] outline-none transition-all focus-visible:border-[#4F9FF0] focus-visible:ring-2 focus-visible:ring-[#4F9FF0]/25 [@media(pointer:coarse)]:min-h-11";
const emptyForm = emptyClientForm;

function formatDate(value?: string | null) {
  if (!value) return "Sin registro";
  const formatted = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
  return formatted.replace(/\s*a\.\s*m\./i, " a.m.").replace(/\s*p\.\s*m\./i, " p.m.").replace(" de ", " ");
}

function formatDateParts(value?: string | null): { date: string; time: string } | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const date = new Intl.DateTimeFormat("es-CO", { day: "2-digit", month: "short", year: "numeric" })
    .format(d)
    .replace(" de ", " ");
  const time = new Intl.DateTimeFormat("es-CO", { hour: "numeric", minute: "2-digit", hour12: true })
    .format(d)
    .replace(/\s*a\.\s*m\./i, " a.m.")
    .replace(/\s*p\.\s*m\./i, " p.m.");
  return { date, time };
}

function getApiErrorMessage(error: any, fallback: string) {
  const data = error?.response?.data;
  if (!data) return fallback;
  if (typeof data.detail === "string") {
    try {
      const parsed = JSON.parse(data.detail);
      if (typeof parsed.message === "string") return parsed.message;
      if (typeof parsed.detail === "string") return parsed.detail;
    } catch { /* Provider may return a plain-text message. */ }
    return data.detail;
  }
  if (typeof data.message === "string") return data.message;
  if (data.errors && typeof data.errors === "object") {
    const firstError = Object.values(data.errors).flat()[0];
    if (typeof firstError === "string") return firstError;
  }
  const key = Object.keys(data)[0];
  const message = key ? data[key] : null;
  if (Array.isArray(message)) return message[0];
  if (typeof message === "string") return message;
  return fallback;
}

function optionId(item?: CatalogItem) {
  return String(item?.id ?? item?.value ?? item?.code ?? item?.uuid ?? "");
}

function optionName(item?: CatalogItem) {
  return String(item?.name_city ?? item?.name_department ?? item?.country_name ?? item?.document_name ?? item?.name ?? item?.label ?? item?.description ?? item?.text ?? "");
}

function optionCode(item?: CatalogItem) {
  return String(item?.city_code ?? item?.code ?? item?.abbreviation ?? item?.abbreviation_A2 ?? item?.value ?? item?.id ?? "");
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function statusStyle(value?: string) {
  if (["REGISTERED", "ACTIVE", "READY_TO_INVOICE", "COMPANY_REGISTERED"].includes(value || "")) return "bg-[#D8F5EB] text-[#178C68]";
  if (["PENDING_CREATION", "PENDING_UPDATE", "DRAFT", "TAX_INFORMATION_PENDING", "DIAN_SOFTWARE_PENDING", "RESOLUTION_PENDING", "CERTIFICATE_PENDING"].includes(value || "")) return "bg-[#FFF3E0] text-[#B97812]";
  return "bg-[#FDE8E8] text-[#C94455]";
}

function StatusPill({ value, label }: { value?: string; label?: string }) {
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold leading-none", statusStyle(value))}>
      {label || value || "Sin estado"}
    </span>
  );
}

const fieldHelp: Record<string, string> = {
  "Razón social": "Nombre legal registrado de la empresa, tal como aparece en sus documentos tributarios.",
  "Tipo de identificación": "Selecciona el documento fiscal que corresponde a la empresa o persona.",
  "Identificación": "Escribe el número de NIT o documento sin puntos, espacios ni dígito de verificación.",
  "Identificación (NIT)": "Escribe el número de NIT o documento sin puntos, espacios ni dígito de verificación.",
  "Dígito de verificación": "Se calcula automáticamente a partir del NIT cuando el tipo de documento lo requiere.",
  "Tipo de contribuyente": "Elige la clasificación tributaria que corresponde a la empresa.",
  "Régimen contable": "Selecciona el régimen contable registrado para la empresa.",
  "Responsabilidad fiscal": "Selecciona la responsabilidad fiscal aplicable según el registro tributario.",
  País: "Selecciona el país de domicilio fiscal de la empresa.",
  Departamento: "Selecciona el departamento donde está ubicada la empresa.",
  Ciudad: "Selecciona la ciudad correspondiente al departamento elegido.",
  Dirección: "Ingresa la dirección física principal de la empresa, incluyendo nomenclatura.",
  Celular: "Número móvil de contacto con indicativo internacional +57 y 10 dígitos.",
  "Teléfono fijo o alternativo": "Teléfono de contacto adicional con indicativo +57 y 10 dígitos.",
  "Nombres del responsable": "Nombres de la persona responsable de la cuenta de esta empresa.",
  "Apellidos del responsable": "Apellidos de la persona responsable de la cuenta de esta empresa.",
  "Correo de acceso": "Correo principal para notificaciones y acceso de la empresa.",
  "Correo de contacto": "Correo principal para notificaciones y contacto de la empresa.",
  "Teléfono alternativo": "Número adicional de contacto con indicativo internacional +57.",
  "Ejecutivo asignado": "Persona del equipo NUVVI encargada de acompañar a esta empresa.",
  "Notas internas": "Observaciones de uso interno; no se envían al proveedor ni aparecen en documentos.",
  Clave: "Nombre del parámetro de configuración que deseas actualizar.",
  Valor: "Nuevo valor que se guardará para el parámetro seleccionado.",
};

function Field({ label, hint, error, help, required = false, children }: { label: string; hint?: string; error?: string; help?: string; required?: boolean; children: React.ReactNode }) {
  const tooltip = help || fieldHelp[label] || hint;
  return (
    <label className="space-y-1.5">
      <span className="flex items-center gap-1.5 text-xs font-semibold text-[#39566F]">{label}{required && <> <span className="text-[#C94455]" aria-hidden="true">*</span><span className="sr-only"> obligatorio</span></>}{tooltip && <span className="group/help relative inline-flex"><button type="button" aria-label={`Ayuda: ${label}`} className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[#7890A5] transition-colors hover:text-[#246FC1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F9FF0]"><CircleHelp size={14} /></button><span role="tooltip" className="pointer-events-none absolute left-0 top-full z-[80] mt-2 w-56 translate-y-1 rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-left text-xs font-medium leading-relaxed text-[#39566F] opacity-0 shadow-[0_10px_28px_rgba(16,47,75,0.18)] transition-all duration-150 group-hover/help:translate-y-0 group-hover/help:opacity-100 group-focus-within/help:translate-y-0 group-focus-within/help:opacity-100">{tooltip}</span></span>}</span>
      {children}
      {hint && !error ? <p className="text-[11px] font-medium text-[#6C8398]">{hint}</p> : null}
      {error ? <p className="text-[11px] font-semibold text-[#C94455]">{error}</p> : null}
    </label>
  );
}

function Modal({ title, children, onClose, wide = false }: { title: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <AnimatePresence>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-[#102F4B]/35 p-4 backdrop-blur-sm">
        <motion.div initial={{ opacity: 0, y: 18, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 18, scale: 0.98 }} className={cn("max-h-[92vh] w-full overflow-hidden rounded-3xl border border-[#D9ECFA] bg-white shadow-2xl", wide ? "max-w-5xl" : "max-w-2xl")}>
          <div className="flex items-center justify-between border-b border-[#EEF6FC] px-5 py-4">
            <h2 className="text-lg font-extrabold text-[#102F4B] font-manrope">{title}</h2>
            <button onClick={onClose} className="rounded-xl p-2 text-[#6C8398] hover:bg-[#F8FCFF]"><X size={18} /></button>
          </div>
          <div className="max-h-[calc(92vh-72px)] overflow-y-auto p-5">{children}</div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

function ConfirmDialog({ config, onClose }: { config: ConfirmConfig; onClose: () => void }) {
  const danger = config.tone === "danger";
  return (
    <Modal title={config.title} onClose={onClose}>
      <div className={cn("rounded-2xl p-4 text-sm font-semibold", danger ? "bg-[#FDE8E8] text-[#C94455]" : "bg-[#E8F0FE] text-[#246FC1]")}>{config.message}</div>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} className="rounded-xl border-[#D9ECFA] bg-white text-[#39566F]">Cancelar</Button>
        <Button onClick={() => { config.onConfirm(); onClose(); }} className={cn("rounded-xl", danger && "bg-[#C94455] hover:bg-[#A83342]")}>{config.confirmLabel}</Button>
      </div>
    </Modal>
  );
}

export function ClientsPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: currentUser } = useCurrentUser();
  const canImpersonate = isSuperAdmin(currentUser);
  const [environment, setEnvironment] = useState<Environment>("sandbox");
  const [impersonateTarget, setImpersonateTarget] = useState<Company | null>(null);
  const [search, setSearch] = useState("");
  const [providerStatus, setProviderStatus] = useState("");
  const [localStatus, setLocalStatus] = useState("");
  const [selected, setSelected] = useState<Company | null>(null);
  const [editing, setEditing] = useState<Company | null>(null);
  const [creating, setCreating] = useState(false);
  const [statsCompany, setStatsCompany] = useState<Company | null>(null);
  const [settingsCompany, setSettingsCompany] = useState<Company | null>(null);
  const [dianCompany, setDianCompany] = useState<{ company: Company; resource: DianResource } | null>(null);
  const [assignPlanCompany, setAssignPlanCompany] = useState<Company | null>(null);
  const [viewMode, setViewMode] = useState<"directory" | "dian">("directory");
  const [form, setForm] = useState<ClientFormState>(emptyClientForm(environment));
  const [checkedIdentity, setCheckedIdentity] = useState({ nit: "", email: "" });
  const [confirmConfig, setConfirmConfig] = useState<ConfirmConfig | null>(null);
  const [restorePrompt, setRestorePrompt] = useState<RestorePromptData | null>(null);
  const [wizardJumpStep, setWizardJumpStep] = useState<{ step: number; nonce: number } | null>(null);

  const companiesQuery = useQuery({
    queryKey: ["companies", environment, search, providerStatus, localStatus],
    queryFn: async () => (await apiClient.get<Company[]>("/admin/companies/", { params: { environment, search, provider_status: providerStatus, local_status: localStatus } })).data,
  });
  const catalogsQuery = useQuery({ queryKey: ["company-catalogs", environment], queryFn: async () => (await apiClient.get<{ countries: CatalogItem[]; departments: CatalogItem[]; cities: CatalogItem[]; identity_documents: CatalogItem[]; organization_types: CatalogItem[]; accounting_regimes: CatalogItem[]; fiscal_regimes: CatalogItem[] }>("/admin/companies/catalogs/", { params: { environment } })).data });
  const tenantsQuery = useQuery({
    queryKey: ["company-tenants"],
    queryFn: async () => {
      const tenants: Tenant[] = [];
      let page = 1;
      let hasNextPage = true;
      while (hasNextPage) {
        const response = await apiClient.get<Tenant[] | { results: Tenant[]; next: string | null }>("/tenants/", { params: { page } });
        const data: Tenant[] | { results: Tenant[]; next: string | null } = response.data;
        if (Array.isArray(data)) {
          tenants.push(...data);
          hasNextPage = false;
        } else {
          tenants.push(...data.results);
          hasNextPage = !!data.next;
          page += 1;
        }
      }
      return tenants;
    },
  });
  const syncStatusQuery = useQuery({ queryKey: ["company-provider-status", environment], queryFn: async () => (await apiClient.get<{ ready: boolean; operational_status: string; linked_companies_count: number }>("/admin/companies/provider-sync-status/", { params: { environment } })).data });
  const identityCheckQuery = useQuery({
    queryKey: ["company-identity-check", environment, form.request_id, checkedIdentity.nit, checkedIdentity.email],
    queryFn: async () => (await apiClient.get<{ nit_exists: boolean; email_exists: boolean; email_domain_valid?: boolean }>("/admin/companies/identity-check/", { params: { environment, request_id: form.request_id, nit: checkedIdentity.nit, email: checkedIdentity.email } })).data,
    enabled: !!checkedIdentity.nit || !!checkedIdentity.email,
  });

  const catalogs = catalogsQuery.data || { countries: [], departments: [], cities: [], identity_documents: [], organization_types: [], accounting_regimes: [], fiscal_regimes: [] };
  const selectedIdentityDocument = catalogs.identity_documents.find((item) => optionId(item) === form.identity_document_id);
  const selectedOrganizationType = catalogs.organization_types.find((item) => optionId(item) === form.organization_type_id);
  const selectedAccountingRegime = catalogs.accounting_regimes.find((item) => optionId(item) === form.accounting_regime_id);
  const selectedFiscalRegime = catalogs.fiscal_regimes.find((item) => optionId(item) === form.fiscal_regime_id);
  const existingNit = checkedIdentity.nit === form.nit && !!identityCheckQuery.data?.nit_exists;
  const existingEmail = checkedIdentity.email === normalizeEmail(form.email) && !!identityCheckQuery.data?.email_exists;
  const invalidEmailDomain = checkedIdentity.email === normalizeEmail(form.email) && identityCheckQuery.data?.email_domain_valid === false;
  const busy = companiesQuery.isLoading || catalogsQuery.isLoading;

  useEffect(() => {
    const timer = window.setTimeout(() => setCheckedIdentity({
      nit: /^\d{5,15}$/.test(form.nit) ? form.nit : "",
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email) ? normalizeEmail(form.email) : "",
    }), 300);
    return () => window.clearTimeout(timer);
  }, [form.nit, form.email, environment]);

  const createPayload = {
    ...form,
    tenant_id: form.tenant_id ? Number(form.tenant_id) : null,
    identity_document_code: optionCode(selectedIdentityDocument),
    identity_document_name: optionName(selectedIdentityDocument),
    organization_type_code: optionCode(selectedOrganizationType),
    organization_type_name: optionName(selectedOrganizationType),
    accounting_regime_code: optionCode(selectedAccountingRegime),
    accounting_regime_name: optionName(selectedAccountingRegime),
    fiscal_regime_code: optionCode(selectedFiscalRegime),
    fiscal_regime_name: optionName(selectedFiscalRegime),
  };

  const createMutation = useMutation<Company, unknown, boolean, string>({
    mutationFn: async (confirmRestore = false) =>
      (await apiClient.post<Company>("/admin/companies/", { ...createPayload, confirm_restore: confirmRestore })).data,
    onMutate: (confirmRestore) =>
      toast.loading(
        confirmRestore ? "Restaurando y actualizando" : "Creando cliente",
        confirmRestore
          ? "Reactivando cliente y actualizando sus datos en NUVVI y MATIAS…"
          : "Verificando disponibilidad y conectando con MATIAS…"
      ),
    onSuccess: (company, confirmRestore, toastId) => {
      if (toastId) toast.dismiss(toastId);
      const providerStatus = company.provider_link?.provider_status;
      if (providerStatus === "REGISTERED") {
        toast.success(
          confirmRestore ? "Cliente restaurado y actualizado" : "Cliente creado",
          `${company.legal_name} quedó activo y sincronizado con MATIAS.`
        );
      } else {
        toast.warning("Sincronización pendiente", "El cliente fue creado, pero MATIAS aún no confirmó sus identificadores. Usa Sincronizar.");
      }
      queryClient.invalidateQueries({ queryKey: ["companies"] });
      queryClient.invalidateQueries({ queryKey: ["company-provider-status"] });
      setRestorePrompt(null);
      setCreating(false); setSelected(company); setForm(emptyForm(environment));
    },
    onError: (error: any, _variables, toastId) => {
      if (toastId) toast.dismiss(toastId);
      const data = error?.response?.data;
      if (error?.response?.status === 409 && data?.code === "RESTORE_CONFIRMATION_REQUIRED") {
        setRestorePrompt(data as RestorePromptData);
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["companies"] });
      queryClient.invalidateQueries({ queryKey: ["company-identity-check"] });
      toast.error("Error al crear cliente", getApiErrorMessage(error, "No se pudo crear el cliente."));
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown> & { id: string }) => (await apiClient.patch<Company>(`/admin/companies/${payload.id}/`, { ...payload, environment })).data,
    onMutate: () => toast.loading("Actualizando cliente", "Guardando cambios en NUVVI…"),
    onSuccess: (company, _variables, toastId) => { if (toastId) toast.dismiss(toastId); toast.success("Cliente actualizado", `${company.legal_name} se actualizó correctamente.`); queryClient.invalidateQueries({ queryKey: ["companies"] }); setEditing(null); setSelected(company); },
    onError: (error: any, _variables, toastId) => { if (toastId) toast.dismiss(toastId); toast.error("Error al actualizar", getApiErrorMessage(error, "No se pudieron guardar los cambios.")); },
  });

  const actionMutation = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: "sync" | "enable-provider" | "disable-provider" | "archive" }) => (await apiClient.post<Company>(`/admin/companies/${id}/${action}/`, { environment })).data,
    onSuccess: (company, variables) => {
      if (variables.action === "archive") {
        toast.success("Cliente archivado", "Se deshabilitó en MATIAS y se archivó en NUVVI sin borrar el historial.");
      } else {
        toast.success("Acción completada", `${company.legal_name} actualizado en el proveedor.`);
      }
      queryClient.invalidateQueries({ queryKey: ["companies"] });
      queryClient.invalidateQueries({ queryKey: ["company-provider-status"] });
      setSelected(variables.action === "archive" ? null : company);
    },
    onError: (error: any, variables) =>
      toast.error(
        variables.action === "archive" ? "No se pudo archivar el cliente" : "Error en proveedor",
        getApiErrorMessage(error, "No se pudo ejecutar la acción.")
      ),
  });

  const reconcileMutation = useMutation({
    mutationFn: async () => (await apiClient.post("/admin/companies/reconcile/", { environment })).data,
    onSuccess: (data: any) => {
      toast.success(
        "Sincronización completada",
        `${data.imported} nuevos · ${data.updated} actualizados${data.archived ? ` · ${data.archived} archivados/deshabilitados` : ""}${data.skipped ? ` · ${data.skipped} omitidos` : ""} · ${data.remote_count} encontrados`
      );
      queryClient.invalidateQueries({ queryKey: ["companies"] });
      queryClient.invalidateQueries({ queryKey: ["company-provider-status"] });
    },
    onError: (error: any) => toast.error("Error al sincronizar", getApiErrorMessage(error, "No se pudo sincronizar con el proveedor.")),
  });

  const impersonateMutation = useMutation({
    mutationFn: async (company: Company) => startClientImpersonation(company.id, queryClient),
    onMutate: (company) =>
      toast.loading("Abriendo vista del cliente", `Preparando acceso seguro a ${company.legal_name}…`),
    onSuccess: (data, _company, toastId) => {
      if (toastId) toast.dismiss(toastId);
      setImpersonateTarget(null);
      toast.success(
        "Modo vista del cliente activado",
        `Estás viendo la plataforma como ${data.company.legal_name}.`
      );
      navigate("/app/dashboard", { replace: true });
    },
    onError: (error: any, _company, toastId) => {
      if (toastId) toast.dismiss(toastId);
      toast.error(
        "No se pudo acceder como cliente",
        getApiErrorMessage(error, "Verifica que el cliente esté activo y tenga un usuario vinculado.")
      );
    },
  });

  const isBusy = createMutation.isPending || updateMutation.isPending || actionMutation.isPending || reconcileMutation.isPending || impersonateMutation.isPending;

  const confirmCompanyAction = (company: Company, action: "sync" | "enable-provider" | "disable-provider" | "archive") => {
    const config: Record<typeof action, ConfirmConfig> = {
      sync: { title: "Sincronizar cliente", message: `Se consultará el proveedor y se actualizarán los identificadores y el estado de ${company.legal_name}.`, confirmLabel: "Sincronizar", tone: "info", onConfirm: () => actionMutation.mutate({ id: company.id, action }) },
      "enable-provider": { title: "Habilitar en el proveedor", message: `El cliente ${company.legal_name} volverá a quedar habilitado en el proveedor.`, confirmLabel: "Habilitar", tone: "info", onConfirm: () => actionMutation.mutate({ id: company.id, action }) },
      "disable-provider": { title: "Deshabilitar en el proveedor", message: `Se deshabilitará ${company.legal_name} en el proveedor. El registro de NUVVI se conservará.`, confirmLabel: "Deshabilitar", tone: "danger", onConfirm: () => actionMutation.mutate({ id: company.id, action }) },
      archive: { title: "Desactivar y archivar cliente", message: `Se deshabilitará ${company.legal_name} en el proveedor y se archivará en NUVVI sin borrar físicamente facturas, pagos ni auditoría. Si el cliente tiene una suscripción activa, pendiente, en mora o suspendida, primero debes desactivarla y archivarla en Suscripciones y Cobros. Se bloqueará el acceso del usuario asociado.`, confirmLabel: "Desactivar y archivar", tone: "danger", onConfirm: () => actionMutation.mutate({ id: company.id, action }) },
    };
    setConfirmConfig(config[action]);
  };

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.25, 0.1, 0.25, 1] }} className="mx-auto w-full min-w-0 max-w-[1520px] space-y-5">
      {/* Header: title on left, compact action icons + primary CTA on right, tabs cleanly below */}
      <header className="space-y-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="font-manrope text-xl font-extrabold tracking-tight text-[#102F4B] [text-wrap:balance] sm:text-2xl">
              Clientes
            </h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#6C8398] [text-wrap:pretty] sm:text-sm">
              Empresas vinculadas con el proveedor y su alistamiento DIAN.
            </p>
          </div>

          <div
            role="group"
            aria-label="Acciones de clientes"
            className="flex items-center gap-2 sm:shrink-0"
          >
            <IconAction
              title="Copiar enlace de registro"
              tone="blue"
              className="min-h-10 min-w-10"
              onClick={async () => {
                const url = `${window.location.origin}/registro`;
                try {
                  await navigator.clipboard.writeText(url);
                  toast.success("Enlace copiado", `Envía este enlace al cliente para que se registre: ${url}`);
                } catch {
                  toast.info("Enlace de registro", url);
                }
              }}
              icon={<Copy size={16} aria-hidden="true" />}
            />
            <IconAction
              title="Sincronizar con proveedor"
              tone="neutral"
              disabled={isBusy}
              className="min-h-10 min-w-10"
              onClick={() => reconcileMutation.mutate()}
              icon={<RefreshCw size={16} aria-hidden="true" className={cn(reconcileMutation.isPending && "animate-spin")} />}
            />
            <Button
              type="button"
              onClick={() => { setForm(emptyForm(environment)); setCreating(true); }}
              className="min-h-10 flex-1 justify-center whitespace-nowrap rounded-xl bg-[#246FC1] px-4 text-sm font-bold text-white shadow-[0_6px_16px_rgba(36,111,193,0.18)] transition-colors hover:bg-[#1D5FA8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] focus-visible:ring-offset-2 sm:flex-initial [@media(pointer:coarse)]:min-h-11"
            >
              <Building2 size={15} aria-hidden="true" className="mr-1.5 shrink-0" />
              Crear cliente
            </Button>
          </div>
        </div>

        {/* View switcher tabs */}
        <div
          role="tablist"
          aria-label="Vistas de clientes"
          className="flex items-center gap-1 overflow-x-auto border-b border-[#D9ECFA]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "directory"}
            onClick={() => setViewMode("directory")}
            className={cn(
              "inline-flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#246FC1] [@media(pointer:coarse)]:min-h-11",
              viewMode === "directory"
                ? "border-[#246FC1] text-[#246FC1]"
                : "border-transparent text-[#6C8398] hover:text-[#102F4B]"
            )}
          >
            <Users size={16} aria-hidden="true" />
            Directorio
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "dian"}
            onClick={() => setViewMode("dian")}
            className={cn(
              "inline-flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#246FC1] [@media(pointer:coarse)]:min-h-11",
              viewMode === "dian"
                ? "border-[#246FC1] text-[#246FC1]"
                : "border-transparent text-[#6C8398] hover:text-[#102F4B]"
            )}
          >
            <ShieldCheck size={16} aria-hidden="true" />
            Habilitación DIAN
          </button>
        </div>
      </header>

      {viewMode === "dian" ? (
        <AdminDianPanel />
      ) : (
      <>
      <section className="grid grid-cols-1 gap-2.5 rounded-2xl border border-[#D9ECFA] bg-white p-3.5 shadow-[0_2px_14px_rgba(79,159,240,0.06)] sm:grid-cols-2 sm:p-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.75fr)]">
        <div className="relative min-w-0 sm:col-span-2 lg:col-span-1">
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar razón social, NIT o correo"
            aria-label="Buscar clientes"
            className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] pl-9 pr-3 text-sm text-[#102F4B] outline-none transition-all placeholder:text-[#7890A5] focus-visible:border-[#4F9FF0] focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-[#4F9FF0]/25 [@media(pointer:coarse)]:min-h-11"
          />
        </div>
        <select value={localStatus} onChange={(event) => setLocalStatus(event.target.value)} aria-label="Filtrar por estado local" className={inputClass}>
          <option value="">Estado: Activos</option>
          <option value="ACTIVE">Activo</option>
          <option value="SUSPENDED">Suspendido</option>
          <option value="ARCHIVED">Archivado / Deshabilitado</option>
        </select>
        <select value={providerStatus} onChange={(event) => setProviderStatus(event.target.value)} aria-label="Filtrar por estado del proveedor" className={inputClass}>
          <option value="">Proveedor: Todos</option>
          <option value="REGISTERED">Registrado</option>
          <option value="PENDING_CREATION">Pendiente</option>
          <option value="SYNC_ERROR">Error</option>
          <option value="REMOTE_DISABLED">Deshabilitado</option>
        </select>
        <select value={environment} onChange={(event) => setEnvironment(event.target.value as Environment)} aria-label="Seleccionar ambiente" className={inputClass}>
          <option value="sandbox">Sandbox</option>
          <option value="production">Producción</option>
        </select>
      </section>

      {companiesQuery.isLoading && <div role="status" className="flex items-center gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-4 text-sm text-[#39566F]"><Loader2 size={18} className="animate-spin text-[#246FC1]" />Cargando clientes del ambiente seleccionado.</div>}
      {companiesQuery.isError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F5C8C8] bg-[#FFF6F6] p-4 text-sm text-[#A63E4B]"><div><p className="font-bold">No se pudieron consultar los clientes.</p><p className="mt-1">{getApiErrorMessage(companiesQuery.error, "Revisa tu acceso y vuelve a intentarlo.")}</p></div><Button variant="outline" onClick={() => void companiesQuery.refetch()} className="min-h-11 rounded-xl border-[#F2C2C7] bg-white text-[#A63E4B]">Reintentar consulta</Button></div>}

      <CompaniesTable
        companies={companiesQuery.data || []}
        busy={busy}
        canImpersonate={canImpersonate}
        onImpersonate={(company) => setImpersonateTarget(company)}
        onView={setSelected}
        onEdit={setEditing}
        onAssignPlan={setAssignPlanCompany}
        onStats={setStatsCompany}
        onSync={(company) => confirmCompanyAction(company, "sync")}
        onEnable={(company) => confirmCompanyAction(company, "enable-provider")}
        onDisable={(company) => confirmCompanyAction(company, "disable-provider")}
        onArchive={(company) => confirmCompanyAction(company, "archive")}
      />
      </>
      )}

      <CreateClientWizardModal
        open={creating}
        environment={environment}
        form={form}
        setForm={setForm}
        catalogs={catalogs}
        tenants={tenantsQuery.data || []}
        tenantsLoading={tenantsQuery.isLoading}
        existingNit={existingNit}
        existingEmail={existingEmail}
        invalidEmailDomain={invalidEmailDomain}
        identityChecking={identityCheckQuery.isFetching}
        providerReady={!!syncStatusQuery.data?.ready}
        submitting={createMutation.isPending}
        jumpToStep={wizardJumpStep}
        onClose={() => setCreating(false)}
        onSubmit={() => createMutation.mutate(false)}
      />

      {selected && (
        <ClientDetailModal
          company={selected}
          catalogs={catalogs}
          environment={environment}
          onClose={() => setSelected(null)}
          onEdit={() => { setEditing(selected); setSelected(null); }}
          onStats={() => setStatsCompany(selected)}
          onSettings={() => setSettingsCompany(selected)}
          dianSlot={<DianChecklist company={selected} environment={environment} onConfigure={(resource) => setDianCompany({ company: selected, resource })} />}
        />
      )}
      {editing && <EditClientModal company={editing} catalogs={catalogs} onClose={() => setEditing(null)} onSave={(payload) => updateMutation.mutate({ ...payload, id: editing.id })} busy={updateMutation.isPending} />}
      {statsCompany && <RemoteJsonModal title={`Estadísticas proveedor · ${statsCompany.legal_name}`} endpoint={`/admin/companies/${statsCompany.id}/stats/`} environment={environment} onClose={() => setStatsCompany(null)} />}
      {settingsCompany && <SettingsModal company={settingsCompany} environment={environment} onClose={() => setSettingsCompany(null)} />}
      {dianCompany && <DianConfigurationModal company={dianCompany.company} initialResource={dianCompany.resource} environment={environment} onChanged={async () => { const { data } = await apiClient.get<Company>(`/admin/companies/${dianCompany.company.id}/`, { params: { environment } }); setSelected(data); }} onClose={() => setDianCompany(null)} />}
      {assignPlanCompany && <AssignPlanModal company={assignPlanCompany} onClose={() => setAssignPlanCompany(null)} />}
      {confirmConfig && <ConfirmDialog config={confirmConfig} onClose={() => setConfirmConfig(null)} />}
      {impersonateTarget && (
        <Modal
          title="Acceder como cliente"
          onClose={() => {
            if (!impersonateMutation.isPending) setImpersonateTarget(null);
          }}
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-[#BFDDFB] bg-[#EDF8FF] p-4 text-sm text-[#102F4B]">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#246FC1] shadow-sm">
                <ShieldCheck size={20} aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-1">
                <p className="font-extrabold">
                  ¿Estás seguro de que deseas acceder como si fueras este cliente?
                </p>
                <p className="text-xs leading-relaxed text-[#39566F]">
                  Ingresarás al portal de <strong className="text-[#102F4B]">{impersonateTarget.legal_name}</strong> con la misma vista e información del cliente. En la parte superior aparecerá una barra fija para <strong className="text-[#102F4B]">Volver a administrador</strong> en cualquier momento.
                </p>
              </div>
            </div>

            <dl className="space-y-1.5 rounded-xl border border-[#EEF6FC] bg-[#F8FCFF] p-3.5 text-xs">
              <div className="flex justify-between gap-3">
                <dt className="font-semibold text-[#6C8398]">Cliente</dt>
                <dd className="truncate font-bold text-[#102F4B]">{impersonateTarget.legal_name}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="font-semibold text-[#6C8398]">NIT</dt>
                <dd className="font-semibold tabular-nums text-[#39566F]">{impersonateTarget.nit}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="font-semibold text-[#6C8398]">Correo</dt>
                <dd className="truncate text-[#39566F]">{impersonateTarget.email}</dd>
              </div>
            </dl>

            <p className="text-[11px] leading-relaxed text-[#6C8398]">
              Esta acción queda registrada en la auditoría del sistema y la sesión temporal expira automáticamente en 60 minutos. Por seguridad, no podrás cambiar la contraseña del cliente desde este modo.
            </p>

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                disabled={impersonateMutation.isPending}
                onClick={() => setImpersonateTarget(null)}
                className="rounded-xl border-[#D9ECFA] bg-white text-[#39566F]"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                disabled={impersonateMutation.isPending}
                onClick={() => impersonateMutation.mutate(impersonateTarget)}
                className="gap-1.5 rounded-xl bg-[#246FC1] text-white hover:bg-[#1D5FA8]"
              >
                {impersonateMutation.isPending ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <ExternalLink size={15} aria-hidden="true" />
                )}
                {impersonateMutation.isPending ? "Ingresando…" : "Sí, acceder como cliente"}
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {restorePrompt && (
        <Modal title="Cliente ya registrado" onClose={() => setRestorePrompt(null)}>
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#D9ECFA] bg-[#FFF8EB] p-4 text-sm leading-relaxed text-[#7A4B00]">
              <p className="font-bold text-[#102F4B]">
                Ya existe una empresa llamada <span className="text-[#246FC1]">{restorePrompt.existing_name || "sin nombre"}</span> vinculada con el correo{" "}
                <span className="font-bold">{restorePrompt.existing_email}</span>
                {restorePrompt.existing_nit ? ` (NIT ${restorePrompt.existing_nit})` : ""}.
              </p>
              <p className="mt-2 text-xs text-[#6C8398]">
                {restorePrompt.matias_disabled
                  ? "Este cliente se encuentra eliminado/deshabilitado en MATIAS."
                  : restorePrompt.in_matias
                  ? "Este cliente ya existe en MATIAS."
                  : "Este cliente se encuentra archivado en NUVVI."}{" "}
                ¿Deseas restaurarlo y actualizar su información con los nuevos datos ingresados?
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setRestorePrompt(null);
                  setWizardJumpStep({ step: 4, nonce: Date.now() });
                  toast.info("Actualiza el correo", "Modifica el correo o identificación para registrar un cliente diferente.");
                }}
                className="rounded-xl border-[#D9ECFA] bg-white text-[#39566F]"
              >
                No, cambiar correo
              </Button>
              <Button
                type="button"
                disabled={createMutation.isPending}
                onClick={() => {
                  setRestorePrompt(null);
                  createMutation.mutate(true);
                }}
                className="rounded-xl bg-[#178C68] text-white hover:bg-[#127254]"
              >
                Sí, restaurar y actualizar
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {isBusy && <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-2xl bg-[#102F4B] px-4 py-3 text-sm font-semibold text-white shadow-2xl"><Loader2 size={16} className="animate-spin" />Procesando acción...</div>}
    </motion.div>
  );
}

function IconAction({
  title,
  icon,
  onClick,
  tone = "neutral",
  danger = false,
  disabled = false,
  className,
}: {
  title: string;
  icon: React.ReactNode;
  onClick: () => void;
  tone?: "blue" | "green" | "neutral" | "danger";
  danger?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const effectiveTone = danger ? "danger" : tone;
  const tones = {
    blue: "border-[#BFDDFB] bg-[#EDF8FF] text-[#246FC1] hover:border-[#246FC1] hover:bg-[#246FC1] hover:text-white",
    green: "border-[#A7E6D1] bg-[#EBFBF5] text-[#178C68] hover:border-[#178C68] hover:bg-[#178C68] hover:text-white",
    danger: "border-[#F5C6CB] bg-[#FFF1F3] text-[#C94455] hover:border-[#C94455] hover:bg-[#C94455] hover:text-white",
    neutral: "border-[#D9ECFA] bg-white text-[#39566F] hover:border-[#4F9FF0] hover:bg-[#EDF8FF] hover:text-[#246FC1]",
  };
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-xl border shadow-[0_1px_2px_rgba(16,47,75,0.06)] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-45 [@media(hover:hover)]:hover:-translate-y-px [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11",
        tones[effectiveTone],
        className
      )}
    >
      {icon}
    </button>
  );
}

function ClientMoreActionsMenu({
  company,
  onSync,
  onStats,
  onEnable,
  onDisable,
  onArchive,
}: {
  company: Company;
  onSync: () => void;
  onStats: () => void;
  onEnable: () => void;
  onDisable: () => void;
  onArchive: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close();
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const toggle = () => {
    if (!open && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const menuWidth = 220;
      const estimatedHeight = 200;
      const openAbove = window.innerHeight - rect.bottom < estimatedHeight && rect.top > estimatedHeight;
      setCoords({
        top: openAbove ? rect.top - estimatedHeight - 6 : rect.bottom + 6,
        left: Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8)),
      });
    }
    setOpen((prev) => !prev);
  };

  const run = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  const enabled = Boolean(company.provider_link?.enabled_in_provider);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        title={`Más acciones para ${company.legal_name}`}
        aria-label={`Más acciones para ${company.legal_name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
        className={cn(
          "inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-xl border shadow-[0_1px_2px_rgba(16,47,75,0.06)] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] focus-visible:ring-offset-1 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11",
          open
            ? "border-[#246FC1] bg-[#E8F0FE] text-[#246FC1]"
            : "border-[#D9ECFA] bg-white text-[#39566F] hover:border-[#4F9FF0] hover:bg-[#EDF8FF] hover:text-[#246FC1]"
        )}
      >
        <MoreVertical size={16} aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Más acciones para ${company.legal_name}`}
            style={{ top: coords.top, left: coords.left }}
            className="fixed z-[90] w-[220px] rounded-2xl border border-[#D9ECFA] bg-white p-1.5 shadow-[0_18px_42px_rgba(16,47,75,0.16)]"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => run(onSync)}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#39566F] transition-colors hover:bg-[#EDF8FF] hover:text-[#246FC1]"
            >
              <RefreshCw size={15} aria-hidden="true" />
              Sincronizar con proveedor
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => run(onStats)}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#39566F] transition-colors hover:bg-[#EDF8FF] hover:text-[#246FC1]"
            >
              <BarChart3 size={15} aria-hidden="true" />
              Ver estadísticas
            </button>
            {enabled ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => run(onDisable)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#B45309] transition-colors hover:bg-[#FFF4E5]"
              >
                <PowerOff size={15} aria-hidden="true" />
                Desactivar proveedor
              </button>
            ) : (
              <button
                type="button"
                role="menuitem"
                onClick={() => run(onEnable)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#178C68] transition-colors hover:bg-[#EBFBF5]"
              >
                <Power size={15} aria-hidden="true" />
                Habilitar proveedor
              </button>
            )}
            {company.local_status !== "ARCHIVED" && !company.archived_at && (
              <>
                <div className="my-1 border-t border-[#EEF6FC]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => run(onArchive)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#C94455] transition-colors hover:bg-[#FFF1F3]"
                >
                  <Trash2 size={15} aria-hidden="true" />
                  Desactivar y archivar
                </button>
              </>
            )}
          </div>,
          document.body
        )}
    </>
  );
}

function CompaniesTable({ companies, busy, canImpersonate, onImpersonate, onView, onEdit, onAssignPlan, onStats, onSync, onEnable, onDisable, onArchive }: { companies: Company[]; busy: boolean; canImpersonate: boolean; onImpersonate: (company: Company) => void; onView: (company: Company) => void; onEdit: (company: Company) => void; onAssignPlan: (company: Company) => void; onStats: (company: Company) => void; onSync: (company: Company) => void; onEnable: (company: Company) => void; onDisable: (company: Company) => void; onArchive: (company: Company) => void }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white shadow-[0_2px_18px_rgba(79,159,240,0.06)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF6FC] px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">
            <FileCheck2 size={19} aria-hidden="true" />
          </div>
          <div>
            <h2 id="clients-table-caption" className="text-sm font-extrabold text-[#102F4B] sm:text-base">
              Clientes en NUVVI: <span className="tabular-nums">{companies.length}</span>
            </h2>
            <p className="text-xs text-[#6C8398]">Clientes registrados en esta vista y ambiente.</p>
          </div>
        </div>
      </div>

      {/* Desktop (MacBook 1280px+ & ultrawide): 5 spacious columns — zero squishing, zero clipped actions */}
      <div
        tabIndex={0}
        role="region"
        aria-labelledby="clients-table-caption"
        className="hidden overflow-x-auto xl:block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#246FC1]"
      >
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead className="sticky top-0 z-10 bg-[#F8FCFF] text-[11px] font-bold uppercase tracking-wider text-[#6C8398]">
            <tr>
              <th scope="col" className="whitespace-nowrap border-b border-[#EEF6FC] px-5 py-3 text-left">Cliente</th>
              <th scope="col" className="whitespace-nowrap border-b border-[#EEF6FC] px-4 py-3 text-left">NIT</th>
              <th scope="col" className="whitespace-nowrap border-b border-[#EEF6FC] px-4 py-3 text-left">Estado</th>
              <th scope="col" className="whitespace-nowrap border-b border-[#EEF6FC] px-4 py-3 text-left">Sincronización</th>
              <th scope="col" className="whitespace-nowrap border-b border-[#EEF6FC] px-5 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF6FC]">
            {companies.map((company) => {
              const syncParts = formatDateParts(company.provider_link?.last_sync_at);
              return (
                <tr key={company.id} className="transition-colors hover:bg-[#F8FCFF]">
                  <th scope="row" className="min-w-[240px] max-w-[380px] px-5 py-4 text-left font-normal">
                    {canImpersonate && company.local_status !== "ARCHIVED" && !company.archived_at ? (
                      <button
                        type="button"
                        onClick={() => onImpersonate(company)}
                        title={`Acceder como ${company.legal_name}`}
                        className="group inline-flex max-w-full items-center gap-1.5 rounded-lg text-left font-bold leading-snug text-[#102F4B] transition-colors hover:text-[#246FC1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] focus-visible:ring-offset-1"
                      >
                        <span className="truncate underline-offset-2 group-hover:underline">{company.legal_name}</span>
                        <ExternalLink size={13} aria-hidden="true" className="shrink-0 text-[#246FC1] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                      </button>
                    ) : (
                      <p className="font-bold leading-snug text-[#102F4B]" title={company.legal_name}>
                        {company.legal_name}
                      </p>
                    )}
                    <p className="mt-0.5 truncate text-xs text-[#6C8398]" title={company.email}>
                      {company.email}
                    </p>
                  </th>
                  <td className="whitespace-nowrap px-4 py-4 text-sm font-semibold tabular-nums text-[#39566F]">
                    {company.nit}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4">
                    <div className="flex flex-col items-start gap-1.5">
                      <StatusPill value={company.provider_link?.provider_status} label={company.provider_link?.provider_status_label} />
                      <StatusPill value={company.onboarding_status} label={company.onboarding_status_label} />
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-xs tabular-nums">
                    {syncParts ? (
                      <div className="space-y-0.5">
                        <p className="font-semibold text-[#39566F]">{syncParts.date}</p>
                        <p className="text-[#6C8398]">{syncParts.time}</p>
                      </div>
                    ) : (
                      <span className="text-[#94A8BA]">Sin registro</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-5 py-4">
                    <div
                      role="group"
                      aria-label={`Acciones para ${company.legal_name}`}
                      className="flex items-center justify-end gap-1.5"
                    >
                      <IconAction title="Ver ficha" tone="blue" onClick={() => onView(company)} icon={<Eye size={16} aria-hidden="true" />} />
                      <IconAction title="Editar" tone="neutral" onClick={() => onEdit(company)} icon={<Pencil size={16} aria-hidden="true" />} />
                      <IconAction title="Asignar plan" tone="green" onClick={() => onAssignPlan(company)} icon={<CreditCard size={16} aria-hidden="true" />} />
                      <ClientMoreActionsMenu
                        company={company}
                        onSync={() => onSync(company)}
                        onStats={() => onStats(company)}
                        onEnable={() => onEnable(company)}
                        onDisable={() => onDisable(company)}
                        onArchive={() => onArchive(company)}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
            {!busy && !companies.length && (
              <tr>
                <td colSpan={5} className="px-5 py-12 text-center text-sm text-[#6C8398]">
                  No hay clientes registrados para los filtros actuales.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Tablet & Mobile (< 1280px): Spacious cards with icon-only touch-friendly actions */}
      <div className="divide-y divide-[#EEF6FC] xl:hidden">
        {companies.map((company) => (
          <article key={company.id} className="space-y-3.5 p-4 sm:p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                {canImpersonate && company.local_status !== "ARCHIVED" && !company.archived_at ? (
                  <button
                    type="button"
                    onClick={() => onImpersonate(company)}
                    title={`Acceder como ${company.legal_name}`}
                    className="group inline-flex max-w-full items-center gap-1.5 text-left text-sm font-extrabold leading-snug text-[#102F4B] transition-colors hover:text-[#246FC1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1]"
                  >
                    <span className="truncate underline-offset-2 group-hover:underline">{company.legal_name}</span>
                    <ExternalLink size={13} aria-hidden="true" className="shrink-0 text-[#246FC1]" />
                  </button>
                ) : (
                  <h3 className="text-sm font-extrabold leading-snug text-[#102F4B]">{company.legal_name}</h3>
                )}
                <p className="mt-0.5 truncate text-xs text-[#6C8398]">{company.email}</p>
              </div>
              <span className="inline-flex w-fit shrink-0 items-center rounded-lg border border-[#D9ECFA] bg-[#F8FCFF] px-2.5 py-1 text-xs font-bold tabular-nums text-[#39566F]">
                NIT {company.nit}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <StatusPill value={company.provider_link?.provider_status} label={company.provider_link?.provider_status_label} />
              <StatusPill value={company.onboarding_status} label={company.onboarding_status_label} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#EEF6FC] pt-3">
              <span className="whitespace-nowrap text-xs font-medium tabular-nums text-[#6C8398]">
                {formatDate(company.provider_link?.last_sync_at)}
              </span>
              <div className="flex items-center gap-1.5">
                <IconAction title="Ver ficha" tone="blue" onClick={() => onView(company)} icon={<Eye size={16} aria-hidden="true" />} />
                <IconAction title="Editar" tone="neutral" onClick={() => onEdit(company)} icon={<Pencil size={16} aria-hidden="true" />} />
                <IconAction title="Asignar plan" tone="green" onClick={() => onAssignPlan(company)} icon={<CreditCard size={16} aria-hidden="true" />} />
                <ClientMoreActionsMenu
                  company={company}
                  onSync={() => onSync(company)}
                  onStats={() => onStats(company)}
                  onEnable={() => onEnable(company)}
                  onDisable={() => onDisable(company)}
                  onArchive={() => onArchive(company)}
                />
              </div>
            </div>
          </article>
        ))}
        {!busy && !companies.length && (
          <div className="px-4 py-12 text-center text-sm text-[#6C8398]">
            No hay clientes registrados para los filtros actuales.
          </div>
        )}
      </div>
    </section>
  );
}

type DianResource = "software" | "resolutions" | "numbering-range" | "certificate";

function DianChecklist({ company, environment, onConfigure }: { company: Company; environment: Environment; onConfigure: (resource: DianResource) => void }) {
  const setupQuery = useQuery({ queryKey: ["company-dian-checklist", company.id, environment], queryFn: async () => {
    const endpoint = `/admin/companies/${company.id}/dian/`;
    const resources = [
      ["software", { resource: "software", environment }],
      ["resolutions", { resource: "resolutions", environment, type_id: 1 }],
      ["ranges", { resource: "numbering-range", environment, type_id: 1, sync: 1 }],
      ["certificate", { resource: "certificate", environment }],
    ] as const;
    const entries = await Promise.all(resources.map(async ([key, params]) => {
      try {
        const { data } = await apiClient.get(endpoint, { params });
        return [key, { data, error: "" }] as const;
      } catch (error) {
        return [key, { data: null, error: getApiErrorMessage(error, `Falló la consulta ${params.resource}.`) }] as const;
      }
    }));
    return Object.fromEntries(entries) as Record<string, { data: any; error: string }>;
  }, enabled: !!company.provider_link?.enabled_in_provider, retry: false });
  const taxDataReady = !!company.identity_document_code && !!company.organization_type_code && !!company.accounting_regime_code && !!company.fiscal_regime_code && !!company.city_id && !!company.address;
  const providerData = setupQuery.data;
  const rows = [
    { title: "Empresa registrada y habilitada en MATIAS", resource: null, done: !!company.provider_link?.enabled_in_provider, detail: company.provider_link?.enabled_in_provider ? "La empresa está habilitada en el ambiente seleccionado." : "Registra y habilita primero la empresa desde la pestaña Proveedor." },
    { title: "Datos tributarios de la empresa", resource: null, done: taxDataReady, detail: "Verifica identificación, tipo de organización, régimen fiscal y contable, ciudad y dirección." },
    { title: "Software DIAN", resource: "software" as const, done: !!providerData?.software?.data && extractProviderRows(providerData.software.data).length > 0, detail: providerData?.software?.error || "Consultar o registrar el software vinculado al cliente." },
    { title: "Pruebas DIAN", resource: "software" as const, done: false, detail: providerData?.software?.error || "Iniciar el set de pruebas del software registrado." },
    { title: "Resolución DIAN", resource: "resolutions" as const, done: !!providerData?.resolutions?.data && extractProviderRows(providerData.resolutions.data).length > 0, detail: providerData?.resolutions?.error || "Revisar autorización, prefijo, consecutivos y vigencia." },
    { title: "Certificado de firma", resource: "certificate" as const, done: !!(providerData?.certificate?.data && Object.keys(providerData.certificate.data).length), detail: providerData?.certificate?.error || (environment === "sandbox" ? "MATIAS asigna un Test Cert automáticamente en Sandbox; se marca disponible solo si la consulta devuelve metadata." : "Consultar certificado productivo y controlar su fecha real de expiración.") },
    { title: "Rangos sincronizados con DIAN", resource: "numbering-range" as const, done: !!providerData?.ranges?.data && extractProviderRows(providerData.ranges.data).length > 0, detail: providerData?.ranges?.error || "Consultar la numeración autorizada y su vigencia oficial." },
  ];
  const resourceErrors = Object.values(providerData || {}).filter((item) => item.error).length;
  return <div className="space-y-3"><div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4 text-sm leading-relaxed text-[#39566F]">{environment === "sandbox" ? "Sandbox simula documentos y pruebas; no habilita legalmente a facturar en Producción." : "La configuración MATIAS no sustituye los pasos regulatorios que correspondan ante la DIAN."} {setupQuery.isLoading ? "Consultando estados en MATIAS Sandbox…" : resourceErrors ? `${resourceErrors} consulta(s) de MATIAS requieren atención. Los demás resultados siguen disponibles.` : "Los estados remotos se consultan en MATIAS; los datos tributarios se verifican con la ficha de la empresa."}</div>{rows.map((row, index) => <div key={row.title} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F8FCFF] p-4"><div className="flex items-start gap-3"><span className={cn("mt-0.5", row.done ? "text-[#178C68]" : "text-[#B97812]")}><CheckCircle2 size={18} /></span><div><p className="text-sm font-bold text-[#102F4B]">{index + 1}. {row.title}</p><p className={cn("mt-1 text-xs", row.detail === providerData?.software?.error || row.detail === providerData?.resolutions?.error || row.detail === providerData?.ranges?.error || row.detail === providerData?.certificate?.error ? "text-[#B97812]" : "text-[#6C8398]")}>{row.detail}</p></div></div><div className="flex items-center gap-3"><span className={cn("text-xs font-bold", row.done ? "text-[#178C68]" : "text-[#B97812]")}>{row.resource && setupQuery.isLoading ? "Consultando" : row.done ? "Configurado" : "Pendiente"}</span>{row.resource ? <button type="button" aria-label={`Configurar ${row.title}`} title={`Configurar ${row.title}`} onClick={() => onConfigure(row.resource!)} disabled={!company.provider_link?.enabled_in_provider} className="group/config relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[#246FC1] transition hover:bg-[#E8F0FE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] disabled:cursor-not-allowed disabled:opacity-40"><Settings size={18} /><span className="pointer-events-none absolute right-full top-1/2 z-20 mr-2 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-lg border border-[#D9ECFA] bg-white px-3 py-2 text-xs font-semibold text-[#244A6B] opacity-0 shadow-lg transition-all duration-200 group-hover/config:translate-x-0 group-hover/config:opacity-100 group-focus-visible/config:translate-x-0 group-focus-visible/config:opacity-100">Configurar {row.title}</span></button> : <span className="text-xs font-semibold text-[#6C8398]">Revisar ficha</span>}</div></div>)}</div>;
}

function extractProviderRows(value: any): any[] {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return [];
  if (Array.isArray(value.dataRecords?.data)) return value.dataRecords.data;
  for (const key of ["data", "results", "resolutions", "software", "items"]) {
    if (Array.isArray(value[key])) return value[key];
    if (value[key] && typeof value[key] === "object") {
      const nested = extractProviderRows(value[key]);
      if (nested.length) return nested;
    }
  }
  return [];
}

function DianConfigurationModal({ company, initialResource, environment, onChanged, onClose }: { company: Company; initialResource: DianResource; environment: Environment; onChanged: () => Promise<void>; onClose: () => void }) {
  const [resource, setResource] = useState<DianResource>(initialResource);
  const [payloadText, setPayloadText] = useState('{\n  \n}');
  const [softwareId, setSoftwareId] = useState("");
  const [softwareTestSetId, setSoftwareTestSetId] = useState("");
  const [certificateFile, setCertificateFile] = useState<File | null>(null);
  const [certificatePassword, setCertificatePassword] = useState("");
  const [certificateId, setCertificateId] = useState("");
  const queryClient = useQueryClient();
  const endpoint = `/admin/companies/${company.id}/dian/`;
  const queries = useQuery({ queryKey: ["company-dian", company.id, environment, resource], queryFn: async () => (await apiClient.get(endpoint, { params: { resource, environment, ...(resource === "numbering-range" ? { type_id: 1, sync: 1 } : {}) } })).data, retry: false });
  const mutation = useMutation({ mutationFn: async ({ action, id, payload: actionPayload }: { action?: string; id?: string; payload?: Record<string, unknown> } = {}) => {
    let payload: Record<string, unknown> = { environment, resource };
    if (action === "run-test") payload = { ...payload, action, software_id: Number(softwareId) };
    else if (action === "expiration") payload = { ...payload, action };
    else if (action === "upload" || action === "renew") {
      if (!certificateFile) throw new Error("Selecciona un certificado .p12 o .pfx.");
      if (!/\.p12$|\.pfx$/i.test(certificateFile.name) || certificateFile.size > 10 * 1024 * 1024) throw new Error("El certificado debe ser .p12/.pfx y no superar el límite de 10 MB.");
      const base64Certificate = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(`data:application/x-pkcs12;base64,${String(reader.result || "").split(",")[1] || ""}`);
        reader.onerror = () => reject(new Error("No fue posible leer el certificado."));
        reader.readAsDataURL(certificateFile);
      });
      payload = { ...payload, action, ...(action === "renew" ? { id: certificateId } : {}), certificate: base64Certificate, password: certificatePassword, description: `Certificado ${environment}` };
    }
    else if (action === "save" || action === "delete") payload = { ...payload, ...(actionPayload || JSON.parse(payloadText)), ...(id ? { id } : {}) };
    const response = action === "delete" ? await apiClient.delete(endpoint, { params: { resource, environment, id: payload.id } }) : action === "save" && payload.id ? await apiClient.put(endpoint, payload) : await apiClient.post(endpoint, payload);
    return response.data;
  }, onSuccess: async (data, variables) => { toast.success(variables.action === "run-test" ? "Pruebas DIAN iniciadas en MATIAS" : "Operación completada en MATIAS"); queryClient.invalidateQueries({ queryKey: ["company-dian", company.id, environment] }); queryClient.invalidateQueries({ queryKey: ["companies"] }); try { await onChanged(); } catch { toast.error("No se pudo actualizar la vista del historial; vuelve a abrir la empresa para ver los cambios."); } setPayloadText(JSON.stringify(data?.data || data || {}, null, 2)); }, onError: (error: any) => toast.error(getApiErrorMessage(error, error?.message || "No se pudo completar la operación con MATIAS.")) });
  const items = Array.isArray(queries.data?.data) ? queries.data.data : Array.isArray(queries.data?.results) ? queries.data.results : queries.data;
  const softwareRecords = extractProviderRows(items).filter((item) => item?.id !== undefined);
  const expirations = findExpiryDates(items);
  const nearestExpiry = expirations.sort((left, right) => left.getTime() - right.getTime())[0];
  const daysToExpiry = nearestExpiry ? Math.ceil((nearestExpiry.getTime() - Date.now()) / 86_400_000) : null;
  useEffect(() => {
    if (resource !== "software" || softwareId) return;
    const firstSoftware = extractProviderRows(items).find((item) => item?.id !== undefined);
    if (firstSoftware) setSoftwareId(String(firstSoftware.id));
  }, [items, resource, softwareId]);
  const selectedSoftware = softwareRecords.find((record) => String(record.id) === softwareId);
  const selectedSoftwareId = selectedSoftware?.id;
  const selectedSoftwareTestsetId = selectedSoftware?.testsetid;
  useEffect(() => {
    if (selectedSoftwareId === undefined) return;
    setSoftwareTestSetId(String(selectedSoftwareTestsetId || ""));
  }, [selectedSoftwareId, selectedSoftwareTestsetId]);
  return <Modal title={`Configuración DIAN · ${company.legal_name}`} onClose={onClose} wide>
    <div className="mb-4 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3 text-sm text-[#39566F]">Ambiente: <b>{environment === "sandbox" ? "Sandbox · sandbox-api.matias-api.com" : "Producción"}</b>. Operaciones aplicadas al cliente en MATIAS.</div>
    <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{([["software", "Software DIAN"], ["resolutions", "Resoluciones"], ["numbering-range", "Rangos DIAN"], ["certificate", "Certificado"]] as [DianResource, string][]).map(([key, label]) => <button key={key} onClick={() => setResource(key)} className={cn("min-h-11 rounded-xl px-3 text-sm font-bold", resource === key ? "bg-[#E8F0FE] text-[#246FC1]" : "bg-[#F8FCFF] text-[#39566F]")}>{label}</button>)}</div>
    {queries.isLoading ? <div className="flex items-center gap-2 py-8 text-sm text-[#6C8398]"><Loader2 className="animate-spin" size={18} />Consultando MATIAS…</div> : queries.isError ? <div role="alert" className="rounded-xl bg-[#FFF3E0] p-3 text-sm text-[#8A5700]">{getApiErrorMessage(queries.error, "No fue posible consultar este recurso.")} <button className="ml-2 underline" onClick={() => queries.refetch()}>Reintentar</button></div> : <>
      <div className="max-h-56 overflow-auto rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3"><p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#6C8398]">Información obtenida del proveedor</p><pre className="whitespace-pre-wrap break-all text-xs text-[#244A6B]">{JSON.stringify(items ?? {}, null, 2)}</pre></div>
      {(resource === "resolutions" || resource === "numbering-range" || resource === "certificate") && nearestExpiry && <div role="status" className={cn("mt-3 rounded-xl p-3 text-sm font-semibold", daysToExpiry !== null && daysToExpiry <= 21 ? "bg-[#FFF3E0] text-[#8A5700]" : "bg-[#D8F5EB] text-[#176B53]")}>{daysToExpiry !== null && daysToExpiry < 0 ? `Vigencia vencida desde ${nearestExpiry.toLocaleDateString("es-CO")}.` : daysToExpiry !== null && daysToExpiry <= 21 ? `Aviso preventivo: la vigencia vence el ${nearestExpiry.toLocaleDateString("es-CO")}. Confirma anticipadamente el trámite correspondiente con DIAN o MATIAS.` : `Próximo vencimiento identificado: ${nearestExpiry.toLocaleDateString("es-CO")}.`}</div>}
      {resource === "software" && <div className="mt-4 space-y-3"><p className="text-sm text-[#39566F]">Elige el software registrado con MATIAS. Para iniciar la habilitación, DIAN debe haber asignado un TestSetId y este debe estar asociado al software.</p><div className="grid gap-3 lg:grid-cols-[minmax(220px,1fr)_minmax(220px,1fr)_auto_auto]"><label className="space-y-1 text-xs font-semibold text-[#39566F]">Software DIAN · ID<select value={softwareId} onChange={(event) => setSoftwareId(event.target.value)} className="h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#244A6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1]"><option value="">Selecciona un software</option>{softwareRecords.map((record) => <option key={String(record.id)} value={String(record.id)}>{String(record.name || record.typeDescription || record.description || `Software ${record.id}`)} · ID {record.id}</option>)}</select></label><label className="space-y-1 text-xs font-semibold text-[#39566F]">TestSetId DIAN<input value={softwareTestSetId} onChange={(event) => setSoftwareTestSetId(event.target.value)} placeholder="Pega aquí el TestSetId asignado por DIAN" className="h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#244A6B] placeholder:text-[#91A3B5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1]" /></label><button type="button" disabled={!softwareId || !softwareTestSetId.trim() || mutation.isPending} onClick={() => mutation.mutate({ action: "save", payload: { id: Number(softwareId), testsetid: softwareTestSetId.trim() } })} className="min-h-11 self-end rounded-xl border border-[#D9ECFA] bg-white px-4 text-sm font-semibold text-[#244A6B] transition hover:bg-[#E8F0FE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] disabled:cursor-not-allowed disabled:opacity-50">Guardar TestSetId</button><div className="flex gap-2 self-end"><button type="button" disabled={!softwareId || mutation.isPending} onClick={() => { apiClient.get(endpoint, { params: { resource: "software", action: "test-set", id: softwareId, environment } }).then(({ data }) => setPayloadText(JSON.stringify(data, null, 2))).catch((error) => toast.error(getApiErrorMessage(error, "No se pudo consultar el set de pruebas."))); }} className="min-h-11 rounded-xl border border-[#D9ECFA] bg-white px-4 text-sm font-semibold text-[#244A6B] transition hover:bg-[#E8F0FE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] disabled:cursor-not-allowed disabled:opacity-50">Consultar set</button><Button disabled={!softwareId || !softwareTestSetId.trim() || mutation.isPending} onClick={() => mutation.mutate({ action: "run-test" })} className="min-h-11 rounded-xl px-4">Iniciar pruebas</Button></div></div>{softwareId && <p className={cn("rounded-xl p-3 text-sm", softwareTestSetId.trim() ? "bg-[#D8F5EB] text-[#176B53]" : "bg-[#FFF3E0] text-[#8A5700]")}>{softwareTestSetId.trim() ? `El TestSetId se guardará en el software ${softwareId} antes de iniciar las pruebas.` : `El software ${softwareId} no tiene TestSetId configurado; MATIAS rechazará el inicio hasta que asocies el código entregado por DIAN.`}</p>}{!softwareRecords.length && <p className="rounded-xl bg-[#FFF3E0] p-3 text-sm text-[#8A5700]">MATIAS no devolvió software registrado. Crea el software y vuelve a consultar.</p>}<p className="text-xs text-[#6C8398]">No inventes este código: cópialo del set de pruebas asignado a ese software en DIAN. MATIAS documenta el campo `testsetid` y el endpoint de consulta; si DIAN aún no lo asignó, completa primero ese trámite.</p></div>}
      {resource === "certificate" && <div className="mt-3 space-y-3"><div className="flex flex-wrap items-center gap-3"><Button variant="outline" className="rounded-xl border-[#D9ECFA] bg-white text-[#244A6B] hover:bg-[#E8F0FE]" disabled={mutation.isPending} onClick={() => mutation.mutate({ action: "expiration" })}>Consultar expiración</Button>{environment === "sandbox" && <p className="text-xs text-[#39566F]">MATIAS asigna automáticamente el Test Cert. No necesitas cargar un certificado real para probar; la metadata superior confirma el certificado de esta empresa Sandbox.</p>}</div><details className="rounded-xl border border-[#D9ECFA] p-3"><summary className="cursor-pointer text-sm font-bold text-[#39566F]">Cargar o renovar certificado (.p12 / .pfx)</summary><div className="mt-3 grid gap-3 md:grid-cols-2"><label className="space-y-1 text-xs font-semibold text-[#39566F]">Archivo de certificado<input type="file" accept=".p12,.pfx,application/x-pkcs12" onChange={(event) => setCertificateFile(event.target.files?.[0] || null)} className="block min-h-11 w-full rounded-xl border border-[#D9ECFA] p-2 text-sm" /></label><label className="space-y-1 text-xs font-semibold text-[#39566F]">Contraseña del certificado<input type="password" autoComplete="new-password" value={certificatePassword} onChange={(event) => setCertificatePassword(event.target.value)} className="h-11 w-full rounded-xl border border-[#D9ECFA] px-3 text-sm" /></label></div><p className="mt-2 text-xs text-[#6C8398]">El archivo se codifica en memoria y se envía por HTTPS a MATIAS. NUVVI no lo guarda ni registra su contraseña.</p><div className="mt-3 flex flex-wrap gap-2"><Button className="rounded-xl" disabled={!certificateFile || !certificatePassword || mutation.isPending} onClick={() => mutation.mutate({ action: "upload" })}>Cargar certificado</Button></div><label className="mt-3 block space-y-1 text-xs font-semibold text-[#39566F]">ID del certificado activo, requerido para PUT /certificate/{"{id}"}<input value={certificateId} onChange={(event) => setCertificateId(event.target.value)} className="h-11 w-full rounded-xl border border-[#D9ECFA] px-3 text-sm" /></label><Button variant="outline" className="mt-2 rounded-xl border-[#D9ECFA] bg-white text-[#244A6B] hover:bg-[#E8F0FE]" disabled={!certificateFile || !certificatePassword || !certificateId || mutation.isPending} onClick={() => mutation.mutate({ action: "renew" })}>Renovar certificado</Button></details></div>}
      {resource !== "certificate" && <div className="mt-4 space-y-2"><label className="block text-xs font-semibold text-[#39566F]">JSON de creación/actualización<textarea value={payloadText} onChange={(event) => setPayloadText(event.target.value)} rows={7} spellCheck={false} className="mt-1 w-full rounded-xl border border-[#D9ECFA] p-3 font-mono text-xs" /></label><p className="text-xs text-[#6C8398]">La documentación pública lista los métodos, pero no publica el esquema completo de todos los bodies. Consulta <a className="font-bold text-[#246FC1] underline" href="https://docs.matias-api.com/docs/endpoints/dian-software/" target="_blank" rel="noreferrer">Software DIAN</a> y <a className="font-bold text-[#246FC1] underline" href="https://docs.matias-api.com/docs/endpoints/dian-resolutions/" target="_blank" rel="noreferrer">Resoluciones</a> para el contrato vigente. Para actualizar/eliminar incluye el `id` del registro.</p><div className="flex flex-wrap gap-2"><Button disabled={mutation.isPending} onClick={() => { try { JSON.parse(payloadText); mutation.mutate({ action: "save" }); } catch { toast.error("El contenido debe ser JSON válido."); } }} className="rounded-xl">Enviar a MATIAS</Button><button type="button" className="min-h-10 rounded-xl border border-[#D9ECFA] bg-white px-4 text-sm font-semibold text-[#244A6B] hover:bg-[#E8F0FE] disabled:opacity-50" disabled={mutation.isPending} onClick={() => { try { const parsed = JSON.parse(payloadText); if (!parsed.id) { toast.error("Incluye el id del registro que deseas eliminar."); return; } if (window.confirm("¿Eliminar este registro DIAN en MATIAS?")) mutation.mutate({ action: "delete" }); } catch { toast.error("El contenido debe ser JSON válido."); } }}>Eliminar registro</button></div></div>}
    </>}
  </Modal>;
}

function findExpiryDates(value: unknown, key = ""): Date[] {
  if (!value || typeof value !== "object") return [];
  if (Array.isArray(value)) return value.flatMap((item) => findExpiryDates(item, key));
  return Object.entries(value as Record<string, unknown>).flatMap(([field, item]) => {
    const name = field.toLowerCase();
    const isExpiry = ["expiration", "expires", "valid_until", "validity_end", "date_to", "date_end", "end_date", "valid_to", "fecha_fin", "fecha_vencimiento", "vigencia_hasta"].some((marker) => name.includes(marker));
    if (isExpiry && typeof item === "string") {
      const normalized = item.match(/^(\d{2})-(\d{2})-(\d{4})(?:\s+(\d{1,2}:\d{2}:\d{2})\s*(am|pm))?$/i);
      let date = new Date(item);
      if (normalized) {
        const [, day, month, year, time = "00:00:00", meridiem = "am"] = normalized;
        const [rawHours, minutes, seconds] = time.split(":").map(Number);
        const hours = meridiem.toLowerCase() === "pm" ? rawHours % 12 + 12 : rawHours % 12;
        date = new Date(Number(year), Number(month) - 1, Number(day), hours, minutes, seconds);
      }
      return Number.isNaN(date.getTime()) ? [] : [date];
    }
    return findExpiryDates(item, field || key);
  });
}

function RemoteJsonModal({ title, endpoint, environment, onClose }: { title: string; endpoint: string; environment: Environment; onClose: () => void }) {
  const query = useQuery({ queryKey: [endpoint, environment], queryFn: async () => (await apiClient.get(endpoint, { params: { environment } })).data });
  return <Modal title={title} onClose={onClose} wide>{query.isLoading ? <p className="text-sm text-[#6C8398]">Consultando proveedor...</p> : <pre className="max-h-[65vh] overflow-auto whitespace-pre-wrap rounded-2xl bg-[#F8FCFF] p-4 text-xs text-[#39566F]">{JSON.stringify(query.data || {}, null, 2)}</pre>}</Modal>;
}

function SettingsModal({ company, environment, onClose }: { company: Company; environment: Environment; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [settingId, setSettingId] = useState("");
  const [value, setValue] = useState("");
  const query = useQuery({ queryKey: ["company-settings", company.id, environment], queryFn: async () => (await apiClient.get(`/admin/companies/${company.id}/settings/`, { params: { environment } })).data });
  const responseData = query.data as { settings?: Array<{ id: number; value: string; setting?: { key_value?: string; description?: string } }>; dataRecords?: { settings?: Array<{ id: number; value: string; setting?: { key_value?: string; description?: string } }> } } | undefined;
  const settings = useMemo(
    () => responseData?.settings || responseData?.dataRecords?.settings || [],
    [responseData]
  );
  useEffect(() => {
    if (settings.length && !settings.some((setting) => String(setting.id) === settingId)) {
      setSettingId(String(settings[0].id));
      setValue(settings[0].value ?? "");
    }
  }, [settings, settingId]);
  const selectedSetting = settings.find((setting) => String(setting.id) === settingId);
  const mutation = useMutation({ mutationFn: async () => (await apiClient.put(`/admin/companies/${company.id}/settings/`, { environment, setting_id: Number(settingId), setting_value: value })).data, onSuccess: () => { toast.success("Configuración actualizada en proveedor"); queryClient.invalidateQueries({ queryKey: ["company-settings", company.id, environment] }); }, onError: (error: any) => toast.error(getApiErrorMessage(error, "No se pudo actualizar configuración.")) });
  return <Modal title={`Configuración proveedor · ${company.legal_name}`} onClose={onClose} wide><div className="mb-5 grid gap-3 md:grid-cols-[1fr_1fr_auto]"><Field label="Configuración"><select value={settingId} onChange={(event) => { const selected = settings.find((setting) => String(setting.id) === event.target.value); setSettingId(event.target.value); setValue(selected?.value ?? ""); }} disabled={!settings.length} className={inputClass}><option value="">Seleccionar configuración</option>{settings.map((setting) => <option key={setting.id} value={setting.id}>{setting.setting?.key_value || `Configuración ${setting.id}`}{setting.setting?.description ? ` · ${setting.setting.description}` : ""}</option>)}</select></Field><Field label="Valor"><input value={value} onChange={(event) => setValue(event.target.value)} disabled={!selectedSetting} className={inputClass} /></Field><div className="flex items-end"><Button onClick={() => mutation.mutate()} disabled={!settingId || mutation.isPending || query.isLoading} className="h-11 rounded-xl">Actualizar</Button></div></div>{query.isLoading ? <p role="status" className="text-sm text-[#6C8398]">Consultando proveedor...</p> : query.isError ? <div role="alert" className="rounded-xl bg-[#FFF6F6] p-3 text-sm text-[#A63E4B]">{getApiErrorMessage(query.error, "No se pudo consultar la configuración.")}</div> : settings.length ? <pre className="max-h-[55vh] overflow-auto whitespace-pre-wrap rounded-2xl bg-[#F8FCFF] p-4 text-xs text-[#39566F]">{JSON.stringify(query.data || {}, null, 2)}</pre> : <p className="text-sm text-[#6C8398]">MATIAS no devolvió configuraciones editables para este cliente.</p>}</Modal>;
}
