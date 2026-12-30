import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");

function readSrc(relPath) {
  return fs.readFileSync(path.join(root, relPath), "utf8");
}

test("posLabels covers all raw English statuses with Spanish labels", () => {
  const src = readSrc("src/utils/posLabels.ts");
  const expectedMappings = [
    ['accepted', 'Aceptada'],
    ['processing', 'Procesando'],
    ['uncertain', 'Por conciliar'],
    ['rejected', 'Rechazada'],
    ['pending', 'Pendiente'],
    ['paid', 'Pagado'],
    ['partial', 'Mixto / Parcial'],
    ['credit', 'A crédito'],
    ['confirmed', 'Confirmada'],
    ['deducted', 'Descontado'],
    ['returned', 'Reingresado'],
    ['completed', 'Entregado'],
    ['completed', 'Reintegrado'],
  ];
  for (const [key, label] of expectedMappings) {
    assert.match(src, new RegExp(`${key}:\\s*\\{\\s*label:\\s*"${label}"`), `Missing mapping ${key} -> ${label}`);
  }
  assert.doesNotMatch(src, /MATIAS/i);
});

test("formatNoteReasonLabel prevents empty '1 · ' labels", () => {
  const src = readSrc("src/utils/posLabels.ts");
  assert.match(src, /Devolución parcial de los bienes/);
  assert.match(src, /Anulación de factura electrónica/);
  assert.match(src, /if \(cleanCode && cleanName\) return `\$\{cleanCode\} · \$\{cleanName\}`;/);

  const notesPage = readSrc("src/pages/portal/NotesPage.tsx");
  const noteForm = readSrc("src/pages/portal/billing/NoteFormModal.tsx");
  assert.match(notesPage, /formatNoteReasonLabel/);
  assert.match(noteForm, /formatNoteReasonLabel/);
  assert.doesNotMatch(notesPage, /\{r\.code\} · \{r\.name\}/);
  assert.doesNotMatch(noteForm, /\{r\.code\} · \{r\.name\}/);
});

test("invalidatePosAndReceivables refreshes shifts, cash, history, returns, and receivables together", () => {
  const invSrc = readSrc("src/utils/queryInvalidation.ts");
  for (const key of [
    "pos-shifts",
    "pos-shift-detail",
    "pos-control-center",
    "pos-reports",
    "pos-sales-history",
    "pos-terminal-context",
    "pos-returns",
    "receivables-summary",
    "receivables-accounts",
    "receivables-detail",
    "receivables-by-invoice",
    "invoices",
  ]) {
    assert.ok(invSrc.includes(`"${key}"`), `Missing invalidation key: ${key}`);
  }

  for (const file of [
    "src/components/receivables/RegisterPaymentModal.tsx",
    "src/components/receivables/ReceivableDetailModal.tsx",
    "src/pages/portal/PosReturnsPage.tsx",
    "src/pages/portal/PosSalesHistoryPage.tsx",
    "src/pages/portal/PosTerminalPage.tsx",
  ]) {
    assert.match(readSrc(file), /invalidatePosAndReceivables/, `${file} should call invalidatePosAndReceivables`);
  }
});

test("POS create return modal uses resolveFiscalFeedback instead of unconditional green toast", () => {
  const modal = readSrc("src/components/pos/PosCreateReturnModal.tsx");
  assert.match(modal, /resolveFiscalFeedback/);
  assert.doesNotMatch(modal, /inventoryToast\.success\(`Devolución \$\{res\.pos_return\.return_number\} registrada\.`\)/);
});

test("POS modals and pages use Spanish status helpers without raw status text", () => {
  assert.match(readSrc("src/components/pos/PosSaleDetailModal.tsx"), /getPosCommercialStatusMeta/);
  assert.match(readSrc("src/components/pos/PosSaleDetailModal.tsx"), /getPosPaymentStatusMeta/);
  assert.match(readSrc("src/components/pos/PosSaleDetailModal.tsx"), /getPosInventoryStatusMeta/);
  assert.match(readSrc("src/components/pos/PosSaleDetailModal.tsx"), /getPosDeliveryStatusMeta/);
  assert.match(readSrc("src/components/pos/PosSaleResultModal.tsx"), /getPosFiscalStatusMeta/);
  assert.match(readSrc("src/pages/portal/PosReturnsPage.tsx"), /getPosRefundStatusMeta/);
  assert.match(readSrc("src/pages/portal/PosReturnsPage.tsx"), /getPosInventoryStatusMeta/);
  assert.match(readSrc("src/pages/portal/PosSalesHistoryPage.tsx"), /getPosPaymentStatusMeta/);
  assert.doesNotMatch(readSrc("src/pages/portal/PosReturnsPage.tsx"), /\{ret\.refund_status\}/);
  assert.doesNotMatch(readSrc("src/pages/portal/PosReturnsPage.tsx"), /\{ret\.inventory_status\}/);
  assert.doesNotMatch(readSrc("src/components/pos/PosSaleResultModal.tsx"), /\{sale\.fiscal_status\}/);
});
