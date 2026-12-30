import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, FileText, Loader2, PackageCheck, Plus, Search, Trash2 } from "lucide-react";
import apiClient from "@/api/client";
import { Modal } from "@/components/ui/Modal";
import { API_URL } from "@/config/env";
import { inventoryToast } from "../inventoryToast";
import { inventoryApiError } from "../inventoryValidation";
import { useDebouncedValue } from "../useInventoryAvailability";
import type { InvoiceRow } from "./billingTypes";
import { computeMoney, formatMoneyCOP } from "./money";
import { formatNoteReasonLabel } from "@/utils/posLabels";
import type { AdjustmentKind, ElectronicNoteRow, InvoiceCommercialSummary, NoteLineTax, NoteReasonOption, NoteType } from "./noteTypes";
import { EmissionProgressModal, EmissionResultModal, type EmissionState } from "./EmissionModals";

interface EditableNoteLine {
  key: string;
  source_line_id: string | null;
  variant_id: string | null;
  product_id: string | null;
  product_name: string;
  variant_sku: string;
  description: string;
  unit_id: string;
  unit_code: string;
  unit_name: string;
  original_quantity: number;
  available_quantity: number;
  quantity: string;
  unit_price: string;
  price_includes_tax: boolean;
  taxes: NoteLineTax[];
  selected: boolean;
}

const CREDIT_REASONS_DEFAULT: NoteReasonOption[] = [
  { id: "1", code: "1", name: "Devolución parcial de los bienes y/o no aceptación parcial del servicio" },
  { id: "2", code: "2", name: "Anulación de factura electrónica" },
  { id: "3", code: "3", name: "Rebaja o descuento parcial o total" },
  { id: "4", code: "4", name: "Ajuste de precio" },
  { id: "5", code: "5", name: "Otros" },
];

const DEBIT_REASONS_DEFAULT: NoteReasonOption[] = [
  { id: "1", code: "1", name: "Intereses" },
  { id: "2", code: "2", name: "Gastos por cobrar" },
  { id: "3", code: "3", name: "Cambio del valor" },
  { id: "4", code: "4", name: "Otros" },
];

const fieldCls = "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]";
const btnSecondary = "rounded-xl border border-[#D9ECFA] bg-white px-4 py-2.5 text-sm font-bold text-[#246FC1] hover:bg-[#F8FCFF] disabled:opacity-40";
const btnPrimary = "rounded-xl bg-[#246FC1] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50";

export function NoteFormModal({
  open,
  companyId,
  noteType,
  initialInvoiceId = "",
  initialAdjustment,
  draftNote,
  onClose,
  onSuccess,
  onOpenNoteDetail,
}: {
  open: boolean;
  companyId: string;
  noteType: NoteType;
  initialInvoiceId?: string;
  initialAdjustment?: AdjustmentKind;
  draftNote?: ElectronicNoteRow | null;
  onClose: () => void;
  onSuccess?: () => void;
  onOpenNoteDetail?: (noteId: string) => void;
}) {
  const isCredit = noteType === "credit";
  const queryClient = useQueryClient();

  const [selectedInvoiceId, setSelectedInvoiceId] = useState(initialInvoiceId || draftNote?.source_invoice || "");
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const debouncedInvoiceSearch = useDebouncedValue(invoiceSearch, 300);

  const [adjustmentKind, setAdjustmentKind] = useState<AdjustmentKind>(
    initialAdjustment || draftNote?.adjustment_kind || (isCredit ? "return" : "debit_value"),
  );
  const [correctionCode, setCorrectionCode] = useState<string>(
    draftNote?.correction_code || (initialAdjustment === "full_cancellation" ? "2" : isCredit ? "1" : "3"),
  );
  const [notesText, setNotesText] = useState(draftNote?.notes || "");
  const [physicalReturn, setPhysicalReturn] = useState<boolean>(
    draftNote ? Boolean(draftNote.physical_return) : isCredit && initialAdjustment !== "discount" && initialAdjustment !== "price_adjustment",
  );
  const [locationId, setLocationId] = useState<string>(draftNote?.location ? String(draftNote.location) : "");
  const [lines, setLines] = useState<EditableNoteLine[]>([]);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Estado de emisión rápida
  const [emittingNoteId, setEmittingNoteId] = useState("");
  const [progressOpen, setProgressOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [emissionState, setEmissionState] = useState<EmissionState>({
    invoiceStatus: "prepared",
    attemptStatus: "queued",
    fiscalNumber: "",
    cufe: "",
    inventoryState: "",
    quotaState: "",
    lastError: "",
    rejectionReason: "",
    simulated: false,
  });
  const settledRef = useRef("");
  const submittedTotalRef = useRef(0);

  const invoiceListQuery = useQuery({
    queryKey: ["note-invoice-selector", companyId, debouncedInvoiceSearch],
    enabled: open && Boolean(companyId) && !selectedInvoiceId,
    queryFn: async () =>
      (
        await apiClient.get<{ results: InvoiceRow[] }>("/invoicing/invoices/", {
          params: { company_id: companyId, status: "validated", search: debouncedInvoiceSearch || undefined, page_size: 12 },
        })
      ).data,
  });

  const catalogsQuery = useQuery({
    queryKey: ["note-catalogs", companyId],
    enabled: open && Boolean(companyId),
    staleTime: 120_000,
    queryFn: async () =>
      (await apiClient.get<{ credit_reasons: NoteReasonOption[]; debit_reasons: NoteReasonOption[] }>("/invoicing/notes-catalogs/", { params: { company_id: companyId } })).data,
  });

  const contextQuery = useQuery({
    queryKey: ["invoice-notes-context", companyId, selectedInvoiceId],
    enabled: open && Boolean(companyId && selectedInvoiceId),
    queryFn: async () =>
      (
        await apiClient.get<{ summary: InvoiceCommercialSummary; notes: ElectronicNoteRow[] }>(
          `/invoicing/invoices/${selectedInvoiceId}/notes-context/`,
          { params: { company_id: companyId } },
        )
      ).data,
  });

  const locationsQuery = useQuery({
    queryKey: ["note-locations", companyId],
    enabled: open && Boolean(companyId) && isCredit,
    staleTime: 60_000,
    queryFn: async () =>
      (await apiClient.get<{ results?: Array<{ id: number; name: string; warehouse_name?: string }> }>("/inventory/locations/", { params: { company_id: companyId, is_active: true, page_size: 50 } })).data,
  });

  const emissionQuery = useQuery({
    queryKey: ["note-emission", companyId, emittingNoteId],
    enabled: Boolean(companyId && emittingNoteId && progressOpen),
    queryFn: async () =>
      (await apiClient.get<Record<string, any>>(`/invoicing/notes/${emittingNoteId}/emission/`, { params: { company_id: companyId } })).data,
    refetchInterval: (q) => {
      const data = q.state.data as Record<string, any> | undefined;
      if (!data) return 700;
      const terminal = ["validated", "rejected", "uncertain", "failed"].includes(data.attempt?.status) || ["validated", "rejected", "uncertain"].includes(data.note_status);
      return terminal ? false : 700;
    },
  });

  const noteDocsQuery = useQuery({
    queryKey: ["note-documents-inline", companyId, emittingNoteId],
    enabled: Boolean(companyId && emittingNoteId && emissionState.invoiceStatus === "validated" && !emissionState.simulated),
    queryFn: async () =>
      (await apiClient.get<{ documents: Record<string, any>[]; availability: Record<string, any> }>(`/invoicing/notes/${emittingNoteId}/documents/`, { params: { company_id: companyId } })).data,
    refetchInterval: (q) => {
      const pdf = q.state.data?.availability?.pdf;
      if (pdf?.available || pdf?.status === "missing" || pdf?.status === "failed") return false;
      return 800;
    },
  });

  const notePdfDoc = noteDocsQuery.data?.documents?.find((d) => d.document_type === "pdf" && d.status === "available");
  const cleanApiBase = API_URL.replace(/\/+$/, "");
  const notePdfPath = notePdfDoc?.signed_path ? (cleanApiBase.endsWith("/api") && notePdfDoc.signed_path.startsWith("/api/") ? notePdfDoc.signed_path.slice(4) : notePdfDoc.signed_path) : "";
  const notePdfUrl = notePdfPath ? `${cleanApiBase}${notePdfPath}` : undefined;

  useEffect(() => {
    const data = emissionQuery.data as Record<string, any> | undefined;
    if (!data) return;
    const next: EmissionState = {
      invoiceStatus: data.note_status || "",
      attemptStatus: data.attempt?.status || "",
      fiscalNumber: data.fiscal_number || data.attempt?.fiscal_number || "",
      cufe: data.cude || "",
      inventoryState: data.inventory_state || "",
      quotaState: data.quota_state || "",
      lastError: data.last_error || "",
      rejectionReason: data.rejection_reason || data.attempt?.message || "",
      simulated: Boolean(data.attempt?.simulated),
      validatedAt: data.validated_at,
    };
    setEmissionState(next);
    if (data.total != null && Number(data.total) > 0) {
      submittedTotalRef.current = Number(data.total);
    }
    const terminal = ["validated", "rejected", "uncertain", "failed"].includes(next.attemptStatus) || ["validated", "rejected", "uncertain"].includes(next.invoiceStatus);
    if (!terminal) return;
    setProgressOpen(false);
    setResultOpen(true);
    if (settledRef.current === emittingNoteId) return;
    settledRef.current = emittingNoteId;
    queryClient.invalidateQueries({ queryKey: ["notes", companyId] });
    queryClient.invalidateQueries({ queryKey: ["note-summary", companyId] });
    queryClient.invalidateQueries({ queryKey: ["invoices", companyId] });
    queryClient.invalidateQueries({ queryKey: ["invoice-notes-context", companyId, selectedInvoiceId] });
    onSuccess?.();
  }, [emissionQuery.data, emittingNoteId, companyId, selectedInvoiceId, queryClient, onSuccess]);

  useEffect(() => {
    if (!contextQuery.data?.summary) return;
    const sum = contextQuery.data.summary;
    if (draftNote?.lines?.length) {
      setLines(
        draftNote.lines.map((l, i) => ({
          key: `draft-${i}-${l.id}`,
          source_line_id: l.source_line_id,
          variant_id: null,
          product_id: null,
          product_name: l.product_name,
          variant_sku: l.variant_sku,
          description: l.description,
          unit_id: "70",
          unit_code: l.unit_code || "70",
          unit_name: l.unit_name || "Unidad",
          original_quantity: Number(l.quantity),
          available_quantity: Number(l.quantity),
          quantity: String(Number(l.quantity)),
          unit_price: String(Number(l.unit_price)),
          price_includes_tax: false,
          taxes: l.taxes || [],
          selected: true,
        })),
      );
      return;
    }

    if (isCredit) {
      setLines(
        sum.lines.map((l, idx) => ({
          key: `inv-${idx}-${l.line_id}`,
          source_line_id: l.line_id,
          variant_id: l.variant_id,
          product_id: l.product_id,
          product_name: l.product_name,
          variant_sku: l.variant_sku,
          description: l.description,
          unit_id: l.unit_id || "70",
          unit_code: l.unit_code || "70",
          unit_name: l.unit_name || "Unidad",
          original_quantity: Number(l.original_quantity),
          available_quantity: Number(l.available_quantity),
          quantity: String(Number(l.available_quantity) > 0 ? Number(l.available_quantity) : Number(l.original_quantity)),
          unit_price: String(Number(l.net_unit_price || l.unit_price)),
          price_includes_tax: false,
          taxes: l.taxes || [],
          selected: initialAdjustment === "full_cancellation" ? true : Number(l.available_quantity) > 0,
        })),
      );
    } else {
      // Hereda impuestos de la factura original únicamente si tenía impuestos; de lo contrario 0% (No responsable de IVA).
      const hasOriginalTax = sum.lines.some((l) => (l.taxes || []).some((t) => Number(t.rate) > 0));
      const inheritedTax = hasOriginalTax
        ? sum.lines.flatMap((l) => l.taxes || []).find((t) => Number(t.rate) > 0)
        : undefined;
      const defaultDebitTaxes: NoteLineTax[] = inheritedTax
        ? [{ ...inheritedTax }]
        : [];
      setLines([
        {
          key: `nd-${Date.now()}`,
          source_line_id: null,
          variant_id: null,
          product_id: null,
          product_name: "Cargo o diferencia de valor",
          variant_sku: "AJUSTE",
          description: "Ajuste positivo sobre factura",
          unit_id: "70",
          unit_code: "70",
          unit_name: "Unidad",
          original_quantity: 1,
          available_quantity: 1,
          quantity: "1",
          unit_price: "0",
          price_includes_tax: false,
          taxes: defaultDebitTaxes,
          selected: true,
        },
      ]);
    }
  }, [contextQuery.data, draftNote, isCredit, initialAdjustment]);

  const summary = contextQuery.data?.summary;

  useEffect(() => {
    const locs = locationsQuery.data?.results || [];
    if (!locs.length) return;
    const preferredId = summary?.location_id ? String(summary.location_id) : "";
    if (!locationId) {
      if (preferredId && locs.some((l) => String(l.id) === preferredId)) {
        setLocationId(preferredId);
      } else {
        setLocationId(String(locs[0].id));
      }
    }
  }, [locationsQuery.data, locationId, summary?.location_id]);

  const reasons = useMemo(() => {
    const raw = isCredit
      ? catalogsQuery.data?.credit_reasons || CREDIT_REASONS_DEFAULT
      : catalogsQuery.data?.debit_reasons || DEBIT_REASONS_DEFAULT;
    const seen = new Set<string>();
    return raw.filter((r) => {
      const key = `${String(r.code || "").trim()}::${String(r.name || "").trim().toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [isCredit, catalogsQuery.data?.credit_reasons, catalogsQuery.data?.debit_reasons]);

  const filteredReasons = useMemo(() => {
    if (!isCredit) return reasons;
    const allowedMap: Record<AdjustmentKind, string[]> = {
      full_cancellation: ["2"],
      return: ["1", "5"],
      discount: ["3", "5"],
      price_adjustment: ["4", "5"],
      debit_value: [],
    };
    const allowed = allowedMap[adjustmentKind] || [];
    const subset = reasons.filter((r) => allowed.includes(r.code));
    return subset.length > 0 ? subset : reasons;
  }, [isCredit, reasons, adjustmentKind]);

  const activeLines = useMemo(() => lines.filter((l) => l.selected && Number(l.quantity) > 0), [lines]);

  const moneyCalc = useMemo(() => {
    if (!activeLines.length) return null;
    try {
      return computeMoney(
        activeLines.map((l) => ({
          quantity: l.quantity,
          unit_price: l.unit_price,
          price_includes_tax: l.price_includes_tax,
          taxes: l.taxes.map((t) => ({ tax_id: t.tax_id, code: t.code, name: t.name, kind: t.kind, rate: t.rate })),
        })),
      );
    } catch {
      return null;
    }
  }, [activeLines]);

  const validationError = useMemo(() => {
    if (!selectedInvoiceId || !summary) return "";
    if (lines.filter((l) => l.selected).length === 0) {
      return "Selecciona al menos un producto o concepto para ajustar.";
    }
    for (const l of lines.filter((x) => x.selected)) {
      const qty = Number(l.quantity);
      const price = Number(l.unit_price);
      if (Number.isNaN(qty) || qty <= 0) {
        return `La cantidad de «${l.product_name}» debe ser mayor a cero.`;
      }
      if (isCredit && (physicalReturn || adjustmentKind === "return" || adjustmentKind === "full_cancellation") && qty > l.available_quantity + 0.0001) {
        return `La cantidad de «${l.product_name}» (${qty}) supera el saldo disponible (${l.available_quantity}).`;
      }
      if (Number.isNaN(price) || price <= 0) {
        return `El valor unitario de «${l.product_name}» debe ser mayor a cero.`;
      }
    }
    if (!moneyCalc || moneyCalc.total <= 0) {
      return "El total de la nota debe ser mayor a cero.";
    }
    if (isCredit && moneyCalc.total > Number(summary.available_credit_amount) + 0.05) {
      return `El total (${formatMoneyCOP(moneyCalc.total)}) supera el saldo disponible por acreditar (${formatMoneyCOP(summary.available_credit_amount)}).`;
    }
    if (isCredit && physicalReturn && !locationId) {
      return "Selecciona la bodega o ubicación donde ingresará la devolución física.";
    }
    return "";
  }, [selectedInvoiceId, summary, lines, isCredit, physicalReturn, adjustmentKind, moneyCalc, locationId]);

  const switchAdjustment = (kind: AdjustmentKind) => {
    setAdjustmentKind(kind);
    const priceByLineId = new Map((summary?.lines || []).map((sl) => [sl.line_id, String(Number(sl.net_unit_price || sl.unit_price))]));
    if (kind === "full_cancellation") {
      setCorrectionCode("2");
      setLines((prev) =>
        prev.map((l) => ({
          ...l,
          selected: true,
          quantity: String(l.available_quantity || l.original_quantity),
          unit_price: (l.source_line_id && priceByLineId.get(l.source_line_id)) || l.unit_price,
        })),
      );
    } else if (kind === "return") {
      setCorrectionCode("1");
      setPhysicalReturn(true);
      setLines((prev) =>
        prev.map((l) => ({
          ...l,
          unit_price: (l.source_line_id && priceByLineId.get(l.source_line_id)) || l.unit_price,
        })),
      );
    } else if (kind === "discount") {
      setCorrectionCode("3");
      setPhysicalReturn(false);
    } else if (kind === "price_adjustment") {
      setCorrectionCode("4");
      setPhysicalReturn(false);
    }
  };

  const buildPayload = () => ({
    source_invoice_id: selectedInvoiceId,
    note_type: noteType,
    adjustment_kind: adjustmentKind,
    correction_code: correctionCode,
    correction_name: reasons.find((r) => r.code === correctionCode)?.name || "",
    notes: notesText,
    physical_return: isCredit && (adjustmentKind === "return" || adjustmentKind === "full_cancellation") ? physicalReturn : false,
    location_id: physicalReturn && locationId ? Number(locationId) : null,
    lines: activeLines.map((l) => ({
      source_line_id: l.source_line_id,
      variant_id: l.variant_id,
      product_id: l.product_id,
      product_name: l.product_name,
      variant_sku: l.variant_sku,
      description: l.description,
      unit_id: l.unit_id,
      unit_code: l.unit_code,
      unit_name: l.unit_name,
      quantity: l.quantity,
      unit_price: l.unit_price,
      price_includes_tax: l.price_includes_tax,
      taxes: l.taxes,
    })),
  });

  const handleSaveOrEmit = async (emitNow: boolean) => {
    setErrorMsg("");
    if (!selectedInvoiceId) {
      setErrorMsg("Selecciona primero la factura validada a ajustar.");
      return;
    }
    if (!activeLines.length || !moneyCalc || moneyCalc.total <= 0) {
      setErrorMsg("El total de la nota debe ser mayor a cero.");
      return;
    }
    if (isCredit && summary && moneyCalc.total > Number(summary.available_credit_amount) + 0.05) {
      setErrorMsg(`El total supera el saldo disponible por acreditar (${formatMoneyCOP(summary.available_credit_amount)}).`);
      return;
    }
    setBusy(true);
    try {
      const payload = buildPayload();
      const saved = draftNote
        ? (await apiClient.patch<ElectronicNoteRow>(`/invoicing/notes/${draftNote.id}/`, payload, { params: { company_id: companyId } })).data
        : (await apiClient.post<ElectronicNoteRow>("/invoicing/notes/", payload, { params: { company_id: companyId } })).data;

      queryClient.invalidateQueries({ queryKey: ["notes", companyId] });
      queryClient.invalidateQueries({ queryKey: ["note-summary", companyId] });

      if (!emitNow) {
        inventoryToast.success("Borrador guardado", `${saved.display_number} guardado sin emitir.`);
        onSuccess?.();
        onClose();
        return;
      }

      submittedTotalRef.current = Number(saved.total ?? moneyCalc?.total ?? 0);
      setEmittingNoteId(saved.id);
      setProgressOpen(true);
      await apiClient.post(`/invoicing/notes/${saved.id}/issue/`, {}, { params: { company_id: companyId } });
    } catch (err: any) {
      setProgressOpen(false);
      setErrorMsg(inventoryApiError(err?.response?.data) || "No se pudo procesar la nota electrónica.");
    } finally {
      setBusy(false);
    }
  };

  const reconcile = async () => {
    if (!emittingNoteId || reconciling) return;
    setReconciling(true);
    try {
      await apiClient.post(`/invoicing/notes/${emittingNoteId}/reconcile/`, {}, { params: { company_id: companyId } });
      await emissionQuery.refetch();
    } finally {
      setReconciling(false);
    }
  };

  const title = isCredit
    ? draftNote
      ? `Editar Nota Crédito ${draftNote.display_number}`
      : "Nueva Nota Crédito Electrónica"
    : draftNote
      ? `Editar Nota Débito ${draftNote.display_number}`
      : "Nueva Nota Débito Electrónica";

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={title}
        size="xl"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#6C8398]">
              {isCredit ? "Documento DIAN 91 · CUDE" : "Documento DIAN 92 · CUDE"}
            </span>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnSecondary} onClick={onClose}>Cancelar</button>
              {selectedInvoiceId && (
                <>
                  <button type="button" className={btnSecondary} disabled={busy || Boolean(validationError)} onClick={() => handleSaveOrEmit(false)}>
                    Guardar borrador
                  </button>
                  <button type="button" className={btnPrimary} disabled={busy || Boolean(validationError)} onClick={() => handleSaveOrEmit(true)}>
                    {busy ? <Loader2 size={15} className="mr-1 inline animate-spin" /> : null}
                    Emitir {isCredit ? "nota crédito" : "nota débito"}
                  </button>
                </>
              )}
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          {errorMsg && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] p-3 text-sm text-[#9B2C3F]">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!selectedInvoiceId ? (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-[#102F4B]">Selecciona la factura electrónica validada que deseas ajustar:</p>
              <div className="relative">
                <Search size={15} className="absolute left-3 top-3 text-[#6C8398]" />
                <input
                  value={invoiceSearch}
                  onChange={(e) => setInvoiceSearch(e.target.value)}
                  placeholder="Buscar por número (FEV...), cliente, NIT o CUFE..."
                  className={`${fieldCls} pl-9`}
                />
              </div>
              {invoiceListQuery.isLoading ? (
                <p className="py-6 text-center text-sm text-[#526E85]">Cargando facturas validadas...</p>
              ) : (
                <div className="max-h-80 divide-y divide-[#EEF6FC] overflow-y-auto rounded-2xl border border-[#D9ECFA]">
                  {(invoiceListQuery.data?.results || []).map((inv) => (
                    <button
                      key={inv.id}
                      type="button"
                      onClick={() => setSelectedInvoiceId(inv.id)}
                      className="flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-[#F8FCFF]"
                    >
                      <div>
                        <p className="text-sm font-bold text-[#102F4B]">
                          <FileText size={14} className="mr-1.5 inline text-[#246FC1]" />
                          {inv.display_number} · {inv.customer_name}
                        </p>
                        <p className="text-xs text-[#6C8398]">NIT/CC {inv.customer_dni}</p>
                      </div>
                      <span className="text-sm font-extrabold text-[#102F4B]">{formatMoneyCOP(inv.total)}</span>
                    </button>
                  ))}
                  {invoiceListQuery.data?.results?.length === 0 && (
                    <p className="p-6 text-center text-sm text-[#6C8398]">No hay facturas validadas que coincidan con tu búsqueda.</p>
                  )}
                </div>
              )}
            </div>
          ) : contextQuery.isLoading || !summary ? (
            <p className="py-8 text-center text-sm text-[#526E85]">Cargando historial fiscal y saldos disponibles...</p>
          ) : (
            <>
              <section className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#246FC1]">Factura original referenciada</p>
                    <p className="text-base font-extrabold text-[#102F4B]">{summary.fiscal_number}</p>
                  </div>
                  {!initialInvoiceId && !draftNote && (
                    <button type="button" className="text-xs font-bold text-[#246FC1] underline" onClick={() => setSelectedInvoiceId("")}>
                      Cambiar factura
                    </button>
                  )}
                </div>
                <div className="mt-3 grid gap-2 text-xs sm:grid-cols-4">
                  <div><span className="text-[#6C8398]">Total original:</span> <strong className="text-[#102F4B]">{formatMoneyCOP(summary.original_total)}</strong></div>
                  <div><span className="text-[#6C8398]">NC acumuladas:</span> <strong className="text-[#9B2C3F]">{formatMoneyCOP(summary.validated_credit_total)}</strong></div>
                  <div><span className="text-[#6C8398]">ND acumuladas:</span> <strong className="text-[#178C68]">{formatMoneyCOP(summary.validated_debit_total)}</strong></div>
                  <div><span className="text-[#6C8398]">Disponible acreditar:</span> <strong className="text-[#246FC1]">{formatMoneyCOP(summary.available_credit_amount)}</strong></div>
                </div>
              </section>

              <section className="grid gap-3 sm:grid-cols-2">
                {isCredit && (
                  <div className="sm:col-span-2">
                    <p className="mb-1.5 text-xs font-bold text-[#39566F]">Tipo de ajuste</p>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { id: "full_cancellation" as AdjustmentKind, label: "Anulación total", disabled: !summary.can_full_cancel },
                        { id: "return" as AdjustmentKind, label: "Devolución parcial / total", disabled: false },
                        { id: "discount" as AdjustmentKind, label: "Descuento posterior", disabled: false },
                        { id: "price_adjustment" as AdjustmentKind, label: "Ajuste de precio", disabled: false },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={opt.disabled}
                          onClick={() => switchAdjustment(opt.id)}
                          className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                            adjustmentKind === opt.id
                              ? "border-[#246FC1] bg-[#E8F0FE] text-[#246FC1]"
                              : "border-[#D9ECFA] bg-white text-[#39566F] hover:bg-[#F8FCFF]"
                          } disabled:cursor-not-allowed disabled:opacity-40`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {!summary.can_full_cancel && (
                      <p className="mt-1 text-[11px] text-[#8A5A12]">Anulación total deshabilitada porque la factura ya tiene notas previas; usa ajuste parcial.</p>
                    )}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#39566F]">Motivo oficial DIAN</label>
                  <select
                    value={correctionCode}
                    disabled={adjustmentKind === "full_cancellation"}
                    onChange={(e) => setCorrectionCode(e.target.value)}
                    className={`${fieldCls} disabled:cursor-not-allowed disabled:bg-[#F3F8FD] disabled:text-[#526E85]`}
                  >
                    {filteredReasons.map((r) => (
                      <option key={r.code} value={r.code}>{formatNoteReasonLabel(r.code, r.name, isCredit)}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#39566F]">Observaciones</label>
                  <input value={notesText} onChange={(e) => setNotesText(e.target.value)} placeholder="Detalle comercial o motivo del ajuste..." className={fieldCls} />
                </div>
              </section>

              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#39566F]">
                    {isCredit ? "Líneas a acreditar" : "Conceptos de cargo (Nota Débito)"}
                  </p>
                  {!isCredit && (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#246FC1]"
                      onClick={() =>
                        setLines((prev) => [
                          ...prev,
                          {
                            key: `nd-${Date.now()}`,
                            source_line_id: null,
                            variant_id: null,
                            product_id: null,
                            product_name: "Cargo adicional",
                            variant_sku: "CARGO",
                            description: "Cargo adicional",
                            unit_id: "70",
                            unit_code: "70",
                            unit_name: "Unidad",
                            original_quantity: 1,
                            available_quantity: 1,
                            quantity: "1",
                            unit_price: "0",
                            price_includes_tax: false,
                            taxes: [],
                            selected: true,
                          },
                        ])
                      }
                    >
                      <Plus size={14} /> Agregar concepto
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto rounded-2xl border border-[#D9ECFA]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FCFF] text-[10px] font-bold uppercase text-[#526E85]">
                      <tr>
                        <th className="p-2.5">Incluir</th>
                        <th className="p-2.5">Concepto / Producto</th>
                        {isCredit && <th className="p-2.5 text-right">Disp.</th>}
                        <th className="p-2.5 text-right">Cantidad</th>
                        <th className="p-2.5 text-right">Vr. Unitario</th>
                        <th className="p-2.5 text-right">IVA %</th>
                        {!isCredit && <th className="p-2.5" />}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF6FC]">
                      {lines.map((line) => (
                        <tr key={line.key} className="bg-white">
                          <td className="p-2.5">
                            <input
                              type="checkbox"
                              checked={line.selected}
                              disabled={adjustmentKind === "full_cancellation"}
                              onChange={(e) => setLines((prev) => prev.map((x) => (x.key === line.key ? { ...x, selected: e.target.checked } : x)))}
                            />
                          </td>
                          <td className="p-2.5">
                            {isCredit ? (
                              <span className="font-semibold text-[#102F4B]">{line.product_name}</span>
                            ) : (
                              <input
                                value={line.product_name}
                                onChange={(e) => setLines((prev) => prev.map((x) => (x.key === line.key ? { ...x, product_name: e.target.value } : x)))}
                                className="h-8 w-full rounded-lg border border-[#D9ECFA] bg-white px-2 text-xs font-semibold text-[#102F4B] focus:border-[#246FC1] focus:outline-none"
                              />
                            )}
                          </td>
                          {isCredit && <td className="p-2.5 text-right font-semibold text-[#526E85]">{line.available_quantity}</td>}
                          <td className="p-2.5 text-right">
                            <input
                              type="number"
                              step="1"
                              min="1"
                              max={isCredit && (physicalReturn || adjustmentKind === "return") ? line.available_quantity : undefined}
                              disabled={adjustmentKind === "full_cancellation"}
                              value={line.quantity}
                              onChange={(e) => setLines((prev) => prev.map((x) => (x.key === line.key ? { ...x, quantity: e.target.value } : x)))}
                              className="h-8 w-20 rounded-lg border border-[#D9ECFA] bg-white px-2 text-right text-xs font-semibold text-[#102F4B] focus:border-[#246FC1] focus:outline-none disabled:bg-[#F3F8FD] disabled:text-[#526E85]"
                            />
                          </td>
                          <td className="p-2.5 text-right">
                            <input
                              type="number"
                              step="100"
                              min="0"
                              disabled={adjustmentKind === "full_cancellation" || adjustmentKind === "return"}
                              value={line.unit_price}
                              onChange={(e) => setLines((prev) => prev.map((x) => (x.key === line.key ? { ...x, unit_price: e.target.value } : x)))}
                              className="h-8 w-28 rounded-lg border border-[#D9ECFA] bg-white px-2 text-right text-xs font-semibold text-[#102F4B] focus:border-[#246FC1] focus:outline-none disabled:bg-[#F3F8FD] disabled:text-[#526E85]"
                            />
                          </td>
                          <td className="p-2.5 text-right font-semibold text-[#39566F]">
                            {isCredit ? (
                              line.taxes.map((t) => `${Number(t.rate)}%`).join(", ") || "0%"
                            ) : (
                              <select
                                aria-label={`IVA para ${line.product_name}`}
                                value={line.taxes.length ? String(Number(line.taxes[0].rate || 0)) : "0"}
                                onChange={(e) => {
                                  const rateVal = Number(e.target.value);
                                  const nextTaxes: NoteLineTax[] =
                                    rateVal > 0
                                      ? [{ tax_id: "1", code: "01", name: `IVA ${rateVal}%`, kind: "percent", rate: String(rateVal) }]
                                      : [];
                                  setLines((prev) =>
                                    prev.map((x) => (x.key === line.key ? { ...x, taxes: nextTaxes } : x)),
                                  );
                                }}
                                className="h-8 rounded-lg border border-[#D9ECFA] bg-white px-2 text-xs font-semibold text-[#102F4B] focus:border-[#246FC1] focus:outline-none"
                              >
                                <option value="0">0% (Excluido)</option>
                                <option value="5">5% IVA</option>
                                <option value="19">19% IVA</option>
                              </select>
                            )}
                          </td>
                          {!isCredit && (
                            <td className="p-2.5 text-right">
                              {lines.length > 1 && (
                                <button type="button" onClick={() => setLines((prev) => prev.filter((x) => x.key !== line.key))} className="text-[#9B2C3F]">
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {isCredit && (adjustmentKind === "return" || adjustmentKind === "full_cancellation") && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3">
                    <label className="flex items-center gap-2 text-xs font-bold text-[#102F4B]">
                      <input type="checkbox" checked={physicalReturn} onChange={(e) => setPhysicalReturn(e.target.checked)} />
                      <PackageCheck size={15} className="text-[#178C68]" />
                      Registrar devolución física al inventario (entrada en Kardex tras validación DIAN)
                    </label>
                    {physicalReturn && (
                      <select value={locationId} onChange={(e) => setLocationId(e.target.value)} className="h-9 rounded-xl border border-[#D9ECFA] bg-white px-3 text-xs font-semibold text-[#102F4B]">
                        {(locationsQuery.data?.results || []).map((loc) => (
                          <option key={loc.id} value={loc.id}>{loc.warehouse_name ? `${loc.warehouse_name} · ` : ""}{loc.name}</option>
                        ))}
                      </select>
                    )}
                  </div>
                )}
              </section>

              {validationError && (
                <div role="alert" className="flex items-start gap-2 rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] p-3 text-xs font-semibold text-[#9B2C3F]">
                  <AlertCircle size={15} className="mt-0.5 shrink-0" />
                  <span>{validationError}</span>
                </div>
              )}

              <section className="rounded-2xl border border-[#102F4B] bg-[#102F4B] p-4 text-white">
                <div className="grid gap-2 text-xs sm:grid-cols-3">
                  <div><span className="text-[#9CC5F3]">Subtotal:</span> <strong className="ml-1 text-sm">{formatMoneyCOP(moneyCalc?.subtotal_net || 0)}</strong></div>
                  <div><span className="text-[#9CC5F3]">Impuestos:</span> <strong className="ml-1 text-sm">{formatMoneyCOP(moneyCalc?.tax_total || 0)}</strong></div>
                  <div className="sm:text-right">
                    <span className="text-[#9CC5F3]">TOTAL {isCredit ? "NOTA CRÉDITO" : "NOTA DÉBITO"}:</span>{" "}
                    <strong className="ml-1 text-lg font-extrabold">{formatMoneyCOP(moneyCalc?.total || 0)}</strong>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      </Modal>

      <EmissionProgressModal
        open={progressOpen}
        state={emissionState}
        onClose={() => setProgressOpen(false)}
        onReconcile={reconcile}
        reconciling={reconciling}
        documentType={isCredit ? "credit_note" : "debit_note"}
      />

      <EmissionResultModal
        open={resultOpen}
        state={emissionState}
        total={moneyCalc?.total || submittedTotalRef.current || 0}
        pdfUrl={notePdfUrl}
        documentsPending={Boolean(emissionState.invoiceStatus === "validated" && !emissionState.simulated && !notePdfUrl)}
        onClose={() => { setResultOpen(false); onClose(); }}
        onView={() => {
          setResultOpen(false);
          onClose();
          if (emittingNoteId) onOpenNoteDetail?.(emittingNoteId);
        }}
        onNew={() => { setResultOpen(false); setSelectedInvoiceId(""); }}
        onReconcile={reconcile}
        reconciling={reconciling}
        documentType={isCredit ? "credit_note" : "debit_note"}
      />
    </>
  );
}
