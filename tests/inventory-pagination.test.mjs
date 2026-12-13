import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const source = await readFile(new URL("../src/pages/portal/inventoryPagination.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { loadInventoryPages } = await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);

test("collects all selector pages in order without following next URLs", async () => {
  const calls = [];
  const result = await loadInventoryPages(async (page) => {
    calls.push(page);
    return { count: 201, previous: page > 1 ? "previous" : null, next: page < 3 ? "https://untrusted.example/" : null, results: [page] };
  });
  assert.deepEqual(calls, [1, 2, 3]);
  assert.deepEqual(result, [1, 2, 3]);
});

test("does not return incomplete options when a page fails", async () => {
  await assert.rejects(loadInventoryPages(async (page) => {
    if (page === 2) throw new Error("network");
    return { count: 2, previous: null, next: "next", results: [1] };
  }), /network/);
});

test("rejects malformed pages that cannot make progress", async () => {
  await assert.rejects(loadInventoryPages(async () => ({ count: 1, previous: null, next: "next", results: [] })), /inválida/);
});
