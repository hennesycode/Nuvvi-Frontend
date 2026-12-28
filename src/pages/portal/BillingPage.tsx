import { useEffect, useState } from "react";
import { useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowUpRight, Eye, FileText, Pencil, Plus, ReceiptText, RotateCw, Search, SearchX, TimerReset, Trash2, XCircle } from "lucide-react";
import apiClient from "@/api/client";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { Modal } from "@/components/ui/Modal";
import type { InventoryPage } from "./inventoryMeta";
import { inventoryApiError } from "./inventoryValidation";
import { inventoryToast } from "./inventoryToast";
import { useDebouncedValue } from "./useInventoryAvailability";
import type { InvoiceRow, InvoiceSummary } from "./billing/billingTypes";
import { InvoiceDetailModal } from "./billing/InvoiceDetailModal";
import { NoteDetailModal } from "./billing/NoteDetailModal";
import { NoteFormModal } from "./billing/NoteFormModal";
import type { AdjustmentKind, ElectronicNoteRow, NoteType } from "./billing/noteTypes";
import { EmissionProgressModal, EmissionResultModal, type EmissionState } from "./billing/EmissionModals";
import { FiscalHealthBanner } from "@/components/invoicing/FiscalHealthBanner";

const PAGE_SIZE = 20;
const field = "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]";
const primary = "rounded-xl bg-[#246FC1] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50";
const secondary = "rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-xs font-bold text-[#246FC1] disabled:opacity-40";
const STATUS_STYLE: Record<string, string> = {
  draft: "bg-[#FFF4E0] text-[#8A5A12]",
  prepared: "bg-[#E8F0FE] text-[#246FC1]",
  sending: "bg-[#E8F0FE] text-[#246FC1]",
  pending: "bg-[#FFF4E0] text-[#8A5A12]",
  validated: "bg-[#D8F5EB] text-[#178C68]",
  rejected: "bg-[#FDEBED] text-[#9B2C3F]",
};
const money = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

function formatMoney(value: string | number | null | undefined) {
  const number = Number(value ?? 0);
  return money.format(Number.isFinite(number) ? number : 0);
}

function formatDate(value: string | null | undefined) {
  return value ? new Date(value).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" }) : "—";
}

function safeErrorMessage(error: any) {
  const detail = inventoryApiError(error?.response?.data) || "No se pudo eliminar el borrador.";
  if (typeof detail === "string" && (detail.includes("<!DOCTYPE") || detail.includes("<html"))) {
    return "El servidor no pudo eliminar el borrador. Intenta de nuevo.";
  }
  return String(detail).slice(0, 300);
}

export function BillingPage({ mode = "sales" }: { mode?: "sales" | "drafts" }) {
  const { portal, isLoading: contextLoading } = useOutletContext<{ portal?: PortalContextData; isLoading: boolean }>();
  const company = portal?.active_company;
  const companyId = company?.id || "";
  const canManage = ["Titular", "Owner", "Admin", "Accountant", "Seller"].includes(company?.role_label || "");
  const isDrafts = mode === "drafts";
  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput, 340);
  const [status, setStatus] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [searchParams, setSearchParams] = useSearchParams();
  const [detailId, setDetailId] = useState(() => searchParams.get("invoice") || "");
  const initialDetailTab = (searchParams.get("tab") as "summary" | "invoice" | "documents" | "emails" | "activity" | null) || "summary";
  const [deleteTarget, setDeleteTarget] = useState<InvoiceRow | null>(null);
  const [retryingId, setRetryingId] = useState<string>("");
  const [draftDocType, setDraftDocType] = useState<"" | "invoice" | "credit" | "debit">("");
  const [noteModal, setNoteModal] = useState<{ invoiceId: string; noteType: NoteType; initialAdjustment?: AdjustmentKind; draft?: ElectronicNoteRow | null } | null>(null);
  const [noteDetailId, setNoteDetailId] = useState("");
  const [retryInvoice, setRetryInvoice] = useState<InvoiceRow | null>(null);
  const [progressOpen, setProgressOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [emissionState, setEmissionState] = useState<EmissionState>({
    invoiceStatus: "prepared",
    attemptStatus: "queued",
    fiscalNumber: "",
    cufe: "",
    inventoryState: "reserved",
    quotaState: "reserved",
    lastError: "",
    rejectionReason: "",
    simulated: false,
  });
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const closeDetail = () => {
    setDetailId("");
    if (searchParams.has("invoice")) setSearchParams({}, { replace: true });
  };

  useEffect(() => {
    setPage(1);
    setSearchInput("");
    setStatus("");
    setDateFrom("");
    setDateTo("");
    setDeleteTarget(null);
  }, [companyId, mode]);

  const summary = useQuery({
    queryKey: ["invoice-summary", companyId],
    enabled: Boolean(companyId),
    retry: false,
    queryFn: async () => (await apiClient.get<InvoiceSummary>("/invoicing/summary/", { params: { company_id: companyId } })).data,
  });

  const membership = useQuery({
    queryKey: ["membership-summary", companyId],
    enabled: Boolean(companyId),
    retry: false,
    staleTime: 120_000,
    queryFn: async () => (await apiClient.get<{ available: boolean; company_id?: string; company_name?: string; summary?: Record<string, any>; error?: string }>("/invoicing/membership-summary/", { params: { company_id: companyId } })).data,
  });

  const dianReadiness = useQuery({
    queryKey: ["portal-dian-onboarding", companyId],
    enabled: Boolean(companyId && company?.environment === "production"),
    staleTime: 60_000,
    queryFn: async () => (await apiClient.get<{ production_ready: boolean; missing_requirements: string[] }>("/portal/dian-onboarding/", { params: { company_id: companyId } })).data,
  });

  const draftNotesQuery = useQuery({
    queryKey: ["draft-notes", companyId, draftDocType, search, dateFrom, dateTo],
    enabled: Boolean(companyId && isDrafts && draftDocType !== "invoice"),
    queryFn: async () =>
      (
        await apiClient.get<{ results: ElectronicNoteRow[] }>("/invoicing/notes/", {
          params: {
            company_id: companyId,
            status: "draft",
            ...(draftDocType ? { note_type: draftDocType } : {}),
            ...(search.trim() ? { search: search.trim() } : {}),
            ...(dateFrom ? { date_from: dateFrom } : {}),
            ...(dateTo ? { date_to: dateTo } : {}),
            page_size: 20,
          },
        })
      ).data,
  });

  const list = useQuery({
    queryKey: ["invoices", companyId, mode, search, status, dateFrom, dateTo, page],
    enabled: Boolean(companyId && (!isDrafts || draftDocType === "" || draftDocType === "invoice")),
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const response = await apiClient.get<InventoryPage<InvoiceRow>>("/invoicing/invoices/", {
        params: {
          company_id: companyId,
          page,
          page_size: PAGE_SIZE,
          status_group: isDrafts ? "drafts" : "sales",
          ...(status ? { status } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(dateFrom ? { date_from: dateFrom } : {}),
          ...(dateTo ? { date_to: dateTo } : {}),
        },
      });
      if (!response.data || !Array.isArray(response.data.results)) throw new Error("Respuesta de facturación inválida.");
      return response.data;
    },
  });

  const remove = useMutation({
    retry: false,
    mutationFn: async (invoice: InvoiceRow) => {
      await apiClient.delete(`/invoicing/invoices/${invoice.id}/`, { params: { company_id: companyId } });
    },
    onSuccess: async () => {
      inventoryToast.success("Borrador eliminado");
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["invoices", companyId, mode] });
      await queryClient.invalidateQueries({ queryKey: ["invoice-summary", companyId] });
    },
    onError: (error: any) => inventoryToast.error("No se pudo eliminar", safeErrorMessage(error)),
  });

  const emissionPoll = useQuery({
    queryKey: ["retry-emission-status", companyId, retryInvoice?.id],
    enabled: Boolean(companyId && retryInvoice?.id && progressOpen),
    refetchInterval: (query) => {
      const data = query.state.data as Record<string, any> | undefined;
      const attemptStatus = data?.attempt?.status;
      const invoiceStatus = data?.invoice_status;
      const done =
        ["validated", "rejected", "uncertain", "failed"].includes(attemptStatus) ||
        ["validated", "rejected", "uncertain"].includes(invoiceStatus);
      return done ? false : 1200;
    },
    queryFn: async () =>
      (await apiClient.get<Record<string, any>>(`/invoicing/invoices/${retryInvoice!.id}/emission/`, { params: { company_id: companyId } })).data,
  });

  useEffect(() => {
    const data = emissionPoll.data as Record<string, any> | undefined;
    if (!data || !retryInvoice) return;
    const attemptStatus = data.attempt?.status || "";
    const invoiceStatus = data.invoice_status || "";
    setEmissionState({
      invoiceStatus,
      attemptStatus,
      fiscalNumber: data.fiscal_number || "",
      cufe: data.cufe || "",
      inventoryState: data.inventory_state || "",
      quotaState: data.quota_state || "",
      lastError: invoiceStatus === "validated" ? "" : (data.last_error || (attemptStatus === "failed" ? data.attempt?.message || "" : "")),
      rejectionReason: invoiceStatus === "rejected" ? (data.rejection_reason || data.attempt?.message || "") : "",
      simulated: Boolean(data.attempt?.simulated),
      validatedAt: data.validated_at,
    });
    const done =
      ["validated", "rejected", "uncertain", "failed"].includes(attemptStatus) ||
      ["validated", "rejected", "uncertain"].includes(invoiceStatus);
    if (done && progressOpen) {
      setProgressOpen(false);
      setResultOpen(true);
      void queryClient.invalidateQueries({ queryKey: ["invoices", companyId, mode] });
      void queryClient.invalidateQueries({ queryKey: ["invoice-summary", companyId] });
    }
  }, [emissionPoll.data, retryInvoice, progressOpen, companyId, mode, queryClient]);

  const reconcileRetry = async () => {
    if (!retryInvoice) return;
    setReconciling(true);
    try {
      await apiClient.post(`/invoicing/invoices/${retryInvoice.id}/reconcile/`, {}, { params: { company_id: companyId } });
      await emissionPoll.refetch();
      inventoryToast.info("Consulta realizada", "Revisa el estado actualizado.");
    } catch (error: any) {
      inventoryToast.error("No se pudo consultar", safeErrorMessage(error));
    } finally {
      setReconciling(false);
    }
  };

  const retryMutation = useMutation({
    retry: false,
    mutationFn: async (invoice: InvoiceRow) => {
      setRetryingId(invoice.id);
      const existing = (
        await apiClient.get<Record<string, any>>(`/invoicing/invoices/${invoice.id}/preparation/`, {
          params: { company_id: companyId },
        })
      ).data;
      const ranges = (
        await apiClient.get<{ resolutions: Array<{ id: string; resolution_number: string }>; warnings?: string[] }>(
          "/invoicing/numbering-ranges/",
          { params: { company_id: companyId, sync: 0 } }
        )
      ).data;
      const matched =
        ranges.resolutions.find((r) => r.resolution_number === existing.resolution_number) || ranges.resolutions[0];
      if (!matched) {
        throw new Error(ranges.warnings?.[0] || "No hay resoluciones activas disponibles para reintentar.");
      }
      const prepared = (
        await apiClient.post<Record<string, any>>(
          `/invoicing/invoices/${invoice.id}/prepare/`,
          { resolution_id: matched.id, graphic_representation: true, send_email: false },
          { params: { company_id: companyId } }
        )
      ).data;
      if (!prepared.prepared) {
        throw new Error(prepared.blocking?.[0] || "La preparación fiscal está bloqueada.");
      }
      return (
        await apiClient.post<Record<string, any>>(
          `/invoicing/invoices/${invoice.id}/issue/`,
          { simulate: false },
          { params: { company_id: companyId } }
        )
      ).data;
    },
    onSuccess: (issued, invoice) => {
      setRetryInvoice(invoice);
      setEmissionState({
        invoiceStatus: issued.invoice_status || "prepared",
        attemptStatus: issued.status || "queued",
        fiscalNumber: "",
        cufe: "",
        inventoryState: "reserved",
        quotaState: "reserved",
        lastError: "",
        rejectionReason: "",
        simulated: Boolean(issued.simulated),
      });
      setResultOpen(false);
      setProgressOpen(true);
    },
    onError: (error: any) => {
      const msg = error?.response ? safeErrorMessage(error) : error?.message || "No se pudo reintentar el envío.";
      inventoryToast.error("No se pudo reintentar", msg);
    },
    onSettled: () => setRetryingId(""),
  });

  const rows = list.data?.results || [];
  const metrics = [
    { label: "Facturado hoy", value: formatMoney(summary.data?.billed_today), icon: ReceiptText, tone: "text-[#178C68] bg-[#D8F5EB]" },
    { label: "Facturado este mes", value: formatMoney(summary.data?.billed_month), icon: ArrowUpRight, tone: "text-[#246FC1] bg-[#E8F0FE]" },
    { label: "Borradores", value: String(summary.data?.drafts ?? 0), icon: FileText, tone: "text-[#8A5A12] bg-[#FFF4E0]" },
    { label: "Pendientes de validación", value: String(summary.data?.pending ?? 0), icon: TimerReset, tone: "text-[#8A5A12] bg-[#FFF4E0]" },
    { label: "Rechazadas", value: String(summary.data?.rejected ?? 0), icon: XCircle, tone: "text-[#9B2C3F] bg-[#FDEBED]" },
  ];

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <FiscalHealthBanner companyId={company?.id} />
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex gap-3.5">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#E8F0FE] text-[#246FC1]"><ReceiptText size={23} /></span>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#102F4B]">{isDrafts ? "Borradores" : "Facturas de venta"}</h1>
            <p className="mt-1 text-sm text-[#526E85]">
              {isDrafts ? "Facturas guardadas sin emitir. Puedes retomarlas cuando quieras." : "Documentos de venta preparados y emitidos desde NUVVI."}
            </p>
            {company && <p className="mt-2 text-xs font-semibold text-[#39566F]">{company.legal_name} · {company.role_label} · {company.environment}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && <button type="button" className={primary} onClick={() => navigate("/app/facturacion/nueva")}><Plus size={15} className="mr-1 inline" /> Nueva factura</button>}
        </div>
      </header>

      {!contextLoading && !companyId && <p role="alert" className="text-sm text-[#9B2C3F]">Selecciona una empresa para consultar su facturación.</p>}
      {summary.isError && <p role="alert" className="text-sm text-[#9B2C3F]">No se pudieron cargar los indicadores. <button type="button" className="underline" onClick={() => summary.refetch()}>Reintentar</button></p>}

      <section aria-label="Indicadores de facturación" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {metrics.map((metric) => (
          <article key={metric.label} className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <div className="flex items-start gap-3">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${metric.tone}`}><metric.icon size={18} /></span>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wide text-[#6C8398]">{metric.label}</p>
                {summary.isLoading ? <span className="mt-1.5 block h-6 w-20 animate-pulse rounded bg-[#EEF6FC]" /> : <p className="mt-0.5 text-xl font-extrabold tabular-nums text-[#102F4B]">{metric.value}</p>}
              </div>
            </div>
          </article>
        ))}
      </section>

      {(Boolean(summary.data?.simulated_validated) || (membership.data?.available && (!membership.data?.company_id || membership.data.company_id === companyId))) && (
        <section aria-label="Indicadores de prueba y consumo" className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-[#EEF6FC] bg-[#FBFDFF] px-4 py-3 text-xs text-[#526E85]">
          {summary.data?.simulated_validated ? (
            <span><strong className="text-[#8A5A12]">Simuladas:</strong> {summary.data.simulated_validated} · {formatMoney(summary.data.simulated_total)} — no cuentan como facturación real.</span>
          ) : null}
          {membership.data?.available && (!membership.data?.company_id || membership.data.company_id === companyId) ? (
            <span>
              <strong className="text-[#102F4B]">Consumo MATIAS{company?.legal_name ? ` (${company.legal_name})` : ""}:</strong>{" "}
              {String(membership.data.summary?.consumed ?? 0)}
              {membership.data.summary?.is_unlimited ? " / ∞" : membership.data.summary?.limit != null ? ` / ${membership.data.summary.limit}` : ""}
              {membership.data.summary?.plan_name ? ` · ${membership.data.summary.plan_name}` : ""}
            </span>
          ) : null}
        </section>
      )}

      {company?.environment === "production" && dianReadiness.data && !dianReadiness.data.production_ready && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F5D487] bg-[#FFF8E6] px-4 py-3 text-xs text-[#946200]">
          <div>
            <p className="font-extrabold">Habilitación DIAN pendiente para emitir en producción</p>
            <p className="mt-0.5">{dianReadiness.data.missing_requirements?.[0] || "Completa los pasos de habilitación en Configuración."}</p>
          </div>
          <button type="button" onClick={() => navigate("/app/configuracion?tab=dian")} className="rounded-xl bg-[#946200] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#7A5000]">
            Completar habilitación DIAN
          </button>
        </section>
      )}

      <section aria-label="Filtros de facturación" className="grid gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-4 sm:grid-cols-2 xl:grid-cols-4">
        <div>
          <span className="mb-1 block text-xs font-semibold text-[#39566F]">Buscar</span>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
            <input className={`${field} pl-9`} value={searchInput} onChange={(event) => { setSearchInput(event.target.value); setPage(1); }} placeholder="Cliente, NIT o número" aria-label="Buscar factura" />
          </div>
        </div>
        {!isDrafts ? (
          <label className="space-y-1 text-xs font-semibold text-[#39566F]">Estado
            <select className={field} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
              <option value="">Todos</option>
              <option value="prepared">Preparada</option>
              <option value="sending">Enviando</option>
              <option value="pending">Pendiente DIAN</option>
              <option value="validated">Validada</option>
              <option value="rejected">Rechazada</option>
            </select>
          </label>
        ) : (
          <label className="space-y-1 text-xs font-semibold text-[#39566F]">Tipo de documento
            <select className={field} value={draftDocType} onChange={(event) => { setDraftDocType(event.target.value as any); setPage(1); }}>
              <option value="">Todos</option>
              <option value="invoice">Factura electrónica</option>
              <option value="credit">Nota crédito</option>
              <option value="debit">Nota débito</option>
            </select>
          </label>
        )}
        <label className="space-y-1 text-xs font-semibold text-[#39566F]">Desde
          <input type="date" className={field} value={dateFrom} max={dateTo || undefined} onChange={(event) => { setDateFrom(event.target.value); setPage(1); }} />
        </label>
        <label className="space-y-1 text-xs font-semibold text-[#39566F]">Hasta
          <input type="date" className={field} value={dateTo} min={dateFrom || undefined} onChange={(event) => { setDateTo(event.target.value); setPage(1); }} />
        </label>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white">
        {list.isLoading && companyId ? (
          <div className="space-y-2 p-4">{[0, 1, 2].map((item) => <div key={item} className="h-12 animate-pulse rounded-xl bg-[#F4F9FD]" />)}</div>
        ) : list.isError ? (
          <div role="alert" className="p-6 text-sm text-[#9B2C3F]">No se pudieron cargar las facturas. {inventoryApiError((list.error as any)?.response?.data)} <button type="button" className="font-bold underline" onClick={() => list.refetch()}>Reintentar</button></div>
        ) : !rows.length ? (
          <div className="p-10 text-center">
            <SearchX className="mx-auto text-[#8AA0B3]" size={30} />
            <h2 className="mt-3 text-lg font-bold text-[#102F4B]">{isDrafts ? "Sin borradores" : "Aún no hay facturas de venta"}</h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-[#526E85]">
              {isDrafts ? "Los borradores que guardes aparecerán aquí para retomarlos." : "Las facturas emitidas aparecerán aquí. Puedes preparar una nueva cuando quieras."}
            </p>
            {canManage && <button type="button" className={`${primary} mt-4`} onClick={() => navigate("/app/facturacion/nueva")}>Crear factura</button>}
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">{isDrafts ? "Borradores de facturación" : "Facturas de venta"}</caption>
                <thead className="bg-[#F8FCFF] text-[10px] uppercase tracking-wide text-[#6C8398]">
                  <tr><th className="px-4 py-3 font-bold">Documento</th><th className="px-4 py-3 font-bold">Cliente</th><th className="px-4 py-3 font-bold">Fecha</th><th className="px-4 py-3 text-right font-bold">Total</th><th className="px-4 py-3 font-bold">Estado</th><th className="px-4 py-3 text-right font-bold">Acciones</th></tr>
                </thead>
                <tbody className="divide-y divide-[#F1F8FF]">
                  {rows.map((row) => (
                    <tr key={row.id} className="hover:bg-[#FBFDFF]">
                      <th scope="row" className="px-4 py-3 text-left font-mono text-xs text-[#102F4B]">{row.display_number}</th>
                      <td className="px-4 py-3"><p className="font-semibold text-[#102F4B]">{row.customer_name}</p><p className="text-xs text-[#526E85]">{row.customer_dni}</p></td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-[#526E85]">{formatDate(row.issued_at || row.updated_at)}</td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-[#102F4B]">{formatMoney(row.total)}</td>
                      <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_STYLE[row.status] || "bg-[#F4F9FD] text-[#526E85]"}`}>{row.status_label}</span></td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          {isDrafts ? (
                            <>
                              <button type="button" className={secondary} onClick={() => navigate(`/app/facturacion/nueva?draft=${row.id}`)}><Pencil size={12} className="mr-1 inline" /> Editar</button>
                              <button type="button" className="rounded-xl border border-[#E3A6AE] bg-white px-3 py-2 text-xs font-bold text-[#9B2C3F] hover:bg-[#FFF6F7]" onClick={() => setDeleteTarget(row)}><Trash2 size={12} className="mr-1 inline" /> Eliminar</button>
                            </>
                          ) : (
                            <>
                              {row.status === "rejected" && canManage && (
                                <button
                                  type="button"
                                  title="Reintentar envío"
                                  aria-label="Reintentar envío"
                                  disabled={retryingId === row.id}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#F2D08A] bg-[#FFF6DF] px-2.5 text-xs font-bold text-[#9A5B00] shadow-sm transition-all hover:border-[#E5B85C] hover:bg-[#FFECBF] disabled:opacity-50"
                                  onClick={() => retryMutation.mutate(row)}
                                >
                                  <RotateCw size={14} className={retryingId === row.id ? "animate-spin" : ""} />
                                  <span>{retryingId === row.id ? "Enviando…" : "Reintentar"}</span>
                                </button>
                              )}
                              {row.status === "validated" && canManage && (
                                <>
                                  <button
                                    type="button"
                                    title="Crear nota crédito"
                                    className="rounded-xl border border-[#D9ECFA] bg-white px-2 py-1.5 text-[11px] font-bold text-[#246FC1] hover:bg-[#E8F0FE]"
                                    onClick={() => setNoteModal({ invoiceId: row.id, noteType: "credit", initialAdjustment: "return" })}
                                  >
                                    NC
                                  </button>
                                  <button
                                    type="button"
                                    title="Crear nota débito"
                                    className="rounded-xl border border-[#D9ECFA] bg-white px-2 py-1.5 text-[11px] font-bold text-[#246FC1] hover:bg-[#E8F0FE]"
                                    onClick={() => setNoteModal({ invoiceId: row.id, noteType: "debit", initialAdjustment: "debit_value" })}
                                  >
                                    ND
                                  </button>
                                  <button
                                    type="button"
                                    title="Anular factura con nota crédito"
                                    className="rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] px-2 py-1.5 text-[11px] font-bold text-[#9B2C3F] hover:bg-[#FDEBED]"
                                    onClick={() => setNoteModal({ invoiceId: row.id, noteType: "credit", initialAdjustment: "full_cancellation" })}
                                  >
                                    Anular
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                title="Ver factura"
                                aria-label="Ver factura"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#D9ECFA] bg-white text-[#246FC1] shadow-sm transition-all hover:border-[#9CC5F3] hover:bg-[#E8F0FE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]"
                                onClick={() => setDetailId(row.id)}
                              >
                                <Eye size={15} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="divide-y divide-[#F1F8FF] md:hidden">
              {rows.map((row) => (
                <article key={row.id} className="space-y-2 p-4 text-sm">
                  <div className="flex items-start justify-between gap-2"><span className="font-mono text-xs font-bold text-[#102F4B]">{row.display_number}</span><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${STATUS_STYLE[row.status] || "bg-[#F4F9FD] text-[#526E85]"}`}>{row.status_label}</span></div>
                  <p className="font-semibold text-[#102F4B]">{row.customer_name}</p>
                  <p className="text-xs text-[#526E85]">{row.customer_dni} · {formatDate(row.issued_at || row.updated_at)}</p>
                  <div className="flex items-center justify-between">
                    <span className="font-bold tabular-nums text-[#102F4B]">{formatMoney(row.total)}</span>
                    {isDrafts ? (
                      <span className="flex gap-2">
                        <button type="button" className={secondary} onClick={() => navigate(`/app/facturacion/nueva?draft=${row.id}`)}>Editar</button>
                        <button type="button" className="rounded-xl border border-[#E3A6AE] bg-white px-3 py-2 text-xs font-bold text-[#9B2C3F]" onClick={() => setDeleteTarget(row)}>Eliminar</button>
                      </span>
                    ) : (
                      <span className="flex items-center gap-2">
                        {row.status === "rejected" && canManage && (
                          <button
                            type="button"
                            title="Reintentar envío"
                            aria-label="Reintentar envío"
                            disabled={retryingId === row.id}
                            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#F2D08A] bg-[#FFF6DF] px-2.5 text-xs font-bold text-[#9A5B00] shadow-sm transition-all hover:border-[#E5B85C] hover:bg-[#FFECBF] disabled:opacity-50"
                            onClick={() => retryMutation.mutate(row)}
                          >
                            <RotateCw size={14} className={retryingId === row.id ? "animate-spin" : ""} />
                            <span>{retryingId === row.id ? "Enviando…" : "Reintentar"}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          title="Ver factura"
                          aria-label="Ver factura"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#D9ECFA] bg-white text-[#246FC1] shadow-sm transition-all hover:border-[#9CC5F3] hover:bg-[#E8F0FE]"
                          onClick={() => setDetailId(row.id)}
                        >
                          <Eye size={15} />
                        </button>
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>
            {list.data && list.data.count > PAGE_SIZE && (
              <div className="flex items-center justify-between border-t border-[#EEF6FC] p-4 text-xs text-[#526E85]">
                <span>Página {page} · {list.data.count} {isDrafts ? "borradores" : "facturas"}</span>
                <div className="flex gap-3"><button type="button" disabled={!list.data.previous || list.isFetching} onClick={() => setPage((current) => current - 1)} className="font-bold disabled:opacity-40">Anterior</button><button type="button" disabled={!list.data.next || list.isFetching} onClick={() => setPage((current) => current + 1)} className="font-bold disabled:opacity-40">Siguiente</button></div>
              </div>
            )}
          </>
        )}
      </section>

      {isDrafts && draftDocType !== "invoice" && (draftNotesQuery.data?.results?.length ?? 0) > 0 && (
        <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white">
          <div className="border-b border-[#EEF6FC] bg-[#F8FCFF] px-4 py-3 text-xs font-bold uppercase text-[#526E85]">
            Borradores de Notas Crédito / Débito ({draftNotesQuery.data?.results?.length})
          </div>
          <div className="divide-y divide-[#EEF6FC]">
            {draftNotesQuery.data?.results.map((dn) => (
              <div key={dn.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                <div>
                  <p className="font-bold text-[#102F4B]">{dn.note_type_label} · {dn.display_number} (Factura {dn.source_invoice_number})</p>
                  <p className="text-[#526E85]">{dn.customer_name} · {dn.correction_name}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-[#102F4B]">{formatMoney(dn.total)}</span>
                  {canManage && (
                    <button
                      type="button"
                      className={secondary}
                      onClick={() => setNoteModal({ invoiceId: dn.source_invoice, noteType: dn.note_type, initialAdjustment: dn.adjustment_kind, draft: dn })}
                    >
                      Editar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-[#D9ECFA] bg-[#FBFDFF] p-4 text-xs text-[#526E85]">
        <p className="flex items-start gap-2"><AlertCircle size={15} className="mt-0.5 shrink-0 text-[#8A5A12]" /><span>Los borradores no se emiten, no consumen numeración DIAN ni descuentan existencias. Las facturas validadas conservan sus documentos fiscales en almacenamiento privado.</span></p>
      </section>

      {detailId && (
        <InvoiceDetailModal
          invoiceId={detailId}
          companyId={companyId}
          canWrite={canManage}
          initialTab={initialDetailTab}
          onClose={closeDetail}
        />
      )}

      <EmissionProgressModal
        open={progressOpen}
        state={emissionState}
        onClose={() => setProgressOpen(false)}
        onReconcile={reconcileRetry}
        reconciling={reconciling}
      />

      <EmissionResultModal
        open={resultOpen}
        state={emissionState}
        total={Number(retryInvoice?.total || 0)}
        onClose={() => setResultOpen(false)}
        onView={() => {
          setResultOpen(false);
          if (retryInvoice) setDetailId(retryInvoice.id);
        }}
        onNew={() => {
          setResultOpen(false);
          navigate("/app/facturacion/nueva");
        }}
        onReconcile={reconcileRetry}
        reconciling={reconciling}
      />

      <Modal open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title="Eliminar borrador" size="sm">
        <p className="text-sm text-[#39566F]">¿Eliminar el borrador de {deleteTarget?.customer_name}? Esta acción no se puede deshacer.</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className={secondary} onClick={() => setDeleteTarget(null)}>Cancelar</button>
          <button type="button" className={primary} disabled={remove.isPending} onClick={() => deleteTarget && remove.mutate(deleteTarget)}>
            {remove.isPending ? "Eliminando…" : "Eliminar"}
          </button>
        </div>
      </Modal>

      {noteModal && companyId && (
        <NoteFormModal
          open
          companyId={companyId}
          noteType={noteModal.noteType}
          initialInvoiceId={noteModal.invoiceId}
          initialAdjustment={noteModal.initialAdjustment}
          draftNote={noteModal.draft}
          onClose={() => setNoteModal(null)}
          onOpenNoteDetail={(id) => { setNoteModal(null); setNoteDetailId(id); }}
        />
      )}

      {noteDetailId && companyId && (
        <NoteDetailModal
          noteId={noteDetailId}
          companyId={companyId}
          canWrite={canManage}
          onClose={() => setNoteDetailId("")}
        />
      )}
    </div>
  );
}
