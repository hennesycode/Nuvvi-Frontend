import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const source = await readFile(new URL("../src/pages/portal/stockValidation.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { validateStockDraft } = await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);
const line = { variant: "1", location: "2", quantity: "1.001" };

test("acepta líneas positivas distintas y requiere motivo", () => {
  assert.equal(validateStockDraft("Conteo", [line, { ...line, location: "3" }]), "");
  assert.match(validateStockDraft(" ", [line]), /motivo/);
});
test("rechaza duplicados, cantidades cero, negativas y precisión excesiva", () => {
  assert.match(validateStockDraft("Conteo", [line, line]), /repitas/);
  for (const quantity of ["0", "-1", "1.0001"]) assert.match(validateStockDraft("Conteo", [{ ...line, quantity }]), /cantidad/i);
});
