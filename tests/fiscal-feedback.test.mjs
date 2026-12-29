import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import ts from "typescript";

// Transpila el helper puro TypeScript en memoria para probarlo con node --test sin dependencias extra.
const source = fs.readFileSync(new URL("../src/utils/fiscalFeedback.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
});
const { resolveFiscalFeedback, classifyFiscalRequestError } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
);

test("HTTP 200 con status rejected nunca muestra toast verde de éxito", () => {
  const fb = resolveFiscalFeedback(
    {
      status: "rejected",
      last_error: "FAD15 COP; DSAK25 municipio 50001/50; FAN03 medio 10",
    },
    { label: "Documento Soporte", operation: "emit" }
  );
  assert.equal(fb.kind, "rejected");
  assert.equal(fb.toastType, "error");
  assert.equal(fb.shouldCloseModal, false);
  assert.match(fb.title, /rechazó/i);
  assert.match(fb.description, /FAD15/);
});

test("validated / accepted muestra éxito y sugiere PDF/XML", () => {
  const ds = resolveFiscalFeedback(
    { status: "validated", fiscal_number: "DS3" },
    { label: "Documento Soporte", operation: "emit" }
  );
  assert.equal(ds.kind, "validated");
  assert.equal(ds.toastType, "success");
  assert.equal(ds.shouldCloseModal, true);
  assert.match(ds.title, /DS3/);
  assert.match(ds.description, /PDF y XML/i);

  const pos = resolveFiscalFeedback(
    { fiscal_status: "accepted", fiscal_number: "DPOS6" },
    { label: "Documento POS", operation: "reconcile" }
  );
  assert.equal(pos.kind, "validated");
  assert.equal(pos.toastType, "success");
});

test("processing y verifying / uncertain se diferencian correctamente", () => {
  const proc = resolveFiscalFeedback(
    { status: "processing" },
    { label: "Nota de Ajuste", operation: "emit" }
  );
  assert.equal(proc.kind, "processing");
  assert.equal(proc.toastType, "info");

  const unc = resolveFiscalFeedback(
    { status: "verifying", last_error: "Timeout en respuesta remota" },
    { label: "Documento Soporte", operation: "retry" }
  );
  assert.equal(unc.kind, "uncertain");
  assert.equal(unc.toastType, "warning");
  assert.equal(unc.shouldCloseModal, false);
});

test("reconciliación que confirma rechazo reporta error y no éxito", () => {
  const fb = resolveFiscalFeedback(
    { fiscal_status: "rejected", last_fiscal_error: "FAJ43 emisor inválido" },
    { label: "Nota POS", operation: "reconcile" }
  );
  assert.equal(fb.kind, "rejected");
  assert.equal(fb.toastType, "error");
  assert.match(fb.title, /confirmó rechazo/i);
  assert.match(fb.description, /FAJ43/);
});

test("classifyFiscalRequestError distingue error de red de error HTTP/fiscal", () => {
  const netErr = classifyFiscalRequestError({ code: "ERR_NETWORK", message: "Network Error" });
  assert.equal(netErr.isNetworkError, true);
  assert.equal(netErr.statusCode, null);
  assert.match(netErr.message, /no lo dupliques/i);

  const httpErr = classifyFiscalRequestError({
    response: { status: 409, data: { code: "ds_resolution_missing", detail: "Falta resolución activa" } },
  });
  assert.equal(httpErr.isNetworkError, false);
  assert.equal(httpErr.statusCode, 409);
  assert.equal(httpErr.code, "ds_resolution_missing");
  assert.equal(httpErr.message, "Falta resolución activa");
});
