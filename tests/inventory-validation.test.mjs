import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const source = await readFile(new URL("../src/pages/portal/inventoryValidation.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const {
  validAttributeValues,
  prepareAttributeValues,
  availableChoices,
  inventoryNeedsInitialization,
  normalizeInventoryCode,
  codeError,
  nameError,
  attributeCodeError,
  attributeCodeFromName,
  skuPrefixError,
  lowStockThresholdError,
  attributeValuesError,
  inventoryApiError,
} = await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);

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

test("normalizes codes the same way as the API", () => {
  assert.equal(normalizeInventoryCode("  bod 01 ", "warehouse"), "BOD-01");
  assert.equal(normalizeInventoryCode("pas 1 a", "location"), "PAS-1-A");
  assert.equal(normalizeInventoryCode("", "location"), "");
});

test("validates names, codes, prefixes and thresholds with clear messages", () => {
  assert.match(nameError("A"), /al menos 2/);
  assert.equal(nameError("Aseo"), null);
  assert.match(codeError("A/B", "warehouse"), /guion/);
  assert.equal(codeError("BOD-01", "warehouse"), null);
  assert.match(codeError("", "location", true), /obligatorio/);
  assert.equal(codeError("", "warehouse"), null);
  assert.match(attributeCodeError("Color/E2E"), /minúsculas/);
  assert.equal(attributeCodeError("color-e2e"), null);
  assert.equal(attributeCodeFromName("Talla / Tamaño"), "talla-tamano");
  assert.match(skuPrefixError("P"), /2 a 10/);
  assert.equal(skuPrefixError("PRD"), null);
  assert.match(lowStockThresholdError("-1"), /negativo/);
  assert.equal(lowStockThresholdError("5.000"), null);
});

test("reports the first attribute value problem", () => {
  assert.match(attributeValuesError([]), /al menos un valor/);
  assert.match(attributeValuesError([{ value: "Rojo" }, { value: "rojo" }]), /repetido/);
  assert.match(attributeValuesError([{ value: "Rojo", color_hex: "#12345" }]), /hexadecimal/);
  assert.equal(attributeValuesError([{ value: "Rojo", color_hex: "#FF0000" }]), null);
});

test("extracts readable API error messages", () => {
  assert.equal(inventoryApiError({ name: ["Ya existe."] }), "name: Ya existe.");
  assert.equal(inventoryApiError({ detail: "Sin permiso." }), "Sin permiso.");
  assert.equal(inventoryApiError("Error simple"), "Error simple");
});
