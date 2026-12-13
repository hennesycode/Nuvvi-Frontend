import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const source = await readFile(
  new URL("../src/pages/portal/billing/money.ts", import.meta.url),
  "utf8"
);
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(js).toString("base64")}`;
const { computeMoney, MoneyError } = await import(moduleUrl);

function line(quantity, price, rate = 19, discountType = "", discountValue = "0", includes = false, behavior = "taxed") {
  const taxes = rate ? [{ tax_id: "1", code: "01", name: "IVA", rate }] : [];
  return {
    quantity,
    unit_price: price,
    price_includes_tax: includes,
    taxes,
    tax_behavior: behavior,
    discount_type: discountType,
    discount_value: discountValue,
  };
}

test("aplica descuento por línea y calcula IVA sobre la base neta", () => {
  const result = computeMoney([line("2", "50000", 19, "percent", "10")]);
  assert.equal(result.subtotal_gross, 100000);
  assert.equal(result.line_discount_total, 10000);
  assert.equal(result.subtotal_net, 90000);
  assert.equal(result.tax_total, 17100);
  assert.equal(result.total, 107100);
});

test("coincide con el ejemplo de tarifas mixtas y producto excluido", () => {
  const result = computeMoney([
    line("2", "50000", 19, "percent", "10"),
    line("1", "30000", 5),
    { ...line("1", "20000", 0, "", "0", false, "excluded"), taxes: [] },
  ]);
  assert.equal(result.subtotal_gross, 150000);
  assert.equal(result.line_discount_total, 10000);
  assert.equal(result.subtotal_net, 140000);
  assert.equal(result.tax_total, 18600);
  assert.equal(result.total, 158600);
  assert.equal(result.tax_exclusive_amount, 120000);
  assert.equal(result.tax_inclusive_amount, 158600);
  assert.deepEqual(
    result.tax_groups.map((group) => group.rate).sort((a, b) => a - b),
    [5, 19]
  );
});

test("tax_exclusive no es la suma de líneas cuando hay excluidos", () => {
  const result = computeMoney([
    line("1", "100000", 19),
    { ...line("1", "50000", 0, "", "0", false, "excluded"), taxes: [] },
  ]);
  assert.equal(result.subtotal_net, 150000);
  assert.equal(result.tax_exclusive_amount, 100000);
  assert.equal(result.total, 169000);
});

test("precio con IVA incluido no cobra el impuesto dos veces", () => {
  const result = computeMoney([line("1", "119000", 19, "", "0", true)]);
  assert.equal(result.subtotal_net, 100000);
  assert.equal(result.tax_total, 19000);
  assert.equal(result.total, 119000);
  assert.equal(result.lines[0].net_unit_price, 100000);
});

test("distribuye el descuento general sin perder centavos", () => {
  const result = computeMoney(
    [
      { ...line("1", "10000", 0, "", "0", false, "excluded"), taxes: [] },
      { ...line("1", "10000", 0, "", "0", false, "excluded"), taxes: [] },
    ],
    { type: "amount", value: "1" }
  );
  const shares = result.lines.reduce((sum, item) => sum + item.global_discount_amount, 0);
  assert.equal(Math.round(shares * 100) / 100, 1);
  assert.equal(result.subtotal_net, 19999);
  assert.equal(result.total, 19999);
});

test("descuento general porcentual usa HALF_UP", () => {
  const result = computeMoney(
    [
      { ...line("1", "10000", 0, "", "0", false, "excluded"), taxes: [] },
      { ...line("1", "5000", 0, "", "0", false, "excluded"), taxes: [] },
    ],
    { type: "percent", value: "10" }
  );
  assert.equal(result.global_discount_total, 1500);
  assert.equal(result.subtotal_net, 13500);
});

test("redondea a centavos con HALF_UP", () => {
  const result = computeMoney([line("1", "0.05", 19)]);
  assert.equal(result.subtotal_net, 0.05);
  assert.equal(result.tax_total, 0.01);
  assert.equal(result.total, 0.06);
});

test("impuesto fijo se multiplica por la cantidad", () => {
  const result = computeMoney([
    {
      quantity: "2",
      unit_price: "1000",
      taxes: [{ tax_id: "18", code: "18", name: "Bolsas", rate: 0, fixed_amount: "500" }],
      tax_behavior: "taxed",
    },
  ]);
  assert.equal(result.subtotal_net, 2000);
  assert.equal(result.tax_total, 1000);
  assert.equal(result.total, 3000);
  assert.equal(result.tax_groups[0].taxable_base, 0);
});

test("rechaza descuentos superiores a la base", () => {
  assert.throws(() => computeMoney([line("1", "1000", 19, "amount", "1001")]), MoneyError);
});

test("acepta cantidades decimales y precios con coma", () => {
  const result = computeMoney([line("1,5", "2000", 0, "", "0", false, "excluded")]);
  assert.equal(result.subtotal_net, 3000);
});
