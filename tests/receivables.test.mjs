import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  computeInvoiceEconomicSummary,
  formatDateCO,
  formatDateTimeCO,
  formatReceivablePaymentError,
  getBogotaTodayISO,
  getReceivableStatusMeta,
  projectReceivablePayment,
  summarizeMixedPayment,
  validateReceivablePayment,
} from "../src/utils/receivables.ts";

const root = path.resolve(import.meta.dirname, "..");

test("validateReceivablePayment blocks empty, zero, negative, overpayment, and missing date", () => {
  assert.match(validateReceivablePayment("", 70000, "2026-12-29"), /Ingresa/);
  assert.match(validateReceivablePayment("0", 70000, "2026-12-29"), /mayor a/);
  assert.match(validateReceivablePayment("-5000", 70000, "2026-12-29"), /mayor a/);
  assert.match(validateReceivablePayment("70000.01", 70000, "2026-12-29"), /sobrepagos/i);
  assert.match(validateReceivablePayment("20000", 70000, ""), /fecha/i);
  assert.equal(validateReceivablePayment("20000", 70000, "2026-12-29"), "");
  assert.equal(validateReceivablePayment("70000,00", 70000, "2026-12-29"), "");
});

test("projectReceivablePayment calculates partial and exact payoff accurately", () => {
  const partial = projectReceivablePayment(70000, "20000");
  assert.equal(partial.amount, 20000);
  assert.equal(partial.projectedBalance, 50000);
  assert.equal(partial.willBePaid, false);

  const paid = projectReceivablePayment(50000, "50000.00");
  assert.equal(paid.projectedBalance, 0);
  assert.equal(paid.willBePaid, true);
});

test("summarizeMixedPayment preserves original invoice total and cash without double discount", () => {
  const mixed = summarizeMixedPayment("100000.00", "30000.00", "70000.00");
  assert.equal(mixed.isMixed, true);
  assert.equal(mixed.invoiceTotal, 100000);
  assert.equal(mixed.cashPaid, 30000);
  assert.equal(mixed.creditPrincipal, 70000);

  const pureCredit = summarizeMixedPayment("100000.00", "0.00", "100000.00");
  assert.equal(pureCredit.isMixed, false);
  assert.equal(pureCredit.creditPrincipal, 100000);
});

test("getReceivableStatusMeta returns clean Spanish labels without provider names", () => {
  for (const [st, expected] of [
    ["pending", "Pendiente"],
    ["partial", "Abonado parcialmente"],
    ["paid", "Pagado"],
    ["overdue", "Vencido"],
    ["cancelled", "Anulado"],
  ]) {
    const meta = getReceivableStatusMeta(st);
    assert.equal(meta.label, expected);
    assert.doesNotMatch(meta.label, /MATIAS/i);
  }
});

test("UI modules enforce white-label copy, idempotency, mixed balance, and source_id preload", () => {
  const paySrc = fs.readFileSync(path.join(root, "src/components/receivables/RegisterPaymentModal.tsx"), "utf8");
  const detailSrc = fs.readFileSync(path.join(root, "src/components/receivables/ReceivableDetailModal.tsx"), "utf8");
  const invSrc = fs.readFileSync(path.join(root, "src/pages/portal/billing/InvoiceDetailModal.tsx"), "utf8");
  const carteraSrc = fs.readFileSync(path.join(root, "src/pages/portal/CarteraPage.tsx"), "utf8");
  const naSrc = fs.readFileSync(path.join(root, "src/pages/portal/AdjustmentNotesPage.tsx"), "utf8");

  assert.match(paySrc, /idempotency_key/);
  assert.match(paySrc, /getBogotaTodayISO/);
  assert.doesNotMatch(paySrc, /toISOString\(\)\.slice\(0, 10\)/);
  assert.match(detailSrc, /Confirmar reverso de pago/);
  assert.match(detailSrc, /formatDateCO/);
  assert.match(invSrc, /Registrar abono/);
  assert.match(invSrc, /computeInvoiceEconomicSummary/);
  assert.match(invSrc, /Subtotal bruto/);
  assert.match(invSrc, /Sincronizar en cartera/);
  assert.match(carteraSrc, /formatDateCO/);
  assert.match(carteraSrc, /Limpiar filtros/);
  assert.match(carteraSrc, /Reintentar/);
  assert.match(naSrc, /useSearchParams/);
  for (const [name, content] of [
    ["RegisterPaymentModal", paySrc],
    ["ReceivableDetailModal", detailSrc],
    ["InvoiceDetailModal", invSrc],
    ["CarteraPage", carteraSrc],
  ]) {
    assert.doesNotMatch(content, /MATIAS/i, `${name} debe mantener marca blanca`);
  }
});

test("Bogota timezone and es-CO date formatters avoid UTC day shift at 10:43 p.m.", () => {
  // 2026-12-30T03:43:00Z == 2026-12-29 22:43 America/Bogota
  const nightBogota = new Date("2026-12-30T03:43:00.000Z");
  assert.equal(getBogotaTodayISO(nightBogota), "2026-12-29");
  assert.equal(formatDateCO("2026-12-29"), "29/12/2026");
  assert.equal(formatDateCO("2026-12-30T03:43:00.000Z"), "29/12/2026");
  const dt = formatDateTimeCO("2026-12-30T03:43:00.000Z");
  assert.match(dt, /29\/12\/2026/);
  assert.match(dt, /10:43/);
  assert.equal(formatDateCO(""), "—");

  // Límites exactos 18:59 / 19:00 / 23:59 / 00:00 America/Bogota (UTC-5)
  assert.equal(getBogotaTodayISO(new Date("2026-12-29T23:59:00.000Z")), "2026-12-29");
  assert.equal(getBogotaTodayISO(new Date("2026-12-30T00:00:00.000Z")), "2026-12-29");
  assert.equal(getBogotaTodayISO(new Date("2026-12-30T04:59:59.000Z")), "2026-12-29");
  assert.equal(getBogotaTodayISO(new Date("2026-12-30T05:00:00.000Z")), "2026-12-30");
  assert.equal(formatDateCO("2026-12-30T00:00:00.000Z"), "29/12/2026");
  assert.equal(formatDateCO("2026-12-30T04:59:59.000Z"), "29/12/2026");
  assert.equal(formatDateCO("2026-12-30T05:00:00.000Z"), "30/12/2026");
});

test("computeInvoiceEconomicSummary reconciles FEV2 gross, discount, net, IVA and total", () => {
  const fev2 = computeInvoiceEconomicSummary({
    subtotal_gross: "30000.00",
    line_discount_total: "3000.00",
    global_discount_total: "0.00",
    subtotal_net: "27000.00",
    tax_total: "0.00",
    total: "27000.00",
  });
  assert.equal(fev2.grossSubtotal, 30000);
  assert.equal(fev2.totalDiscount, 3000);
  assert.equal(fev2.netSubtotal, 27000);
  assert.equal(fev2.taxTotal, 0);
  assert.equal(fev2.total, 27000);

  // Fallback si falta subtotal_gross
  const fallback = computeInvoiceEconomicSummary({
    line_discount_total: "2000.00",
    global_discount_total: "1000.00",
    subtotal_net: "27000.00",
    tax_total: "5130.00",
    total: "32130.00",
  });
  assert.equal(fallback.grossSubtotal, 30000);
  assert.equal(fallback.totalDiscount, 3000);
  assert.equal(fallback.total, 32130);
});

test("formatReceivablePaymentError explains network/CORS and API errors clearly", () => {
  assert.match(formatReceivablePaymentError(new Error("Network Error")), /conectar con el servidor/i);
  assert.equal(
    formatReceivablePaymentError({ response: { status: 400, data: { detail: "No se permiten sobrepagos." } } }),
    "No se permiten sobrepagos."
  );
  assert.match(formatReceivablePaymentError({ response: { status: 403, data: {} } }), /permisos/i);
  assert.match(formatReceivablePaymentError({ response: { status: 409, data: {} } }), /ya fue procesado/i);
});
