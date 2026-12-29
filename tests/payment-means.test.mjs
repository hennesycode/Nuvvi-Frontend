import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const source = await readFile(
  new URL("../src/utils/paymentMeans.ts", import.meta.url),
  "utf8",
);
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(js).toString("base64")}`;
const {
  isMeaningfulPaymentMeanLabel,
  resolvePaymentMeanName,
  normalizePaymentMeans,
  buildPaymentMeanOptions,
} = await import(moduleUrl);

test("rechaza etiquetas numéricas o placeholders genéricos", () => {
  assert.equal(isMeaningfulPaymentMeanLabel(""), false);
  assert.equal(isMeaningfulPaymentMeanLabel("47"), false);
  assert.equal(isMeaningfulPaymentMeanLabel("10"), false);
  assert.equal(isMeaningfulPaymentMeanLabel("Código 47"), false);
  assert.equal(isMeaningfulPaymentMeanLabel("Medio de pago 14"), false);
  assert.equal(isMeaningfulPaymentMeanLabel("Efectivo"), true);
  assert.equal(isMeaningfulPaymentMeanLabel("Transferencia débito bancaria"), true);
});

test("normaliza catálogo /payment-means sin duplicados ni labels numéricos", () => {
  const rows = [
    { id: 47, code: "47", name: "47" },
    { id: 10, code: "10", name: "Efectivo" },
    { id: 10, code: "10", name: "Efectivo duplicado" },
    { id: 42, code: "42", name: "Código 42" },
    { id: 48, code: "48", name: "" },
    { id: 49, code: "49", name: "Medio de pago 49" },
    { id: 20, code: "20", name_means_payment: "Cheque" },
    { id: 999, code: "999", name: "999" },
  ];
  const normalized = normalizePaymentMeans(rows);
  assert.deepEqual(
    normalized.map((r) => r.id),
    [10, 47, 49, 48, 42, 20],
  );
  assert.equal(normalized[0].name, "Efectivo");
  assert.equal(normalized[1].name, "Transferencia débito bancaria");
  assert.equal(normalized[2].name, "Tarjeta débito");
  assert.equal(normalized[3].name, "Tarjeta de crédito");
  assert.equal(normalized[4].name, "Consignación bancaria");
  assert.equal(normalized[5].name, "Cheque");
});

test("buildPaymentMeanOptions expone value entero, label legible y keywords con código", () => {
  const options = buildPaymentMeanOptions([
    { id: 47, code: "47", name: "47" },
    { id: 10, code: "10", name: "10" },
  ]);
  assert.equal(options.length, 2);
  assert.equal(options[0].value, "10");
  assert.equal(options[0].label, "Efectivo");
  assert.equal(options[0].sublabel, undefined);
  assert.match(options[0].keywords, /10/);
  assert.equal(options[1].value, "47");
  assert.equal(options[1].label, "Transferencia débito bancaria");
  assert.equal(options[1].sublabel, undefined);
  assert.equal(resolvePaymentMeanName(47, "47"), "Transferencia débito bancaria");
});
