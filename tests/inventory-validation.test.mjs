import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const source = await readFile(new URL("../src/pages/portal/inventoryValidation.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { validAttributeValues, prepareAttributeValues, availableChoices, inventoryNeedsInitialization } = await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);

test("rejects empty, duplicate and malformed attribute values", () => {
  assert.equal(validAttributeValues([{ value: " " }]), false);
  assert.equal(validAttributeValues([{ value: "Rojo" }, { value: " rojo " }]), false);
  assert.equal(validAttributeValues([{ value: "Azul", color_hex: "#12345" }]), false);
  assert.equal(validAttributeValues([{ value: "Azul", color_hex: "#123abc" }]), true);
});

test("preserves persisted value identity and active state", () => {
  assert.deepEqual(prepareAttributeValues([{ id: 7, value: " Azul ", color_hex: "#123", is_active: false }]), [{ id: 7, value: "Azul", color_hex: "#123", is_active: false, sort_order: 0 }]);
});

test("excludes the current entity only when requested, not an unrelated warehouse with the same ID", () => {
  const warehouses = [{ id: 5, is_active: true }, { id: 9, is_active: false }];
  assert.deepEqual(availableChoices(warehouses).map((item) => item.id), [5]);
  assert.deepEqual(availableChoices(warehouses, 5), []);
});

test("detects first initialization and incomplete defaults", () => {
  assert.equal(inventoryNeedsInitialization({ initialized_at: null, default_warehouse: null, default_unit: null }), true);
  assert.equal(inventoryNeedsInitialization({ initialized_at: "2026-01-01", default_warehouse: 1, default_unit: null }), true);
  assert.equal(inventoryNeedsInitialization({ initialized_at: "2026-01-01", default_warehouse: 1, default_unit: 2 }), false);
});
