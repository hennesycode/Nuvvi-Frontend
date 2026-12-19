import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  CheckCircle2,
  Eye,
  FileMinus2,
  FilePlus2,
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
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import {
  fetchPlatformIssuerSummary,
  syncPlatformIssuerFromMatias,
  updatePlatformIssuerProfile,
} from "@/services/platformInvoicingApi";
import type { InvoiceRow } from "@/pages/portal/billing/billingTypes";
import type { ElectronicNoteRow, NoteType } from "@/pages/portal/billing/noteTypes";
import { InvoiceDetailModal } from "@/pages/portal/billing/InvoiceDetailModal";
import { NoteDetailModal } from "@/pages/portal/billing/NoteDetailModal";
import { NoteFormModal } from "@/pages/portal/billing/NoteFormModal";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { inventoryApiError } from "@/pages/portal/inventoryValidation";
import { useDebouncedValue } from "@/pages/portal/useInventoryAvailability";
import { ServiceInvoiceModal, type DraftInvoiceLike } from "./ServiceInvoiceModal";

type ActiveTab = "invoices" | "credit_notes" | "debit_notes" | "issuer";

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  draft: { label: "Borrador", cls: "bg-[#FFF4E0] text-[#8A5A12]" },
  prepared: { label: "Preparada", cls: "bg-[#E8F0FE] text-[#246FC1]" },
  sending: { label: "Enviando", cls: "bg-[#E8F0FE] text-[#246FC1]" },
  pending: { label: "Pendiente DIAN", cls: "bg-[#FFF4E0] text-[#8A5A12]" },
  validated: { label: "Validada DIAN", cls: "bg-[#D8F5EB] text-[#178C68]" },
  rejected: { label: "Rechazada", cls: "bg-[#FDEBED] text-[#9B2C3F]" },
  uncertain: { label: "Por conciliar", cls: "bg-[#FFF4E0] text-[#8A5A12]" },
};

const money = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
const fieldCls = "h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] focus:border-[#246FC1] focus:outline-none focus:ring-2 focus:ring-[#246FC1]/15";

function fmtDate(val?: string | null) {
  if (!val) return "—";
  return new Date(val).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" });
}

export function AdminInvoicingPage() {
  const queryClient = useQueryClient();
  const [environment, setEnvironment] = useState<"sandbox" | "production">("sandbox");
  const [tab, setTab] = useState<ActiveTab>("invoices");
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
    organization_type_name: "",
    accounting_regime_code: "",
    accounting_regime_name: "",
    notes: "",
  });

  const summaryQuery = useQuery({
    queryKey: ["platform-issuer-summary", environment],
    queryFn: () => fetchPlatformIssuerSummary(environment),
  });

  const company = summaryQuery.data?.company;
  const companyId = company?.id || "";
  const pool = summaryQuery.data?.matias_pool;
  const localUsage = summaryQuery.data?.local_usage;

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
      organization_type_name: company.organization_type_name || "",
      accounting_regime_code: company.accounting_regime_code || "",
      accounting_regime_name: company.accounting_regime_name || "",
      notes: company.notes || "",
    });
  }, [company]);

  const invoicesQuery = useQuery({
    queryKey: ["platform-invoices", companyId, search, statusFilter],
    enabled: Boolean(companyId) && tab === "invoices",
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
    queryKey: ["platform-notes", companyId, tab, search, statusFilter],
    enabled: Boolean(companyId) && (tab === "credit_notes" || tab === "debit_notes"),
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await apiClient.get<{ count: number; results: ElectronicNoteRow[] }>("/invoicing/notes/", {
          params: {
            company_id: companyId,
            note_type: tab === "credit_notes" ? "credit" : "debit",
            search: search || undefined,
            status: statusFilter || undefined,
            page_size: 40,
          },
        })
      ).data,
  });

  const resolutionsQuery = useQuery({
    queryKey: ["platform-resolutions", companyId],
    enabled: Boolean(companyId) && tab === "issuer",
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

  const syncMutation = useMutation({
    mutationFn: () => syncPlatformIssuerFromMatias(environment),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["platform-issuer-summary", environment] });
      queryClient.invalidateQueries({ queryKey: ["platform-resolutions", companyId] });
      if (res.synced) {
        inventoryToast.success("Sincronizado con MATIAS", "Datos de la cuenta principal Casa de Software actualizados.");
      } else {
        inventoryToast.error("No sincronizado", res.reason || "Verifica la conexión MATIAS en Conexión proveedor.");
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
      inventoryToast.success("Datos guardados", "Información local del emisor actualizada.");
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
            <ShieldCheck size={13} /> Cuenta principal · Casa de Software (sin client_uuid)
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#102F4B] font-manrope">
            Facturación electrónica NUVVI
          </h1>
          <p className="text-sm text-[#6C8398]">
            Emite facturas, notas crédito y notas débito propias sin inventario y con consumo directo de la bolsa MATIAS.
          </p>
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
          <button
            type="button"
            onClick={() => { setEditDraft(null); setServiceModalOpen(true); }}
            className="inline-flex items-center gap-2 rounded-xl bg-[#246FC1] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1D5FA8]"
          >
            <Plus size={15} /> Nueva factura
          </button>
        </div>
      </motion.div>

      {/* Pool & Issuer summary cards */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6C8398]">
            <span>Emisor Casa de Software</span>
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
            <span>Documentos NUVVI (propios)</span>
            <InfinityIcon size={16} className="text-[#178C68]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#102F4B]">
            {localUsage?.total_documents_consumed ?? 0}
          </p>
          <p className="mt-0.5 text-xs font-medium text-[#178C68]">
            Sin límite local · descuenta de bolsa MATIAS
          </p>
        </div>

        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6C8398]">
            <span>Bolsa global MATIAS</span>
            <Layers size={16} className="text-[#246FC1]" />
          </div>
          {pool?.connected ? (
            <>
              <p className="mt-2 text-2xl font-extrabold text-[#102F4B]">
                {pool.is_unlimited ? "Ilimitado" : `${pool.available ?? 0} disp.`}
              </p>
              <p className="mt-0.5 text-xs text-[#6C8398]">
                {pool.consumed ?? 0} consumidos {pool.limit ? `de ${pool.limit}` : ""} · {pool.plan_name || "Casa de Software"}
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
            <span>Estado facturas propias</span>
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

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#D9ECFA] pb-3">
        {[
          { key: "invoices", label: "Facturas", icon: ReceiptText },
          { key: "credit_notes", label: "Notas Crédito", icon: FileMinus2 },
          { key: "debit_notes", label: "Notas Débito", icon: FilePlus2 },
          { key: "issuer", label: "Emisor y Resoluciones", icon: Building2 },
        ].map((item) => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => { setTab(item.key as ActiveTab); setStatusFilter(""); setSearchInput(""); }}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                active ? "bg-[#246FC1] text-white shadow-sm" : "bg-white border border-[#D9ECFA] text-[#39566F] hover:bg-[#F8FCFF]"
              }`}
            >
              <item.icon size={15} /> {item.label}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      {tab === "invoices" && (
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
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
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
                                title="Crear Nota Crédito"
                              >
                                NC
                              </button>
                              <button
                                type="button"
                                onClick={() => setNoteModal({ noteType: "debit", invoiceId: inv.id })}
                                className="rounded-lg border border-[#D9ECFA] px-2 py-1 text-[11px] font-bold text-[#39566F] hover:bg-[#F8FCFF]"
                                title="Crear Nota Débito"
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
                      No hay facturas registradas todavía. Crea tu primera factura o espera el próximo pago Wompi.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(tab === "credit_notes" || tab === "debit_notes") && (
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
              onClick={() => setNoteModal({ noteType: tab === "credit_notes" ? "credit" : "debit" })}
              className="inline-flex items-center gap-2 rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white hover:bg-[#1D5FA8]"
            >
              <Plus size={15} />
              Nueva {tab === "credit_notes" ? "Nota Crédito" : "Nota Débito"}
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
                      No hay {tab === "credit_notes" ? "notas crédito" : "notas débito"} registradas todavía.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "issuer" && (
        <div className="grid gap-6 xl:grid-cols-5">
          <form
            onSubmit={(e) => { e.preventDefault(); saveIssuerMutation.mutate(); }}
            className="xl:col-span-3 rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-sm space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#102F4B]">Datos fiscales del emisor propio</h2>
                <p className="text-xs text-[#6C8398]">
                  Cuenta principal de Casa de Software en MATIAS (<strong>no</strong> se crea como subcuenta ni usa <code>client_uuid</code>).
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

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Nombre / Razón social</label>
                <input className={fieldCls} value={issuerForm.legal_name} onChange={(e) => setIssuerForm({ ...issuerForm, legal_name: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Nombre comercial</label>
                <input className={fieldCls} value={issuerForm.trade_name} onChange={(e) => setIssuerForm({ ...issuerForm, trade_name: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">NIT / Cédula (sin puntos)</label>
                <input className={fieldCls} value={issuerForm.nit} onChange={(e) => setIssuerForm({ ...issuerForm, nit: e.target.value.replace(/\D+/g, "") })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Tipo de persona</label>
                <input className={fieldCls} value={issuerForm.organization_type_name} onChange={(e) => setIssuerForm({ ...issuerForm, organization_type_name: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Correo</label>
                <input type="email" className={fieldCls} value={issuerForm.email} onChange={(e) => setIssuerForm({ ...issuerForm, email: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Dirección</label>
                <input className={fieldCls} value={issuerForm.address} onChange={(e) => setIssuerForm({ ...issuerForm, address: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Celular</label>
                <input className={fieldCls} value={issuerForm.mobile} onChange={(e) => setIssuerForm({ ...issuerForm, mobile: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Régimen IVA (sincronizado)</label>
                <input className={fieldCls} value={issuerForm.accounting_regime_name || "Pendiente de sincronizar"} readOnly />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Notas</label>
                <textarea rows={2} className="w-full rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-sm text-[#102F4B]" value={issuerForm.notes} onChange={(e) => setIssuerForm({ ...issuerForm, notes: e.target.value })} />
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[#EEF6FC] pt-3">
              <div className="inline-flex items-center gap-1.5 text-xs text-[#178C68] font-semibold">
                <CheckCircle2 size={14} /> Sin límite propio de facturación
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
            <h2 className="text-base font-bold text-[#102F4B]">Resoluciones activas (MATIAS)</h2>
            <p className="text-xs text-[#6C8398]">Consultadas directamente sobre la cuenta principal sin <code>client_uuid</code>.</p>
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
