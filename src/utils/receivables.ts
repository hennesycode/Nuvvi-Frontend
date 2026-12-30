export type ReceivableStatus = "pending" | "partial" | "paid" | "overdue" | "cancelled";

export const BOGOTA_TIME_ZONE = "America/Bogota";

export function getBogotaTodayISO(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BOGOTA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value || "";
  const month = parts.find((p) => p.type === "month")?.value || "";
  const day = parts.find((p) => p.type === "day")?.value || "";
  return year && month && day ? `${year}-${month}-${day}` : "";
}

export function formatDateCO(value: string | null | undefined): string {
  const raw = String(value || "").trim();
  if (!raw) return "—";
  const isoDateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (isoDateOnly) {
    return `${isoDateOnly[3]}/${isoDateOnly[2]}/${isoDateOnly[1]}`;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: BOGOTA_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(parsed);
}

export function formatDateTimeCO(value: string | null | undefined): string {
  const raw = String(value || "").trim();
  if (!raw) return "—";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: BOGOTA_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

export function formatReceivablePaymentError(err: unknown): string {
  const axiosLike = err as {
    response?: { status?: number; data?: { detail?: unknown; errors?: Record<string, unknown> } };
    code?: string;
    message?: string;
  };
  if (!axiosLike?.response) {
    return "No pudimos conectar con el servidor para registrar el abono. Verifica tu conexión e intenta de nuevo; no se duplicará el pago.";
  }
  const data = axiosLike.response.data;
  if (typeof data?.detail === "string" && data.detail.trim()) {
    return data.detail.trim();
  }
  if (data?.errors && typeof data.errors === "object") {
    const first = Object.values(data.errors).flat()[0];
    if (typeof first === "string" && first.trim()) return first.trim();
  }
  const status = axiosLike.response.status;
  if (status === 403) return "Tu rol no tiene permisos para registrar abonos en esta empresa.";
  if (status === 409) return "El pago ya fue procesado o la factura no admite nuevos abonos.";
  return "Verifica los datos ingresados e intenta nuevamente.";
}

export function computeInvoiceEconomicSummary(input: {
  subtotal_gross?: string | number | null;
  line_discount_total?: string | number | null;
  global_discount_total?: string | number | null;
  subtotal_net?: string | number | null;
  tax_total?: string | number | null;
  total?: string | number | null;
}): {
  grossSubtotal: number;
  lineDiscount: number;
  globalDiscount: number;
  totalDiscount: number;
  netSubtotal: number;
  taxTotal: number;
  total: number;
} {
  const toNum = (v: string | number | null | undefined) => {
    const n = Number(v ?? 0);
    return Number.isFinite(n) ? n : 0;
  };
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const lineDiscount = round2(toNum(input.line_discount_total));
  const globalDiscount = round2(toNum(input.global_discount_total));
  const totalDiscount = round2(lineDiscount + globalDiscount);
  const netSubtotal = round2(toNum(input.subtotal_net));
  const rawGross = round2(toNum(input.subtotal_gross));
  const grossSubtotal = rawGross > 0 ? rawGross : round2(netSubtotal + totalDiscount);
  const taxTotal = round2(toNum(input.tax_total));
  const total = round2(toNum(input.total));
  return { grossSubtotal, lineDiscount, globalDiscount, totalDiscount, netSubtotal, taxTotal, total };
}

export function parseMoneyInput(raw: string): number {
  const cleaned = String(raw || "").replace(/\s/g, "").replace(",", ".");
  if (!cleaned) return NaN;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export function validateReceivablePayment(rawAmount: string, balanceDue: number, paymentDate: string): string {
  if (!String(rawAmount || "").trim()) return "Ingresa el valor del abono.";
  const amount = parseMoneyInput(rawAmount);
  if (!Number.isFinite(amount) || amount <= 0) return "El valor debe ser mayor a $ 0.";
  if (amount > balanceDue + 0.001) {
    return `No se permiten sobrepagos. Máximo disponible: $ ${balanceDue.toLocaleString("es-CO", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}.`;
  }
  if (!String(paymentDate || "").trim()) return "Selecciona la fecha de pago.";
  return "";
}

export function projectReceivablePayment(balanceDue: number, rawAmount: string): {
  amount: number;
  projectedBalance: number;
  willBePaid: boolean;
} {
  const amount = parseMoneyInput(rawAmount);
  const valid = Number.isFinite(amount) && amount > 0;
  const projectedBalance = valid ? Math.max(0, Math.round((balanceDue - amount) * 100) / 100) : balanceDue;
  const willBePaid = valid && projectedBalance <= 0.009;
  return { amount: valid ? amount : 0, projectedBalance, willBePaid };
}

export function getReceivableStatusMeta(status: ReceivableStatus) {
  switch (status) {
    case "paid":
      return { label: "Pagado", cls: "border-[#B7EBDC] bg-[#EBFBF5] text-[#178C68]" };
    case "partial":
      return { label: "Abonado parcialmente", cls: "border-[#C5DAF7] bg-[#E8F0FE] text-[#1D74C5]" };
    case "overdue":
      return { label: "Vencido", cls: "border-[#F5C6CD] bg-[#FFF5F6] text-[#9B2C3F]" };
    case "cancelled":
      return { label: "Anulado", cls: "border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]" };
    default:
      return { label: "Pendiente", cls: "border-[#F5D487] bg-[#FFF8E6] text-[#946200]" };
  }
}

export function summarizeMixedPayment(
  originalInvoiceTotal: string | number | undefined,
  initialCashPaid: string | number | undefined,
  creditPrincipal: string | number
): { isMixed: boolean; invoiceTotal: number; cashPaid: number; creditPrincipal: number } {
  const credit = Number(creditPrincipal || 0);
  const cash = Number(initialCashPaid || 0);
  const invoice = Number(originalInvoiceTotal ?? credit);
  return {
    isMixed: cash > 0,
    invoiceTotal: Number.isFinite(invoice) ? invoice : credit,
    cashPaid: Number.isFinite(cash) ? cash : 0,
    creditPrincipal: Number.isFinite(credit) ? credit : 0,
  };
}
