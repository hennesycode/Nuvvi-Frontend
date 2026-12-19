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
  createPlatformServiceInvoice,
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

const DOC_TYPES_FALLBACK: SearchableSelectOption[] = [
  { value: "NIT", label: "NIT", sublabel: "Persona jurídica / Empresa" },
  { value: "CC", label: "Cédula de ciudadanía", sublabel: "CC" },
  { value: "CE", label: "Cédula de extranjería", sublabel: "CE" },
  { value: "PP", label: "Pasaporte", sublabel: "PP" },
];

const TAX_OPTIONS: SearchableSelectOption[] = [
  { value: "0.00", label: "0% (Sin IVA / Excluido)" },
  { value: "5.00", label: "5% IVA" },
  { value: "19.00", label: "19% IVA" },
];

const PAYMENT_MEANS: SearchableSelectOption[] = [
  { value: "47", label: "Transferencia bancaria / PSE / Nequi" },
  { value: "48", label: "Tarjeta de crédito" },
  { value: "49", label: "Tarjeta débito" },
  { value: "10", label: "Efectivo" },
  { value: "42", label: "Consignación bancaria" },
];

const SECTION_META: Record<AdminInvoicingSection, { title: string; subtitle: string }> = {
  new: {
    title: "Crear factura electrónica",
    subtitle: "Emite una factura de servicios o suscripción sin manejo de inventario.",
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

interface InlineLine {
  id: string;
  name: string;
  description: string;
  quantity: string;
  unit_price: string;
  tax_rate: string;
  discount_percent: string;
}

function createInlineLine(defaultTax: string): InlineLine {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: "",
    description: "",
    quantity: "1",
    unit_price: "",
    tax_rate: defaultTax,
    discount_percent: "0",
  };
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

  // Inline create form state (for /admin/facturacion/nueva)
  const [personType, setPersonType] = useState<"juridica" | "natural">("juridica");
  const [docType, setDocType] = useState("NIT");
  const [docNumber, setDocNumber] = useState("");
  const [custName, setCustName] = useState("");
  const [custEmail, setCustEmail] = useState("");
  const [custMobile, setCustMobile] = useState("");
  const [custAddress, setCustAddress] = useState("");
  const [payTerms, setPayTerms] = useState<"cash" | "credit">("cash");
  const [meansPaymentId, setMeansPaymentId] = useState("47");
  const [creditDueDate, setCreditDueDate] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [invoiceNotes, setInvoiceNotes] = useState("");
  const [lines, setLines] = useState<InlineLine[]>([createInlineLine("0.00")]);
  const [creating, setCreating] = useState(false);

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
  const defaultTax = company?.is_iva_responsible ? "19.00" : "0.00";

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

  const inlineTotals = useMemo(() => {
    let subtotal = 0;
    let discount = 0;
    let tax = 0;
    for (const line of lines) {
      const qty = Math.max(0, Number(line.quantity) || 0);
      const price = Math.max(0, Number(line.unit_price) || 0);
      const discPct = Math.min(100, Math.max(0, Number(line.discount_percent) || 0));
      const rate = Math.max(0, Number(line.tax_rate) || 0);
      const gross = qty * price;
      const discAmt = gross * (discPct / 100);
      const net = gross - discAmt;
      const taxAmt = net * (rate / 100);
      subtotal += net;
      discount += discAmt;
      tax += taxAmt;
    }
    return { subtotal, discount, tax, total: subtotal + tax };
  }, [lines]);

  const handleCreateInline = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDoc = docNumber.replace(/\D+/g, "");
    if (!custName.trim() || !cleanDoc) {
      inventoryToast.error("Datos incompletos", "Ingresa el nombre/razón social y documento (solo dígitos).");
      return;
    }
    if (lines.some((l) => !l.name.trim() || Number(l.quantity) <= 0 || Number(l.unit_price) < 0)) {
      inventoryToast.error("Conceptos incompletos", "Cada línea requiere concepto, cantidad mayor a 0 y valor válido.");
      return;
    }
    if (payTerms === "credit" && !creditDueDate) {
      inventoryToast.error("Fecha requerida", "Indica la fecha de vencimiento para pago a crédito.");
      return;
    }
    setCreating(true);
    try {
      const created = await createPlatformServiceInvoice({
        environment,
        customer: {
          company_name: custName.trim(),
          dni: cleanDoc,
          email: custEmail.trim(),
          identity_document_code: docType,
          type_organization_id: personType === "juridica" ? 1 : 2,
          country_id: "45",
          address: custAddress.trim(),
          mobile: custMobile.trim(),
        },
        lines: lines.map((l) => ({
          name: l.name.trim(),
          description: l.description.trim() || l.name.trim(),
          quantity: String(Number(l.quantity) || 1),
          unit_price: Number(l.unit_price || 0).toFixed(2),
          unit_code: "94",
          unit_name: "Unidad",
          tax_rate: l.tax_rate,
          price_includes_tax: false,
          discount_percent: Number(l.discount_percent || 0).toFixed(2),
        })),
        payment_terms: payTerms,
        means_payment_id: Number(meansPaymentId) || 47,
        credit_due_date: payTerms === "credit" ? creditDueDate : null,
        payment_reference: paymentReference.trim(),
        notes: invoiceNotes.trim(),
      });
      inventoryToast.success("Factura creada", "El borrador quedó listo para revisar y emitir.");
      invalidateAll();
      setDocNumber("");
      setCustName("");
      setCustEmail("");
      setCustMobile("");
      setCustAddress("");
      setPaymentReference("");
      setInvoiceNotes("");
      setLines([createInlineLine(defaultTax)]);
      navigate("/admin/facturacion");
      if (created?.id) setDetailInvoiceId(String(created.id));
    } catch (err: any) {
      inventoryToast.error("No se pudo crear", inventoryApiError(err?.response?.data) || "Verifica los campos.");
    } finally {
      setCreating(false);
    }
  };

  const meta = SECTION_META[section];

  return (
    <div className="space-y-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
      >
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#E8F0FE] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.06em] text-[#246FC1]">
            <ShieldCheck size={13} /> Cuenta principal · {company?.legal_name || "NUVVI"}
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#102F4B] font-manrope">
            {meta.title}
          </h1>
          <p className="text-sm text-[#6C8398]">{meta.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#D9ECFA] bg-white p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setEnvironment("sandbox")}
              className={`rounded-lg px-3 py-1.5 transition ${environment === "sandbox" ? "bg-[#246FC1] text-white" : "text-[#39566F]"}`}
            >
              Sandbox
            </button>
            <button
              type="button"
              onClick={() => setEnvironment("production")}
              className={`rounded-lg px-3 py-1.5 transition ${environment === "production" ? "bg-[#178C68] text-white" : "text-[#39566F]"}`}
            >
              Producción
            </button>
          </div>
          <button
            type="button"
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
            className="inline-flex items-center gap-2 rounded-xl border border-[#D9ECFA] bg-white px-4 py-2 text-xs font-bold text-[#246FC1] hover:bg-[#F8FCFF] disabled:opacity-50"
          >
            <RefreshCw size={14} className={syncMutation.isPending ? "animate-spin" : ""} />
            Sincronizar con MATIAS
          </button>
          {section === "invoices" && (
            <button
              type="button"
              onClick={() => navigate("/admin/facturacion/nueva")}
              className="inline-flex items-center gap-2 rounded-xl bg-[#246FC1] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1D5FA8]"
            >
              <Plus size={15} /> Crear factura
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

      {/* SECTION: Crear factura */}
      {section === "new" && (
        <form onSubmit={handleCreateInline} className="space-y-5">
          <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="text-sm font-bold text-[#102F4B]">1. Datos del cliente (adquiriente)</h2>
              <div className="inline-flex rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => { setPersonType("juridica"); setDocType("NIT"); }}
                  className={`rounded-lg px-3 py-1.5 transition ${personType === "juridica" ? "bg-[#246FC1] text-white" : "text-[#39566F]"}`}
                >
                  Persona jurídica
                </button>
                <button
                  type="button"
                  onClick={() => { setPersonType("natural"); setDocType("CC"); }}
                  className={`rounded-lg px-3 py-1.5 transition ${personType === "natural" ? "bg-[#246FC1] text-white" : "text-[#39566F]"}`}
                >
                  Persona natural
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Tipo documento</label>
                <SearchableSelect
                  options={DOC_TYPES_FALLBACK}
                  value={docType}
                  onChange={setDocType}
                  searchable={false}
                  triggerClassName="h-11 leading-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">NIT / Cédula (sin puntos)</label>
                <input
                  className={fieldCls}
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value.replace(/\D+/g, ""))}
                  placeholder="901234567"
                  inputMode="numeric"
                  required
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-1">
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Razón social / Nombre completo</label>
                <input
                  className={fieldCls}
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  placeholder="Empresa Ejemplo S.A.S."
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Correo</label>
                <input type="email" className={fieldCls} value={custEmail} onChange={(e) => setCustEmail(e.target.value)} placeholder="facturas@cliente.com" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Teléfono</label>
                <input className={fieldCls} value={custMobile} onChange={(e) => setCustMobile(e.target.value)} placeholder="3001234567" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Dirección</label>
                <input className={fieldCls} value={custAddress} onChange={(e) => setCustAddress(e.target.value)} placeholder="Calle 10 # 20-30" />
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#102F4B]">2. Conceptos / Servicios</h2>
                <p className="text-xs text-[#6C8398]">Sin inventario. Los impuestos y totales se recalculan en el servidor.</p>
              </div>
              <button
                type="button"
                onClick={() => setLines((curr) => [...curr, createInlineLine(defaultTax)])}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#BFDDFB] bg-[#E8F0FE] px-3 py-2 text-xs font-bold text-[#246FC1] hover:bg-[#D8E7FE]"
              >
                <Plus size={14} /> Agregar línea
              </button>
            </div>

            <div className="space-y-3">
              {lines.map((line, idx) => (
                <div key={line.id} className="rounded-xl border border-[#E6F1FA] bg-[#FBFDFE] p-3 grid gap-2.5 sm:grid-cols-12 items-end">
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-[11px] font-semibold text-[#39566F]">Concepto #{idx + 1}</label>
                    <input
                      className={fieldCls}
                      value={line.name}
                      onChange={(e) => setLines((curr) => curr.map((l) => (l.id === line.id ? { ...l, name: e.target.value } : l)))}
                      placeholder="Suscripción NUVVI Negocio (Mensual)"
                      required
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-[#39566F]">Cantidad</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      className={fieldCls}
                      value={line.quantity}
                      onChange={(e) => setLines((curr) => curr.map((l) => (l.id === line.id ? { ...l, quantity: e.target.value } : l)))}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-[#39566F]">Valor unitario</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className={fieldCls}
                      value={line.unit_price}
                      onChange={(e) => setLines((curr) => curr.map((l) => (l.id === line.id ? { ...l, unit_price: e.target.value } : l)))}
                      placeholder="39900"
                      required
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-[#39566F]">IVA</label>
                    <SearchableSelect
                      options={TAX_OPTIONS}
                      value={line.tax_rate}
                      onChange={(v) => setLines((curr) => curr.map((l) => (l.id === line.id ? { ...l, tax_rate: v } : l)))}
                      searchable={false}
                      triggerClassName="h-11 leading-none"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="mb-1 block text-[11px] font-semibold text-[#39566F]">Dto %</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      className={fieldCls}
                      value={line.discount_percent}
                      onChange={(e) => setLines((curr) => curr.map((l) => (l.id === line.id ? { ...l, discount_percent: e.target.value } : l)))}
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      disabled={lines.length === 1}
                      onClick={() => setLines((curr) => curr.filter((x) => x.id !== line.id))}
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] text-[#9B2C3F] disabled:opacity-35"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <div className="sm:col-span-12">
                    <input
                      className="h-9 w-full rounded-lg border border-[#E6F1FA] bg-white px-3 text-xs text-[#39566F]"
                      value={line.description}
                      onChange={(e) => setLines((curr) => curr.map((l) => (l.id === line.id ? { ...l, description: e.target.value } : l)))}
                      placeholder="Descripción adicional (opcional)"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col items-end gap-1 border-t border-[#EEF6FC] pt-3 text-xs text-[#39566F]">
              <div>Subtotal neto: <strong className="text-[#102F4B]">{money.format(inlineTotals.subtotal)}</strong></div>
              {inlineTotals.discount > 0 && <div>Descuentos: <strong className="text-[#178C68]">-{money.format(inlineTotals.discount)}</strong></div>}
              <div>Impuestos (IVA): <strong className="text-[#102F4B]">{money.format(inlineTotals.tax)}</strong></div>
              <div className="text-base font-extrabold text-[#246FC1]">Total: {money.format(inlineTotals.total)}</div>
            </div>
          </section>

          <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-sm grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Forma de pago</label>
              <SearchableSelect
                options={[
                  { value: "cash", label: "Contado" },
                  { value: "credit", label: "Crédito" },
                ]}
                value={payTerms}
                onChange={(v) => setPayTerms(v === "credit" ? "credit" : "cash")}
                searchable={false}
                triggerClassName="h-11 leading-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Medio de pago DIAN</label>
              <SearchableSelect
                options={PAYMENT_MEANS}
                value={meansPaymentId}
                onChange={setMeansPaymentId}
                searchable={false}
                triggerClassName="h-11 leading-none"
              />
            </div>
            {payTerms === "credit" ? (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Vencimiento crédito</label>
                <input type="date" className={fieldCls} value={creditDueDate} onChange={(e) => setCreditDueDate(e.target.value)} required />
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Referencia de pago</label>
                <input className={fieldCls} value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} placeholder="Opcional (ej. ref. Wompi)" />
              </div>
            )}
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Observaciones</label>
              <textarea
                rows={2}
                className="w-full rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-sm text-[#102F4B]"
                value={invoiceNotes}
                onChange={(e) => setInvoiceNotes(e.target.value)}
                placeholder="Notas adicionales para la factura..."
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => navigate("/admin/facturacion")}
                className="rounded-xl border border-[#D9ECFA] bg-white px-4 py-2.5 text-sm font-semibold text-[#39566F]"
              >
                Ver facturas
              </button>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-2 rounded-xl bg-[#246FC1] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1D5FA8] disabled:opacity-50"
              >
                <ReceiptText size={16} />
                {creating ? "Creando..." : "Guardar factura"}
              </button>
            </div>
          </section>
        </form>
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
