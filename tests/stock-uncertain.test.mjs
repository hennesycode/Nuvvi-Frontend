import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const source = await readFile(new URL("../src/pages/portal/stockUncertain.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { readStockMarker, writeStockMarker, clearStockMarker, stockMarkerKey } = await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);
const makeStorage = () => {
  const map = new Map();
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: (key) => map.delete(key) };
};

test("el bloqueo sobrevive a lecturas sucesivas y aísla empresas", () => {
  const storage = makeStorage();
  writeStockMarker(storage, "a", { kind: "draft", idempotencyKey: "stable-key" });
  assert.deepEqual(readStockMarker(storage, "a"), { kind: "draft", idempotencyKey: "stable-key" });
  assert.equal(readStockMarker(storage, "b"), null);
  assert.throws(() => writeStockMarker(storage, "a", { kind: "draft", idempotencyKey: "another-key" }), /pendiente/);
  clearStockMarker(storage, "a");
  assert.equal(readStockMarker(storage, "a"), null);
});
test("datos dañados y almacenamiento fallido no desbloquean", () => {
  const storage = makeStorage();
  storage.setItem(stockMarkerKey("a"), "{");
  assert.deepEqual(readStockMarker(storage, "a"), { kind: "draft" });
  assert.throws(() => writeStockMarker({ ...storage, setItem() { throw Error("denegado"); } }, "b", { kind: "draft" }), /denegado/);
});
