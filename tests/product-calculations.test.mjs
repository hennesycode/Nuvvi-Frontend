import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const source = await readFile(
  new URL("../src/pages/portal/products/productCalculations.ts", import.meta.url),
  "utf8"
);
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText;
const {
  computePricing,
  computeMarginPercent,
  computeMarkupPercent,
  computeTaxAmounts,
  formatCOP,
  formatPercent,
  normalizeDecimalText,
  roundHalfUp,
  combinationSignature,
  expectedCombinationCount,
  combinationsFromSelections,
  variantSkuFromLabels,
} = await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);

test("direct price adds taxes and computes margin with 4 decimals", () => {
  const preview = computePricing({
    cost: "100000",
    priceMode: "direct",
    priceValue: "130000",
    priceIncludesTax: false,
    taxes: [{ rate: "19", fixedAmount: "0" }],
  });
  assert.equal(preview.valid, true);
  assert.equal(preview.basePrice, "130000");
  assert.equal(preview.taxAmount, "24700");
  assert.equal(preview.finalPrice, "154700");
  assert.equal(preview.profit, "30000");
  assert.equal(preview.marginPercent, "23.0769");
  assert.equal(computeMarginPercent("100000", "130000"), "23.0769");
  assert.equal(computeMarkupPercent("100000", "130000"), "30");
});

test("tax-inclusive prices derive the taxable base", () => {
  const preview = computePricing({
    cost: "100000",
    priceMode: "direct",
    priceValue: "119000",
    priceIncludesTax: true,
    taxes: [{ rate: "19" }],
  });
  assert.equal(preview.basePrice, "100000");
  assert.equal(preview.taxAmount, "19000");
  assert.equal(preview.finalPrice, "119000");
  assert.equal(preview.profit, "0");
  assert.equal(preview.marginPercent, "0");
});

test("markup and desired margin derive prices from cost", () => {
  const markup = computePricing({ cost: "100000", priceMode: "markup", priceValue: "30" });
  assert.equal(markup.basePrice, "130000");
  assert.equal(markup.finalPrice, "130000");

  const markupWithTax = computePricing({
    cost: "20000",
    priceMode: "markup",
    priceValue: "20",
    priceIncludesTax: true,
    taxes: [{ rate: "19", fixedAmount: "0" }],
  });
  assert.equal(markupWithTax.basePrice, "24000");
  assert.equal(markupWithTax.taxAmount, "4560");
  assert.equal(markupWithTax.finalPrice, "28560");
  assert.equal(markupWithTax.markupPercent, "20");

  const margin = computePricing({ cost: "100000", priceMode: "margin", priceValue: "30" });
  assert.equal(margin.basePrice, "142857.1429");
  assert.equal(margin.marginPercent, "30");

  const impossible = computePricing({ cost: "100000", priceMode: "margin", priceValue: "100" });
  assert.equal(impossible.valid, false);
  assert.match(impossible.error, /100/);
});

test("fixed amounts are added once per tax and taxes never go negative", () => {
  const preview = computePricing({
    cost: "100000",
    priceMode: "direct",
    priceValue: "100000",
    taxes: [
      { rate: "19", fixedAmount: "500" },
      { rate: "0", fixedAmount: "0" },
    ],
  });
  assert.equal(preview.taxAmount, "19500");
  assert.equal(preview.finalPrice, "119500");
  assert.equal(preview.totalFixedAmount, "500");
  const breakdown = computeTaxAmounts("100000", [{ rate: "19", fixedAmount: "500" }]);
  assert.equal(breakdown[0].amount, "19500");
});

test("rounding is HALF_UP at 4 decimals, never banker's rounding", () => {
  assert.equal(roundHalfUp("1.00005", 4), "1.0001");
  assert.equal(roundHalfUp("2.99995", 4), "3");
  const margin = computePricing({ cost: "2", priceMode: "margin", priceValue: "33.3333" });
  assert.equal(margin.basePrice, "3");
});

test("invalid or missing values never invent a price", () => {
  const missing = computePricing({ cost: "100", priceMode: "direct", priceValue: "" });
  assert.equal(missing.valid, false);
  assert.match(missing.error, /valor/);
  const negative = computePricing({ cost: "100", priceMode: "direct", priceValue: "-5" });
  assert.equal(negative.valid, false);
  const badTax = computePricing({
    cost: "0",
    priceMode: "direct",
    priceValue: "100",
    taxes: [{ rate: "nope" }],
  });
  assert.equal(badTax.valid, false);
  assert.equal(computeMarginPercent("0", "0"), null);
});

test("decimal input accepts Colombian and dot notation", () => {
  assert.equal(normalizeDecimalText("1.234,56"), "1234.56");
  assert.equal(normalizeDecimalText("1,234.56"), "1234.56");
  assert.equal(normalizeDecimalText("130.000"), "130.000");
  assert.equal(normalizeDecimalText(""), null);
  assert.equal(normalizeDecimalText("abc"), null);
});

test("COP and percent formatting use Colombian conventions", () => {
  assert.match(formatCOP("130000"), /130\.000/);
  assert.equal(formatCOP(null), "—");
  assert.equal(formatCOP(""), "—");
  assert.equal(formatPercent("23.0769"), "23,1");
  assert.equal(formatPercent(null), "—");
});

test("combinations are deduplicated by sorted signature and counted", () => {
  assert.equal(combinationSignature([12, 10]), "10-12");
  const selections = [
    { attributeId: "1", valueIds: [1, 2], valueLabels: ["Rojo", "Azul"] },
    { attributeId: "2", valueIds: [3, 4], valueLabels: ["S", "M"] },
  ];
  assert.equal(expectedCombinationCount(selections), 4);
  const combinations = combinationsFromSelections(selections);
  assert.equal(combinations.length, 4);
  assert.equal(combinations[0].labels.join(" "), "Rojo S");
  assert.deepEqual(combinations[0].attributeValueIds, [1, 3]);
  assert.equal(expectedCombinationCount([{ attributeId: "1", valueIds: [] }]), 0);
  assert.equal(variantSkuFromLabels("Cam", ["Rojo", "Talla M"]), "CAM-ROJO-TALLA-M");
});
