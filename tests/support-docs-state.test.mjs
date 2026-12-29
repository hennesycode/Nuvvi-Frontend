import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const source = await readFile(
  new URL("../src/utils/supportDocsState.ts", import.meta.url),
  "utf8",
);
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(js).toString("base64")}`;
const {
  getSupportDocStatus,
  canEditSupportRecord,
  canRetryEmitSupportRecord,
  canReconcileSupportRecord,
  isImmutableSupportRecord,
  isResolutionMissingError,
} = await import(moduleUrl);

test("habilita edición y reintento solo en borrador o rechazado (no en validado ni verificando)", () => {
  assert.equal(canEditSupportRecord("draft"), true);
  assert.equal(canEditSupportRecord("rejected"), true);
  assert.equal(canEditSupportRecord("validated"), false);
  assert.equal(canEditSupportRecord("verifying"), false);
  assert.equal(canEditSupportRecord("processing"), false);

  assert.equal(canRetryEmitSupportRecord("draft"), true);
  assert.equal(canRetryEmitSupportRecord("rejected"), true);
  assert.equal(canRetryEmitSupportRecord("validated"), false);
  assert.equal(canRetryEmitSupportRecord("verifying"), false);
});

test("habilita conciliación solo en verificando o procesando", () => {
  assert.equal(canReconcileSupportRecord("verifying"), true);
  assert.equal(canReconcileSupportRecord("processing"), true);
  assert.equal(canReconcileSupportRecord("rejected"), false);
  assert.equal(canReconcileSupportRecord("validated"), false);
  assert.equal(isImmutableSupportRecord("validated"), true);
  assert.equal(isImmutableSupportRecord("rejected"), false);
});

test("identifica errores de resolución faltante y estados comunes en español", () => {
  assert.equal(isResolutionMissingError("ds_resolution_missing", ""), true);
  assert.equal(isResolutionMissingError("na_resolution_missing", ""), true);
  assert.equal(isResolutionMissingError(null, "No existe una resolución fiscal activa para Documento Soporte"), true);
  assert.equal(isResolutionMissingError("other", "Error de red"), false);
  assert.equal(getSupportDocStatus("requires_attention").label, "Requiere atención");
  assert.equal(getSupportDocStatus("validated").label, "Validado");
});
