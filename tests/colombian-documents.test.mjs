import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const source = await readFile(
  new URL("../src/utils/colombianDocuments.ts", import.meta.url),
  "utf8",
);
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(js).toString("base64")}`;
const {
  calculateNitVerificationDigit,
  sanitizeDocumentInput,
  formatFiscalDocument,
  validateCompanyName,
  validateFiscalDocument,
} = await import(moduleUrl);

test("calcula correctamente el dígito de verificación DIAN (módulo 11)", () => {
  // NIT público de la DIAN: 800.197.268-4
  assert.equal(calculateNitVerificationDigit("800197268"), "4");
  assert.equal(calculateNitVerificationDigit("800.197.268"), "4");
  // Paridad exacta con apps/companies/services.py (incluidos residuos 0 y 1)
  assert.equal(calculateNitVerificationDigit("900373115"), "3");
  assert.equal(calculateNitVerificationDigit("901234567"), "7");
  assert.equal(calculateNitVerificationDigit("900123455"), "0");
  assert.equal(calculateNitVerificationDigit("900123459"), "1");
  assert.equal(calculateNitVerificationDigit(""), "");
  assert.equal(calculateNitVerificationDigit("1234567890123456"), "");
});

test("sanea NIT pegado con guion conservando la base numérica", () => {
  assert.equal(sanitizeDocumentInput("800.197.268-4", "NIT"), "800197268");
  assert.equal(sanitizeDocumentInput("1.020.345.678", "CC"), "1020345678");
  assert.equal(sanitizeDocumentInput("123456789012", "CC"), "1234567890");
});

test("formatea NIT y cédula solo como dígitos sin puntos ni comas", () => {
  assert.equal(formatFiscalDocument("901.234.567", "NIT"), "901234567");
  assert.equal(formatFiscalDocument("901,234,567-7", "NIT"), "901234567");
  assert.equal(formatFiscalDocument("1.020.345.678", "CC"), "1020345678");
  assert.equal(formatFiscalDocument("", "NIT"), "");
});

test("valida razón social según tipo de persona", () => {
  const emptyJuridica = validateCompanyName("", "juridica");
  assert.equal(emptyJuridica.valid, false);
  assert.match(emptyJuridica.message, /razón social/i);

  const emptyNatural = validateCompanyName("  ", "natural");
  assert.equal(emptyNatural.valid, false);
  assert.match(emptyNatural.message, /nombre completo/i);

  assert.equal(validateCompanyName("A", "juridica").valid, false);
  assert.equal(validateCompanyName("Comercializadora Nuvvi S.A.S.", "juridica").valid, true);
  assert.equal(validateCompanyName("Laura Sofía Martínez", "natural").valid, true);
});

test("valida NIT con DV automático y cédula entre 6 y 10 dígitos", () => {
  const shortNit = validateFiscalDocument("12345", "NIT");
  assert.equal(shortNit.valid, false);
  assert.equal(shortNit.verificationDigit, "");

  const validNit = validateFiscalDocument("800197268", "NIT");
  assert.equal(validNit.valid, true);
  assert.equal(validNit.verificationDigit, "4");

  const shortCc = validateFiscalDocument("12345", "CC");
  assert.equal(shortCc.valid, false);

  const validCc = validateFiscalDocument("1020345678", "CC");
  assert.equal(validCc.valid, true);
  assert.equal(validCc.verificationDigit, "");
});
