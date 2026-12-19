import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const source = await readFile(
  new URL("../src/utils/planRecommendation.ts", import.meta.url),
  "utf8",
);
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText;
const {
  recommendOffer,
  needsInvoicingModule,
  needsPayrollModule,
} = await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);

const PLANS = [
  {
    id: 1,
    name: "NUVVI Inicio",
    plan_type: "invoicing",
    monthly_price: "24900.00",
    yearly_price: "219000.00",
    max_documents_per_month: 10,
    annual_document_quota: 120,
    max_employees: 0,
    quote_only: false,
    has_cash_register: false,
    has_api_access: false,
    certificate_included_annual: false,
  },
  {
    id: 2,
    name: "NUVVI Negocio",
    plan_type: "invoicing",
    monthly_price: "39900.00",
    yearly_price: "359000.00",
    max_documents_per_month: 50,
    annual_document_quota: 600,
    max_employees: 0,
    quote_only: false,
    has_cash_register: true,
    has_api_access: false,
    certificate_included_annual: false,
  },
  {
    id: 3,
    name: "NUVVI Crecimiento",
    plan_type: "invoicing",
    monthly_price: "59900.00",
    yearly_price: "539000.00",
    max_documents_per_month: 100,
    annual_document_quota: 1200,
    max_employees: 0,
    quote_only: false,
    has_cash_register: true,
    has_api_access: false,
    certificate_included_annual: false,
  },
  {
    id: 4,
    name: "NUVVI Empresarial",
    plan_type: "enterprise",
    monthly_price: null,
    yearly_price: null,
    max_documents_per_month: null,
    annual_document_quota: null,
    max_employees: null,
    quote_only: true,
    has_cash_register: false,
    has_api_access: false,
    certificate_included_annual: false,
  },
  {
    id: 5,
    name: "Nómina Inicial",
    plan_type: "payroll_addon",
    monthly_price: "9900.00",
    yearly_price: "89000.00",
    max_documents_per_month: 2,
    annual_document_quota: 24,
    max_employees: 2,
    quote_only: false,
    has_cash_register: false,
    has_api_access: false,
    certificate_included_annual: false,
  },
  {
    id: 6,
    name: "Nómina Negocio",
    plan_type: "payroll_addon",
    monthly_price: "14900.00",
    yearly_price: "134000.00",
    max_documents_per_month: 10,
    annual_document_quota: 120,
    max_employees: 10,
    quote_only: false,
    has_cash_register: false,
    has_api_access: false,
    certificate_included_annual: false,
  },
  {
    id: 7,
    name: "Nómina Plus",
    plan_type: "payroll_addon",
    monthly_price: "29900.00",
    yearly_price: "269000.00",
    max_documents_per_month: 25,
    annual_document_quota: 300,
    max_employees: 25,
    quote_only: false,
    has_cash_register: false,
    has_api_access: false,
    certificate_included_annual: false,
  },
];

const BUNDLES = [
  {
    id: 1,
    name: "Emprendedor",
    monthly_price: "33060.00",
    yearly_price: "292600.00",
    discount_percent: 5,
    quote_only: false,
    billing_plan_details: PLANS[0],
    payroll_plan_details: PLANS[4],
  },
  {
    id: 2,
    name: "Comercial",
    monthly_price: "52060.00",
    yearly_price: "468350.00",
    discount_percent: 5,
    quote_only: false,
    billing_plan_details: PLANS[1],
    payroll_plan_details: PLANS[5],
  },
  {
    id: 3,
    name: "Empresarial",
    monthly_price: "85310.00",
    yearly_price: "767600.00",
    discount_percent: 5,
    quote_only: false,
    billing_plan_details: PLANS[2],
    payroll_plan_details: PLANS[6],
  },
];

test("detecta dinámicamente qué preguntas de volumen aplican", () => {
  assert.equal(needsInvoicingModule(["Facturación electrónica"]), true);
  assert.equal(needsPayrollModule(["Facturación electrónica"]), false);
  assert.equal(needsInvoicingModule(["Nómina electrónica"]), false);
  assert.equal(needsPayrollModule(["Nómina electrónica"]), true);
  assert.equal(needsInvoicingModule(["POS electrónico", "Nómina electrónica"]), true);
  assert.equal(needsPayrollModule(["POS electrónico", "Nómina electrónica"]), true);
});

test("recomienda NUVVI Inicio para bajo volumen sin POS ni nómina", () => {
  const result = recommendOffer({
    plans: PLANS,
    bundles: BUNDLES,
    modules: ["Facturación electrónica"],
    docVolume: "up_to_10",
    payrollSize: null,
  });
  assert.deepEqual(result.offer, { kind: "plan", id: 1 });
  assert.equal(result.source, "smart");
});

test("sube a NUVVI Negocio cuando se solicita POS electrónico", () => {
  const result = recommendOffer({
    plans: PLANS,
    bundles: BUNDLES,
    modules: ["Facturación electrónica", "POS electrónico"],
    docVolume: "up_to_10",
    payrollSize: null,
  });
  assert.deepEqual(result.offer, { kind: "plan", id: 2 });
  assert.match(result.reason, /POS/i);
});

test("recomienda NUVVI Empresarial (cotización) para alto volumen", () => {
  const result = recommendOffer({
    plans: PLANS,
    bundles: BUNDLES,
    modules: ["Facturación electrónica"],
    docVolume: "over_100",
    payrollSize: null,
  });
  assert.deepEqual(result.offer, { kind: "plan", id: 4 });
});

test("recomienda combo todo incluido cuando el usuario elige facturación + nómina", () => {
  const result = recommendOffer({
    plans: PLANS,
    bundles: BUNDLES,
    modules: ["Facturación electrónica", "Nómina electrónica"],
    docVolume: "11_to_50",
    payrollSize: "3_to_10",
  });
  assert.deepEqual(result.offer, { kind: "bundle", id: 2 });
  assert.match(result.reason, /combo/i);
});

test("recomienda plan de nómina adecuado cuando solo elige Nómina electrónica", () => {
  const result = recommendOffer({
    plans: PLANS,
    bundles: BUNDLES,
    modules: ["Nómina electrónica"],
    docVolume: null,
    payrollSize: "11_to_25",
  });
  assert.deepEqual(result.offer, { kind: "plan", id: 7 });
});

test("respeta el plan preferido si llega desde ?plan=<id>", () => {
  const result = recommendOffer({
    plans: PLANS,
    bundles: BUNDLES,
    modules: ["Facturación electrónica"],
    docVolume: "up_to_10",
    payrollSize: null,
    preferredPlanId: "3",
  });
  assert.deepEqual(result.offer, { kind: "plan", id: 3 });
  assert.equal(result.source, "preferred");
});
