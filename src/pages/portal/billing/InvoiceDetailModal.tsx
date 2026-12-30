import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  Loader2,
  Mail,
  PackageCheck,
  Printer,
  RefreshCw,
  ShieldCheck,
  Wallet,
  XCircle,
} from "lucide-react";
import apiClient from "@/api/client";
import { Modal } from "@/components/ui/Modal";
import { RegisterPaymentModal } from "@/components/receivables/RegisterPaymentModal";
import {
  formatDateCO,
  formatDateTimeCO,
  getReceivableStatusMeta,
  receivablesApi,
  type ReceivableAccount,
} from "@/services/receivablesApi";
import { computeInvoiceEconomicSummary } from "@/utils/receivables";
import { API_URL } from "@/config/env";
import { resolvePaymentMeanName } from "@/utils/paymentMeans";
import { inventoryApiError } from "../inventoryValidation";
import { inventoryToast } from "../inventoryToast";
import { formatMoneyCOP } from "./money";
import { NoteDetailModal } from "./NoteDetailModal";
import { NoteFormModal } from "./NoteFormModal";
import type { AdjustmentKind, InvoiceCommercialSummary, NoteType } from "./noteTypes";
import { PdfViewer } from "./PdfViewer";

type Tab = "summary" | "invoice" | "cartera" | "documents" | "related" | "emails" | "activity";

type DocumentEntry = {
  id: string;
  document_type: string;
  document_type_label: string;
  source: string;
  name: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  status: string;
  version: number;
  integrity_status: string;
  signed_path: string;
};

type AvailabilityEntry = { available: boolean; document_id: string; size_bytes: number; status: string; error: string };

type DetailLine = {
  id: string;
  product_name: string;
  variant_sku: string;
  quantity: string;
  unit_price: string;
  discount_amount: string;
  tax_amount: string;
  total: string;
};

type DetailPayment = {
  id: string;
  means_payment_id?: number;
  means_payment_name: string;
  value_paid: string;
  due_date: string | null;
};

type Delivery = {
  id: string;
  attempt: number;
  status: string;
  status_label: string;
  recipients: string[];
  result: string;
  error: string;
  created_at: string;
};

type Activity = { type: string; status: string; label: string; detail: string; at: string };

type InvoiceDetail = {
  id: string;
  status: string;
  status_label: string;
  display_number: string;
  environment: string;
  customer_name: string;
  customer_dni: string;
  fiscal_number: string;
  cufe: string;
  total: string;
  subtotal_gross?: string;
  subtotal_net: string;
  tax_total: string;
  line_discount_total: string;
  global_discount_total: string;
  payment_terms: string;
  issued_at: string | null;
  validated_at: string | null;
  document_uuid: string | null;
  lines: DetailLine[];
  payments: DetailPayment[];
  documents: Record<string, AvailabilityEntry>;
  deliveries: Delivery[];
  activity: Activity[];
  attempt: { status: string; simulated: boolean; message: string; dian_status_code: string } | null;
  commercial_summary?: InvoiceCommercialSummary;
  related_notes?: Array<{
    id: string;
    note_type: NoteType;
    note_type_label: string;
    adjustment_kind: AdjustmentKind;
    display_number: string;
    correction_code: string;
    correction_name: string;
    total: string;
    status: string;
    cude: string;
    validated_at: string | null;
    created_at: string;
  }>;
};

const TABS: { key: Tab; label: string }[] = [
  { key: "summary", label: "Resumen" },
  { key: "invoice", label: "Factura" },
  { key: "cartera", label: "Cartera" },
  { key: "documents", label: "Documentos" },
  { key: "related", label: "Documentos relacionados" },
  { key: "emails", label: "Envíos" },
  { key: "activity", label: "Actividad" },
];

const primary = "rounded-xl bg-[#246FC1] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50";
const secondary = "rounded-xl border border-[#D9ECFA] bg-white px-4 py-2.5 text-sm font-bold text-[#246FC1] hover:bg-[#F8FCFF] disabled:opacity-40";

function formatDate(value: string | null | undefined) {
  return formatDateTimeCO(value);
}

function formatBytes(value: number) {
  if (!value) return "—";
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

function signedUrl(path: string, inline = false) {
  return `${API_URL}${path}${inline ? "&inline=1" : ""}`;
}

function availabilityFor(detail: InvoiceDetail | undefined, docs: DocumentEntry[], type: string) {
  const available = docs.find((item) => item.document_type === type && item.status === "available");
  if (available) return { available: true, document_id: available.id, size_bytes: available.size_bytes, status: "available", error: "" };
  return detail?.documents?.[type] || { available: false, document_id: "", size_bytes: 0, status: "pending", error: "" };
}

function StatusPill({ status, label }: { status: string; label?: string }) {
  const tone =
    status === "available" || status === "validated" || status === "sent"
      ? "bg-[#D8F5EB] text-[#178C68]"
      : status === "failed" || status === "rejected" || status === "missing" || status === "bounced"
        ? "bg-[#FDEBED] text-[#9B2C3F]"
        : "bg-[#FFF4E0] text-[#8A5A12]";
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${tone}`}>{label || status}</span>;
}

export function InvoiceDetailModal({
  invoiceId,
  companyId,
  canWrite,
  initialTab = "summary",
  onClose,
}: {
  invoiceId: string;
  companyId: string;
  canWrite: boolean;
  initialTab?: Tab;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [printingPdf, setPrintingPdf] = useState(false);
  const [noteModal, setNoteModal] = useState<{ noteType: NoteType; initialAdjustment?: AdjustmentKind } | null>(null);
  const [openNoteId, setOpenNoteId] = useState("");
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [syncingReceivable, setSyncingReceivable] = useState(false);
  const queryClient = useQueryClient();

  const receivableQuery = useQuery({
    queryKey: ["receivables-by-invoice", companyId, invoiceId],
    enabled: Boolean(companyId && invoiceId),
    queryFn: () => receivablesApi.getByInvoice(companyId, invoiceId),
  });
  const receivable = receivableQuery.data?.account || null;

  const handleSyncReceivable = async () => {
    if (syncingReceivable) return;
    setSyncingReceivable(true);
    try {
      const res = await receivablesApi.syncByInvoice(companyId, invoiceId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["receivables-by-invoice", companyId, invoiceId] }),
        queryClient.invalidateQueries({ queryKey: ["receivables-accounts", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["receivables-summary", companyId] }),
      ]);
      if (res.has_receivable) {
        inventoryToast.success("Cuenta sincronizada", "La factura ya aparece en cartera.");
      } else {
        inventoryToast.info("Sin cuenta por cobrar", res.detail || "Esta factura no genera saldo en cartera.");
      }
    } catch {
      inventoryToast.error("No se pudo sincronizar", "Intenta nuevamente en unos segundos.");
    } finally {
      setSyncingReceivable(false);
    }
  };

  const detail = useQuery({
    queryKey: ["invoice-detail", companyId, invoiceId],
    retry: false,
    queryFn: async () => (await apiClient.get<InvoiceDetail>(`/invoicing/invoices/${invoiceId}/detail/`, { params: { company_id: companyId } })).data,
  });

  const documents = useQuery({
    queryKey: ["invoice-documents", companyId, invoiceId],
    retry: false,
    enabled: Boolean(companyId && invoiceId),
    queryFn: async () => (await apiClient.get<{ documents: DocumentEntry[]; availability: Record<string, AvailabilityEntry> }>(`/invoicing/invoices/${invoiceId}/documents/`, { params: { company_id: companyId } })).data,
    refetchInterval: (query) => {
      if (detail.data?.attempt?.simulated) return false;
      const data = query.state.data;
      if (!data) return 3000;
      const pdf = data.availability?.pdf;
      if (pdf?.available || pdf?.status === "missing" || pdf?.status === "failed") return false;
      return 2000;
    },
  });

  const invoice = detail.data;
  const docs = documents.data?.documents || [];
  const pdf = docs.find((item) => item.document_type === "pdf" && item.status === "available");
  const simulated = Boolean(invoice?.attempt?.simulated);
  const pdfAvailability = availabilityFor(invoice, docs, "pdf");
  const canRecover = canWrite && invoice?.status === "validated" && !simulated;

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["invoice-detail", companyId, invoiceId] });
    await queryClient.invalidateQueries({ queryKey: ["invoice-documents", companyId, invoiceId] });
    await queryClient.invalidateQueries({ queryKey: ["invoices", companyId] });
  };

  const recover = async () => {
    setRecovering(true);
    try {
      await apiClient.post(`/invoicing/invoices/${invoiceId}/documents/recover/`, {}, { params: { company_id: companyId } });
      inventoryToast.info("Recuperación iniciada", "Los documentos fiscales se están obteniendo.");
      window.setTimeout(() => { void refresh(); }, 2500);
      window.setTimeout(() => { void refresh(); }, 6000);
    } catch (error: any) {
      inventoryToast.error("No se pudo recuperar", inventoryApiError(error?.response?.data) || "Intenta de nuevo.");
    } finally {
      setRecovering(false);
    }
  };

  const sendEmail = async () => {
    if (!email.trim()) {
      inventoryToast.warning("Correo requerido", "Escribe al menos un destinatario.");
      return;
    }
    setSending(true);
    try {
      await apiClient.post(`/invoicing/invoices/${invoiceId}/send-email/`, { email }, { params: { company_id: companyId } });
      inventoryToast.success("Envío solicitado", "El correo está en proceso de entrega; el historial se actualizará.");
      setEmail("");
      window.setTimeout(() => { void refresh(); }, 2500);
    } catch (error: any) {
      inventoryToast.error("No se pudo enviar", inventoryApiError(error?.response?.data) || "Revisa el destinatario.");
    } finally {
      setSending(false);
    }
  };

  const copyCufe = async () => {
    const value = (invoice?.cufe || "").trim();
    if (!value) {
      inventoryToast.warning("CUFE no disponible", "Esta factura aún no tiene CUFE registrado.");
      return;
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        inventoryToast.success("CUFE copiado");
        return;
      }
    } catch {
      // Fallback below
    }
    try {
      const textarea = document.createElement("textarea");
      textarea.value = value;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      if (ok) {
        inventoryToast.success("CUFE copiado");
        return;
      }
    } catch {
      // Fallback toast below
    }
    inventoryToast.warning("No se pudo copiar", value);
  };

  const fetchPdfBlob = async (inline = false) => {
    if (!pdf) return null;
    const response = await apiClient.get(pdf.signed_path, {
      params: inline ? { inline: 1 } : undefined,
      responseType: "blob",
    });
    return new Blob([response.data], { type: "application/pdf" });
  };

  const downloadPdf = async () => {
    if (!pdf || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const blob = await fetchPdfBlob(false);
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = pdf.name || `${invoice?.display_number || "factura"}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      window.open(signedUrl(pdf.signed_path, false), "_blank", "noopener,noreferrer");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const printDocument = async () => {
    if (!pdf || printingPdf) return;
    setPrintingPdf(true);
    try {
      const blob = await fetchPdfBlob(true);
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      iframe.src = url;
      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          window.open(url, "_blank", "noopener,noreferrer");
        }
        window.setTimeout(() => {
          URL.revokeObjectURL(url);
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 60000);
      };
      document.body.appendChild(iframe);
    } catch {
      window.open(signedUrl(pdf.signed_path, true), "_blank", "noopener,noreferrer");
    } finally {
      setPrintingPdf(false);
    }
  };

  return (
    <>
    <Modal
      open
      onClose={onClose}
      title={invoice ? `Factura ${invoice.display_number}` : "Detalle de factura"}
      description={invoice ? `${invoice.customer_name} · ${invoice.environment}` : undefined}
      size="full"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button type="button" className={secondary} onClick={copyCufe} disabled={!invoice?.cufe}>
              <Copy size={14} className="mr-1.5 inline" /> Copiar CUFE
            </button>
            <button type="button" className={secondary} disabled={!pdf || downloadingPdf} onClick={downloadPdf}>
              {downloadingPdf ? <Loader2 size={14} className="mr-1.5 inline animate-spin" /> : <Download size={14} className="mr-1.5 inline" />}
              {downloadingPdf ? "Descargando…" : "Descargar PDF"}
            </button>
            <button type="button" className={secondary} disabled={!pdf || printingPdf} onClick={printDocument}>
              {printingPdf ? <Loader2 size={14} className="mr-1.5 inline animate-spin" /> : <Printer size={14} className="mr-1.5 inline" />}
              {printingPdf ? "Preparando…" : "Imprimir"}
            </button>
            {canRecover && !pdf && (
              <button type="button" className={secondary} disabled={recovering} onClick={recover}>
                <RefreshCw size={14} className={`mr-1.5 inline ${recovering ? "animate-spin" : ""}`} />
                {recovering ? "Generando PDF…" : "Generar PDF"}
              </button>
            )}
          </div>
          <button type="button" className={primary} onClick={onClose}>Cerrar</button>
        </div>
      }
    >
      <div className="space-y-5">
        <div role="tablist" aria-label="Secciones de la factura" className="flex gap-1.5 overflow-x-auto rounded-2xl border border-[#E4F0FA] bg-[#F4F9FD] p-1.5">
          {TABS.map((item) => (
            <button
              key={item.key}
              role="tab"
              type="button"
              aria-selected={tab === item.key}
              onClick={() => setTab(item.key)}
              className={`whitespace-nowrap rounded-xl px-4 py-2 text-sm font-bold transition ${tab === item.key ? "bg-white text-[#102F4B] shadow-sm" : "text-[#526E85] hover:text-[#102F4B]"}`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {detail.isLoading && <div className="h-48 animate-pulse rounded-2xl bg-[#F4F9FD]" />}
        {detail.isError && (
          <p role="alert" className="rounded-xl bg-[#FFF6F7] p-4 text-sm text-[#9B2C3F]">
            No se pudo cargar la factura. {inventoryApiError((detail.error as any)?.response?.data)}
            <button type="button" className="ml-2 font-bold underline" onClick={() => detail.refetch()}>Reintentar</button>
          </p>
        )}

        {invoice && tab === "summary" && (
          <div className="space-y-5 text-sm text-[#39566F]">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#D9ECFA] bg-gradient-to-r from-[#F8FCFF] to-white p-5">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <StatusPill status={invoice.status} label={invoice.status_label} />
                  <span
                    className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${
                      invoice.environment === "production"
                        ? "bg-[#E6F7F1] text-[#178C68]"
                        : "bg-[#FFF4E0] text-[#8A5A12]"
                    }`}
                  >
                    {invoice.environment}
                  </span>
                </div>
                <p className="pt-1 text-lg font-extrabold text-[#102F4B]">{invoice.customer_name}</p>
                <p className="text-sm font-medium text-[#526E85]">Identificación: <span className="font-bold text-[#102F4B]">{invoice.customer_dni}</span></p>
              </div>
              <div className="rounded-2xl bg-[#102F4B] px-5 py-3 text-right text-white">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#B8D8F8]">Total factura</p>
                <p className="text-2xl font-extrabold tabular-nums">{formatMoneyCOP(invoice.total)}</p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">Fecha de emisión</p>
                <p className="mt-1 text-sm font-bold text-[#102F4B]">{formatDate(invoice.issued_at)}</p>
              </div>
              <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">Validación DIAN</p>
                <p className="mt-1 text-sm font-bold text-[#102F4B]">{formatDate(invoice.validated_at)}</p>
              </div>
              <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3.5 lg:col-span-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">UUID del documento</p>
                <p className="mt-1 break-all font-mono text-xs font-semibold text-[#102F4B]">{invoice.document_uuid || "—"}</p>
              </div>
              <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3.5 sm:col-span-2 lg:col-span-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">CUFE (Código Único de Facturación Electrónica)</p>
                  {invoice.cufe && (
                    <button type="button" onClick={copyCufe} className="inline-flex items-center gap-1 text-xs font-bold text-[#246FC1] hover:underline">
                      <Copy size={12} /> Copiar
                    </button>
                  )}
                </div>
                <p className="mt-1 break-all font-mono text-xs font-semibold text-[#102F4B]">{invoice.cufe || "—"}</p>
              </div>
            </div>

            <div className="space-y-2 md:hidden">
              {invoice.lines.map((line) => (
                <div key={line.id} className="rounded-xl border border-[#D9ECFA] bg-white p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#102F4B]">{line.product_name}</p>
                      {line.variant_sku && <p className="text-[11px] font-medium text-[#6C8398]">{line.variant_sku}</p>}
                    </div>
                    <p className="whitespace-nowrap text-sm font-extrabold tabular-nums text-[#102F4B]">
                      {formatMoneyCOP(line.total)}
                    </p>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-[#526E85]">
                    <span>Cant.: <strong className="tabular-nums text-[#102F4B]">{line.quantity}</strong></span>
                    <span className="text-right">Unit.: <strong className="tabular-nums text-[#102F4B]">{formatMoneyCOP(line.unit_price)}</strong></span>
                    <span>Desc.: <strong className="tabular-nums text-[#178C68]">{formatMoneyCOP(line.discount_amount)}</strong></span>
                    <span className="text-right">IVA: <strong className="tabular-nums text-[#102F4B]">{formatMoneyCOP(line.tax_amount)}</strong></span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto rounded-2xl border border-[#D9ECFA] bg-white md:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FCFF] text-[11px] uppercase tracking-wide text-[#6C8398]">
                  <tr>
                    <th className="px-4 py-3 font-bold">Producto</th>
                    <th className="px-3 py-3 text-right font-bold">Cant.</th>
                    <th className="px-3 py-3 text-right font-bold">Precio unit.</th>
                    <th className="px-3 py-3 text-right font-bold">Descuento</th>
                    <th className="px-3 py-3 text-right font-bold">Impuesto</th>
                    <th className="px-4 py-3 text-right font-bold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF6FC]">
                  {invoice.lines.map((line) => (
                    <tr key={line.id} className="hover:bg-[#FBFDFF]">
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#102F4B]">{line.product_name}</p>
                        {line.variant_sku && <p className="text-xs font-medium text-[#6C8398]">{line.variant_sku}</p>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums text-[#39566F]">{line.quantity}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-[#39566F]">{formatMoneyCOP(line.unit_price)}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-[#178C68]">{formatMoneyCOP(line.discount_amount)}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-[#39566F]">{formatMoneyCOP(line.tax_amount)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-extrabold tabular-nums text-[#102F4B]">{formatMoneyCOP(line.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {(() => {
              const econ = computeInvoiceEconomicSummary(invoice);
              return (
                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white">
                    <div className="space-y-2.5 p-4">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">Resumen económico</p>
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-semibold text-[#526E85]">Subtotal bruto</span>
                        <span className="text-base font-bold tabular-nums text-[#102F4B]">
                          {formatMoneyCOP(econ.grossSubtotal)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-semibold text-[#526E85]">Descuentos</span>
                        <span className="text-base font-bold tabular-nums text-[#178C68]">
                          {econ.totalDiscount > 0 ? `−${formatMoneyCOP(econ.totalDiscount)}` : formatMoneyCOP(0)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between border-t border-[#EFF6FC] pt-2 text-sm">
                        <span className="font-semibold text-[#526E85]">Subtotal neto</span>
                        <span className="text-base font-bold tabular-nums text-[#102F4B]">
                          {formatMoneyCOP(econ.netSubtotal)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-semibold text-[#526E85]">IVA</span>
                        <span className="text-base font-bold tabular-nums text-[#102F4B]">
                          {formatMoneyCOP(econ.taxTotal)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between bg-[#102F4B] px-4 py-3 text-white">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#B8D8F8]">Total</span>
                      <span className="text-xl font-extrabold tabular-nums">{formatMoneyCOP(econ.total)}</span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">Medios de pago</p>
                    <div className="mt-3 space-y-2">
                      {invoice.payments.length ? (
                        invoice.payments.map((payment) => (
                          <div key={payment.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8FCFF] px-3.5 py-2.5 text-sm">
                            <div>
                              <p className="font-bold text-[#102F4B]">
                                {resolvePaymentMeanName(payment.means_payment_id, payment.means_payment_name) ||
                                  payment.means_payment_name ||
                                  "Pago"}
                              </p>
                              {payment.due_date && (
                                <p className="text-xs text-[#6C8398]">Vence: {formatDateCO(payment.due_date)}</p>
                              )}
                            </div>
                            <span className="text-base font-extrabold tabular-nums text-[#102F4B]">{formatMoneyCOP(payment.value_paid)}</span>
                          </div>
                        ))
                      ) : (
                        <p className="rounded-xl bg-[#F8FCFF] px-3.5 py-3 text-sm text-[#6C8398]">Contado</p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {invoice && tab === "invoice" && (
          <div className="space-y-3">
            {simulated && (
              <p className="flex items-start gap-2 rounded-xl bg-[#FFF8E8] p-3 text-xs text-[#8A5A12]"><AlertTriangle size={15} className="mt-0.5" /> Documento simulado: no existe una representación gráfica fiscal real.</p>
            )}
            {pdf ? (
              <PdfViewer url={signedUrl(pdf.signed_path, true)} fileName={pdf.name} />
            ) : (
              <div className="rounded-2xl border border-dashed border-[#D9ECFA] bg-[#FBFDFF] p-8 text-center text-sm text-[#526E85]">
                {simulated ? <ShieldCheck className="mx-auto mb-2 text-[#8AA0B3]" size={28} /> : <Loader2 className="mx-auto mb-2 animate-spin text-[#246FC1]" size={26} />}
                <p className="font-bold text-[#102F4B]">{simulated ? "Sin PDF fiscal" : "Preparando documento"}</p>
                <p className="mt-1 text-xs">{pdfAvailability.error || "La representación gráfica se recuperará y almacenará una sola vez."}</p>
                {canRecover && (
                  <button type="button" className={`${secondary} mt-3`} onClick={recover} disabled={recovering}>
                    <RefreshCw size={12} className={`mr-1 inline ${recovering ? "animate-spin" : ""}`} /> Recuperar documentos
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {(tab === "documents" || tab === "invoice") && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase text-[#6C8398]">Documentos conservados</p>
              <div className="flex gap-2">
                {canRecover && <button type="button" className={secondary} onClick={recover} disabled={recovering}><RefreshCw size={12} className={`mr-1 inline ${recovering ? "animate-spin" : ""}`} /> Recuperar</button>}
              </div>
            </div>
            {documents.isLoading ? <div className="h-24 animate-pulse rounded-xl bg-[#F4F9FD]" /> : docs.length ? (
              <ul className="divide-y divide-[#F1F8FF] rounded-2xl border border-[#EEF6FC]">
                {docs.map((doc) => (
                  <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-xs">
                    <div className="flex items-center gap-2">
                      {doc.document_type === "xml" ? <FileCode2 size={16} className="text-[#246FC1]" /> : doc.document_type === "pdf" ? <FileText size={16} className="text-[#9B2C3F]" /> : <PackageCheck size={16} className="text-[#178C68]" />}
                      <div>
                        <p className="font-bold text-[#102F4B]">{doc.document_type_label} <span className="text-[10px] font-normal text-[#6C8398]">v{doc.version}</span></p>
                        <p className="text-[10px] text-[#526E85]">{doc.name} · {formatBytes(doc.size_bytes)} · SHA-256 {doc.sha256.slice(0, 12)}…</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusPill status={doc.status} label={doc.status === "available" ? "Disponible" : doc.status} />
                      {doc.status === "available" && <a className={secondary} href={signedUrl(doc.signed_path, false)} target="_blank" rel="noreferrer"><Download size={12} className="mr-1 inline" /> Descargar</a>}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl bg-[#FBFDFF] p-4 text-xs text-[#526E85]">Aún no hay archivos conservados para esta factura.</p>
            )}
          </div>
        )}

        {invoice && tab === "cartera" && (
          <div className="space-y-4 text-xs">
            {receivableQuery.isLoading ? (
              <p className="py-8 text-center text-[#526E85]">Consultando estado de cartera...</p>
            ) : receivableQuery.isError ? (
              <div role="alert" className="rounded-2xl border border-[#F5C6CD] bg-[#FFF5F6] p-5 text-center text-[#9B2C3F]">
                <p className="font-bold">No se pudo consultar la cartera de esta factura.</p>
                <button
                  type="button"
                  onClick={() => void receivableQuery.refetch()}
                  className="mt-2 rounded-xl border border-[#F5C6CD] bg-white px-4 py-1.5 font-bold text-[#9B2C3F]"
                >
                  Reintentar
                </button>
              </div>
            ) : !receivable ? (
              <div className="space-y-3 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-5 text-center">
                <p className="font-bold text-[#102F4B]">
                  {invoice.payment_terms === "credit"
                    ? invoice.status === "validated"
                      ? "Esta factura validada a crédito aún no tiene cuenta sincronizada en cartera."
                      : "La cuenta por cobrar se genera automáticamente al validar la factura."
                    : "Esta factura es de contado y no genera cuenta por cobrar."}
                </p>
                {canWrite && invoice.payment_terms === "credit" && invoice.status === "validated" && (
                  <button
                    type="button"
                    disabled={syncingReceivable}
                    onClick={() => void handleSyncReceivable()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white hover:bg-[#155FA3] disabled:opacity-50"
                  >
                    {syncingReceivable ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                    {syncingReceivable ? "Sincronizando..." : "Sincronizar en cartera"}
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
                  <div className="grid flex-1 gap-3 sm:grid-cols-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-[#6C8398]">Saldo a crédito / Abonado</p>
                      <p className="mt-0.5 font-bold tabular-nums text-[#102F4B]">
                        {formatMoneyCOP(receivable.original_amount)} ·{" "}
                        <span className="text-[#178C68]">{formatMoneyCOP(receivable.paid_total)}</span>
                      </p>
                      {Number(receivable.initial_cash_paid || 0) > 0 && (
                        <p className="mt-0.5 text-[10px] text-[#526E85]">
                          Contado inicial: {formatMoneyCOP(receivable.initial_cash_paid || 0)} (no se descuenta dos veces)
                        </p>
                      )}
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-[#6C8398]">Saldo pendiente</p>
                      <p className="mt-0.5 text-lg font-extrabold tabular-nums text-[#102F4B]">{formatMoneyCOP(receivable.balance_due)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-[#6C8398]">Estado y vencimiento</p>
                      <span className={`mt-0.5 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${getReceivableStatusMeta(receivable.status).cls}`}>
                        {getReceivableStatusMeta(receivable.status).label}
                      </span>
                      <p className="mt-0.5 text-[10px] text-[#6C8398]">Vence: {formatDateCO(receivable.due_date)}</p>
                    </div>
                  </div>
                  {canWrite && Number(receivable.balance_due) > 0 && (
                    <button
                      type="button"
                      onClick={() => setPayModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white hover:bg-[#155FA3]"
                    >
                      <Wallet size={14} /> Registrar abono
                    </button>
                  )}
                </div>

                {Number(receivable.credit_balance) > 0 && (
                  <p className="rounded-xl border border-[#C5DAF7] bg-[#E8F0FE] px-3 py-2 font-semibold text-[#1D74C5]">
                    Saldo a favor del cliente: {formatMoneyCOP(receivable.credit_balance)}
                  </p>
                )}

                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#526E85]">Línea de tiempo de pagos y ajustes</p>
                  {receivable.timeline.map((ev, idx) => (
                    <div key={`${ev.type}-${ev.at}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EFF6FC] bg-white px-3 py-2">
                      <div>
                        <p className="font-bold text-[#102F4B]">{ev.title}</p>
                        <p className="text-[11px] text-[#526E85]">
                          {ev.type === "invoice_issued" || ev.type === "reversal"
                            ? formatDateTimeCO(ev.at)
                            : formatDateCO(ev.date)}{" "}
                          · {ev.detail}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`font-bold tabular-nums ${ev.direction === "credit" ? "text-[#178C68]" : "text-[#102F4B]"}`}>
                          {ev.direction === "credit" ? "− " : "+ "}
                          {formatMoneyCOP(ev.amount)}
                        </span>
                        {ev.type === "payment" && ev.payment_id && (
                          <button
                            type="button"
                            onClick={() => receivablesApi.downloadReceipt(companyId, ev.payment_id!, ev.title.split(" ")[1] || "REC")}
                            className="rounded-lg border border-[#CFE4F5] px-2 py-1 text-[10px] font-bold text-[#102F4B]"
                          >
                            <Download size={11} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {invoice && tab === "emails" && (
          <div className="space-y-3 text-sm">
            {canWrite && invoice.status === "validated" && (
              <div className="space-y-2 rounded-2xl border border-[#EEF6FC] p-4">
                <label className="block text-xs font-semibold text-[#39566F]">Enviar por correo
                  <input className="mt-1 h-10 w-full rounded-xl border border-[#D9ECFA] px-3 text-sm" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="cliente@empresa.com, otro@empresa.com" aria-label="Destinatarios" />
                </label>
                <button type="button" className={primary} onClick={sendEmail} disabled={sending}>
                  {sending ? <Loader2 size={14} className="mr-1 inline animate-spin" /> : <Mail size={14} className="mr-1 inline" />} Enviar factura
                </button>
                <p className="text-[10px] text-[#6C8398]">El envío usa la marca NUVVI configurada. El estado fiscal no depende del correo.</p>
              </div>
            )}
            {invoice.deliveries.length ? (
              <ul className="divide-y divide-[#F1F8FF] rounded-2xl border border-[#EEF6FC]">
                {invoice.deliveries.map((delivery) => (
                  <li key={delivery.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                    <div>
                      <p className="font-bold text-[#102F4B]">Intento {delivery.attempt} · {delivery.recipients.join(", ")}</p>
                      <p className="text-[10px] text-[#526E85]">{formatDate(delivery.created_at)} {delivery.result ? `· ${delivery.result}` : ""}</p>
                    </div>
                    <StatusPill status={delivery.status} label={delivery.status_label} />
                  </li>
                ))}
              </ul>
            ) : <p className="rounded-xl bg-[#FBFDFF] p-4 text-xs text-[#526E85]">Sin envíos registrados.</p>}
          </div>
        )}

        {invoice && tab === "related" && (
          <div className="space-y-4">
            {invoice.commercial_summary && (
              <div className="grid gap-3 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4 text-xs sm:grid-cols-4">
                <div><span className="text-[#6C8398]">Valor fiscal original:</span><p className="mt-0.5 text-sm font-extrabold text-[#102F4B]">{formatMoneyCOP(invoice.commercial_summary.original_total)}</p></div>
                <div><span className="text-[#6C8398]">Notas crédito:</span><p className="mt-0.5 text-sm font-extrabold text-[#9B2C3F]">- {formatMoneyCOP(invoice.commercial_summary.validated_credit_total)}</p></div>
                <div><span className="text-[#6C8398]">Notas débito:</span><p className="mt-0.5 text-sm font-extrabold text-[#178C68]">+ {formatMoneyCOP(invoice.commercial_summary.validated_debit_total)}</p></div>
                <div>
                  <span className="text-[#6C8398]">Valor comercial ajustado:</span>
                  <p className="mt-0.5 text-sm font-extrabold text-[#246FC1]">{formatMoneyCOP(invoice.commercial_summary.commercial_adjusted_total)}</p>
                  <p className="text-[11px] font-semibold text-[#526E85]">{invoice.commercial_summary.commercial_status_label}</p>
                </div>
              </div>
            )}

            {canWrite && invoice.status === "validated" && (
              <div className="flex flex-wrap gap-2">
                <button type="button" className={secondary} onClick={() => setNoteModal({ noteType: "credit", initialAdjustment: "return" })}>Crear nota crédito</button>
                <button type="button" className={secondary} onClick={() => setNoteModal({ noteType: "debit", initialAdjustment: "debit_value" })}>Crear nota débito</button>
                {invoice.commercial_summary?.can_full_cancel && (
                  <button type="button" className="rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] px-4 py-2 text-xs font-bold text-[#9B2C3F]" onClick={() => setNoteModal({ noteType: "credit", initialAdjustment: "full_cancellation" })}>Anular factura</button>
                )}
              </div>
            )}

            {invoice.related_notes && invoice.related_notes.length > 0 ? (
              <div className="divide-y divide-[#EEF6FC] rounded-2xl border border-[#D9ECFA] bg-white">
                {invoice.related_notes.map((n) => (
                  <div key={n.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                    <div>
                      <p className="font-bold text-[#102F4B]">{n.note_type_label} {n.display_number} · {formatMoneyCOP(n.total)}</p>
                      <p className="text-[#526E85]">{n.correction_code} · {n.correction_name}</p>
                      {n.cude && <p className="font-mono text-[10px] text-[#6C8398]">CUDE: {n.cude}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusPill status={n.status} />
                      <button type="button" className={secondary} onClick={() => setOpenNoteId(n.id)}>Ver nota</button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl bg-[#FBFDFF] p-4 text-xs text-[#526E85]">Esta factura no tiene notas crédito o débito asociadas.</p>
            )}
          </div>
        )}

        {invoice && tab === "activity" && (
          <ol className="space-y-3 text-xs">
            {invoice.activity.length ? invoice.activity.map((event, index) => (
              <li key={`${event.type}-${index}`} className="flex gap-3 rounded-xl border border-[#EEF6FC] p-3">
                <span className={`mt-0.5 ${event.status === "failed" || event.status === "rejected" ? "text-[#9B2C3F]" : event.status === "sent" || event.status === "available" || event.status === "validated" ? "text-[#178C68]" : "text-[#8A5A12]"}`}>
                  {event.status === "failed" || event.status === "rejected" ? <XCircle size={16} /> : event.status === "sent" || event.status === "available" || event.status === "validated" ? <Check size={16} /> : <RefreshCw size={16} />}
                </span>
                <div>
                  <p className="font-bold text-[#102F4B]">{event.label} <StatusPill status={event.status} /></p>
                  {event.detail && <p className="mt-0.5 text-[#526E85]">{event.detail}</p>}
                  <p className="mt-0.5 text-[10px] text-[#6C8398]">{formatDate(event.at)}</p>
                </div>
              </li>
            )) : <p className="text-[#526E85]">Sin actividad registrada.</p>}
          </ol>
        )}
      </div>
    </Modal>

    {noteModal && invoice && (
      <NoteFormModal
        open
        companyId={companyId}
        noteType={noteModal.noteType}
        initialInvoiceId={invoice.id}
        initialAdjustment={noteModal.initialAdjustment}
        onClose={() => setNoteModal(null)}
        onSuccess={() => { detail.refetch(); }}
        onOpenNoteDetail={(id) => { setNoteModal(null); setOpenNoteId(id); }}
      />
    )}

    {openNoteId && (
      <NoteDetailModal
        noteId={openNoteId}
        companyId={companyId}
        canWrite={canWrite}
        onClose={() => setOpenNoteId("")}
      />
    )}

    {receivable && (
      <RegisterPaymentModal
        open={payModalOpen}
        companyId={companyId}
        account={receivable as ReceivableAccount}
        onClose={() => setPayModalOpen(false)}
        onSuccess={() => {
          void receivableQuery.refetch();
          void detail.refetch();
        }}
      />
    )}
  </>
  );
}
