import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const source = await readFile(new URL("../src/pages/portal/kardexContract.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { validKardexResponse } = await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);

test("requiere todos los agregados decimales del servidor incluso sin movimientos", () => {
  const response = { results: [], count: 0, opening_balance: "5.000", total_entries: "2.000", total_exits: "1.000", closing_balance: "6.000", current_balance: "8.000" };
  assert.equal(validKardexResponse(response), true);
  assert.equal(validKardexResponse({ results: [], count: 0 }), false);
  assert.equal(validKardexResponse({ ...response, total_entries: undefined }), false);
  assert.equal(validKardexResponse({ ...response, closing_balance: "NaN" }), false);
  assert.equal(validKardexResponse({ ...response, current_balance: 8 }), false);
  assert.equal(validKardexResponse({ ...response, count: -1 }), false);
});

test("rechaza líneas incompletas y fechas o cantidades malformadas", () => {
  const movement = { sequence: 3, movement_type: "in", status: "confirmed", reason: "Compra", confirmed_at: "2026-01-01T12:00:00Z", reversal_of: null, reference: "" };
  const line = { id: 1, variant: 2, location: 3, quantity: "1.000", signed_quantity: "1.000", balance_before: "0.000", balance_after: "1.000", movement };
  const data = { results: [line], count: 1, opening_balance: "0.000", total_entries: "1.000", total_exits: "0.000", closing_balance: "1.000", current_balance: "1.000" };
  assert.equal(validKardexResponse(data), true);
  for (const invalid of [{ ...line, movement: null }, { ...line, balance_after: null }, { ...line, signed_quantity: "oops" }, { ...line, movement: { ...movement, confirmed_at: "inválida" } }]) {
    assert.equal(validKardexResponse({ ...data, results: [invalid] }), false);
  }
});
