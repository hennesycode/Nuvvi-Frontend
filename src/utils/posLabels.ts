export type StatusMeta = {
  label: string;
  cls: string;
};

const NEUTRAL_PILL = "bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]";
const SUCCESS_PILL = "bg-[#F2FBF8] text-[#13795B] border-[#BCE2D5]";
const INFO_PILL = "bg-[#EFF6FC] text-[#1D74C5] border-[#BFDBFE]";
const WARNING_PILL = "bg-[#FFFBEB] text-[#9A6700] border-[#F2D091]";
const DANGER_PILL = "bg-[#FFF5F6] text-[#C8374B] border-[#F5C6CD]";

export const POS_FISCAL_STATUS_META: Record<string, StatusMeta> = {
  accepted: { label: "Aceptada", cls: SUCCESS_PILL },
  validated: { label: "Validada", cls: SUCCESS_PILL },
  processing: { label: "Procesando", cls: INFO_PILL },
  sending: { label: "Enviando", cls: INFO_PILL },
  prepared: { label: "Preparada", cls: INFO_PILL },
  uncertain: { label: "Por conciliar", cls: WARNING_PILL },
  rejected: { label: "Rechazada", cls: DANGER_PILL },
  pending: { label: "Pendiente", cls: NEUTRAL_PILL },
  draft: { label: "Borrador", cls: NEUTRAL_PILL },
};

export const POS_PAYMENT_STATUS_META: Record<string, StatusMeta> = {
  paid: { label: "Pagado", cls: SUCCESS_PILL },
  partial: { label: "Mixto / Parcial", cls: INFO_PILL },
  credit: { label: "A crédito", cls: WARNING_PILL },
  unpaid: { label: "Pendiente", cls: WARNING_PILL },
  reversed: { label: "Reversado", cls: DANGER_PILL },
};

export const POS_COMMERCIAL_STATUS_META: Record<string, StatusMeta> = {
  confirmed: { label: "Confirmada", cls: SUCCESS_PILL },
  draft: { label: "Borrador", cls: NEUTRAL_PILL },
  suspended: { label: "Suspendida", cls: WARNING_PILL },
  discarded: { label: "Descartada", cls: DANGER_PILL },
  cancelled: { label: "Anulada", cls: DANGER_PILL },
};

export const POS_INVENTORY_STATUS_META: Record<string, StatusMeta> = {
  deducted: { label: "Descontado", cls: SUCCESS_PILL },
  returned: { label: "Reingresado", cls: SUCCESS_PILL },
  reserved: { label: "Reservado", cls: INFO_PILL },
  pending: { label: "Pendiente", cls: WARNING_PILL },
  none: { label: "Sin movimiento", cls: NEUTRAL_PILL },
  reversed: { label: "Reversado", cls: DANGER_PILL },
};

export const POS_DELIVERY_STATUS_META: Record<string, StatusMeta> = {
  completed: { label: "Entregado", cls: SUCCESS_PILL },
  pending: { label: "Pendiente", cls: WARNING_PILL },
  none: { label: "No aplica", cls: NEUTRAL_PILL },
};

export const POS_REFUND_STATUS_META: Record<string, StatusMeta> = {
  completed: { label: "Reintegrado", cls: SUCCESS_PILL },
  pending: { label: "Pendiente", cls: WARNING_PILL },
  none: { label: "No aplica", cls: NEUTRAL_PILL },
};

function lookup(map: Record<string, StatusMeta>, status?: string | null, fallback = "Pendiente"): StatusMeta {
  const key = String(status || "").trim().toLowerCase();
  if (!key) return { label: fallback, cls: NEUTRAL_PILL };
  return map[key] || { label: fallback, cls: NEUTRAL_PILL };
}

export const getPosFiscalStatusMeta = (status?: string | null): StatusMeta =>
  lookup(POS_FISCAL_STATUS_META, status, "Pendiente");

export const getPosPaymentStatusMeta = (status?: string | null): StatusMeta =>
  lookup(POS_PAYMENT_STATUS_META, status, "Pendiente");

export const getPosCommercialStatusMeta = (status?: string | null): StatusMeta =>
  lookup(POS_COMMERCIAL_STATUS_META, status, "Confirmada");

export const getPosInventoryStatusMeta = (status?: string | null): StatusMeta =>
  lookup(POS_INVENTORY_STATUS_META, status, "Pendiente");

export const getPosDeliveryStatusMeta = (status?: string | null): StatusMeta =>
  lookup(POS_DELIVERY_STATUS_META, status, "Pendiente");

export const getPosRefundStatusMeta = (status?: string | null): StatusMeta =>
  lookup(POS_REFUND_STATUS_META, status, "No aplica");

const CREDIT_NOTE_REASON_FALLBACK: Record<string, string> = {
  "1": "Devolución parcial de los bienes y/o no aceptación parcial del servicio",
  "2": "Anulación de factura electrónica",
  "3": "Rebaja o descuento parcial o total",
  "4": "Ajuste de precio",
  "5": "Otros",
};

const DEBIT_NOTE_REASON_FALLBACK: Record<string, string> = {
  "1": "Intereses",
  "2": "Gastos por cobrar",
  "3": "Cambio del valor",
  "4": "Otros",
  "7": "Gastos por cobrar",
  "9": "Cambio del valor",
};

export function formatNoteReasonLabel(
  code?: string | null,
  name?: string | null,
  isCredit = true
): string {
  const cleanCode = String(code || "").trim();
  const cleanName =
    String(name || "").trim() ||
    (isCredit ? CREDIT_NOTE_REASON_FALLBACK[cleanCode] : DEBIT_NOTE_REASON_FALLBACK[cleanCode]) ||
    "";
  if (cleanCode && cleanName) return `${cleanCode} · ${cleanName}`;
  return cleanName || cleanCode || "Motivo sin especificar";
}
