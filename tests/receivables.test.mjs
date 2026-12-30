import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");

test("RegisterPaymentModal enforces positive amount, overpayment guard, and idempotency key", () => {
  const src = fs.readFileSync(path.join(root, "src/components/receivables/RegisterPaymentModal.tsx"), "utf8");
  assert.match(src, /numericAmount <= 0/);
  assert.match(src, /numericAmount > balanceDue/);
  assert.match(src, /idempotency_key/);
  assert.match(src, /Saldo proyectado tras abono/);
  assert.doesNotMatch(src, /MATIAS/i);
});

test("ReceivableDetailModal and InvoiceDetailModal keep mixed-payment balance consistent and white-label", () => {
  const detailSrc = fs.readFileSync(path.join(root, "src/components/receivables/ReceivableDetailModal.tsx"), "utf8");
  const invSrc = fs.readFileSync(path.join(root, "src/pages/portal/billing/InvoiceDetailModal.tsx"), "utf8");
  const carteraSrc = fs.readFileSync(path.join(root, "src/pages/portal/CarteraPage.tsx"), "utf8");

  for (const [name, content] of [
    ["ReceivableDetailModal", detailSrc],
    ["InvoiceDetailModal", invSrc],
    ["CarteraPage", carteraSrc],
  ]) {
    assert.match(content, /initial_cash_paid/, `${name} debe mostrar contado inicial en pagos mixtos`);
    assert.doesNotMatch(content, /MATIAS/i, `${name} debe mantener marca blanca`);
  }
  assert.match(detailSrc, /Confirmar reverso de pago/);
  assert.match(detailSrc, /Comprobante/);
  assert.match(invSrc, /Registrar abono/);
});

test("AdjustmentNotesPage preloads source_id from SupportDocumentsPage navigation", () => {
  const naSrc = fs.readFileSync(path.join(root, "src/pages/portal/AdjustmentNotesPage.tsx"), "utf8");
  assert.match(naSrc, /useSearchParams/);
  assert.match(naSrc, /source_id/);
  assert.match(naSrc, /selectedSourceDoc/);
});
