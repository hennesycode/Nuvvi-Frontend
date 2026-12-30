export type ReceivableStatus = "pending" | "partial" | "paid" | "overdue" | "cancelled";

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
