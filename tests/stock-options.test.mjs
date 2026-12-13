import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
const source = await readFile(new URL("../src/pages/portal/stockOptions.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { activeStockLocations } = await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);

test("excluye ubicaciones inactivas y almacenes inactivos solo de nuevas operaciones", () => {
  const locations = [{ id: 1, is_active: true, warehouse: 1 }, { id: 2, is_active: false, warehouse: 1 }, { id: 3, is_active: true, warehouse: 2 }];
  assert.deepEqual(activeStockLocations(locations, [{ id: 1, is_active: true }, { id: 2, is_active: false }]), [locations[0]]);
  assert.equal(locations.length, 3);
});
