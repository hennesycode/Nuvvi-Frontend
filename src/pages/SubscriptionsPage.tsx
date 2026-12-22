import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Building2, Check, ChevronLeft, ChevronRight, Clock3, CreditCard, FileText, Loader2, Plus, RefreshCw, Search, ShieldCheck, Users, X } from "lucide-react";
import { toast } from "@/lib/notify";
import apiClient from "@/api/client";
import { PageHeader } from "@/components/common/PageHeader";
import { useCurrentUser } from "@/hooks/use-auth";
import type { ApiResponse, Plan, PlanBundle, Subscription, SubscriptionAddon, SubscriptionCreateInput, SubscriptionPayment, Tenant } from "@/types";

const PAGE_SIZE = 50;
const statuses = ["pending", "active", "past_due", "inactive", "archived", "trialing", "suspended", "canceled", "expired"] as const;
const billingCycles = ["monthly", "quarterly", "semiannual", "yearly"] as const;
type BillingCycle = (typeof billingCycles)[number];
type TransitionStatus = Subscription["status"];
const transitionOptions: Record<string, TransitionStatus[]> = {
  pending: ["inactive", "archived"],
  trialing: ["canceled", "expired"],
  active: ["past_due", "suspended", "canceled", "expired"],
  past_due: ["suspended", "canceled", "expired", "inactive"],
  suspended: ["canceled", "expired"],
  canceled: [],
  expired: ["canceled", "archived"],
  inactive: ["archived"],
  archived: [],
};
const allStatusLabels: Record<Subscription["status"], string> = {
  pending: "Pendiente", active: "Activa", past_due: "Vencida", inactive: "Inactiva", archived: "Archivada",
  trialing: "Prueba", suspended: "Suspendida", canceled: "Cancelada", expired: "Expirada",
};
const statusStyles: Record<string, string> = {
  pending: "bg-[#FFF3E0] text-[#B97812]",
  active: "bg-[#D8F5EB] text-[#178C68]", trialing: "bg-[#E8F0FE] text-[#246FC1]", past_due: "bg-[#FDE8E8] text-[#C94455]",
  suspended: "bg-[#FFF3E0] text-[#B97812]", canceled: "bg-[#EEF2F6] text-[#64748B]", expired: "bg-[#FDE8E8] text-[#A63E4B]",
  inactive: "bg-[#EEF2F6] text-[#64748B]", archived: "bg-[#EEF2F6] text-[#64748B]",
};
const inputClass = "h-10 w-full rounded-lg border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] outline-none focus:ring-2 focus:ring-[#4F9FF0]/25";

function formatDate(value?: string | null) {
  if (!value) return "Sin fecha";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("es-CO", { dateStyle: "medium" }).format(date);
}

function formatPrice(value?: string | number | null, currency = "COP") {
  if (value === null || value === undefined || value === "") return "Por cotizar";
  const amount = Number(value);
  return Number.isFinite(amount) ? new Intl.NumberFormat("es-CO", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount) : String(value);
}

function cycleLabel(value: string) {
  return ({ monthly: "mes", quarterly: "trimestre", semiannual: "semestre", yearly: "año" } as Record<string, string>)[value] || value;
}

function catalogAmount(offer: Plan | PlanBundle | undefined, cycle: BillingCycle): number | null {
  if (!offer) return null;
  const periodPrice = cycle === "yearly" ? offer.yearly_price : null;
  if (periodPrice !== null && periodPrice !== undefined && periodPrice !== "") {
    const amount = Number(periodPrice);
    return Number.isFinite(amount) ? amount : null;
  }
  const monthlyPrice = offer.monthly_price;
  if (monthlyPrice === null || monthlyPrice === undefined || monthlyPrice === "") return null;
  const multiplier: Record<BillingCycle, number> = { monthly: 1, quarterly: 3, semiannual: 6, yearly: 12 };
  const amount = Number(monthlyPrice) * multiplier[cycle];
  return Number.isFinite(amount) ? amount : null;
}

function errorMessage(error: unknown) {
  if (typeof error === "object" && error && "response" in error) {
    const response = (error as { response?: { status?: number; data?: { detail?: string } } }).response;
    if (response?.status === 403) return "Tu usuario no tiene autorización comercial para consultar o administrar suscripciones.";
    if (response?.data?.detail) return response.data.detail;
  }
  return error instanceof Error ? error.message : "Ocurrió un error al cargar la información.";
}

function Card({ title, icon: Icon, children }: { title: string; icon: typeof Building2; children: React.ReactNode }) {
  return <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
    <h3 className="mb-4 flex items-center gap-2 text-sm font-extrabold text-[#102F4B]"><Icon size={17} className="text-[#246FC1]" />{title}</h3>{children}
  </section>;
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="min-w-0"><p className="text-xs font-medium text-[#6C8398]">{label}</p><div className="mt-1 break-words text-sm font-semibold text-[#213D56]">{value ?? "No disponible"}</div></div>;
}

function Status({ value }: { value: Subscription["status"] }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${statusStyles[value] || "bg-[#EEF2F6] text-[#64748B]"}`}>{allStatusLabels[value]}</span>;
}

export function SubscriptionsPage() {
  const queryClient = useQueryClient();
  const { data: currentUser } = useCurrentUser();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [targetStatus, setTargetStatus] = useState<Subscription["status"]>("active");
  const [reason, setReason] = useState("");
  const [offer, setOffer] = useState("");
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [agreedPrice, setAgreedPrice] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("manual");
  const [paymentProvider, setPaymentProvider] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [addonCode, setAddonCode] = useState("");
  const [addonName, setAddonName] = useState("");
  const [addonPrice, setAddonPrice] = useState("");
  const [addonLimits, setAddonLimits] = useState("{}");
  const [addonPermissions, setAddonPermissions] = useState("{}");
  const [reviewingPaymentId, setReviewingPaymentId] = useState<number | null>(null);
  const [paymentDecision, setPaymentDecision] = useState<"confirm" | "reject">("confirm");
  const [paymentPaidAt, setPaymentPaidAt] = useState("");
  const [paymentEvidence, setPaymentEvidence] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [paymentReviewError, setPaymentReviewError] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [createTenantId, setCreateTenantId] = useState("");
  const [createOffer, setCreateOffer] = useState("");
  const [createBillingCycle, setCreateBillingCycle] = useState<BillingCycle>("monthly");
  const [plannedStart, setPlannedStart] = useState("");
  const [createAgreedPrice, setCreateAgreedPrice] = useState("");
  const [createRequiresElectronicInvoice, setCreateRequiresElectronicInvoice] = useState(true);
  const [initialPaymentIssue, setInitialPaymentIssue] = useState<{ subscriptionId: number; amount: string | null; message: string } | null>(null);
  const canReviewPayments = !!currentUser && (currentUser.is_superuser || currentUser.admin_role === "superadmin" || currentUser.admin_role === "finance");
  const canCreateSubscription = !!currentUser && (currentUser.is_superuser || currentUser.admin_role === "superadmin");

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ page: String(page) });
    if (search.trim()) params.set("search", search.trim());
    if (status) params.set("status", status);
    return params.toString();
  }, [page, search, status]);

  const listQuery = useQuery({
    queryKey: ["subscriptions", queryString],
    queryFn: async () => (await apiClient.get<ApiResponse<Subscription>>(`/subscriptions/?${queryString}`)).data,
  });
  const subscriptions = listQuery.data?.results ?? [];
  const totalPages = Math.max(1, Math.ceil((listQuery.data?.count ?? 0) / PAGE_SIZE));
  const activeId = selectedId ?? subscriptions[0]?.id ?? null;
  const detailQuery = useQuery({
    queryKey: ["subscription", activeId], enabled: activeId !== null,
    queryFn: async () => (await apiClient.get<Subscription>(`/subscriptions/${activeId}/`)).data,
  });
  const subscription = detailQuery.data;
  const plansQuery = useQuery({ queryKey: ["subscription-offer-plans"], queryFn: async () => (await apiClient.get<ApiResponse<Plan> | Plan[]>("/plans/" )).data });
  const bundlesQuery = useQuery({ queryKey: ["subscription-offer-bundles"], queryFn: async () => (await apiClient.get<ApiResponse<PlanBundle> | PlanBundle[]>("/plan-bundles/")).data });
  const plans = useMemo(
    () => (Array.isArray(plansQuery.data) ? plansQuery.data : plansQuery.data?.results ?? []),
    [plansQuery.data]
  );
  const bundles = useMemo(
    () => (Array.isArray(bundlesQuery.data) ? bundlesQuery.data : bundlesQuery.data?.results ?? []),
    [bundlesQuery.data]
  );
  const tenantsQuery = useQuery({
    queryKey: ["subscription-create-tenants"],
    enabled: canCreateSubscription,
    queryFn: async () => {
      const tenants: Tenant[] = [];
      let pageNumber = 1;
      let hasNext = true;
      while (hasNext) {
        const { data } = await apiClient.get<Tenant[] | ApiResponse<Tenant>>("/tenants/", { params: { page: pageNumber } });
        if (Array.isArray(data)) {
          tenants.push(...data);
          hasNext = false;
        } else {
          tenants.push(...data.results);
          hasNext = !!data.next;
          pageNumber += 1;
        }
      }
      return tenants;
    },
  });
  const selectedCreateOffer = useMemo(() => {
    const [kind, id] = createOffer.split(":");
    if (!id) return undefined;
    return kind === "plan" ? plans.find((plan) => plan.id === Number(id)) : bundles.find((bundle) => bundle.id === Number(id));
  }, [createOffer, plans, bundles]);
  const catalogEstimate = catalogAmount(selectedCreateOffer, createBillingCycle);
  const createAmountEstimate = createAgreedPrice.trim() ? Number(createAgreedPrice) : catalogEstimate;
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
    await queryClient.invalidateQueries({ queryKey: ["subscription", activeId] });
  };
  const mutationOptions = { onSuccess: async () => { await refresh(); toast.success("Suscripción actualizada."); }, onError: (error: unknown) => toast.error(errorMessage(error)) };
  const transitionMutation = useMutation({
    mutationFn: async () => (await apiClient.post(`/subscriptions/${activeId}/transition/`, { status: targetStatus, reason: reason.trim() ? { note: reason.trim() } : {} })).data,
    ...mutationOptions,
  });
  const renewMutation = useMutation({ mutationFn: async () => (await apiClient.post(`/subscriptions/${activeId}/renew/`)).data, ...mutationOptions });
  const changePlanMutation = useMutation({
    mutationFn: async () => {
      if (!offer) throw new Error("Selecciona una oferta.");
      const [kind, id] = offer.split(":");
      const body: Record<string, unknown> = { [kind]: Number(id), billing_cycle: billingCycle };
      if (agreedPrice.trim()) body.agreed_price = agreedPrice.trim();
      return (await apiClient.post(`/subscriptions/${activeId}/change-plan/`, body)).data;
    },
    ...mutationOptions,
  });
  const paymentMutation = useMutation({
    mutationFn: async () => (await apiClient.post<SubscriptionPayment>("/subscription-payments/", {
      subscription: activeId, amount: paymentAmount, payment_kind: subscription?.status === "pending" || !subscription?.planned_period_start ? "initial" : "renewal",
      ...(subscription?.planned_period_start && subscription?.planned_period_end ? { period_start: subscription.planned_period_start, period_end: subscription.planned_period_end } : {}),
      currency: subscription?.currency || "COP", payment_method: paymentMethod,
      provider: paymentProvider, provider_reference: paymentReference,
    })).data,
    onSuccess: async () => { setPaymentAmount(""); setPaymentProvider(""); setPaymentReference(""); if (initialPaymentIssue?.subscriptionId === activeId) setInitialPaymentIssue(null); await refresh(); toast.success("Pago registrado como pendiente. No se ha aprobado."); },
    onError: (error: unknown) => toast.error(errorMessage(error)),
  });
  const initialPaymentMutation = useMutation({
    mutationFn: async ({ subscriptionId, amount }: { subscriptionId: number; amount: string }) => (await apiClient.post<SubscriptionPayment>("/subscription-payments/", {
      subscription: subscriptionId, amount, payment_kind: "initial",
    })).data,
    onSuccess: async (_payment, variables) => {
      setInitialPaymentIssue(null);
      await queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
      await queryClient.invalidateQueries({ queryKey: ["subscription", variables.subscriptionId] });
      toast.success("Suscripción registrada; el pago inicial quedó pendiente de verificación.");
    },
    onError: async (error: unknown, variables) => {
      setInitialPaymentIssue({ subscriptionId: variables.subscriptionId, amount: variables.amount, message: errorMessage(error) });
      await queryClient.invalidateQueries({ queryKey: ["subscription", variables.subscriptionId] });
      await queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
    },
  });
  const createSubscriptionMutation = useMutation({
    mutationFn: async () => {
      const [kind, id] = createOffer.split(":");
      if (!createTenantId || !id || !plannedStart) throw new Error("Completa cuenta, oferta y fecha de inicio.");
      const payload: SubscriptionCreateInput = {
        tenant: Number(createTenantId),
        ...(kind === "bundle" ? { bundle: Number(id) } : { plan: Number(id) }),
        billing_cycle: createBillingCycle,
        planned_start: new Date(plannedStart).toISOString(),
        requires_electronic_invoice: createRequiresElectronicInvoice,
        ...(createAgreedPrice.trim() ? { agreed_price: createAgreedPrice.trim() } : {}),
      };
      return (await apiClient.post<Subscription>("/subscriptions/", payload)).data;
    },
    onSuccess: async (created) => {
      setSelectedId(created.id);
      setCreateOpen(false);
      setCreateAgreedPrice("");
      setInitialPaymentIssue(null);
      queryClient.setQueryData(["subscription", created.id], created);
      await queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
      const amount = created.pricing_breakdown?.amount_due;
      if (!amount) {
        setInitialPaymentIssue({ subscriptionId: created.id, amount: null, message: "La suscripción se registró, pero el servidor no devolvió el importe calculado. No se creó ningún pago; revisa el detalle antes de registrarlo." });
        return;
      }
      initialPaymentMutation.mutate({ subscriptionId: created.id, amount });
    },
    onError: (error: unknown) => toast.error(errorMessage(error)),
  });
  const verifyPaymentMutation = useMutation({
    mutationFn: async (paymentId: number) => (await apiClient.post<SubscriptionPayment>(`/subscription-payments/${paymentId}/verify/`, {
      decision: paymentDecision,
      paid_at: paymentDecision === "confirm" ? new Date(paymentPaidAt).toISOString() : null,
      evidence_reference: paymentEvidence.trim(),
      notes: paymentNotes.trim(),
    })).data,
    onSuccess: async () => {
      setReviewingPaymentId(null); setPaymentEvidence(""); setPaymentNotes(""); setPaymentPaidAt("");
      setPaymentReviewError(""); await refresh(); toast.success("Decisión de pago registrada por el servidor.");
    },
    onError: (error: unknown) => {
      const statusCode = typeof error === "object" && error && "response" in error ? (error as { response?: { status?: number } }).response?.status : undefined;
      setPaymentReviewError(statusCode === 403 ? "Tu rol no está autorizado para revisar pagos. No se modificó el estado." : errorMessage(error));
    },
  });
  const addonMutation = useMutation({
    mutationFn: async () => (await apiClient.post<SubscriptionAddon>("/subscription-addons/", {
      subscription: activeId, code: addonCode, name: addonName, unit_price: addonPrice || "0", quantity: 1,
      limits: JSON.parse(addonLimits), permissions: JSON.parse(addonPermissions),
    })).data,
    onSuccess: async () => { setAddonCode(""); setAddonName(""); setAddonPrice(""); await refresh(); toast.success("Adicional registrado."); },
    onError: (error: unknown) => toast.error(error instanceof SyntaxError ? "Permisos y límites deben ser JSON válido." : errorMessage(error)),
  });
  const deactivateMutation = useMutation({
    mutationFn: async (id: number) => (await apiClient.post(`/subscription-addons/${id}/deactivate/`)).data,
    ...mutationOptions,
  });

  return <main className="mx-auto max-w-[1500px] space-y-6 px-4 py-7 text-foreground sm:px-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <PageHeader title="Suscripciones" subtitle="Administración comercial de cuentas, ofertas, cobros, permisos y cupos" />
      {canCreateSubscription && <button type="button" onClick={() => { setCreateTenantId(""); setCreateOffer(""); setCreateBillingCycle("monthly"); setPlannedStart(""); setCreateAgreedPrice(""); setCreateRequiresElectronicInvoice(true); setCreateOpen(true); }} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#246FC1] px-4 text-sm font-bold text-white transition-colors hover:bg-[#1D5FA8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] focus-visible:ring-offset-2"><Plus size={16} />Crear suscripción</button>}
    </div>

    {createOpen && canCreateSubscription && <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-[#102F4B]/40 p-4 backdrop-blur-sm" role="presentation">
      <section role="dialog" aria-modal="true" aria-labelledby="create-subscription-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-2xl sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-4"><div><h2 id="create-subscription-title" className="text-lg font-extrabold text-[#102F4B]">Alta de suscripción</h2><p className="mt-1 text-sm text-[#6C8398]">El alta queda pendiente hasta revisar el pago inicial.</p></div><button type="button" aria-label="Cerrar" onClick={() => setCreateOpen(false)} className="min-h-11 min-w-11 rounded-xl text-[#39566F] hover:bg-[#F8FCFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1]">×</button></div>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); createSubscriptionMutation.mutate(); }}>
          <label className="block space-y-1.5"><span className="text-sm font-semibold text-[#39566F]">Cuenta / Tenant</span><select required value={createTenantId} onChange={(event) => setCreateTenantId(event.target.value)} className={inputClass}><option value="">Selecciona una cuenta</option>{(tenantsQuery.data || []).filter((tenant) => tenant.status === "active").map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.name}{tenant.nit ? ` · NIT ${tenant.nit}` : ""}</option>)}</select>{tenantsQuery.isLoading && <span role="status" className="block text-xs text-[#6C8398]">Cargando cuentas…</span>}{tenantsQuery.isError && <span role="alert" className="block text-xs text-[#A63E4B]">No se pudieron cargar las cuentas. <button type="button" onClick={() => void tenantsQuery.refetch()} className="font-bold underline">Reintentar</button> antes de continuar.</span>}{!tenantsQuery.isLoading && !tenantsQuery.isError && tenantsQuery.data?.filter((tenant) => tenant.status === "active").length === 0 && <span className="block text-xs text-[#A63E4B]">No hay cuentas activas para asignar.</span>}</label>
          <label className="block space-y-1.5"><span className="text-sm font-semibold text-[#39566F]">Plan o combo</span><select required value={createOffer} onChange={(event) => setCreateOffer(event.target.value)} className={inputClass}><option value="">Selecciona la oferta</option><optgroup label="Planes">{plans.filter((plan) => plan.is_active).map((plan) => <option key={plan.id} value={`plan:${plan.id}`}>{plan.name}{plan.quote_only ? " · cotización" : ""}</option>)}</optgroup><optgroup label="Combos">{bundles.filter((bundle) => bundle.is_active).map((bundle) => <option key={bundle.id} value={`bundle:${bundle.id}`}>{bundle.name}{bundle.quote_only ? " · cotización" : ""}</option>)}</optgroup></select>{plansQuery.isLoading || bundlesQuery.isLoading ? <span role="status" className="block text-xs text-[#6C8398]">Cargando catálogo de ofertas…</span> : null}{(plansQuery.isError || bundlesQuery.isError) && <span role="alert" className="block text-xs text-[#A63E4B]">No se pudo cargar el catálogo completo. <button type="button" onClick={() => { void plansQuery.refetch(); void bundlesQuery.refetch(); }} className="font-bold underline">Reintentar</button> antes de crear la suscripción.</span>}</label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5"><span className="text-sm font-semibold text-[#39566F]">Frecuencia</span><select value={createBillingCycle} onChange={(event) => setCreateBillingCycle(event.target.value as BillingCycle)} className={inputClass}>{billingCycles.map((cycle) => <option key={cycle} value={cycle}>{({ monthly: "Mensual", quarterly: "Trimestral", semiannual: "Semestral", yearly: "Anual" } as Record<BillingCycle, string>)[cycle]}</option>)}</select></label>
            <label className="block space-y-1.5"><span className="text-sm font-semibold text-[#39566F]">Inicio planificado</span><input required type="datetime-local" value={plannedStart} onChange={(event) => setPlannedStart(event.target.value)} className={inputClass} /><span className="block text-xs text-[#6C8398]">El backend calcula el fin de período; no estimamos fechas aquí.</span></label>
          </div>
          <label className="block space-y-1.5"><span className="text-sm font-semibold text-[#39566F]">Precio pactado (opcional)</span><input type="number" min="0" step="0.01" value={createAgreedPrice} onChange={(event) => setCreateAgreedPrice(event.target.value)} className={inputClass} placeholder="Solo si acuerdas un importe distinto" /><span className="block text-xs text-[#6C8398]">Si lo indicas, sustituye la tarifa de catálogo; en ofertas sin precio es obligatorio.</span></label>
          <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3.5">
            <span>
              <span className="block text-sm font-bold text-[#102F4B]">Facturar electrónicamente (DIAN)</span>
              <span className="block text-xs text-[#6C8398]">
                {createRequiresElectronicInvoice
                  ? "Los pagos confirmados y renovaciones generarán factura electrónica."
                  : "Se incluirá en finanzas, pero no generará ni enviará factura electrónica."}
              </span>
            </span>
            <input
              type="checkbox"
              checked={createRequiresElectronicInvoice}
              onChange={(event) => setCreateRequiresElectronicInvoice(event.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 rounded border-[#D9ECFA] text-[#246FC1] focus:ring-[#246FC1]"
            />
          </label>
          <div className="rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-4" aria-live="polite"><p className="text-xs font-bold uppercase tracking-wide text-[#6C8398]">Estimación del primer período</p><p className="mt-1 text-xl font-extrabold text-[#102F4B]">{createAmountEstimate !== null && Number.isFinite(createAmountEstimate) ? formatPrice(createAmountEstimate) : "Requiere precio pactado"}</p><p className="mt-1 text-xs text-[#6C8398]">{createAgreedPrice.trim() ? "Importe pactado manualmente." : catalogEstimate !== null ? `Estimación de catálogo para frecuencia ${({ monthly: "mensual", quarterly: "trimestral", semiannual: "semestral", yearly: "anual" } as Record<BillingCycle, string>)[createBillingCycle]}. El importe definitivo será el devuelto por el servidor.` : "El catálogo no contiene una tarifa aplicable a esta frecuencia."}</p></div>
          {createSubscriptionMutation.isError && <p role="alert" className="rounded-xl border border-[#F5C8C8] bg-[#FFF6F6] p-3 text-sm text-[#A63E4B]">No se pudo crear la suscripción: {errorMessage(createSubscriptionMutation.error)}</p>}
          <div className="flex flex-wrap justify-end gap-2 border-t border-[#EEF6FC] pt-4"><button type="button" onClick={() => setCreateOpen(false)} className="min-h-11 rounded-xl border border-[#D9ECFA] px-4 text-sm font-bold text-[#39566F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1]">Cancelar</button><button type="submit" disabled={createSubscriptionMutation.isPending || !createTenantId || !createOffer || !plannedStart || createAmountEstimate === null || !Number.isFinite(createAmountEstimate) || createAmountEstimate <= 0 || tenantsQuery.isLoading || tenantsQuery.isError || plansQuery.isLoading || plansQuery.isError || bundlesQuery.isLoading || bundlesQuery.isError} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#246FC1] px-4 text-sm font-bold text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1]">{createSubscriptionMutation.isPending ? <><Loader2 size={16} className="animate-spin" />Creando suscripción…</> : "Crear y registrar pago inicial"}</button></div>
          <p className="text-xs leading-relaxed text-[#6C8398]">NUVVI creará la suscripción como pendiente, recibirá del servidor el período y el desglose final, y después intentará registrar un pago inicial también pendiente. Confirmar este paso no confirma el pago.</p>
        </form>
      </section>
    </div>}

    <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-[0_2px_12px_rgba(79,159,240,0.04)] sm:p-5">
      <div className="grid gap-3 md:grid-cols-[1fr_240px]">
        <label className="space-y-1.5"><span className="text-xs font-semibold text-[#39566F]">Buscar cuenta</span><span className="relative block"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); setSelectedId(null); }} placeholder="Tenant, plan o combo" className={`${inputClass} pl-9`} /></span></label>
        <label className="space-y-1.5"><span className="text-xs font-semibold text-[#39566F]">Estado</span><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); setSelectedId(null); }} className={inputClass}><option value="">Todos los estados</option>{statuses.map((value) => <option key={value} value={value}>{allStatusLabels[value]}</option>)}</select></label>
      </div>
    </section>

    {listQuery.isError && <div role="alert" className="flex items-start gap-3 rounded-xl border border-[#F5C8C8] bg-[#FFF6F6] p-4 text-sm text-[#A63E4B]"><AlertCircle size={18} className="mt-0.5 shrink-0" /><div><p className="font-bold">No se pudieron cargar las suscripciones.</p><p className="mt-1">{errorMessage(listQuery.error)}</p><button onClick={() => void listQuery.refetch()} className="mt-2 font-bold underline">Reintentar</button></div></div>}

    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(440px,1fr)]">
      <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
        <div className="flex items-center justify-between border-b border-[#D9ECFA] px-5 py-4"><div><h2 className="font-extrabold text-[#102F4B]">Cuentas y suscripciones</h2><p className="mt-0.5 text-xs text-[#6C8398]">{listQuery.data?.count ?? 0} registros</p></div><RefreshCw size={17} className={`text-[#6C8398] ${listQuery.isFetching ? "animate-spin" : ""}`} /></div>
        <div className="max-h-[680px] overflow-auto">
          {listQuery.isLoading ? <div className="flex items-center justify-center gap-2 p-12 text-sm text-[#6C8398]"><Loader2 size={18} className="animate-spin" />Cargando…</div> : subscriptions.length === 0 ? <div className="p-12 text-center"><CreditCard size={28} className="mx-auto text-[#8AA0B3]" /><p className="mt-3 font-bold text-[#39566F]">No hay suscripciones</p><p className="mt-1 text-sm text-[#6C8398]">No hay resultados para estos filtros.</p>{canCreateSubscription && <button type="button" onClick={() => { setCreateTenantId(""); setCreateOffer(""); setCreateBillingCycle("monthly"); setPlannedStart(""); setCreateAgreedPrice(""); setCreateOpen(true); }} className="mt-3 min-h-11 rounded-xl bg-[#246FC1] px-4 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1]">Crear suscripción</button>}</div> : <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="sticky top-0 bg-[#F8FCFF] text-xs uppercase tracking-wide text-[#6C8398]"><tr><th className="px-4 py-3">Cuenta</th><th className="px-4 py-3">Oferta aplicada</th><th className="px-4 py-3">Estado</th><th className="px-4 py-3">Vence</th></tr></thead>
            <tbody className="divide-y divide-[#EEF6FC]">{subscriptions.map((item) => <tr key={item.id} aria-selected={activeId === item.id} className={`cursor-pointer transition-colors hover:bg-[#F8FCFF] ${activeId === item.id ? "bg-[#EEF6FC]" : ""}`} onClick={() => setSelectedId(item.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedId(item.id); } }} tabIndex={0}>
              <td className="px-4 py-4"><button type="button" aria-label={`Ver suscripción ${item.id} de ${item.tenant_detail?.name || "la cuenta"}`} onClick={() => setSelectedId(item.id)} className="text-left"><p className="font-bold text-[#102F4B]">{item.tenant_detail?.name || `Cuenta #${item.tenant}`}</p><p className="mt-0.5 text-xs text-[#6C8398]">Suscripción #{item.id}</p></button></td><td className="px-4 py-4 font-semibold text-[#39566F]">{item.plan_snapshot?.name || "Oferta"}<p className="mt-1 text-xs font-normal">{formatPrice(item.price_snapshot, item.currency)} / {cycleLabel(item.billing_cycle)}</p></td><td className="px-4 py-4"><Status value={item.status} /></td><td className="whitespace-nowrap px-4 py-4 text-xs text-[#39566F]">{formatDate(item.current_period_end)}</td>
            </tr>)}</tbody>
          </table>}
        </div>
        <div className="flex items-center justify-between border-t border-[#D9ECFA] p-4"><p className="text-xs text-[#6C8398]">Página {page} de {totalPages}</p><div className="flex gap-2"><button aria-label="Página anterior" disabled={page <= 1 || listQuery.isFetching} onClick={() => setPage((value) => value - 1)} className="flex h-9 items-center gap-1 rounded-lg border border-[#D9ECFA] px-3 text-xs font-semibold text-[#39566F] disabled:opacity-40"><ChevronLeft size={15} />Anterior</button><button aria-label="Página siguiente" disabled={page >= totalPages || listQuery.isFetching} onClick={() => setPage((value) => value + 1)} className="flex h-9 items-center gap-1 rounded-lg border border-[#D9ECFA] px-3 text-xs font-semibold text-[#39566F] disabled:opacity-40">Siguiente<ChevronRight size={15} /></button></div></div>
      </section>

      <div className="space-y-4">
        {!activeId ? <section className="flex min-h-56 items-center justify-center rounded-2xl border border-dashed border-[#C5DBEA] bg-white p-8 text-center text-sm text-[#6C8398]">Selecciona una suscripción para ver el detalle.</section> : detailQuery.isLoading ? <section className="flex min-h-56 items-center justify-center gap-2 rounded-2xl border border-[#D9ECFA] bg-white p-8 text-sm text-[#6C8398]"><Loader2 size={18} className="animate-spin" />Cargando detalle…</section> : detailQuery.isError ? <section role="alert" className="rounded-2xl border border-[#F5C8C8] bg-[#FFF6F6] p-5 text-sm text-[#A63E4B]">{errorMessage(detailQuery.error)}</section> : subscription && <>
          {initialPaymentIssue?.subscriptionId === subscription.id && !subscription.payments.some((payment) => payment.payment_kind === "initial" && payment.status === "pending") && <section role="alert" className="rounded-2xl border border-[#F2D39B] bg-[#FFF9ED] p-4"><p className="font-bold text-[#8A5700]">La suscripción existe y sigue pendiente; no se pudo completar el registro del pago inicial.</p><p className="mt-1 text-sm text-[#795A27]">{initialPaymentIssue.message} No se mostrará como pagada hasta verificarlo.</p><div className="mt-3 flex flex-wrap gap-2">{initialPaymentIssue.amount && <button type="button" disabled={initialPaymentMutation.isPending} onClick={() => initialPaymentMutation.mutate({ subscriptionId: subscription.id, amount: initialPaymentIssue.amount! })} className="min-h-11 rounded-xl bg-[#246FC1] px-4 text-sm font-bold text-white disabled:opacity-50">{initialPaymentMutation.isPending ? "Reintentando…" : "Reintentar registro del pago inicial"}</button>}{initialPaymentIssue.amount && <button type="button" onClick={() => setPaymentAmount(initialPaymentIssue.amount!)} className="min-h-11 rounded-xl border border-[#D9ECFA] bg-white px-4 text-sm font-bold text-[#244A6B]">Usar importe calculado en el formulario</button>}</div></section>}
          <Card title="Cuenta y vigencia" icon={Building2}><div className="grid grid-cols-2 gap-x-4 gap-y-4"><Field label="Tenant / cuenta" value={subscription.tenant_detail?.name} /><Field label="Oferta contratada" value={subscription.plan_snapshot?.name} /><Field label="Precio congelado" value={`${formatPrice(subscription.price_snapshot, subscription.currency)} / ${cycleLabel(subscription.billing_cycle)}`} /><Field label="Estado" value={<Status value={subscription.status} />} /><Field label="Inicio del período" value={formatDate(subscription.current_period_start)} /><Field label="Fin del período" value={formatDate(subscription.current_period_end)} /><Field label="Importe del período (API)" value={formatPrice(subscription.pricing_breakdown?.amount_due, subscription.pricing_breakdown?.currency || subscription.currency)} /></div>
            <Field label="Frecuencia soportada por el backend" value={{ monthly: "Mensual", quarterly: "Trimestral", semiannual: "Semestral", yearly: "Anual" }[subscription.billing_cycle] || subscription.billing_cycle} />
            <Field label="Facturación electrónica" value={subscription.requires_electronic_invoice === false ? "No (solo finanzas)" : "Sí (genera FE)"} />
            {subscription.plan_snapshot?.components?.length > 0 && <div className="mt-4 rounded-xl bg-[#F8FCFF] p-3"><p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#6C8398]">Componentes y condiciones guardadas</p><ul className="space-y-2">{subscription.plan_snapshot.components.map((component: Record<string, unknown>) => <li key={String(component.id)} className="flex flex-wrap justify-between gap-2 text-sm"><span className="font-semibold text-[#244A6B]">{String(component.name)} <small className="text-[#6C8398]">· v{String(component.version)}</small></span><span className="text-xs text-[#6C8398]">{String(component.plan_type)} · {component.quote_only ? "Cotización" : "Precio fijo"}</span></li>)}</ul></div>}
            {subscription.plan_snapshot?.kind === "bundle" && <p className="mt-3 text-xs text-[#6C8398]">Combo: descuento {subscription.plan_snapshot.bundle_discount_percent ?? 0}% · Las condiciones corresponden a la oferta contratada, no al catálogo actual.</p>}
          </Card>

            <Card title="Pagos" icon={CreditCard}>
              <div className="space-y-2">
                {subscription.payments.length ? subscription.payments.map((payment) => (
                  <div key={payment.id} className="rounded-xl bg-[#F8FCFF] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#102F4B]">{formatPrice(payment.amount, payment.currency)} · {payment.payment_method || "método no indicado"}</p>
                        <p className="mt-1 text-xs text-[#6C8398]">{payment.payment_kind === "renewal" ? "Renovación" : payment.payment_kind === "partial" ? "Abono" : "Pago inicial"} · {payment.provider || "Registro manual"} {payment.provider_reference ? "· " + payment.provider_reference : ""} · Registrado {formatDate(payment.created_at)}</p>
                        {(payment.period_start || payment.period_end) && <p className="mt-1 text-xs text-[#6C8398]">Período cubierto: {formatDate(payment.period_start)} — {formatDate(payment.period_end)}</p>}
                      </div>
                      <span className={"rounded-full px-2.5 py-1 text-xs font-bold " + (payment.status === "confirmed" ? "bg-[#D8F5EB] text-[#178C68]" : payment.status === "failed" ? "bg-[#FDE8E8] text-[#C94455]" : "bg-[#FFF3E0] text-[#B97812]")}>
                        {payment.status === "confirmed" ? "Confirmado" : payment.status === "failed" ? "Fallido" : payment.status === "refunded" ? "Reembolsado" : "Pendiente"}
                      </span>
                    </div>
                    {payment.status === "pending" && canReviewPayments && <div className="mt-3 border-t border-[#D9ECFA] pt-3">
                      <button type="button" onClick={() => { setPaymentReviewError(""); setReviewingPaymentId(reviewingPaymentId === payment.id ? null : payment.id); setPaymentDecision("confirm"); }} className="min-h-10 rounded-lg border border-[#D9ECFA] px-3 text-sm font-bold text-[#244A6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1]">
                        {reviewingPaymentId === payment.id ? "Cerrar revisión" : "Revisar pago"}
                      </button>
                      {reviewingPaymentId === payment.id && <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); verifyPaymentMutation.mutate(payment.id); }}>
                        <label className="space-y-1 text-xs font-semibold text-[#39566F]">Decisión<select value={paymentDecision} onChange={(event) => setPaymentDecision(event.target.value as "confirm" | "reject")} className={inputClass}><option value="confirm">Confirmar con evidencia</option><option value="reject">Rechazar</option></select></label>
                        {paymentDecision === "confirm" ? <label className="space-y-1 text-xs font-semibold text-[#39566F]">Fecha efectiva del pago<input required type="datetime-local" value={paymentPaidAt} onChange={(event) => setPaymentPaidAt(event.target.value)} className={inputClass} /></label> : <div className="flex items-center text-xs text-[#6C8398]">El rechazo cerrará este pago como fallido.</div>}
                        <label className="space-y-1 text-xs font-semibold text-[#39566F]">Referencia de evidencia<input required value={paymentEvidence} onChange={(event) => setPaymentEvidence(event.target.value)} className={inputClass} placeholder="ID de transacción o soporte" /></label>
                        <label className="space-y-1 text-xs font-semibold text-[#39566F]">Motivo / notas administrativas<input required value={paymentNotes} onChange={(event) => setPaymentNotes(event.target.value)} className={inputClass} /></label>
                        <button disabled={verifyPaymentMutation.isPending || (paymentDecision === "confirm" && !paymentPaidAt)} className="min-h-11 rounded-lg bg-[#246FC1] px-3 text-sm font-bold text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] sm:col-span-2">{verifyPaymentMutation.isPending ? "Registrando revisión…" : "Enviar decisión de revisión"}</button>
                        <p className="text-xs text-[#6C8398] sm:col-span-2">La decisión queda auditada por el servidor. La fecha efectiva solo aplica al confirmar.</p>
                      </form>}
                    </div>}
                  </div>
                )) : <p className="text-sm text-[#6C8398]">Sin pagos registrados.</p>}
              </div>
              {paymentReviewError && <p role="alert" className="mt-3 rounded-lg border border-[#F5C8C8] bg-[#FFF6F6] p-3 text-sm text-[#A63E4B]">{paymentReviewError}</p>}
              {currentUser && !canReviewPayments && <p className="mt-3 text-xs text-[#6C8398]">La revisión de pagos está disponible para finanzas y superadministración.</p>}
{canReviewPayments ?             <form className="mt-4 grid gap-2 border-t border-[#EEF6FC] pt-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); paymentMutation.mutate(); }}><label className="space-y-1 text-xs font-semibold text-[#39566F]">Importe<input required min="0.01" step="0.01" type="number" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} className={inputClass} /></label><label className="space-y-1 text-xs font-semibold text-[#39566F]">Método<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)} className={inputClass}><option value="manual">Manual / transferencia</option><option value="bank_transfer">Transferencia bancaria</option><option value="cash">Efectivo</option><option value="other">Otro</option></select></label><label className="space-y-1 text-xs font-semibold text-[#39566F]">Proveedor (opcional)<input value={paymentProvider} onChange={(event) => setPaymentProvider(event.target.value)} className={inputClass} /></label><label className="space-y-1 text-xs font-semibold text-[#39566F]">Referencia externa (opcional)<input value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} className={inputClass} /></label><button disabled={paymentMutation.isPending} className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#246FC1] px-3 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2"><Plus size={15} />Registrar pago pendiente</button><p className="text-xs text-[#8A651B] sm:col-span-2">El alta siempre queda pendiente. La confirmación o rechazo es una revisión separada y exige evidencia y motivo.</p></form> : <p className="mt-4 border-t border-[#EEF6FC] pt-4 text-sm text-[#6C8398]">El registro y la revisión de pagos están disponibles para finanzas y superadministración.</p>}
          </Card>

          <Card title="Adicionales" icon={Plus}><div className="space-y-2">{subscription.addons.length ? subscription.addons.map((addon) => <div key={addon.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8FCFF] p-3"><div><p className="text-sm font-bold text-[#102F4B]">{addon.name_snapshot} × {addon.quantity}</p><p className="mt-1 text-xs text-[#6C8398]">{formatPrice(addon.total_price, subscription.currency)} · {addon.status} · {addon.valid_from ? formatDate(addon.valid_from) : "Sin inicio"}–{addon.valid_until ? formatDate(addon.valid_until) : "Sin vencimiento"}</p></div>{addon.is_active && <button disabled={deactivateMutation.isPending} onClick={() => deactivateMutation.mutate(addon.id)} className="rounded-lg border border-[#F4B8C0] px-3 py-2 text-xs font-bold text-[#C94455]">Desactivar</button>}</div>) : <p className="text-sm text-[#6C8398]">No hay adicionales registrados.</p>}</div>
            <form className="mt-4 grid gap-2 border-t border-[#EEF6FC] pt-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); addonMutation.mutate(); }}><input required value={addonCode} onChange={(event) => setAddonCode(event.target.value)} placeholder="Código" className={inputClass} /><input required value={addonName} onChange={(event) => setAddonName(event.target.value)} placeholder="Nombre del adicional" className={inputClass} /><input min="0" step="0.01" type="number" value={addonPrice} onChange={(event) => setAddonPrice(event.target.value)} placeholder="Precio unitario" className={inputClass} /><div className="flex items-center gap-2 text-xs text-[#6C8398]"><Clock3 size={15} />Vigente desde su registro</div><textarea value={addonLimits} onChange={(event) => setAddonLimits(event.target.value)} aria-label="Límites JSON" placeholder='Límites JSON: {"invoicing":{"annual_document_quota":100}}' className="min-h-16 rounded-lg border border-[#D9ECFA] p-3 font-mono text-xs sm:col-span-2" /><textarea value={addonPermissions} onChange={(event) => setAddonPermissions(event.target.value)} aria-label="Permisos JSON" placeholder='Permisos JSON: {"electronic_invoicing":true}' className="min-h-16 rounded-lg border border-[#D9ECFA] p-3 font-mono text-xs sm:col-span-2" /><button disabled={addonMutation.isPending} className="flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#246FC1] px-3 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2"><Plus size={15} />Agregar adicional</button></form>
          </Card>

          <Card title="Permisos y consumo por empresa / NIT" icon={ShieldCheck}><div className="grid gap-4 lg:grid-cols-2"><div><h4 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#6C8398]"><Users size={14} />Permisos efectivos</h4><div className="space-y-1">{Object.entries(subscription.permissions || {}).map(([key, enabled]) => <p key={key} className="flex items-center justify-between gap-2 text-sm"><span className="break-all text-[#39566F]">{key}</span>{enabled ? <Check size={16} className="shrink-0 text-[#178C68]" /> : <X size={16} className="shrink-0 text-[#C94455]" />}</p>)}</div><h4 className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-[#6C8398]">Límites del contrato</h4><pre className="overflow-auto rounded-lg bg-[#F8FCFF] p-3 text-xs text-[#39566F]">{JSON.stringify(subscription.effective_limits || {}, null, 2)}</pre></div><div><h4 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#6C8398]"><FileText size={14} />Saldos y uso</h4>{subscription.usage.length ? <div className="space-y-2">{subscription.usage.map((balance, index) => <div key={`${balance.company_id}-${balance.module}-${index}`} className="rounded-xl bg-[#F8FCFF] p-3"><p className="text-sm font-bold text-[#102F4B]">{balance.company__legal_name || "Empresa"} · NIT {balance.company__nit || balance.company_nit_snapshot}</p><p className="mt-1 text-xs text-[#39566F]">{balance.module} · {balance.consumed_documents}/{balance.quota} consumidos · {balance.committed_documents} comprometidos</p><p className="mt-1 text-xs text-[#6C8398]">{formatDate(balance.period_starts_at)} — {formatDate(balance.period_ends_at)}</p></div>)}</div> : <p className="text-sm text-[#6C8398]">Sin saldos de módulo asignados.</p>}</div></div></Card>

          <Card title="Acciones comerciales e historial" icon={Clock3}><div className="grid gap-4 lg:grid-cols-2"><form className="space-y-2" onSubmit={(event) => { event.preventDefault(); transitionMutation.mutate(); }}><p className="text-xs font-bold uppercase tracking-wide text-[#6C8398]">Transición de estado</p><select value={targetStatus} onChange={(event) => setTargetStatus(event.target.value as Subscription["status"])} className={inputClass}>{(transitionOptions[subscription.status] || []).map((item) => <option key={item} value={item}>{allStatusLabels[item] || item}</option>)}</select><label className="space-y-1 text-xs font-semibold text-[#39566F]">Motivo / ticket de auditoría<input value={reason} onChange={(event) => setReason(event.target.value)} className={inputClass} /></label><button disabled={transitionMutation.isPending || !(transitionOptions[subscription.status] || []).includes(targetStatus)} className="min-h-11 w-full rounded-lg border border-[#D9ECFA] px-3 text-sm font-bold text-[#244A6B] disabled:opacity-50">Guardar transición</button><button type="button" disabled={renewMutation.isPending || subscription.status === "canceled" || subscription.status === "suspended" || !!subscription.planned_period_start} onClick={() => renewMutation.mutate()} className="min-h-11 w-full rounded-lg bg-[#178C68] px-3 text-sm font-bold text-white disabled:opacity-40">Planificar próxima renovación</button>{subscription.planned_period_start && <p role="status" className="rounded-lg bg-[#E8F0FE] p-3 text-xs text-[#244A6B]">Período planificado: {formatDate(subscription.planned_period_start)} — {formatDate(subscription.planned_period_end)}. Registra un pago de renovación pendiente para ese período; la activación depende de la verificación.</p>}</form>
            <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); changePlanMutation.mutate(); }}><p className="text-xs font-bold uppercase tracking-wide text-[#6C8398]">Cambio de oferta</p><select value={offer} onChange={(event) => setOffer(event.target.value)} className={inputClass}><option value="">Selecciona plan o combo</option><optgroup label="Planes">{plans.filter((plan) => plan.is_active).map((plan) => <option key={`plan-${plan.id}`} value={`plan:${plan.id}`}>{plan.name}{plan.quote_only ? " · cotización" : ""}</option>)}</optgroup><optgroup label="Combos">{bundles.filter((bundle) => bundle.is_active).map((bundle) => <option key={`bundle-${bundle.id}`} value={`bundle:${bundle.id}`}>{bundle.name}{bundle.quote_only ? " · cotización" : ""}</option>)}</optgroup></select><label className="space-y-1 text-xs font-semibold text-[#39566F]">Frecuencia<select value={billingCycle} onChange={(event) => setBillingCycle(event.target.value as BillingCycle)} className={inputClass}>{billingCycles.map((cycle) => <option key={cycle} value={cycle}>{({ monthly: "Mensual", quarterly: "Trimestral", semiannual: "Semestral", yearly: "Anual" } as Record<BillingCycle, string>)[cycle]}</option>)}</select></label><label className="space-y-1 text-xs font-semibold text-[#39566F]">Precio acordado (si la oferta requiere cotización)<input min="0" step="0.01" type="number" value={agreedPrice} onChange={(event) => setAgreedPrice(event.target.value)} className={inputClass} /></label><button disabled={changePlanMutation.isPending || !offer} className="min-h-11 w-full rounded-lg bg-[#246FC1] px-3 text-sm font-bold text-white disabled:opacity-40">Aplicar cambio y guardar snapshot</button><p className="text-xs text-[#6C8398]">El cambio conserva el período vigente. Las fechas no se editan manualmente.</p></form></div>
            <div className="mt-4 max-h-52 space-y-2 overflow-auto border-t border-[#EEF6FC] pt-4">{subscription.history.map((entry) => <div key={entry.id} className="flex justify-between gap-3 text-xs"><span className="font-bold text-[#39566F]">{entry.action} {entry.from_status && `· ${entry.from_status} → ${entry.to_status}`}</span><span className="shrink-0 text-[#6C8398]">{formatDate(entry.created_at)}</span></div>)}</div>
          </Card>
        </>}
      </div>
    </div>
  </main>;
}
