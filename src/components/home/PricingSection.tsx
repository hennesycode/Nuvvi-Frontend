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
  Sparkles,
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
      className="relative z-10 scroll-mt-24 py-16 sm:py-24"
      aria-labelledby="planes-heading"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-nuvvi/25 bg-nuvvi/10 px-3.5 py-1 text-xs font-semibold text-nuvvi">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Planes sincronizados en tiempo real
          </span>
          <h2
            id="planes-heading"
            className="mt-4 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl lg:text-[2.75rem]"
          >
            Planes diseñados para crecer con tu operación
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted sm:text-lg">
            Elige el plan ideal según tu volumen de documentos electrónicos, usuarios y módulos
            activos. Cambia o escala tu suscripción cuando tu empresa lo necesite.
          </p>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 rounded-2xl border border-card-border bg-card/85 p-3 shadow-sm backdrop-blur-md lg:flex-row lg:px-4">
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
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                    active
                      ? "bg-nuvvi text-white shadow-sm"
                      : "text-muted hover:bg-muted/10 hover:text-foreground"
                  }`}
                >
                  <span>{tab.label}</span>
                  {!isLoading && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        active
                          ? "bg-white/20 text-white"
                          : "bg-card-border/70 text-foreground/80"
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
            className="inline-flex items-center rounded-xl border border-card-border bg-background/80 p-1"
            role="group"
            aria-label="Periodicidad de facturación"
          >
            <button
              type="button"
              onClick={() => setBillingCycle("monthly")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all sm:text-sm ${
                billingCycle === "monthly"
                  ? "bg-foreground text-background shadow-sm"
                  : "text-muted hover:text-foreground"
              }`}
            >
              Mensual
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle("yearly")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all sm:text-sm ${
                billingCycle === "yearly"
                  ? "bg-foreground text-background shadow-sm"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <span>Anual</span>
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                Ahorra
              </span>
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="flex h-[420px] animate-pulse flex-col justify-between rounded-2xl border border-card-border bg-card/80 p-6"
              >
                <div className="space-y-4">
                  <div className="h-5 w-1/3 rounded bg-card-border/70" />
                  <div className="h-8 w-2/3 rounded bg-card-border/70" />
                  <div className="h-12 w-1/2 rounded bg-card-border/70" />
                  <div className="space-y-2 pt-4">
                    <div className="h-4 w-full rounded bg-card-border/60" />
                    <div className="h-4 w-5/6 rounded bg-card-border/60" />
                    <div className="h-4 w-4/6 rounded bg-card-border/60" />
                  </div>
                </div>
                <div className="h-11 w-full rounded-xl bg-card-border/70" />
              </div>
            ))}
          </div>
        ) : hasError ? (
          <div className="mt-10 rounded-2xl border border-card-border bg-card/90 p-8 text-center backdrop-blur-md">
            <p className="text-base font-semibold text-foreground">
              No pudimos cargar los planes en este momento.
            </p>
            <p className="mt-1 text-sm text-muted">
              Intenta recargar la consulta para ver las tarifas vigentes.
            </p>
            <button
              type="button"
              onClick={() => {
                void plansQuery.refetch();
                void bundlesQuery.refetch();
              }}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-nuvvi px-4 py-2 text-sm font-semibold text-white transition hover:opacity-95"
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
                const price =
                  billingCycle === "monthly" ? bundle.monthly_price : bundle.yearly_price;
                const isFeatured = idx === 1 || bundles.length === 1;
                return (
                  <article
                    key={bundle.id}
                    className={`relative flex flex-col justify-between rounded-2xl border p-6 shadow-sm backdrop-blur-md transition-all hover:-translate-y-0.5 hover:shadow-md ${
                      isFeatured
                        ? "border-nuvvi bg-card ring-1 ring-nuvvi/20"
                        : "border-card-border bg-card/90"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="inline-flex items-center gap-2 rounded-lg bg-nuvvi/10 px-2.5 py-1 text-xs font-semibold text-nuvvi">
                          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                          Combo
                        </div>
                        {Number(bundle.discount_percent) > 0 && (
                          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            {bundle.discount_percent}% dto.
                          </span>
                        )}
                      </div>

                      <h3 className="mt-4 text-xl font-bold text-foreground">{bundle.name}</h3>
                      <p className="mt-1 text-sm text-muted">
                        {bundle.billing_plan_details.name} + {bundle.payroll_plan_details.name}
                      </p>

                      <div className="mt-5 border-y border-card-border py-4">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-3xl font-extrabold tracking-tight text-foreground">
                            {formatCop(price)}
                          </span>
                          <span className="text-sm text-muted">
                            / {billingCycle === "monthly" ? "mes" : "año"}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted">
                          {billingCycle === "monthly"
                            ? `O ${formatCop(bundle.yearly_price)} pagando anual`
                            : `Equivale a ${formatCop(Number(bundle.yearly_price || 0) / 12)} / mes`}
                        </p>
                      </div>

                      <ul className="mt-5 space-y-2.5 text-sm text-foreground/90">
                        <li className="flex items-start gap-2.5">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-nuvvi" />
                          <span>
                            {bundle.billing_plan_details.annual_document_quota} documentos de
                            facturación al año
                          </span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-nuvvi" />
                          <span>
                            {bundle.payroll_plan_details.annual_document_quota} documentos de
                            nómina al año
                          </span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-nuvvi" />
                          <span>
                            Hasta {bundle.payroll_plan_details.max_employees} empleados y{" "}
                            {bundle.billing_plan_details.max_users} usuarios administrativos
                          </span>
                        </li>
                      </ul>
                    </div>

                    <Link
                      to="/login"
                      className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                        isFeatured
                          ? "bg-nuvvi text-white hover:opacity-95"
                          : "border border-card-border bg-background text-foreground hover:border-nuvvi/50 hover:text-nuvvi"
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
          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {visiblePlans.map((plan, idx) => {
              const includes =
                plan.features
                  .find((section) => section.title.toLowerCase().includes("incluye"))
                  ?.items.filter((item) => item.is_visible !== false) ??
                plan.features[0]?.items.filter((item) => item.is_visible !== false) ??
                [];

              const annualSavings =
                Number(plan.monthly_price || 0) * 12 - Number(plan.yearly_price || 0);
              const activePrice =
                billingCycle === "monthly" ? plan.monthly_price : plan.yearly_price;
              const isHighlighted =
                !plan.quote_only && (idx === 1 || (visiblePlans.length === 1 && idx === 0));

              return (
                <article
                  key={plan.id}
                  className={`relative flex flex-col justify-between rounded-2xl border p-6 shadow-sm backdrop-blur-md transition-all hover:-translate-y-0.5 hover:shadow-md ${
                    isHighlighted
                      ? "border-nuvvi bg-card ring-1 ring-nuvvi/25"
                      : plan.quote_only
                        ? "border-nuvvi/40 bg-nuvvi/[0.04]"
                        : "border-card-border bg-card/90"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-xl font-bold text-foreground">{plan.name}</h3>
                      {isHighlighted && (
                        <span className="shrink-0 rounded-full bg-nuvvi px-2.5 py-0.5 text-[11px] font-bold text-white">
                          Recomendado
                        </span>
                      )}
                      {plan.quote_only && (
                        <span className="shrink-0 rounded-full border border-nuvvi/30 bg-nuvvi/10 px-2.5 py-0.5 text-[11px] font-bold text-nuvvi">
                          A medida
                        </span>
                      )}
                    </div>

                    <p className="mt-1.5 min-h-[2.5rem] text-sm leading-relaxed text-muted">
                      {plan.short_description}
                    </p>

                    <div className="mt-5 border-y border-card-border py-4">
                      {plan.quote_only ? (
                        <div>
                          <p className="text-2xl font-extrabold text-nuvvi">
                            Precio por cotización
                          </p>
                          <p className="mt-1 text-xs text-muted">
                            Tarifa personalizada según volumen multiempresa o integración API.
                          </p>
                        </div>
                      ) : (
                        <div>
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-3xl font-extrabold tracking-tight text-foreground">
                              {formatCop(activePrice)}
                            </span>
                            <span className="text-sm text-muted">
                              / {billingCycle === "monthly" ? "mes" : "año"}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-muted">
                            {billingCycle === "yearly" && annualSavings > 0
                              ? `Ahorras ${formatCop(annualSavings)} frente al pago mensual`
                              : `Anual: ${formatCop(plan.yearly_price)}`}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                      <div className="flex items-center gap-1.5 rounded-lg border border-card-border bg-background/70 px-2.5 py-2 text-foreground/90">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-nuvvi" />
                        <span>
                          {plan.max_documents_per_month
                            ? `${plan.max_documents_per_month} docs/mes`
                            : `${plan.annual_document_quota} docs/año`}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 rounded-lg border border-card-border bg-background/70 px-2.5 py-2 text-foreground/90">
                        <Users className="h-3.5 w-3.5 shrink-0 text-nuvvi" />
                        <span>
                          {plan.max_employees
                            ? `${plan.max_employees} empleados`
                            : `${plan.max_users} usuario${plan.max_users === 1 ? "" : "s"}`}
                        </span>
                      </div>
                      {(plan.accountant_users ?? 0) > 0 && (
                        <div className="col-span-2 flex items-center gap-1.5 rounded-lg border border-card-border bg-background/70 px-2.5 py-2 text-foreground/90">
                          <Building2 className="h-3.5 w-3.5 shrink-0 text-nuvvi" />
                          <span>
                            Incluye {plan.accountant_users} acceso
                            {plan.accountant_users === 1 ? "" : "s"} para contador
                          </span>
                        </div>
                      )}
                    </div>

                    {includes.length > 0 && (
                      <ul className="mt-5 space-y-2.5 text-sm text-muted">
                        {includes.slice(0, 6).map((item, itemIdx) => (
                          <li key={itemIdx} className="flex items-start gap-2.5">
                            <Check
                              className="mt-0.5 h-4 w-4 shrink-0 text-nuvvi"
                              aria-hidden="true"
                            />
                            <span className="leading-snug text-foreground/85">{item.title}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <Link
                    to="/login"
                    className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                      isHighlighted
                        ? "bg-nuvvi text-white hover:opacity-95"
                        : "border border-card-border bg-background text-foreground hover:border-nuvvi/50 hover:text-nuvvi"
                    }`}
                  >
                    <span>{plan.quote_only ? "Solicitar asesoría" : "Comenzar con este plan"}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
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
    <div className="mt-10 rounded-2xl border border-card-border bg-card/85 p-10 text-center backdrop-blur-md">
      <p className="text-base font-semibold text-foreground">
        No hay planes publicados en {label} en este momento.
      </p>
      <p className="mt-1 text-sm text-muted">
        Cuando se habiliten desde el panel administrativo aparecerán aquí automáticamente.
      </p>
    </div>
  );
}
