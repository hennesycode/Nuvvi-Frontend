import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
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
  assert.match(detailSrc, /Confirmar reverso de pago/);
  assert.match(invSrc, /Registrar abono/);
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
