import type { Plan, PlanBundle } from "@/types";

export type BillingCycle = "monthly" | "yearly";

export type DocVolumeOption = "up_to_10" | "11_to_50" | "51_to_100" | "over_100";
export type PayrollSizeOption = "1_to_2" | "3_to_10" | "11_to_25" | "over_25";

export const DOC_VOLUME_OPTIONS: ReadonlyArray<{
  value: DocVolumeOption;
  label: string;
  helper: string;
  target: number;
  highVolume: boolean;
}> = [
  { value: "up_to_10", label: "Hasta 10 / mes", helper: "Empezando", target: 10, highVolume: false },
  { value: "11_to_50", label: "11 a 50 / mes", helper: "Operación diaria", target: 50, highVolume: false },
  { value: "51_to_100", label: "51 a 100 / mes", helper: "En crecimiento", target: 100, highVolume: false },
  { value: "over_100", label: "Más de 100 / mes", helper: "Alto volumen", target: 101, highVolume: true },
];

export const PAYROLL_SIZE_OPTIONS: ReadonlyArray<{
  value: PayrollSizeOption;
  label: string;
  helper: string;
  target: number;
  highVolume: boolean;
}> = [
  { value: "1_to_2", label: "1 a 2", helper: "Equipo base", target: 2, highVolume: false },
  { value: "3_to_10", label: "3 a 10", helper: "Pyme", target: 10, highVolume: false },
  { value: "11_to_25", label: "11 a 25", helper: "Equipo amplio", target: 25, highVolume: false },
  { value: "over_25", label: "Más de 25", helper: "A medida", target: 26, highVolume: true },
];

export const PAYROLL_MODULE = "Nómina electrónica";
export const POS_MODULE = "POS electrónico";
export const API_MODULE = "API & Webhooks";

export type SelectedOffer =
  | { kind: "plan"; id: number }
  | { kind: "bundle"; id: number };

export interface RecommendationInput {
  plans: Plan[];
  bundles: PlanBundle[];
  modules: string[];
  docVolume: DocVolumeOption | null;
  payrollSize: PayrollSizeOption | null;
  preferredPlanId?: string | null;
}

export interface RecommendationResult {
  offer: SelectedOffer | null;
  reason: string;
  tags: string[];
  source: "smart" | "preferred" | "fallback";
}

export function needsInvoicingModule(modules: string[]): boolean {
  return modules.some((mod) => mod !== PAYROLL_MODULE);
}

export function needsPayrollModule(modules: string[]): boolean {
  return modules.includes(PAYROLL_MODULE);
}

function planMonthlyDocCapacity(plan: Plan): number {
  if (typeof plan.max_documents_per_month === "number" && plan.max_documents_per_month > 0) {
    return plan.max_documents_per_month;
  }
  if (typeof plan.annual_document_quota === "number" && plan.annual_document_quota > 0) {
    return Math.floor(plan.annual_document_quota / 12);
  }
  return 0;
}

function planEmployeeCapacity(plan: Plan): number {
  return typeof plan.max_employees === "number" && plan.max_employees > 0 ? plan.max_employees : 0;
}

function numericPrice(value: string | null | undefined): number {
  const num = Number(value ?? 0);
  return Number.isFinite(num) && num > 0 ? num : Number.MAX_SAFE_INTEGER;
}

function pickBestInvoicingPlan(
  plans: Plan[],
  docVolume: DocVolumeOption | null,
  wantsPos: boolean,
  wantsApi: boolean,
): { plan: Plan | null; tags: string[]; reason: string } {
  const candidates = plans.filter(
    (p) => p.plan_type === "invoicing" || p.plan_type === "enterprise",
  );
  if (candidates.length === 0) return { plan: null, tags: [], reason: "" };

  const volumeMeta = DOC_VOLUME_OPTIONS.find((opt) => opt.value === docVolume);
  const targetDocs = volumeMeta?.target ?? 50;
  const isHighVolume = volumeMeta?.highVolume ?? false;

  const quotePlan = candidates.find((p) => p.quote_only) ?? null;
  const standardPlans = candidates
    .filter((p) => !p.quote_only)
    .sort((a, b) => planMonthlyDocCapacity(a) - planMonthlyDocCapacity(b) || numericPrice(a.monthly_price) - numericPrice(b.monthly_price));

  if (isHighVolume && quotePlan) {
    const tags = ["Alto volumen", "Cotización a medida"];
    if (wantsPos) tags.push("POS electrónico");
    if (wantsApi) tags.push("API");
    return {
      plan: quotePlan,
      tags,
      reason: "Para más de 100 documentos/mes te conviene una tarifa a medida sin quedarte corto de cupo.",
    };
  }

  let eligible = standardPlans.filter((p) => planMonthlyDocCapacity(p) >= targetDocs);
  if (eligible.length === 0) {
    eligible = standardPlans;
  }

  if (wantsPos) {
    const withPos = eligible.filter((p) => p.has_cash_register);
    if (withPos.length > 0) eligible = withPos;
  }

  if (wantsApi) {
    const withApi = eligible.filter((p) => p.has_api_access);
    if (withApi.length > 0) eligible = withApi;
  }

  const chosen = eligible[0] ?? quotePlan ?? candidates[0];
  const tags: string[] = [];
  const cap = planMonthlyDocCapacity(chosen);
  if (cap > 0) tags.push(`Hasta ${cap} docs/mes`);
  if (wantsPos && chosen.has_cash_register) tags.push("Incluye POS");
  if (wantsApi && chosen.has_api_access) tags.push("Incluye API");
  if (chosen.certificate_included_annual) tags.push("Certificado incluido");

  const reasonParts: string[] = [];
  if (cap > 0 && volumeMeta) {
    reasonParts.push(`cubre tu volumen estimado (${volumeMeta.label.toLowerCase()})`);
  }
  if (wantsPos && chosen.has_cash_register) {
    reasonParts.push("incluye caja POS electrónico");
  }
  if (wantsApi && chosen.has_api_access) {
    reasonParts.push("habilita API & Webhooks");
  }
  if (reasonParts.length === 0) {
    reasonParts.push("se ajusta al tamaño actual de tu operación");
  }

  return {
    plan: chosen,
    tags,
    reason: `Recomendado porque ${reasonParts.join(" y ")}.`,
  };
}

function pickBestPayrollPlan(
  plans: Plan[],
  payrollSize: PayrollSizeOption | null,
): { plan: Plan | null; tags: string[]; reason: string } {
  const candidates = plans
    .filter((p) => p.plan_type === "payroll_addon")
    .sort((a, b) => planEmployeeCapacity(a) - planEmployeeCapacity(b) || numericPrice(a.monthly_price) - numericPrice(b.monthly_price));

  if (candidates.length === 0) return { plan: null, tags: [], reason: "" };

  const sizeMeta = PAYROLL_SIZE_OPTIONS.find((opt) => opt.value === payrollSize);
  const targetEmp = sizeMeta?.target ?? 10;

  const eligible = candidates.filter((p) => planEmployeeCapacity(p) >= targetEmp);
  const chosen = eligible[0] ?? candidates[candidates.length - 1];
  const cap = planEmployeeCapacity(chosen);
  const tags: string[] = [];
  if (cap > 0) tags.push(`Hasta ${cap} empleado${cap === 1 ? "" : "s"}`);
  if (sizeMeta?.highVolume) tags.push("Escalable");

  const reason = sizeMeta?.highVolume
    ? `Es nuestro plan de nómina más amplio (${cap} empleados). Si superas este cupo, podemos cotizarte uno a medida.`
    : `Recomendado porque cubre tu nómina estimada (${sizeMeta ? `${sizeMeta.label} empleados` : `hasta ${cap} empleados`}) sin pagar de más.`;

  return { plan: chosen, tags, reason };
}

export function recommendOffer(input: RecommendationInput): RecommendationResult {
  const { plans, bundles, modules, docVolume, payrollSize, preferredPlanId } = input;

  if (plans.length === 0 && bundles.length === 0) {
    return { offer: null, reason: "", tags: [], source: "fallback" };
  }

  const wantsInvoicing = needsInvoicingModule(modules);
  const wantsPayroll = needsPayrollModule(modules);
  const wantsPos = modules.includes(POS_MODULE);
  const wantsApi = modules.includes(API_MODULE);

  // 1. Honor explicit plan preference when arriving from /?plan=<id>
  if (preferredPlanId) {
    const preferredNumeric = Number(preferredPlanId);
    const matchingPlan = plans.find((p) => p.id === preferredNumeric);
    if (matchingPlan) {
      return {
        offer: { kind: "plan", id: matchingPlan.id },
        reason: "Elegiste este plan desde nuestra tabla de tarifas. Puedes cambiarlo si prefieres otro.",
        tags: ["Elegido en tarifas"],
        source: "preferred",
      };
    }
  }

  // 2. Both invoicing & payroll -> prefer best-fitting combo bundle
  if (wantsInvoicing && wantsPayroll && bundles.length > 0) {
    const volumeMeta = DOC_VOLUME_OPTIONS.find((opt) => opt.value === docVolume);
    const sizeMeta = PAYROLL_SIZE_OPTIONS.find((opt) => opt.value === payrollSize);
    const targetDocs = volumeMeta?.target ?? 50;
    const targetEmp = sizeMeta?.target ?? 10;

    if (volumeMeta?.highVolume) {
      const enterprise = plans.find((p) => p.quote_only && (p.plan_type === "enterprise" || p.plan_type === "invoicing"));
      if (enterprise) {
        return {
          offer: { kind: "plan", id: enterprise.id },
          reason: "Para alto volumen con facturación + nómina, armamos una propuesta combinada a medida.",
          tags: ["Combo a medida", "Alto volumen", "Facturación + Nómina"],
          source: "smart",
        };
      }
    }

    const sortedBundles = [...bundles]
      .filter((b) => !b.quote_only)
      .sort(
        (a, b) =>
          planMonthlyDocCapacity(a.billing_plan_details) - planMonthlyDocCapacity(b.billing_plan_details) ||
          planEmployeeCapacity(a.payroll_plan_details) - planEmployeeCapacity(b.payroll_plan_details) ||
          numericPrice(a.monthly_price) - numericPrice(b.monthly_price),
      );

    let eligible = sortedBundles.filter(
      (b) =>
        planMonthlyDocCapacity(b.billing_plan_details) >= targetDocs &&
        planEmployeeCapacity(b.payroll_plan_details) >= targetEmp,
    );
    if (wantsPos) {
      const withPos = eligible.filter((b) => b.billing_plan_details.has_cash_register);
      if (withPos.length > 0) eligible = withPos;
    }

    const chosen = eligible[0] ?? sortedBundles[sortedBundles.length - 1];
    if (chosen) {
      const docCap = planMonthlyDocCapacity(chosen.billing_plan_details);
      const empCap = planEmployeeCapacity(chosen.payroll_plan_details);
      const tags: string[] = [];
      if (chosen.discount_percent > 0) tags.push(`${chosen.discount_percent}% dto. combo`);
      if (docCap > 0) tags.push(`${docCap} docs/mes`);
      if (empCap > 0) tags.push(`${empCap} empleados`);
      if (wantsPos && chosen.billing_plan_details.has_cash_register) tags.push("Incluye POS");

      return {
        offer: { kind: "bundle", id: chosen.id },
        reason: `Un combo todo incluido te ahorra${chosen.discount_percent > 0 ? ` ${chosen.discount_percent}%` : ""} al unir facturación${wantsPos && chosen.billing_plan_details.has_cash_register ? " + POS" : ""} y nómina electrónica.`,
        tags,
        source: "smart",
      };
    }
  }

  // 3. Payroll only
  if (!wantsInvoicing && wantsPayroll) {
    const picked = pickBestPayrollPlan(plans, payrollSize);
    if (picked.plan) {
      return {
        offer: { kind: "plan", id: picked.plan.id },
        reason: picked.reason,
        tags: picked.tags,
        source: "smart",
      };
    }
  }

  // 4. Invoicing / POS / Support Docs / RADIAN / API
  const picked = pickBestInvoicingPlan(plans, docVolume, wantsPos, wantsApi);
  if (picked.plan) {
    return {
      offer: { kind: "plan", id: picked.plan.id },
      reason: picked.reason,
      tags: picked.tags,
      source: "smart",
    };
  }

  // 5. Fallback
  const fallback = plans[0];
  return {
    offer: fallback ? { kind: "plan", id: fallback.id } : null,
    reason: "Puedes comparar todos nuestros planes y elegir el que mejor se adapte a tu negocio.",
    tags: [],
    source: "fallback",
  };
}
