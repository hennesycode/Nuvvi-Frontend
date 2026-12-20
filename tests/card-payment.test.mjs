import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const source = await readFile(new URL("../src/utils/cardPayment.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(js).toString("base64")}`;
const {
  CARD_BRANDS,
  detectCardBrand,
  formatCardNumber,
  formatExpiry,
  isValidExpiry,
  luhnCheck,
  maskedCardDisplay,
  validateCardForm,
} = await import(moduleUrl);

const NOW = new Date(2026, 11, 19);

test("detecta Visa, Mastercard (incluido rango 2221-2720) y American Express", () => {
  assert.equal(detectCardBrand("4532 0151"), "visa");
  assert.equal(detectCardBrand("5555555555554444"), "mastercard");
  assert.equal(detectCardBrand("2221000000000009"), "mastercard");
  assert.equal(detectCardBrand("2720990000000000"), "mastercard");
  assert.equal(detectCardBrand("2220000000000000"), "");
  assert.equal(detectCardBrand("378282246310005"), "amex");
  assert.equal(detectCardBrand("341111111111111"), "amex");
  assert.equal(detectCardBrand("6011111111111117"), "");
  assert.equal(detectCardBrand(""), "");
});

test("valida el dígito verificador con Luhn", () => {
  assert.equal(luhnCheck("4532015112830366"), true);
  assert.equal(luhnCheck("5555555555554444"), true);
  assert.equal(luhnCheck("378282246310005"), true);
  assert.equal(luhnCheck("4532015112830367"), false);
  assert.equal(luhnCheck("4532015"), false);
});

test("formatea el PAN según la franquicia y enmascara los dígitos faltantes", () => {
  assert.equal(formatCardNumber("4532015112830366"), "4532 0151 1283 0366");
  assert.equal(formatCardNumber("378282246310005"), "3782 822463 10005");
  assert.equal(formatCardNumber("45320151128303669999"), "4532 0151 1283 0366");

  assert.equal(maskedCardDisplay("", "visa"), "•••• •••• •••• ••••");
  assert.equal(maskedCardDisplay("45320151", "visa"), "4532 0151 •••• ••••");
  assert.equal(maskedCardDisplay("378282", "amex"), "3782 82•••• •••••");
});

test("formatea y valida el vencimiento MM/AA sin aceptar meses inválidos o fechas vencidas", () => {
  assert.equal(formatExpiry("0829"), "08/29");
  assert.equal(formatExpiry("08"), "08");
  assert.equal(formatExpiry("082"), "08/2");

  assert.equal(isValidExpiry("08/29", NOW), true);
  assert.equal(isValidExpiry("12/26", NOW), true);
  assert.equal(isValidExpiry("11/26", NOW), false);
  assert.equal(isValidExpiry("13/29", NOW), false);
  assert.equal(isValidExpiry("00/29", NOW), false);
  assert.equal(isValidExpiry("08/25", NOW), false);
  assert.equal(isValidExpiry("08/50", NOW), false);
  assert.equal(isValidExpiry("8/29", NOW), false);
});

test("valida el formulario completo con reglas por franquicia", () => {
  const visa = validateCardForm(
    {
      number: "4532 0151 1283 0366",
      holder: "ALEJANDRO MARTINEZ LOPEZ",
      expiry: "08/29",
      cvc: "123",
    },
    NOW,
  );
  assert.equal(visa.valid, true);
  assert.equal(visa.brand, "visa");
  assert.deepEqual(visa.errors, {});

  const amex = validateCardForm(
    {
      number: "3782 822463 10005",
      holder: "ALEJANDRO MARTINEZ",
      expiry: "08/29",
      cvc: "1234",
    },
    NOW,
  );
  assert.equal(amex.valid, true);
  assert.equal(amex.brand, "amex");
  assert.equal(amex.errors.cvc, undefined);

  const amexShortCvc = validateCardForm(
    {
      number: "3782 822463 10005",
      holder: "ALEJANDRO",
      expiry: "08/29",
      cvc: "123",
    },
    NOW,
  );
  assert.equal(amexShortCvc.valid, false);
  assert.match(amexShortCvc.errors.cvc ?? "", /4 dígitos/);

  const visaLongCvc = validateCardForm(
    {
      number: "4532015112830366",
      holder: "ALEJANDRO",
      expiry: "08/29",
      cvc: "1234",
    },
    NOW,
  );
  assert.equal(visaLongCvc.valid, false);
  assert.match(visaLongCvc.errors.cvc ?? "", /3 dígitos/);

  const badLuhn = validateCardForm(
    {
      number: "4532015112830367",
      holder: "ALEJANDRO",
      expiry: "08/29",
      cvc: "123",
    },
    NOW,
  );
  assert.equal(badLuhn.valid, false);
  assert.match(badLuhn.errors.number ?? "", /no es válido/);

  const unknownBrand = validateCardForm(
    {
      number: "6011111111111117",
      holder: "ALEJANDRO",
      expiry: "08/29",
      cvc: "123",
    },
    NOW,
  );
  assert.equal(unknownBrand.valid, false);
  assert.match(unknownBrand.errors.number ?? "", /Visa, Mastercard y American Express/);

  const expired = validateCardForm(
    {
      number: "4532015112830366",
      holder: "ALEJANDRO",
      expiry: "11/26",
      cvc: "123",
    },
    NOW,
  );
  assert.equal(expired.valid, false);
  assert.match(expired.errors.expiry ?? "", /vencimiento/);

  const invalidHolder = validateCardForm(
    {
      number: "4532015112830366",
      holder: "12345",
      expiry: "08/29",
      cvc: "123",
    },
    NOW,
  );
  assert.equal(invalidHolder.valid, false);
  assert.ok(invalidHolder.errors.holder);
});

test("las franquicias soportadas conservan sus logos oficiales", () => {
  assert.equal(CARD_BRANDS.visa.logo, "/images/payments/visa.png");
  assert.equal(CARD_BRANDS.mastercard.logo, "/images/payments/mastercard.png");
  assert.equal(CARD_BRANDS.amex.logo, "/images/payments/amex.png");
  assert.equal(CARD_BRANDS.amex.panLength, 15);
});
