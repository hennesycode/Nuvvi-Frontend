import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Building2,
  Check,
  FileText,
  Layers,
  RefreshCw,
  Users,
} from "lucide-react";
import apiClient from "@/api/client";
import type { ApiResponse, Plan, PlanBundle } from "@/types";

type PlanCategory = "invoicing" | "payroll_addon" | "bundles";
type BillingCycle = "monthly" | "yearly";

const CATEGORY_TABS: ReadonlyArray<{ id: PlanCategory; label: string }> = [
  { id: "invoicing", label: "Facturación electrónica" },
  { id: "payroll_addon", label: "Nómina electrónica" },
  { id: "bundles", label: "Combos todo incluido" },
];

const formatCop = (value: string | number | null | undefined) =>
  new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

const extractRows = <T,>(data?: ApiResponse<T> | T[]): T[] =>
  Array.isArray(data) ? data : data?.results ?? [];

export function PricingSection() {
  const [category, setCategory] = useState<PlanCategory>("invoicing");
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");

  const plansQuery = useQuery({
    queryKey: ["home-commercial-proposals"],
    queryFn: async () =>
      extractRows(
        (await apiClient.get<ApiResponse<Plan> | Plan[]>("/plans/commercial-proposals/")).data,
      ),
    staleTime: 60_000,
  });

  const bundlesQuery = useQuery({
    queryKey: ["home-plan-bundles"],
    queryFn: async () =>
      extractRows(
        (await apiClient.get<ApiResponse<PlanBundle> | PlanBundle[]>("/plan-bundles/")).data,
      ),
    staleTime: 60_000,
  });

  const plans = useMemo(() => plansQuery.data ?? [], [plansQuery.data]);
  const bundles = useMemo(() => bundlesQuery.data ?? [], [bundlesQuery.data]);

  const invoicingPlans = useMemo(
    () =>
      plans.filter(
        (plan) => plan.plan_type === "invoicing" || plan.plan_type === "enterprise",
      ),
    [plans],
  );

  const payrollPlans = useMemo(
    () => plans.filter((plan) => plan.plan_type === "payroll_addon"),
    [plans],
  );

  const visiblePlans = category === "invoicing" ? invoicingPlans : payrollPlans;
  const standardPlans = useMemo(
    () => visiblePlans.filter((plan) => !plan.quote_only),
    [visiblePlans],
  );
  const quotePlans = useMemo(
    () => visiblePlans.filter((plan) => plan.quote_only),
    [visiblePlans],
  );

  const isLoading = plansQuery.isLoading || bundlesQuery.isLoading;
  const hasError = plansQuery.isError && bundlesQuery.isError;

  const getCategoryCount = (id: PlanCategory) => {
    if (id === "invoicing") return invoicingPlans.length;
    if (id === "payroll_addon") return payrollPlans.length;
    return bundles.length;
  };

  return (
    <section
      id="planes"
      className="relative scroll-mt-24 overflow-hidden bg-gradient-to-b from-white via-[#F6FAFE] to-[#EDF8FF] py-20 sm:py-24 lg:py-28"
      aria-labelledby="planes-heading"
    >
      <div
        className="pointer-events-none absolute -top-24 left-1/2 h-72 w-[760px] -translate-x-1/2 rounded-full bg-[#D8EEFF]/45 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto max-w-[1240px] px-5 md:px-8 lg:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-[#246FC1]">
            Planes y tarifas Nuvvi
          </p>
          <h2
            id="planes-heading"
            className="font-manrope text-[32px] font-extrabold leading-[1.12] text-[#102F4B] md:text-[40px] lg:text-[46px]"
          >
            Planes diseñados para crecer con tu operación
          </h2>
          <p className="mx-auto mt-4 max-w-[650px] text-base leading-[1.6] text-[#39566F] sm:text-lg">
            Elige el plan ideal según tu volumen de documentos electrónicos, usuarios y módulos
            activos. Cambia o escala tu suscripción cuando tu empresa lo necesite.
          </p>
        </div>

        {/* Barra de categorías y periodicidad */}
        <div className="mt-10 flex flex-col items-center justify-between gap-4 rounded-2xl border border-[#D9ECFA] bg-white p-3 shadow-[0_4px_20px_rgba(79,159,240,0.06)] lg:flex-row lg:px-4">
          <div
            role="tablist"
            aria-label="Categorías de planes"
            className="flex w-full flex-wrap items-center justify-center gap-2 lg:w-auto lg:justify-start"
          >
            {CATEGORY_TABS.map((tab) => {
              const active = category === tab.id;
              const count = getCategoryCount(tab.id);
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all ${
                    active
                      ? "bg-[#246FC1] text-white shadow-sm"
                      : "text-[#39566F] hover:bg-[#EDF8FF] hover:text-[#102F4B]"
                  }`}
                >
                  <span>{tab.label}</span>
                  {!isLoading && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        active
                          ? "bg-white/20 text-white"
                          : "bg-[#EDF8FF] text-[#246FC1]"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div
            className="inline-flex items-center rounded-xl border border-[#D9ECFA] bg-[#F4F9FF] p-1"
            role="group"
            aria-label="Periodicidad de facturación"
          >
            <button
              type="button"
              onClick={() => setBillingCycle("monthly")}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-all sm:text-sm ${
                billingCycle === "monthly"
                  ? "bg-[#102F4B] text-white shadow-sm"
                  : "text-[#39566F] hover:text-[#102F4B]"
              }`}
            >
              Mensual
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle("yearly")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-all sm:text-sm ${
                billingCycle === "yearly"
                  ? "bg-[#102F4B] text-white shadow-sm"
                  : "text-[#39566F] hover:text-[#102F4B]"
              }`}
            >
              <span>Anual</span>
              <span className="rounded-full bg-[#D8F5EB] px-2 py-0.5 text-[10px] font-bold text-[#178C68]">
                Ahorra
              </span>
            </button>
          </div>
        </div>

        {/* Contenido dinámico */}
        {isLoading ? (
          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="flex h-[430px] animate-pulse flex-col justify-between rounded-[20px] border border-[#D9ECFA] bg-white p-6"
              >
                <div className="space-y-4">
                  <div className="h-5 w-1/3 rounded bg-[#EDF8FF]" />
                  <div className="h-8 w-2/3 rounded bg-[#EDF8FF]" />
                  <div className="h-12 w-1/2 rounded bg-[#EDF8FF]" />
                  <div className="space-y-2.5 pt-4">
                    <div className="h-4 w-full rounded bg-[#F4F9FF]" />
                    <div className="h-4 w-5/6 rounded bg-[#F4F9FF]" />
                    <div className="h-4 w-4/6 rounded bg-[#F4F9FF]" />
                  </div>
                </div>
                <div className="h-11 w-full rounded-xl bg-[#EDF8FF]" />
              </div>
            ))}
          </div>
        ) : hasError ? (
          <div className="mt-10 rounded-[20px] border border-[#D9ECFA] bg-white p-8 text-center shadow-[0_4px_20px_rgba(79,159,240,0.06)]">
            <p className="text-base font-bold text-[#102F4B]">
              No pudimos cargar los planes en este momento.
            </p>
            <p className="mt-1 text-sm text-[#6C8398]">
              Intenta recargar la consulta para ver las tarifas vigentes.
            </p>
            <button
              type="button"
              onClick={() => {
                void plansQuery.refetch();
                void bundlesQuery.refetch();
              }}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#246FC1] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1B59A1]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Reintentar
            </button>
          </div>
        ) : category === "bundles" ? (
          bundles.length === 0 ? (
            <EmptyCategoryState label="Combos todo incluido" />
          ) : (
            <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {bundles.map((bundle, idx) => {
                const monthlyNum = Number(bundle.monthly_price || 0);
                const yearlyNum = Number(bundle.yearly_price || 0);
                const activePrice =
                  billingCycle === "monthly" ? bundle.monthly_price : bundle.yearly_price;
                const annualSavings = monthlyNum > 0 && yearlyNum > 0 ? monthlyNum * 12 - yearlyNum : 0;
                const isFeatured = idx === 1 || bundles.length === 1;

                return (
                  <article
                    key={bundle.id}
                    className={`relative flex flex-col justify-between rounded-[20px] bg-white p-6 transition-all duration-[220ms] hover:-translate-y-1 ${
                      isFeatured
                        ? "border-2 border-[#4F9FF0] shadow-[0_14px_38px_rgba(36,111,193,0.14)]"
                        : "border border-[#D9ECFA] shadow-[0_4px_20px_rgba(79,159,240,0.05)] hover:border-[#4F9FF0] hover:shadow-[0_12px_32px_rgba(79,159,240,0.12)]"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF8FF] px-3 py-1 text-xs font-semibold text-[#246FC1]">
                          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                          Combo
                        </span>
                        {Number(bundle.discount_percent) > 0 && (
                          <span className="rounded-full bg-[#D8F5EB] px-2.5 py-1 text-xs font-bold text-[#178C68]">
                            {bundle.discount_percent}% dto.
                          </span>
                        )}
                      </div>

                      <h3 className="mt-4 font-manrope text-xl font-bold text-[#102F4B]">
                        {bundle.name}
                      </h3>
                      <p className="mt-1 text-sm text-[#6C8398]">
                        {bundle.billing_plan_details.name} + {bundle.payroll_plan_details.name}
                      </p>

                      <div className="mt-5 border-y border-[#E6F1FA] py-4">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-manrope text-3xl font-extrabold tracking-tight text-[#102F4B]">
                            {formatCop(activePrice)}
                          </span>
                          <span className="text-sm font-medium text-[#6C8398]">
                            / {billingCycle === "monthly" ? "mes" : "año"}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs font-medium text-[#6C8398]">
                          {billingCycle === "monthly" ? (
                            <>Anual: {formatCop(bundle.yearly_price)}</>
                          ) : annualSavings > 0 ? (
                            <span className="font-semibold text-[#178C68]">
                              Ahorras {formatCop(annualSavings)} al año (equiv.{" "}
                              {formatCop(yearlyNum / 12)}/mes)
                            </span>
                          ) : (
                            <>Equivale a {formatCop(yearlyNum / 12)} / mes</>
                          )}
                        </p>
                      </div>

                      <ul className="mt-5 space-y-2.5 text-sm text-[#39566F]">
                        <li className="flex items-start gap-2.5">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#4F9FF0]" />
                          <span>
                            {bundle.billing_plan_details.annual_document_quota} documentos de
                            facturación al año
                          </span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#4F9FF0]" />
                          <span>
                            {bundle.payroll_plan_details.annual_document_quota} documentos de
                            nómina al año
                          </span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#4F9FF0]" />
                          <span>
                            Hasta {bundle.payroll_plan_details.max_employees} empleados y{" "}
                            {bundle.billing_plan_details.max_users} usuarios administrativos
                          </span>
                        </li>
                      </ul>
                    </div>

                    <Link
                      to="/comenzar"
                      className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                        isFeatured
                          ? "bg-[#246FC1] text-white shadow-sm hover:bg-[#1B59A1]"
                          : "border border-[#D9ECFA] bg-[#EDF8FF] text-[#246FC1] hover:border-[#246FC1] hover:bg-[#246FC1] hover:text-white"
                      }`}
                    >
                      <span>Elegir combo</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </article>
                );
              })}
            </div>
          )
        ) : visiblePlans.length === 0 ? (
          <EmptyCategoryState
            label={
              category === "invoicing" ? "Facturación electrónica" : "Nómina electrónica"
            }
          />
        ) : (
          <div className="mt-10 space-y-6">
            {standardPlans.length > 0 && (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {standardPlans.map((plan, idx) => {
                  const includes =
                    plan.features
                      .find((section) => section.title.toLowerCase().includes("incluye"))
                      ?.items.filter((item) => item.is_visible !== false) ??
                    plan.features[0]?.items.filter((item) => item.is_visible !== false) ??
                    [];

                  const monthlyNum = Number(plan.monthly_price || 0);
                  const yearlyNum = Number(plan.yearly_price || 0);
                  const annualSavings =
                    monthlyNum > 0 && yearlyNum > 0 ? monthlyNum * 12 - yearlyNum : 0;
                  const activePrice =
                    billingCycle === "monthly" ? plan.monthly_price : plan.yearly_price;
                  const isHighlighted =
                    idx === 1 || (standardPlans.length === 1 && idx === 0);

                  const docLabel =
                    (plan.max_documents_per_month ?? 0) > 0
                      ? `${plan.max_documents_per_month} docs/mes`
                      : (plan.annual_document_quota ?? 0) > 0
                        ? `${plan.annual_document_quota} docs/año`
                        : null;

                  const capacityLabel =
                    (plan.max_employees ?? 0) > 0
                      ? `${plan.max_employees} empleado${plan.max_employees === 1 ? "" : "s"}`
                      : (plan.max_users ?? 0) > 0
                        ? `${plan.max_users} usuario${plan.max_users === 1 ? "" : "s"}`
                        : null;

                  return (
                    <article
                      key={plan.id}
                      className={`relative flex flex-col justify-between rounded-[20px] bg-white p-6 transition-all duration-[220ms] hover:-translate-y-1 ${
                        isHighlighted
                          ? "border-2 border-[#4F9FF0] shadow-[0_14px_38px_rgba(36,111,193,0.14)]"
                          : "border border-[#D9ECFA] shadow-[0_4px_20px_rgba(79,159,240,0.05)] hover:border-[#4F9FF0] hover:shadow-[0_12px_32px_rgba(79,159,240,0.12)]"
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-manrope text-xl font-bold text-[#102F4B]">
                            {plan.name}
                          </h3>
                          {isHighlighted && (
                            <span className="shrink-0 rounded-full bg-[#246FC1] px-2.5 py-1 text-[11px] font-bold text-white">
                              Recomendado
                            </span>
                          )}
                        </div>

                        {plan.short_description && (
                          <p className="mt-2 min-h-[3rem] text-sm leading-[1.6] text-[#6C8398]">
                            {plan.short_description}
                          </p>
                        )}

                        <div className="mt-5 border-y border-[#E6F1FA] py-4">
                          <div className="flex items-baseline gap-1.5">
                            <span className="font-manrope text-3xl font-extrabold tracking-tight text-[#102F4B]">
                              {formatCop(activePrice)}
                            </span>
                            <span className="text-sm font-medium text-[#6C8398]">
                              / {billingCycle === "monthly" ? "mes" : "año"}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs font-medium text-[#6C8398]">
                            {billingCycle === "yearly" ? (
                              annualSavings > 0 ? (
                                <span className="font-semibold text-[#178C68]">
                                  Ahorras {formatCop(annualSavings)} frente al pago mensual
                                </span>
                              ) : (
                                <>Mensual: {formatCop(plan.monthly_price)}</>
                              )
                            ) : (
                              <>Anual: {formatCop(plan.yearly_price)}</>
                            )}
                          </p>
                        </div>

                        {(docLabel || capacityLabel || (plan.accountant_users ?? 0) > 0) && (
                          <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                            {docLabel && (
                              <div className="flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-[#F6FAFE] px-3 py-2 font-medium text-[#102F4B]">
                                <FileText className="h-3.5 w-3.5 shrink-0 text-[#4F9FF0]" />
                                <span>{docLabel}</span>
                              </div>
                            )}
                            {capacityLabel && (
                              <div className="flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-[#F6FAFE] px-3 py-2 font-medium text-[#102F4B]">
                                <Users className="h-3.5 w-3.5 shrink-0 text-[#4F9FF0]" />
                                <span>{capacityLabel}</span>
                              </div>
                            )}
                            {(plan.accountant_users ?? 0) > 0 && (
                              <div className="col-span-2 flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-[#F6FAFE] px-3 py-2 font-medium text-[#102F4B]">
                                <Building2 className="h-3.5 w-3.5 shrink-0 text-[#4F9FF0]" />
                                <span>
                                  Incluye {plan.accountant_users} acceso
                                  {plan.accountant_users === 1 ? "" : "s"} para contador
                                </span>
                              </div>
                            )}
                          </div>
                        )}

                        {includes.length > 0 && (
                          <ul className="mt-5 space-y-2.5 text-sm text-[#39566F]">
                            {includes.slice(0, 6).map((item, itemIdx) => (
                              <li key={itemIdx} className="flex items-start gap-2.5">
                                <Check
                                  className="mt-0.5 h-4 w-4 shrink-0 text-[#4F9FF0]"
                                  aria-hidden="true"
                                />
                                <span className="leading-snug">{item.title}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <Link
                        to={`/comenzar?plan=${plan.id}`}
                        className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                          isHighlighted
                            ? "bg-[#246FC1] text-white shadow-sm hover:bg-[#1B59A1]"
                            : "border border-[#D9ECFA] bg-[#EDF8FF] text-[#246FC1] hover:border-[#246FC1] hover:bg-[#246FC1] hover:text-white"
                        }`}
                      >
                        <span>Comenzar con este plan</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Planes por cotización a lo ancho de las 3 columnas */}
            {quotePlans.map((plan) => {
              const includes =
                plan.features
                  .find((section) => section.title.toLowerCase().includes("incluye"))
                  ?.items.filter((item) => item.is_visible !== false) ??
                plan.features[0]?.items.filter((item) => item.is_visible !== false) ??
                [];

              return (
                <article
                  key={plan.id}
                  className="rounded-[20px] border border-[#BFDDFB] bg-white p-6 shadow-[0_8px_30px_rgba(79,159,240,0.08)] transition-all duration-[220ms] hover:border-[#4F9FF0] lg:p-8"
                >
                  <div className="grid items-center gap-6 lg:grid-cols-12 lg:gap-8">
                    <div className="lg:col-span-7">
                      <div className="flex flex-wrap items-center gap-3">
                        <h3 className="font-manrope text-2xl font-extrabold text-[#102F4B]">
                          {plan.name}
                        </h3>
                        <span className="rounded-full border border-[#BFDDFB] bg-[#EDF8FF] px-3 py-1 text-xs font-bold text-[#246FC1]">
                          A medida
                        </span>
                      </div>
                      {plan.short_description && (
                        <p className="mt-2 text-sm leading-[1.6] text-[#6C8398] sm:text-base">
                          {plan.short_description}
                        </p>
                      )}

                      {includes.length > 0 && (
                        <ul className="mt-5 grid gap-2.5 text-sm text-[#39566F] sm:grid-cols-2">
                          {includes.slice(0, 6).map((item, itemIdx) => (
                            <li key={itemIdx} className="flex items-start gap-2">
                              <Check
                                className="mt-0.5 h-4 w-4 shrink-0 text-[#4F9FF0]"
                                aria-hidden="true"
                              />
                              <span>{item.title}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="rounded-2xl border border-[#D9ECFA] bg-[#F6FAFE] p-6 lg:col-span-5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#246FC1]">
                        Plan corporativo
                      </p>
                      <p className="mt-1 font-manrope text-2xl font-extrabold text-[#102F4B]">
                        Precio por cotización
                      </p>
                      <p className="mt-2 text-sm leading-relaxed text-[#6C8398]">
                        Tarifa personalizada según volumen de documentos, múltiples empresas o
                        integración vía API.
                      </p>
                      <Link
                        to={`/comenzar?plan=${plan.id}`}
                        className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#102F4B] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#1A466E]"
                      >
                        <span>Solicitar asesoría</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function EmptyCategoryState({ label }: { label: string }) {
  return (
    <div className="mt-10 rounded-[20px] border border-[#D9ECFA] bg-white p-10 text-center shadow-[0_4px_20px_rgba(79,159,240,0.05)]">
      <p className="text-base font-bold text-[#102F4B]">
        No hay planes publicados en {label} en este momento.
      </p>
      <p className="mt-1 text-sm text-[#6C8398]">
        Cuando se habiliten desde el panel administrativo aparecerán aquí automáticamente.
      </p>
    </div>
  );
}
