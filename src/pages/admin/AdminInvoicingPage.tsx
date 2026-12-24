import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  CheckCircle2,
  Eye,
  Infinity as InfinityIcon,
  Layers,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import apiClient from "@/api/client";
import { Modal } from "@/components/ui/Modal";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/SearchableSelect";
import {
  fetchAdminCatalogs,
  fetchPlatformIssuerSummary,
  syncPlatformIssuerFromMatias,
  updatePlatformIssuerProfile,
  type MatiasCatalogOptionRow,
} from "@/services/platformInvoicingApi";
import type { InvoiceRow } from "@/pages/portal/billing/billingTypes";
import type { ElectronicNoteRow, NoteType } from "@/pages/portal/billing/noteTypes";
import { InvoiceDetailModal } from "@/pages/portal/billing/InvoiceDetailModal";
import { NoteDetailModal } from "@/pages/portal/billing/NoteDetailModal";
import { NoteFormModal } from "@/pages/portal/billing/NoteFormModal";
import RadianPage from "@/pages/portal/RadianPage";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { inventoryApiError } from "@/pages/portal/inventoryValidation";
import { useDebouncedValue } from "@/pages/portal/useInventoryAvailability";
import { AdminInvoiceBuilder } from "./AdminInvoiceBuilder";
import { ServiceInvoiceModal, type DraftInvoiceLike } from "./ServiceInvoiceModal";

export type AdminInvoicingSection =
  | "new"
  | "invoices"
  | "credit_notes"
  | "debit_notes"
  | "radian"
  | "issuer";

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  draft: { label: "Borrador", cls: "bg-[#FFF4E0] text-[#8A5A12]" },
  prepared: { label: "Preparada", cls: "bg-[#E8F0FE] text-[#246FC1]" },
  sending: { label: "Enviando", cls: "bg-[#E8F0FE] text-[#246FC1]" },
  pending: { label: "Pendiente DIAN", cls: "bg-[#FFF4E0] text-[#8A5A12]" },
  validated: { label: "Validada DIAN", cls: "bg-[#D8F5EB] text-[#178C68]" },
  rejected: { label: "Rechazada", cls: "bg-[#FDEBED] text-[#9B2C3F]" },
  uncertain: { label: "Por conciliar", cls: "bg-[#FFF4E0] text-[#8A5A12]" },
};

const SECTION_META: Record<AdminInvoicingSection, { title: string; subtitle: string }> = {
  new: {
    title: "Crear factura electrónica",
    subtitle: "Selecciona un cliente, agrega planes o conceptos personalizados y emite sin inventario.",
  },
  invoices: {
    title: "Facturas",
    subtitle: "Consulta, prepara, emite y descarga tus facturas electrónicas y su estado DIAN.",
  },
  credit_notes: {
    title: "Notas crédito",
    subtitle: "Emite anulaciones, rebajas o ajustes sobre tus facturas electrónicas.",
  },
  debit_notes: {
    title: "Notas débito",
    subtitle: "Registra intereses, cargos adicionales o mayores valores facturados.",
  },
  radian: {
    title: "RADIAN",
    subtitle: "Gestiona acuses, aceptación expresa/tácita y eventos electrónicos.",
  },
  issuer: {
    title: "Emisor y Resoluciones",
    subtitle: "Administra tus datos fiscales, régimen tributario y resoluciones activas de facturación.",
  },
};

const money = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
const fieldCls =
  "h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] placeholder:text-[#8CA3B7] focus:border-[#246FC1] focus:outline-none focus:ring-2 focus:ring-[#246FC1]/15";

function fmtDate(val?: string | null) {
  if (!val) return "—";
  return new Date(val).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" });
}

function catalogLabel(row: MatiasCatalogOptionRow) {
  return String(
    row.name || row.description || row.document_name || row.country_name || row.name_city || row.name_department || row.id || ""
  ).trim();
}

function toOptions(rows?: MatiasCatalogOptionRow[]): SearchableSelectOption[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r) => r && r.id !== undefined && r.id !== null && String(r.id) !== "")
    .map((r) => ({
      value: String(r.id),
      label: catalogLabel(r),
      sublabel: r.code || r.abbreviation ? `Código ${r.code || r.abbreviation}` : undefined,
      keywords: `${r.code || ""} ${r.abbreviation || ""} ${catalogLabel(r)}`,
    }));
}

export function AdminInvoicingPage({ section = "invoices" }: { section?: AdminInvoicingSection }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [environment, setEnvironment] = useState<"sandbox" | "production">("sandbox");
  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput, 320);
  const [statusFilter, setStatusFilter] = useState("");

  // Modals
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editDraft, setEditDraft] = useState<DraftInvoiceLike | null>(null);
  const [detailInvoiceId, setDetailInvoiceId] = useState("");
  const [deleteInvoice, setDeleteInvoice] = useState<InvoiceRow | null>(null);
  const [noteModal, setNoteModal] = useState<{ noteType: NoteType; invoiceId?: string; draft?: ElectronicNoteRow | null } | null>(null);
  const [detailNoteId, setDetailNoteId] = useState("");

  // Issuer profile edit state
  const [issuerForm, setIssuerForm] = useState({
    legal_name: "",
    trade_name: "",
    nit: "",
    email: "",
    address: "",
    mobile: "",
    phone: "",
    identity_document_id: "",
    organization_type_id: "",
    accounting_regime_id: "",
    fiscal_regime_id: "",
    country_id: "",
    department_id: "",
    city_id: "",
    notes: "",
  });

  const summaryQuery = useQuery({
    queryKey: ["platform-issuer-summary", environment],
    queryFn: () => fetchPlatformIssuerSummary(environment),
  });

  const catalogsQuery = useQuery({
    queryKey: ["admin-company-catalogs", environment],
    enabled: section === "issuer",
    staleTime: 5 * 60_000,
    queryFn: () => fetchAdminCatalogs(environment),
  });

  const company = summaryQuery.data?.company;
  const companyId = company?.id || "";
  const pool = summaryQuery.data?.matias_pool;
  const localUsage = summaryQuery.data?.local_usage;

  useEffect(() => {
    setStatusFilter("");
    setSearchInput("");
  }, [section]);

  useEffect(() => {
    if (!company) return;
    setIssuerForm({
      legal_name: company.legal_name || "",
      trade_name: company.trade_name || "",
      nit: company.nit || "",
      email: company.email || "",
      address: company.address || "",
      mobile: company.mobile || "",
      phone: company.phone || "",
      identity_document_id: company.identity_document_id || "",
      organization_type_id: company.organization_type_id || "",
      accounting_regime_id: company.accounting_regime_id || "",
      fiscal_regime_id: company.fiscal_regime_id || "",
      country_id: company.country_id || "",
      department_id: company.department_id || "",
      city_id: company.city_id || "",
      notes: company.notes || "",
    });
  }, [company]);

  const invoicesQuery = useQuery({
    queryKey: ["platform-invoices", companyId, search, statusFilter],
    enabled: Boolean(companyId) && section === "invoices",
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await apiClient.get<{ count: number; results: InvoiceRow[] }>("/invoicing/invoices/", {
          params: {
            company_id: companyId,
            search: search || undefined,
            status: statusFilter || undefined,
            page_size: 40,
          },
        })
      ).data,
  });

  const notesQuery = useQuery({
    queryKey: ["platform-notes", companyId, section, search, statusFilter],
    enabled: Boolean(companyId) && (section === "credit_notes" || section === "debit_notes"),
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await apiClient.get<{ count: number; results: ElectronicNoteRow[] }>("/invoicing/notes/", {
          params: {
            company_id: companyId,
            note_type: section === "credit_notes" ? "credit" : "debit",
            search: search || undefined,
            status: statusFilter || undefined,
            page_size: 40,
          },
        })
      ).data,
  });

  const resolutionsQuery = useQuery({
    queryKey: ["platform-resolutions", companyId],
    enabled: Boolean(companyId) && section === "issuer",
    queryFn: async () =>
      (
        await apiClient.get<{
          resolutions: Array<{
            id: string;
            resolution_number: string;
            prefix: string;
            range_from: number;
            range_up: number;
            initial_number: number;
            date_from: string;
            date_up: string;
            active: boolean;
          }>;
          source: string;
          warnings: string[];
        }>("/invoicing/numbering-ranges/", { params: { company_id: companyId } })
      ).data,
  });

  // Catalog dropdown options (from real synced MATIAS catalogs)
  const catalogs = catalogsQuery.data;
  const idDocOptions = useMemo(() => toOptions(catalogs?.identity_documents), [catalogs?.identity_documents]);
  const orgTypeOptions = useMemo(() => toOptions(catalogs?.organization_types), [catalogs?.organization_types]);
  const accRegimeOptions = useMemo(() => toOptions(catalogs?.accounting_regimes), [catalogs?.accounting_regimes]);
  const fiscalRegimeOptions = useMemo(() => toOptions(catalogs?.fiscal_regimes), [catalogs?.fiscal_regimes]);
  const countryOptions = useMemo(() => toOptions(catalogs?.countries), [catalogs?.countries]);
  const deptOptions = useMemo(() => toOptions(catalogs?.departments), [catalogs?.departments]);
  const cityOptions = useMemo(() => {
    const raw = catalogs?.cities || [];
    const filtered = issuerForm.department_id
      ? raw.filter((c) => {
          const dId = c.department_id ?? c.department?.id;
          return dId === undefined || dId === null || String(dId) === issuerForm.department_id;
        })
      : raw;
    return toOptions(filtered);
  }, [catalogs?.cities, issuerForm.department_id]);

  const syncMutation = useMutation({
    mutationFn: () => syncPlatformIssuerFromMatias(environment),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["platform-issuer-summary", environment] });
      queryClient.invalidateQueries({ queryKey: ["platform-resolutions", companyId] });
      if (res.synced) {
        inventoryToast.success("Datos sincronizados", "La información fiscal del emisor se actualizó desde MATIAS.");
      } else {
        inventoryToast.error("No sincronizado", res.reason || "Verifica la conexión en Conexión proveedor.");
      }
    },
    onError: (err: any) => {
      inventoryToast.error("Error de sincronización", inventoryApiError(err?.response?.data) || "No se pudo consultar MATIAS.");
    },
  });

  const saveIssuerMutation = useMutation({
    mutationFn: () => updatePlatformIssuerProfile(environment, issuerForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["platform-issuer-summary", environment] });
      inventoryToast.success("Datos guardados", "La configuración del emisor fue actualizada.");
    },
    onError: (err: any) => {
      inventoryToast.error("No se pudo guardar", inventoryApiError(err?.response?.data) || "Verifica los campos.");
    },
  });

  const deleteInvoiceMutation = useMutation({
    mutationFn: async (inv: InvoiceRow) => {
      await apiClient.delete(`/invoicing/invoices/${inv.id}/`, { params: { company_id: companyId } });
    },
    onSuccess: () => {
      setDeleteInvoice(null);
      queryClient.invalidateQueries({ queryKey: ["platform-invoices", companyId] });
      queryClient.invalidateQueries({ queryKey: ["platform-issuer-summary", environment] });
      inventoryToast.success("Borrador eliminado", "La factura en borrador fue eliminada.");
    },
    onError: (err: any) => {
      inventoryToast.error("Error", inventoryApiError(err?.response?.data) || "No se pudo eliminar el borrador.");
    },
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["platform-invoices", companyId] });
    queryClient.invalidateQueries({ queryKey: ["platform-notes", companyId] });
    queryClient.invalidateQueries({ queryKey: ["platform-issuer-summary", environment] });
  };

  const meta = SECTION_META[section];

  return (
    <div className="space-y-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between"
      >
        <div className="min-w-0">
          <div className="inline-flex max-w-full items-center gap-2 rounded-full bg-[#E8F0FE] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.06em] text-[#246FC1]">
            <ShieldCheck size={13} className="shrink-0" aria-hidden="true" />
            <span className="truncate">Cuenta principal · {company?.legal_name || "NUVVI"}</span>
          </div>
          <h1 className="admin-heading-balance mt-2 text-2xl font-extrabold tracking-tight text-[#102F4B] font-manrope">
            {meta.title}
          </h1>
          <p className="admin-body-pretty text-sm text-[#6C8398]">{meta.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 xl:shrink-0">
          <div
            role="radiogroup"
            aria-label="Ambiente de facturación"
            className="inline-flex rounded-xl border border-[#D9ECFA] bg-white p-1 text-xs font-bold shadow-sm"
          >
            <button
              type="button"
              role="radio"
              aria-checked={environment === "sandbox"}
              onClick={() => {
                if (environment === "sandbox") return;
                setEnvironment("sandbox");
                if (section === "new") {
                  inventoryToast.info("Ambiente Sandbox activo", "Las facturas que crees serán de prueba.");
                }
              }}
              className={`min-h-[34px] rounded-lg px-3 py-1.5 transition ${
                environment === "sandbox" ? "bg-[#246FC1] text-white shadow-sm" : "text-[#39566F] hover:bg-[#F8FCFF]"
              }`}
            >
              Sandbox
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={environment === "production"}
              onClick={() => {
                if (environment === "production") return;
                setEnvironment("production");
                if (section === "new") {
                  inventoryToast.warning("Ambiente Producción activo", "Los documentos que emitas serán reales ante la DIAN.");
                }
              }}
              className={`min-h-[34px] rounded-lg px-3 py-1.5 transition ${
                environment === "production" ? "bg-[#178C68] text-white shadow-sm" : "text-[#39566F] hover:bg-[#F8FCFF]"
              }`}
            >
              Producción
            </button>
          </div>
          <button
            type="button"
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
            aria-label="Sincronizar emisor con MATIAS"
            title="Sincronizar datos fiscales y resoluciones con MATIAS"
            className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-xl border border-[#D9ECFA] bg-white px-3.5 py-2 text-xs font-bold text-[#246FC1] shadow-sm transition hover:bg-[#F8FCFF] disabled:opacity-50"
          >
            <RefreshCw size={14} className={syncMutation.isPending ? "animate-spin" : ""} aria-hidden="true" />
            <span className="hidden sm:inline">Sincronizar MATIAS</span>
            <span className="sm:hidden">Sincronizar</span>
          </button>
          {section === "invoices" && (
            <button
              type="button"
              onClick={() => navigate("/admin/facturacion/nueva")}
              className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1D5FA8]"
            >
              <Plus size={15} aria-hidden="true" /> Crear factura
            </button>
          )}
        </div>
      </motion.div>

      {/* Compact summary cards on main views */}
      {section !== "radian" && section !== "new" && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-[#6C8398]">
              <span>Emisor principal</span>
              <Building2 size={16} className="text-[#246FC1]" />
            </div>
            <p className="mt-2 truncate text-sm font-extrabold text-[#102F4B]">
              {company?.legal_name || "Cargando..."}
            </p>
            <p className="mt-0.5 text-xs text-[#6C8398]">
              {company?.identity_document_code || "CC"} {company?.nit || "—"} · {company?.organization_type_name || "Persona natural"}
            </p>
          </div>

          <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-[#6C8398]">
              <span>Documentos emitidos</span>
              <InfinityIcon size={16} className="text-[#178C68]" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[#102F4B]">
              {localUsage?.total_documents_consumed ?? 0}
            </p>
            <p className="mt-0.5 text-xs font-medium text-[#178C68]">Sin límite local</p>
          </div>

          <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-[#6C8398]">
              <span>Bolsa MATIAS</span>
              <Layers size={16} className="text-[#246FC1]" />
            </div>
            {pool?.connected ? (
              <>
                <p className="mt-2 text-2xl font-extrabold text-[#102F4B]">
                  {pool.is_unlimited ? "Ilimitado" : `${pool.available ?? 0} disp.`}
                </p>
                <p className="mt-0.5 text-xs text-[#6C8398]">
                  {pool.consumed ?? 0} consumidos {pool.limit ? `de ${pool.limit}` : ""} · {pool.plan_name || "Plan activo"}
                </p>
              </>
            ) : (
              <>
                <p className="mt-2 text-sm font-bold text-[#8A5A12]">Pendiente de conexión</p>
                <p className="mt-0.5 text-xs text-[#6C8398] line-clamp-2">
                  {pool?.reason || "Configura MATIAS en Conexión proveedor."}
                </p>
              </>
            )}
          </div>

          <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-[#6C8398]">
              <span>Resumen de estados</span>
              <ReceiptText size={16} className="text-[#246FC1]" />
            </div>
            <div className="mt-2 flex items-center gap-3 text-xs font-bold">
              <span className="text-[#178C68]">{localUsage?.invoices_validated ?? 0} val.</span>
              <span className="text-[#8A5A12]">{localUsage?.invoices_draft ?? 0} borr.</span>
              <span className="text-[#246FC1]">{localUsage?.invoices_pending ?? 0} pend.</span>
              <span className="text-[#9B2C3F]">{localUsage?.invoices_rejected ?? 0} rech.</span>
            </div>
            <p className="mt-1 text-xs text-[#6C8398]">
              NC: {localUsage?.credit_notes_validated ?? 0} · ND: {localUsage?.debit_notes_validated ?? 0}
            </p>
          </div>
        </div>
      )}

      {/* SECTION: Crear factura (dinámico: clientes + planes/combos + conceptos personalizados) */}
      {section === "new" && (
        <AdminInvoiceBuilder
          environment={environment}
          onCreated={(invoiceId) => {
            invalidateAll();
            navigate("/admin/facturacion");
            if (invoiceId) setDetailInvoiceId(invoiceId);
          }}
        />
      )}

      {/* SECTION: Facturas */}
      {section === "invoices" && (
        <div className="rounded-2xl border border-[#D9ECFA] bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-[#EEF6FC] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
              <input
                className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] pl-9 pr-3 text-sm text-[#102F4B] focus:border-[#246FC1] focus:outline-none"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Buscar por cliente, NIT o número..."
              />
            </div>
            <div className="w-full sm:w-52">
              <SearchableSelect
                options={[
                  { value: "", label: "Todos los estados" },
                  { value: "draft", label: "Borrador" },
                  { value: "prepared", label: "Preparada" },
                  { value: "pending", label: "Pendiente DIAN" },
                  { value: "validated", label: "Validada DIAN" },
                  { value: "rejected", label: "Rechazada" },
                ]}
                value={statusFilter}
                onChange={setStatusFilter}
                searchable={false}
                triggerClassName="h-10 leading-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#EEF6FC] bg-[#F8FCFF] text-[11px] font-bold uppercase tracking-wider text-[#6C8398]">
                  <th className="px-4 py-3">Número</th>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Estado DIAN</th>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF6FC]">
                {invoicesQuery.data?.results?.map((inv) => {
                  const badge = STATUS_BADGE[inv.status] || STATUS_BADGE.draft;
                  return (
                    <tr key={inv.id} className="hover:bg-[#F8FCFF]/70">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-[#102F4B]">
                        {inv.display_number || "Borrador"}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#102F4B]">{inv.customer_name}</p>
                        <p className="text-xs text-[#6C8398]">{inv.customer_dni}</p>
                      </td>
                      <td className="px-4 py-3 font-bold text-[#102F4B]">{money.format(Number(inv.total || 0))}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${badge.cls}`}>{badge.label}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#6C8398]">{fmtDate(inv.created_at)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailInvoiceId(inv.id)}
                            className="rounded-lg border border-[#D9ECFA] p-1.5 text-[#246FC1] hover:bg-[#E8F0FE]"
                            title="Ver detalle / PDF / XML / Emitir"
                          >
                            <Eye size={15} />
                          </button>
                          {inv.status === "draft" && (
                            <>
                              <button
                                type="button"
                                onClick={() => { setEditDraft(inv); setServiceModalOpen(true); }}
                                className="rounded-lg border border-[#D9ECFA] p-1.5 text-[#39566F] hover:bg-[#F8FCFF]"
                                title="Editar borrador"
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteInvoice(inv)}
                                className="rounded-lg border border-[#F5C6CD] p-1.5 text-[#9B2C3F] hover:bg-[#FFF5F6]"
                                title="Eliminar borrador"
                              >
                                <Trash2 size={15} />
                              </button>
                            </>
                          )}
                          {inv.status === "validated" && (
                            <>
                              <button
                                type="button"
                                onClick={() => setNoteModal({ noteType: "credit", invoiceId: inv.id })}
                                className="rounded-lg border border-[#D9ECFA] px-2 py-1 text-[11px] font-bold text-[#246FC1] hover:bg-[#E8F0FE]"
                              >
                                NC
                              </button>
                              <button
                                type="button"
                                onClick={() => setNoteModal({ noteType: "debit", invoiceId: inv.id })}
                                className="rounded-lg border border-[#D9ECFA] px-2 py-1 text-[11px] font-bold text-[#39566F] hover:bg-[#F8FCFF]"
                              >
                                ND
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!invoicesQuery.isLoading && !(invoicesQuery.data?.results?.length) && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#6C8398]">
                      No hay facturas registradas todavía.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION: Notas crédito / débito */}
      {(section === "credit_notes" || section === "debit_notes") && (
        <div className="rounded-2xl border border-[#D9ECFA] bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-[#EEF6FC] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
              <input
                className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] pl-9 pr-3 text-sm text-[#102F4B] focus:border-[#246FC1] focus:outline-none"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Buscar nota por cliente o número..."
              />
            </div>
            <button
              type="button"
              onClick={() => setNoteModal({ noteType: section === "credit_notes" ? "credit" : "debit" })}
              className="inline-flex items-center gap-2 rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white hover:bg-[#1D5FA8]"
            >
              <Plus size={15} />
              Nueva {section === "credit_notes" ? "Nota crédito" : "Nota débito"}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#EEF6FC] bg-[#F8FCFF] text-[11px] font-bold uppercase tracking-wider text-[#6C8398]">
                  <th className="px-4 py-3">Número</th>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF6FC]">
                {notesQuery.data?.results?.map((note) => {
                  const badge = STATUS_BADGE[note.status] || STATUS_BADGE.draft;
                  return (
                    <tr key={note.id} className="hover:bg-[#F8FCFF]/70">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-[#102F4B]">
                        {note.fiscal_number || "Borrador"}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#102F4B]">{note.customer_name}</td>
                      <td className="px-4 py-3 font-bold text-[#102F4B]">{money.format(Number(note.total || 0))}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${badge.cls}`}>{badge.label}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#6C8398]">{fmtDate(note.created_at)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setDetailNoteId(note.id)}
                          className="rounded-lg border border-[#D9ECFA] p-1.5 text-[#246FC1] hover:bg-[#E8F0FE]"
                          title="Ver detalle / PDF / XML"
                        >
                          <Eye size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {!notesQuery.isLoading && !(notesQuery.data?.results?.length) && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#6C8398]">
                      No hay {section === "credit_notes" ? "notas crédito" : "notas débito"} registradas todavía.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION: RADIAN (reutiliza módulo real existente sin duplicar) */}
      {section === "radian" && companyId && <RadianPage companyIdOverride={companyId} />}

      {/* SECTION: Emisor y Resoluciones (con SearchableSelect de catálogos reales MATIAS) */}
      {section === "issuer" && (
        <div className="grid gap-6 xl:grid-cols-5">
          <form
            onSubmit={(e) => { e.preventDefault(); saveIssuerMutation.mutate(); }}
            className="xl:col-span-3 rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-sm space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#102F4B]">Datos fiscales del emisor</h2>
                <p className="text-xs text-[#6C8398]">
                  Selecciona fácilmente cada campo desde los catálogos oficiales de MATIAS o sincroniza automáticamente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => syncMutation.mutate()}
                disabled={syncMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#BFDDFB] bg-[#E8F0FE] px-3 py-2 text-xs font-bold text-[#246FC1] hover:bg-[#D8E7FE] disabled:opacity-50"
              >
                <RefreshCw size={13} className={syncMutation.isPending ? "animate-spin" : ""} />
                Traer desde MATIAS
              </button>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Nombre / Razón social</label>
                <input className={fieldCls} value={issuerForm.legal_name} onChange={(e) => setIssuerForm({ ...issuerForm, legal_name: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Nombre comercial</label>
                <input className={fieldCls} value={issuerForm.trade_name} onChange={(e) => setIssuerForm({ ...issuerForm, trade_name: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Tipo de documento</label>
                <SearchableSelect
                  options={idDocOptions}
                  value={issuerForm.identity_document_id}
                  onChange={(v) => setIssuerForm({ ...issuerForm, identity_document_id: v })}
                  placeholder={company?.identity_document_name || "Seleccionar tipo de documento"}
                  loading={catalogsQuery.isLoading}
                  triggerClassName="h-11 leading-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">NIT / Cédula (sin puntos)</label>
                <input className={fieldCls} value={issuerForm.nit} onChange={(e) => setIssuerForm({ ...issuerForm, nit: e.target.value.replace(/\D+/g, "") })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Tipo de persona / organización</label>
                <SearchableSelect
                  options={orgTypeOptions}
                  value={issuerForm.organization_type_id}
                  onChange={(v) => setIssuerForm({ ...issuerForm, organization_type_id: v })}
                  placeholder={company?.organization_type_name || "Seleccionar tipo de organización"}
                  loading={catalogsQuery.isLoading}
                  triggerClassName="h-11 leading-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Régimen de IVA</label>
                <SearchableSelect
                  options={accRegimeOptions}
                  value={issuerForm.accounting_regime_id}
                  onChange={(v) => setIssuerForm({ ...issuerForm, accounting_regime_id: v })}
                  placeholder={company?.accounting_regime_name || "Seleccionar régimen de IVA"}
                  loading={catalogsQuery.isLoading}
                  triggerClassName="h-11 leading-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Responsabilidad fiscal</label>
                <SearchableSelect
                  options={fiscalRegimeOptions}
                  value={issuerForm.fiscal_regime_id}
                  onChange={(v) => setIssuerForm({ ...issuerForm, fiscal_regime_id: v })}
                  placeholder={company?.fiscal_regime_name || "Seleccionar responsabilidad fiscal"}
                  loading={catalogsQuery.isLoading}
                  triggerClassName="h-11 leading-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Correo de facturación</label>
                <input type="email" className={fieldCls} value={issuerForm.email} onChange={(e) => setIssuerForm({ ...issuerForm, email: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">País</label>
                <SearchableSelect
                  options={countryOptions}
                  value={issuerForm.country_id}
                  onChange={(v) => setIssuerForm({ ...issuerForm, country_id: v })}
                  placeholder="Seleccionar país"
                  loading={catalogsQuery.isLoading}
                  triggerClassName="h-11 leading-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Departamento</label>
                <SearchableSelect
                  options={deptOptions}
                  value={issuerForm.department_id}
                  onChange={(v) => setIssuerForm({ ...issuerForm, department_id: v, city_id: "" })}
                  placeholder="Seleccionar departamento"
                  loading={catalogsQuery.isLoading}
                  triggerClassName="h-11 leading-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Ciudad / Municipio</label>
                <SearchableSelect
                  options={cityOptions}
                  value={issuerForm.city_id}
                  onChange={(v) => setIssuerForm({ ...issuerForm, city_id: v })}
                  placeholder="Seleccionar ciudad"
                  loading={catalogsQuery.isLoading}
                  triggerClassName="h-11 leading-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Celular</label>
                <input className={fieldCls} value={issuerForm.mobile} onChange={(e) => setIssuerForm({ ...issuerForm, mobile: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Dirección</label>
                <input className={fieldCls} value={issuerForm.address} onChange={(e) => setIssuerForm({ ...issuerForm, address: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Notas</label>
                <textarea rows={2} className="w-full rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-sm text-[#102F4B]" value={issuerForm.notes} onChange={(e) => setIssuerForm({ ...issuerForm, notes: e.target.value })} />
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[#EEF6FC] pt-3">
              <div className="inline-flex items-center gap-1.5 text-xs text-[#178C68] font-semibold">
                <CheckCircle2 size={14} /> Sin límite local de facturación
              </div>
              <button
                type="submit"
                disabled={saveIssuerMutation.isPending}
                className="inline-flex items-center gap-2 rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white hover:bg-[#1D5FA8] disabled:opacity-50"
              >
                <Save size={14} /> {saveIssuerMutation.isPending ? "Guardando..." : "Guardar cambios"}
              </button>
            </div>
          </form>

          <div className="xl:col-span-2 rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-sm space-y-3">
            <h2 className="text-base font-bold text-[#102F4B]">Resoluciones activas</h2>
            <p className="text-xs text-[#6C8398]">Sincronizadas desde tu cuenta principal en MATIAS.</p>
            {resolutionsQuery.data?.resolutions?.length ? (
              <div className="space-y-2.5">
                {resolutionsQuery.data.resolutions.map((r) => (
                  <div key={r.id} className="rounded-xl border border-[#E6F1FA] bg-[#F8FCFF] p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-[#102F4B]">{r.prefix || "(Sin prefijo)"} · {r.resolution_number}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${r.active ? "bg-[#D8F5EB] text-[#178C68]" : "bg-[#FDEBED] text-[#9B2C3F]"}`}>
                        {r.active ? "Activa" : "Inactiva"}
                      </span>
                    </div>
                    <p className="text-[#6C8398]">Rango: {r.range_from} – {r.range_up} · Siguiente: {r.initial_number}</p>
                    <p className="text-[#6C8398]">Vigencia: {r.date_from} a {r.date_up}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#D9ECFA] bg-[#F8FCFF] p-5 text-center text-xs text-[#6C8398]">
                <Send size={18} className="mx-auto mb-2 text-[#246FC1]/70" />
                {resolutionsQuery.data?.warnings?.[0] || "Aún no hay resoluciones sincronizadas para este ambiente."}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modals */}
      <ServiceInvoiceModal
        open={serviceModalOpen}
        environment={environment}
        defaultIvaResponsible={Boolean(company?.is_iva_responsible)}
        draftInvoice={editDraft}
        onClose={() => { setServiceModalOpen(false); setEditDraft(null); }}
        onSaved={invalidateAll}
      />

      {detailInvoiceId && companyId && (
        <InvoiceDetailModal
          invoiceId={detailInvoiceId}
          companyId={companyId}
          canWrite={true}
          onClose={() => { setDetailInvoiceId(""); invalidateAll(); }}
        />
      )}

      {noteModal && companyId && (
        <NoteFormModal
          open={true}
          companyId={companyId}
          noteType={noteModal.noteType}
          initialInvoiceId={noteModal.invoiceId || ""}
          draftNote={noteModal.draft || null}
          onClose={() => setNoteModal(null)}
          onSuccess={invalidateAll}
          onOpenNoteDetail={(id) => { setNoteModal(null); setDetailNoteId(id); }}
        />
      )}

      {detailNoteId && companyId && (
        <NoteDetailModal
          noteId={detailNoteId}
          companyId={companyId}
          canWrite={true}
          onClose={() => { setDetailNoteId(""); invalidateAll(); }}
          onOpenInvoice={(invId) => { setDetailNoteId(""); setDetailInvoiceId(invId); }}
        />
      )}

      <Modal
        open={Boolean(deleteInvoice)}
        onClose={() => setDeleteInvoice(null)}
        title="Eliminar borrador"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeleteInvoice(null)} className="rounded-xl border border-[#D9ECFA] px-4 py-2 text-xs font-bold text-[#39566F]">
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => deleteInvoice && deleteInvoiceMutation.mutate(deleteInvoice)}
              disabled={deleteInvoiceMutation.isPending}
              className="rounded-xl bg-[#C94455] px-4 py-2 text-xs font-bold text-white hover:bg-[#A63544] disabled:opacity-50"
            >
              Eliminar
            </button>
          </div>
        }
      >
        <p className="text-sm text-[#39566F]">
          ¿Seguro que deseas eliminar la factura en borrador para <strong>{deleteInvoice?.customer_name}</strong>? Esta acción no afecta la numeración DIAN.
        </p>
      </Modal>
    </div>
  );
}
