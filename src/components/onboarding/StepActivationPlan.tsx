import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Layers,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import axios from "axios";
import { API_URL } from "@/config/env";
import type { ApiResponse, Plan, PlanBundle } from "@/types";
import { annualSaving, money, percent } from "@/pages/admin/planPresentation";
import {
  type BillingCycle,
  type DocVolumeOption,
  type PayrollSizeOption,
  type SelectedOffer,
  needsInvoicingModule,
  needsPayrollModule,
  recommendOffer,
} from "@/utils/planRecommendation";

type OfferCategory = "invoicing" | "payroll_addon" | "bundles";

const extractRows = <T,>(data?: ApiResponse<T> | T[]): T[] =>
  Array.isArray(data) ? data : data?.results ?? [];

const formatCopClean = (value: string | number | null | undefined) => {
  if (value === null || value === undefined || value === "") return "A medida";
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return "A medida";
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(num);
};

const FIELD_EASE = [0.22, 1, 0.36, 1] as const;

export interface StepActivationSummaryData {
  ownerName: string;
  email: string;
  phoneDisplay: string;
  companyName: string;
  personTypeLabel: string;
  documentLabel: string;
  modules: string[];
  docVolume: DocVolumeOption | null;
  payrollSize: PayrollSizeOption | null;
  preferredPlanId?: string | null;
}

export interface ChosenOfferPayload {
  kind: "plan" | "bundle";
  id: number;
  name: string;
  billingCycle: BillingCycle;
  price: string | null;
  quoteOnly: boolean;
  isRecommended: boolean;
}

interface StepActivationPlanProps {
  summary: StepActivationSummaryData;
  onEditStep2: () => void;
  onOfferSnapshot?: (payload: {
    recommendedOffer: ChosenOfferPayload | null;
    selectedOffer: ChosenOfferPayload | null;
    billingCycle: BillingCycle;
  }) => void;
  onComplete: (offer: ChosenOfferPayload | null) => void;
}

function getOfferDetails(
  offer: SelectedOffer | null,
  plans: Plan[],
  bundles: PlanBundle[],
) {
  if (!offer) return null;
  if (offer.kind === "bundle") {
    const bundle = bundles.find((b) => b.id === offer.id);
    if (!bundle) return null;
    const docsPerMonth =
      bundle.billing_plan_details.max_documents_per_month ??
      (bundle.billing_plan_details.annual_document_quota
        ? Math.floor(bundle.billing_plan_details.annual_document_quota / 12)
        : 0);
    return {
      kind: "bundle" as const,
      id: bundle.id,
      name: `Combo ${bundle.name}`,
      subtitle: `${bundle.billing_plan_details.name} + ${bundle.payroll_plan_details.name}`,
      monthlyPrice: bundle.monthly_price,
      yearlyPrice: bundle.yearly_price,
      quoteOnly: bundle.quote_only,
      discountPercent: bundle.discount_percent,
      docsLabel: docsPerMonth > 0 ? `${docsPerMonth} docs/mes` : null,
      employeesLabel:
        (bundle.payroll_plan_details.max_employees ?? 0) > 0
          ? `${bundle.payroll_plan_details.max_employees} empleados`
          : null,
      usersLabel:
        (bundle.billing_plan_details.max_users ?? 0) > 0
          ? `${bundle.billing_plan_details.max_users} usuario${bundle.billing_plan_details.max_users === 1 ? "" : "s"}`
          : null,
      hasPos: bundle.billing_plan_details.has_cash_register,
      hasApi: bundle.billing_plan_details.has_api_access,
      hasCertificate: bundle.billing_plan_details.certificate_included_annual,
      features: [
        bundle.billing_plan_details.annual_document_quota
          ? `${bundle.billing_plan_details.annual_document_quota} docs de facturación al año`
          : null,
        bundle.payroll_plan_details.annual_document_quota
          ? `${bundle.payroll_plan_details.annual_document_quota} docs de nómina al año`
          : null,
        bundle.billing_plan_details.has_cash_register ? "Caja POS electrónico incluida" : null,
      ].filter((x): x is string => Boolean(x)),
    };
  }

  const plan = plans.find((p) => p.id === offer.id);
  if (!plan) return null;
  const docsPerMonth =
    plan.max_documents_per_month ??
    (plan.annual_document_quota ? Math.floor(plan.annual_document_quota / 12) : 0);

  const visibleFeatures =
    plan.features
      ?.find((s) => s.title.toLowerCase().includes("incluye"))
      ?.items.filter((i) => i.is_visible !== false)
      .slice(0, 4)
      .map((i) => i.title) ??
    plan.features?.[0]?.items
      .filter((i) => i.is_visible !== false)
      .slice(0, 4)
      .map((i) => i.title) ??
    [];

  return {
    kind: "plan" as const,
    id: plan.id,
    name: plan.name,
    subtitle: plan.short_description || (plan.plan_type === "payroll_addon" ? "Módulo de nómina electrónica" : "Plan de facturación electrónica"),
    monthlyPrice: plan.monthly_price,
    yearlyPrice: plan.yearly_price,
    quoteOnly: plan.quote_only,
    discountPercent: 0,
    docsLabel: docsPerMonth > 0 ? `${docsPerMonth} docs/mes` : null,
    employeesLabel:
      (plan.max_employees ?? 0) > 0
        ? `${plan.max_employees} empleado${plan.max_employees === 1 ? "" : "s"}`
        : null,
    usersLabel:
      (plan.max_users ?? 0) > 0
        ? `${plan.max_users} usuario${plan.max_users === 1 ? "" : "s"}`
        : null,
    hasPos: plan.has_cash_register,
    hasApi: plan.has_api_access,
    hasCertificate: plan.certificate_included_annual,
    features: visibleFeatures,
  };
}

function isSameOffer(a: SelectedOffer | null, b: SelectedOffer | null): boolean {
  if (!a || !b) return false;
  return a.kind === b.kind && a.id === b.id;
}

export function StepActivationPlan({
  summary,
  onEditStep2,
  onOfferSnapshot,
  onComplete,
}: StepActivationPlanProps) {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [manualOffer, setManualOffer] = useState<SelectedOffer | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<OfferCategory>(() => {
    const wantsInv = needsInvoicingModule(summary.modules);
    const wantsPay = needsPayrollModule(summary.modules);
    if (wantsInv && wantsPay) return "bundles";
    if (!wantsInv && wantsPay) return "payroll_addon";
    return "invoicing";
  });
  const switcherRef = useRef<HTMLDivElement | null>(null);

  const plansQuery = useQuery({
    queryKey: ["onboarding-commercial-proposals"],
    queryFn: async () =>
      extractRows(
        (await axios.get<ApiResponse<Plan> | Plan[]>(`${API_URL}/plans/commercial-proposals/`)).data,
      ),
    staleTime: 60_000,
    retry: 1,
  });

  const bundlesQuery = useQuery({
    queryKey: ["onboarding-plan-bundles"],
    queryFn: async () =>
      extractRows(
        (await axios.get<ApiResponse<PlanBundle> | PlanBundle[]>(`${API_URL}/plan-bundles/`)).data,
      ),
    staleTime: 60_000,
    retry: 1,
  });

  const plans = useMemo(() => plansQuery.data ?? [], [plansQuery.data]);
  const bundles = useMemo(() => bundlesQuery.data ?? [], [bundlesQuery.data]);

  const recommendation = useMemo(
    () =>
      recommendOffer({
        plans,
        bundles,
        modules: summary.modules,
        docVolume: summary.docVolume,
        payrollSize: summary.payrollSize,
        preferredPlanId: summary.preferredPlanId,
      }),
    [plans, bundles, summary.modules, summary.docVolume, summary.payrollSize, summary.preferredPlanId],
  );

  // Sync switcher category if user updates modules and comes back to Step 3
  useEffect(() => {
    if (recommendation.offer?.kind === "bundle") {
      setActiveCategory("bundles");
    } else if (recommendation.offer?.kind === "plan") {
      const p = plans.find((x) => x.id === recommendation.offer?.id);
      if (p?.plan_type === "payroll_addon") setActiveCategory("payroll_addon");
      else if (p) setActiveCategory("invoicing");
    }
  }, [recommendation.offer, plans]);

  const activeOffer = manualOffer ?? recommendation.offer;
  const activeDetails = useMemo(
    () => getOfferDetails(activeOffer, plans, bundles),
    [activeOffer, plans, bundles],
  );
  const isUsingRecommended = isSameOffer(activeOffer, recommendation.offer);

  const invoicingPlans = useMemo(
    () => plans.filter((p) => p.plan_type === "invoicing" || p.plan_type === "enterprise"),
    [plans],
  );
  const payrollPlans = useMemo(
    () => plans.filter((p) => p.plan_type === "payroll_addon"),
    [plans],
  );

  const recommendedDetails = useMemo(
    () => getOfferDetails(recommendation.offer, plans, bundles),
    [recommendation.offer, plans, bundles],
  );

  // Sync recommended/selected plan changes upstream in real time for lead tracking
  useEffect(() => {
    if (!onOfferSnapshot || !recommendedDetails || !activeDetails) return;
    onOfferSnapshot({
      recommendedOffer: {
        kind: recommendedDetails.kind,
        id: recommendedDetails.id,
        name: recommendedDetails.name,
        billingCycle,
        price:
          billingCycle === "monthly"
            ? recommendedDetails.monthlyPrice
            : recommendedDetails.yearlyPrice,
        quoteOnly: recommendedDetails.quoteOnly,
        isRecommended: true,
      },
      selectedOffer: {
        kind: activeDetails.kind,
        id: activeDetails.id,
        name: activeDetails.name,
        billingCycle,
        price:
          billingCycle === "monthly"
            ? activeDetails.monthlyPrice
            : activeDetails.yearlyPrice,
        quoteOnly: activeDetails.quoteOnly,
        isRecommended: isUsingRecommended,
      },
      billingCycle,
    });
  }, [onOfferSnapshot, recommendedDetails, activeDetails, billingCycle, isUsingRecommended]);

  const saving = activeDetails
    ? annualSaving(activeDetails.monthlyPrice, activeDetails.yearlyPrice)
    : null;

  const isLoading = plansQuery.isLoading || bundlesQuery.isLoading;
  const hasError = plansQuery.isError && bundlesQuery.isError;

  const handleOpenSwitcher = () => {
    const next = !switcherOpen;
    setSwitcherOpen(next);
    if (next) {
      window.setTimeout(() => {
        switcherRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 120);
    }
  };

  const handleSelectOffer = (offer: SelectedOffer) => {
    if (isSameOffer(offer, recommendation.offer)) {
      setManualOffer(null);
    } else {
      setManualOffer(offer);
    }
  };

  const handleFinish = () => {
    if (!activeDetails) {
      onComplete(null);
      return;
    }
    const price =
      billingCycle === "monthly" ? activeDetails.monthlyPrice : activeDetails.yearlyPrice;
    onComplete({
      kind: activeDetails.kind,
      id: activeDetails.id,
      name: activeDetails.name,
      billingCycle,
      price,
      quoteOnly: activeDetails.quoteOnly,
      isRecommended: isUsingRecommended,
    });
  };

  const categoryTabs: ReadonlyArray<{ id: OfferCategory; label: string; count: number }> = [
    { id: "invoicing", label: "Facturación", count: invoicingPlans.length },
    { id: "payroll_addon", label: "Nómina", count: payrollPlans.length },
    { id: "bundles", label: "Combos", count: bundles.length },
  ];

  return (
    <motion.div
      key="step-3"
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -16 }}
      transition={{ duration: 0.24 }}
      className="min-w-0"
    >
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D8F5EB] px-3 py-1 text-xs font-bold text-[#178C68]">
            <CheckCircle2 size={14} />
            Paso 3 de 3 · Plan ideal
          </span>
          <h2 className="mt-3 font-manrope text-2xl font-extrabold tracking-tight text-[#102F4B] sm:text-3xl">
            Tu plan recomendado
          </h2>
          <p className="mt-1.5 max-w-[520px] text-sm leading-relaxed text-[#6C8398]">
            Analizamos tus respuestas para sugerirte la mejor opción. Puedes cambiarlo en cualquier momento.
          </p>
        </div>

        {/* Billing cycle switch */}
        <div
          role="group"
          aria-label="Periodicidad de pago"
          className="relative grid shrink-0 self-start grid-cols-2 items-center rounded-xl border border-[#D9ECFA] bg-[#F4F9FF] p-1 sm:self-end"
        >
          <motion.span
            aria-hidden="true"
            animate={{ x: billingCycle === "monthly" ? 0 : "100%" }}
            transition={{ type: "spring", stiffness: 520, damping: 34 }}
            className="pointer-events-none absolute left-1 top-1 bottom-1 w-[calc(50%-4px)] rounded-lg bg-[#102F4B] shadow-sm"
          />
          <button
            type="button"
            onClick={() => setBillingCycle("monthly")}
            className={`relative z-10 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
              billingCycle === "monthly" ? "text-white" : "text-[#39566F] hover:text-[#102F4B]"
            }`}
          >
            Mensual
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle("yearly")}
            className={`relative z-10 inline-flex items-center justify-center gap-1 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
              billingCycle === "yearly" ? "text-white" : "text-[#39566F] hover:text-[#102F4B]"
            }`}
          >
            <span>Anual</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                billingCycle === "yearly"
                  ? "bg-[#178C68] text-white"
                  : "bg-[#D8F5EB] text-[#178C68]"
              }`}
            >
              Ahorra
            </span>
          </button>
        </div>
      </div>

      {/* Compact User & Company Recap */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: 0.04, ease: FIELD_EASE }}
        className="mt-5 flex flex-col gap-3 rounded-2xl border border-[#D9ECFA] bg-[#F6FAFE] p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-bold text-[#102F4B]">
            <Building2 size={15} className="shrink-0 text-[#246FC1]" />
            <span className="truncate">{summary.companyName}</span>
            <span className="rounded-full border border-[#D9ECFA] bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#246FC1]">
              {summary.personTypeLabel}
            </span>
          </div>
          <p className="text-xs text-[#526E85] tabular-nums">
            {summary.documentLabel ? `${summary.documentLabel} · ` : ""}
            {summary.ownerName} · {summary.phoneDisplay}
          </p>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {summary.modules.map((mod) => (
              <span
                key={mod}
                className="rounded-full border border-[#D9ECFA] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#246FC1]"
              >
                {mod}
              </span>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={onEditStep2}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-xs font-bold text-[#246FC1] transition hover:border-[#4F9FF0] hover:bg-[#EDF8FF] sm:self-center"
        >
          Editar datos
        </button>
      </motion.div>

      {/* Recommended / Selected Spotlight Card */}
      <div className="mt-5">
        {isLoading ? (
          <div className="animate-pulse rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-6">
            <div className="h-5 w-40 rounded bg-[#D9ECFA]" />
            <div className="mt-4 h-8 w-56 rounded bg-[#D9ECFA]" />
            <div className="mt-3 h-4 w-3/4 rounded bg-[#E6F1FA]" />
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="h-10 rounded-xl bg-[#E6F1FA]" />
              <div className="h-10 rounded-xl bg-[#E6F1FA]" />
              <div className="h-10 rounded-xl bg-[#E6F1FA]" />
            </div>
          </div>
        ) : hasError || !activeDetails ? (
          <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-6 text-center">
            <p className="font-manrope text-base font-bold text-[#102F4B]">
              No pudimos cargar las tarifas en este momento.
            </p>
            <p className="mt-1 text-xs text-[#6C8398]">
              Puedes reintentar o continuar para terminar la activación de tu cuenta.
            </p>
            <button
              type="button"
              onClick={() => {
                void plansQuery.refetch();
                void bundlesQuery.refetch();
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1B59A1]"
            >
              <RefreshCw size={14} />
              Reintentar
            </button>
          </div>
        ) : (
          <motion.div
            key={`${activeDetails.kind}-${activeDetails.id}-${billingCycle}`}
            initial={{ opacity: 0, y: 10, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.28, ease: FIELD_EASE }}
            className="relative overflow-hidden rounded-2xl border-2 border-[#4F9FF0] bg-gradient-to-br from-[#F4FAFF] via-white to-[#EDF8FF]/70 p-5 shadow-[0_14px_38px_rgba(36,111,193,0.12)] sm:p-6"
          >
            {/* Subtle animated shine */}
            <motion.div
              aria-hidden="true"
              className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-[#4F9FF0]/15 blur-2xl"
              animate={{ scale: [1, 1.15, 1], opacity: [0.5, 0.85, 0.5] }}
              transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
            />

            <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
                      isUsingRecommended
                        ? "bg-[#246FC1] text-white shadow-sm"
                        : "bg-[#178C68] text-white shadow-sm"
                    }`}
                  >
                    <Sparkles size={12} />
                    {isUsingRecommended
                      ? recommendation.source === "preferred"
                        ? "Elegido desde tarifas"
                        : "Recomendado para ti"
                      : "Plan seleccionado"}
                  </span>

                  {activeDetails.discountPercent > 0 && (
                    <span className="rounded-full bg-[#D8F5EB] px-2.5 py-1 text-[11px] font-bold text-[#178C68]">
                      {activeDetails.discountPercent}% dto. combo
                    </span>
                  )}

                  {!isUsingRecommended && recommendation.offer && (
                    <button
                      type="button"
                      onClick={() => setManualOffer(null)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#D9ECFA] bg-white px-2.5 py-1 text-[11px] font-bold text-[#246FC1] transition hover:border-[#4F9FF0]"
                    >
                      <RotateCcw size={11} />
                      Volver al recomendado
                    </button>
                  )}
                </div>

                <h3 className="mt-3 font-manrope text-2xl font-extrabold text-[#102F4B]">
                  {activeDetails.name}
                </h3>
                <p className="mt-1 text-sm text-[#526E85]">{activeDetails.subtitle}</p>

                {isUsingRecommended && recommendation.reason && (
                  <p className="mt-2.5 inline-flex items-start gap-1.5 rounded-xl bg-white/90 border border-[#D9ECFA] px-3 py-2 text-xs font-medium text-[#246FC1]">
                    <Zap size={13} className="mt-0.5 shrink-0" />
                    <span>{recommendation.reason}</span>
                  </p>
                )}
              </div>

              {/* Price column */}
              <div className="shrink-0 rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-sm sm:min-w-[190px] sm:text-right">
                {activeDetails.quoteOnly ? (
                  <>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#6C8398]">
                      Tarifa personalizada
                    </p>
                    <p className="mt-1 font-manrope text-2xl font-extrabold text-[#102F4B]">
                      A medida
                    </p>
                    <p className="mt-1 text-[11px] text-[#6C8398]">
                      Ajustada a tu volumen real
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#6C8398]">
                      Pago {billingCycle === "monthly" ? "mensual" : "anual"}
                    </p>
                    <p className="mt-1 font-manrope text-3xl font-extrabold tracking-tight text-[#102F4B] tabular-nums">
                      {formatCopClean(
                        billingCycle === "monthly"
                          ? activeDetails.monthlyPrice
                          : activeDetails.yearlyPrice,
                      )}
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-[#6C8398]">
                      / {billingCycle === "monthly" ? "mes" : "año"}
                    </p>
                    {billingCycle === "yearly" && saving ? (
                      <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#D8F5EB] px-2 py-0.5 text-[11px] font-bold text-[#178C68]">
                        Ahorras {money(saving.amount)} ({percent(saving.percent)}%)
                      </p>
                    ) : billingCycle === "monthly" && saving ? (
                      <p className="mt-1.5 text-[11px] font-semibold text-[#178C68]">
                        Anual: {formatCopClean(activeDetails.yearlyPrice)} (ahorras {percent(saving.percent)}%)
                      </p>
                    ) : null}
                  </>
                )}
              </div>
            </div>

            {/* Key Capacity Chips */}
            {(activeDetails.docsLabel ||
              activeDetails.employeesLabel ||
              activeDetails.usersLabel ||
              activeDetails.hasPos ||
              activeDetails.hasApi ||
              activeDetails.hasCertificate) && (
              <div className="relative mt-4 flex flex-wrap gap-2 border-t border-[#D9ECFA]/80 pt-4">
                {activeDetails.docsLabel && (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 py-1.5 text-xs font-bold text-[#102F4B]">
                    <FileText size={13} className="text-[#4F9FF0]" />
                    {activeDetails.docsLabel}
                  </span>
                )}
                {activeDetails.employeesLabel && (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 py-1.5 text-xs font-bold text-[#102F4B]">
                    <Users size={13} className="text-[#4F9FF0]" />
                    {activeDetails.employeesLabel}
                  </span>
                )}
                {activeDetails.usersLabel && (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 py-1.5 text-xs font-bold text-[#102F4B]">
                    <Users size={13} className="text-[#246FC1]" />
                    {activeDetails.usersLabel}
                  </span>
                )}
                {activeDetails.hasPos && (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#BCE8D7] bg-[#EBFBF5] px-3 py-1.5 text-xs font-bold text-[#178C68]">
                    <Check size={13} strokeWidth={2.5} />
                    POS electrónico
                  </span>
                )}
                {activeDetails.hasApi && (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#BCE8D7] bg-[#EBFBF5] px-3 py-1.5 text-xs font-bold text-[#178C68]">
                    <Check size={13} strokeWidth={2.5} />
                    API & Webhooks
                  </span>
                )}
                {activeDetails.hasCertificate && (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#BCE8D7] bg-[#EBFBF5] px-3 py-1.5 text-xs font-bold text-[#178C68]">
                    <Check size={13} strokeWidth={2.5} />
                    Certificado anual
                  </span>
                )}
              </div>
            )}

            {activeDetails.features.length > 0 && (
              <ul className="relative mt-4 grid gap-2 text-xs text-[#39566F] sm:grid-cols-2">
                {activeDetails.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check size={14} className="mt-0.5 shrink-0 text-[#178C68]" />
                    <span className="leading-snug">{feat}</span>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </div>

      {/* Dynamic Plan Switcher */}
      {!isLoading && !hasError && (
        <div ref={switcherRef} className="mt-4">
          <button
            type="button"
            onClick={handleOpenSwitcher}
            aria-expanded={switcherOpen}
            className="flex w-full items-center justify-between rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] px-4 py-3 text-left text-sm font-bold text-[#246FC1] transition hover:border-[#4F9FF0] hover:bg-white"
          >
            <span className="inline-flex items-center gap-2">
              <Layers size={16} />
              {switcherOpen ? "Ocultar otros planes" : "¿Prefieres otro plan? Ver y cambiar"}
            </span>
            {switcherOpen ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
          </button>

          {switcherOpen && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: FIELD_EASE }}
              className="mt-3 rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-sm"
            >
              {/* Category tabs */}
              <div
                role="tablist"
                aria-label="Categorías de planes"
                className="flex flex-wrap gap-2 border-b border-[#E6F1FA] pb-3"
              >
                {categoryTabs.map((tab) => {
                  const active = activeCategory === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveCategory(tab.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                        active
                          ? "bg-[#246FC1] text-white shadow-sm"
                          : "bg-[#F4F9FF] text-[#39566F] hover:bg-[#EDF8FF] hover:text-[#102F4B]"
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                          active ? "bg-white/20 text-white" : "bg-white text-[#246FC1]"
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Offers grid */}
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {activeCategory === "bundles"
                  ? bundles.map((bundle) => {
                      const offerRef: SelectedOffer = { kind: "bundle", id: bundle.id };
                      const selected = isSameOffer(activeOffer, offerRef);
                      const recommended = isSameOffer(recommendation.offer, offerRef);
                      const price =
                        billingCycle === "monthly" ? bundle.monthly_price : bundle.yearly_price;
                      return (
                        <motion.button
                          key={`bundle-${bundle.id}`}
                          type="button"
                          whileHover={{ y: -2 }}
                          whileTap={{ scale: 0.985 }}
                          onClick={() => handleSelectOffer(offerRef)}
                          className={`flex min-w-0 flex-col justify-between rounded-2xl border p-4 text-left transition-colors ${
                            selected
                              ? "border-[#246FC1] bg-[#EDF8FF]/90 ring-2 ring-[#246FC1]/12"
                              : "border-[#D9ECFA] bg-[#F8FCFF] hover:border-[#4F9FF0] hover:bg-white"
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-manrope text-sm font-extrabold text-[#102F4B]">
                                Combo {bundle.name}
                              </p>
                              {recommended ? (
                                <span className="shrink-0 rounded-full bg-[#246FC1] px-2 py-0.5 text-[10px] font-bold text-white">
                                  Ideal
                                </span>
                              ) : selected ? (
                                <CheckCircle2 size={16} className="shrink-0 text-[#178C68]" />
                              ) : null}
                            </div>
                            <p className="mt-1 text-[11px] text-[#6C8398]">
                              {bundle.billing_plan_details.name} + {bundle.payroll_plan_details.name}
                            </p>
                          </div>
                          <div className="mt-3 flex items-baseline justify-between gap-2 border-t border-[#D9ECFA]/70 pt-2.5">
                            <span className="font-manrope text-base font-extrabold text-[#102F4B] tabular-nums">
                              {bundle.quote_only ? "A medida" : formatCopClean(price)}
                            </span>
                            {!bundle.quote_only && (
                              <span className="text-[11px] font-semibold text-[#6C8398]">
                                /{billingCycle === "monthly" ? "mes" : "año"}
                              </span>
                            )}
                          </div>
                        </motion.button>
                      );
                    })
                  : (activeCategory === "invoicing" ? invoicingPlans : payrollPlans).map((plan) => {
                      const offerRef: SelectedOffer = { kind: "plan", id: plan.id };
                      const selected = isSameOffer(activeOffer, offerRef);
                      const recommended = isSameOffer(recommendation.offer, offerRef);
                      const price =
                        billingCycle === "monthly" ? plan.monthly_price : plan.yearly_price;
                      const capText =
                        plan.plan_type === "payroll_addon"
                          ? (plan.max_employees ?? 0) > 0
                            ? `Hasta ${plan.max_employees} empleados`
                            : "Nómina electrónica"
                          : (plan.max_documents_per_month ?? 0) > 0
                            ? `Hasta ${plan.max_documents_per_month} docs/mes`
                            : plan.quote_only
                              ? "Volumen personalizado"
                              : "Facturación electrónica";
                      return (
                        <motion.button
                          key={`plan-${plan.id}`}
                          type="button"
                          whileHover={{ y: -2 }}
                          whileTap={{ scale: 0.985 }}
                          onClick={() => handleSelectOffer(offerRef)}
                          className={`flex min-w-0 flex-col justify-between rounded-2xl border p-4 text-left transition-colors ${
                            selected
                              ? "border-[#246FC1] bg-[#EDF8FF]/90 ring-2 ring-[#246FC1]/12"
                              : "border-[#D9ECFA] bg-[#F8FCFF] hover:border-[#4F9FF0] hover:bg-white"
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-manrope text-sm font-extrabold text-[#102F4B]">
                                {plan.name}
                              </p>
                              {recommended ? (
                                <span className="shrink-0 rounded-full bg-[#246FC1] px-2 py-0.5 text-[10px] font-bold text-white">
                                  Ideal
                                </span>
                              ) : selected ? (
                                <CheckCircle2 size={16} className="shrink-0 text-[#178C68]" />
                              ) : null}
                            </div>
                            <p className="mt-1 text-[11px] text-[#6C8398]">{capText}</p>
                            {plan.has_cash_register && (
                              <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#EBFBF5] px-2 py-0.5 text-[10px] font-bold text-[#178C68]">
                                Incluye POS
                              </span>
                            )}
                          </div>
                          <div className="mt-3 flex items-baseline justify-between gap-2 border-t border-[#D9ECFA]/70 pt-2.5">
                            <span className="font-manrope text-base font-extrabold text-[#102F4B] tabular-nums">
                              {plan.quote_only ? "A medida" : formatCopClean(price)}
                            </span>
                            {!plan.quote_only && (
                              <span className="text-[11px] font-semibold text-[#6C8398]">
                                /{billingCycle === "monthly" ? "mes" : "año"}
                              </span>
                            )}
                          </div>
                        </motion.button>
                      );
                    })}
              </div>
            </motion.div>
          )}
        </div>
      )}

      {/* Footer CTAs */}
      <div className="mt-8 flex flex-col-reverse items-stretch justify-between gap-3 border-t border-[#E6F1FA] pt-6 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={onEditStep2}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-4 py-3 text-sm font-semibold text-[#39566F] transition hover:border-[#4F9FF0] hover:text-[#102F4B]"
        >
          <ArrowLeft size={15} />
          Volver al paso 2
        </button>

        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center">
          {!isLoading && !hasError && (
            <button
              type="button"
              onClick={handleOpenSwitcher}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-4 py-3 text-sm font-semibold text-[#246FC1] transition hover:border-[#4F9FF0] hover:bg-[#EDF8FF]"
            >
              Cambiar plan
            </button>
          )}
          <motion.button
            type="button"
            disabled={isLoading}
            whileHover={!isLoading ? { scale: 1.015 } : undefined}
            whileTap={!isLoading ? { scale: 0.985 } : undefined}
            onClick={handleFinish}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold transition-all ${
              isLoading
                ? "cursor-wait bg-[#D9ECFA] text-[#6C8398]"
                : "bg-[#246FC1] text-white shadow-[0_8px_24px_rgba(36,111,193,0.28)] hover:bg-[#1B59A1]"
            }`}
          >
            <span>
              {isLoading
                ? "Calculando plan..."
                : activeDetails?.quoteOnly
                  ? "Solicitar cotización"
                  : "Comprar plan"}
            </span>
            <ArrowRight size={16} />
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
}
