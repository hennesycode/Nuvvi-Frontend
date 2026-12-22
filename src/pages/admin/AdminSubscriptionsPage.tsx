import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CreditCard,
  FileText,
  Gauge,
  Loader2,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "@/lib/notify";
import apiClient from "@/api/client";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { DatePicker } from "@/components/ui/DatePicker";
import { FieldLabel } from "@/components/ui/FieldLabel";
import { Modal } from "@/components/ui/Modal";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/SearchableSelect";
import { useCurrentUser } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import type {
  ApiResponse,
  Company,
  Plan,
  PlanBundle,
  Subscription,
  SubscriptionCreateInput,
  SubscriptionPayment,
} from "@/types";

type TabKey = "suscripciones" | "cobros" | "vencimientos" | "consumo";
type BillingCycle = "monthly" | "quarterly" | "semiannual" | "yearly";

interface BillingSummary {
  total_subscriptions: number;
  active_count: number;
  pending_count: number;
  past_due_count: number;
  suspended_count: number;
  expiring_soon_count: number;
  pending_payments_count: number;
  pending_payments_amount: string;
  confirmed_payments_amount: string;
  mrr_estimate: string;
  electronic_invoice_subscriptions_count?: number;
  non_electronic_invoice_subscriptions_count?: number;
  electronic_invoice_confirmed_amount?: string;
  non_electronic_invoice_confirmed_amount?: string;
  electronic_invoice_pending_count?: number;
  non_electronic_invoice_pending_count?: number;
}

const PAGE_SIZE = 50;
const billingCycles: BillingCycle[] = ["monthly", "quarterly", "semiannual", "yearly"];
const statuses = ["pending", "active", "past_due", "suspended", "inactive", "canceled", "expired", "archived"] as const;

const statusLabels: Record<string, string> = {
  pending: "Pendiente",
  active: "Activa",
  past_due: "Vencida",
  suspended: "Suspendida",
  inactive: "Inactiva",
  archived: "Archivada",
  trialing: "Prueba",
  canceled: "Cancelada",
  expired: "Expirada",
};

const statusStyles: Record<string, string> = {
  pending: "bg-[#FFF3E0] text-[#B97812]",
  active: "bg-[#D8F5EB] text-[#178C68]",
  trialing: "bg-[#E8F0FE] text-[#246FC1]",
  past_due: "bg-[#FDE8E8] text-[#C94455]",
  suspended: "bg-[#FFF3E0] text-[#B97812]",
  canceled: "bg-[#EEF2F6] text-[#64748B]",
  expired: "bg-[#FDE8E8] text-[#A63E4B]",
  inactive: "bg-[#EEF2F6] text-[#64748B]",
  archived: "bg-[#EEF2F6] text-[#64748B]",
};

const paymentStatusLabels: Record<string, string> = {
  pending: "Pendiente",
  confirmed: "Confirmado",
  failed: "Fallido",
  refunded: "Reembolsado",
};

const paymentStatusStyles: Record<string, string> = {
  pending: "bg-[#FFF3E0] text-[#B97812]",
  confirmed: "bg-[#D8F5EB] text-[#178C68]",
  failed: "bg-[#FDE8E8] text-[#C94455]",
  refunded: "bg-[#EEF2F6] text-[#64748B]",
};

const cycleLabels: Record<string, string> = {
  monthly: "Mensual",
  quarterly: "Trimestral",
  semiannual: "Semestral",
  yearly: "Anual",
};

const historyActionLabels: Record<string, string> = {
  created: "Suscripción creada",
  updated: "Suscripción actualizada",
  transition: "Cambio de estado",
  renewal_planned: "Renovación planificada",
  auto_renewal_scheduled: "Renovación automática programada",
  renewal_effective: "Renovación aplicada",
  renewal_paid_in_advance: "Renovación pagada por adelantado",
  payment_created: "Cobro registrado",
  payment_confirmed: "Pago confirmado",
  payment_manually_confirm: "Pago verificado",
  payment_manually_reject: "Pago rechazado",
  payment_deleted: "Pago pendiente eliminado",
  payment_failed: "Pago fallido",
  payment_refunded: "Pago reembolsado",
  payment_coverage_activated: "Período activado por pago",
  plan_changed: "Plan y tarifa actualizados",
  plan_change_scheduled: "Cambio de plan programado (próximo período)",
  addon_added: "Adicional agregado",
  addon_deactivated: "Adicional desactivado",
  matias_quota_synced: "Cuota MATIAS sincronizada",
  matias_quota_sync_error: "Error al sincronizar cuota MATIAS",
  matias_quota_deleted: "Cuota MATIAS eliminada",
  documents_granted: "Documentos adicionales agregados",
  grace_expired: "Período de gracia vencido",
  past_due: "Suscripción vencida (en mora)",
  refund_coverage_lost: "Cobertura perdida por reembolso",
  electronic_invoice_created: "Factura electrónica generada",
  electronic_invoice_skipped: "Sin factura electrónica (solo finanzas)",
};

const paymentMethodLabels: Record<string, string> = {
  manual: "Manual",
  bank_transfer: "Transferencia",
  cash: "Efectivo",
  card: "Tarjeta",
  auto_renewal: "Renovación automática",
};

const inputClass =
  "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] outline-none transition-all focus:ring-2 focus:ring-[#4F9FF0]/25";

function formatDate(value?: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : new Intl.DateTimeFormat("es-CO", { dateStyle: "medium" }).format(d);
}

function formatCop(value?: string | number | null, currency = "COP") {
  if (value === null || value === undefined || value === "") return "Por cotizar";
  const n = Number(value);
  return Number.isFinite(n)
    ? new Intl.NumberFormat("es-CO", { style: "currency", currency, maximumFractionDigits: 0 }).format(n)
    : String(value);
}

function daysUntil(value?: string | null): number | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return Math.ceil((d.getTime() - Date.now()) / 86_400_000);
}

function apiError(error: unknown, fallback = "Ocurrió un error al procesar la solicitud.") {
  const err = error as { response?: { status?: number; data?: { detail?: string; status?: string } }; message?: string };
  if (err?.response?.status === 403) return "No tienes permisos para realizar esta acción.";
  if (err?.response?.data?.detail) return err.response.data.detail;
  if (err?.response?.data?.status) return err.response.data.status;
  if (err?.response?.data && typeof err.response.data === "object") {
    const first = Object.values(err.response.data).flat()[0];
    if (typeof first === "string") return first;
  }
  return err?.message || fallback;
}

function StatusPill({ status, map, labels }: { status: string; map: Record<string, string>; labels: Record<string, string> }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold", map[status] || "bg-[#EEF2F6] text-[#64748B]")}>
      {labels[status] || status}
    </span>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = "blue",
}: {
  label: string;
  value: React.ReactNode;
  sub?: string;
  icon: typeof CreditCard;
  tone?: "blue" | "green" | "amber" | "red";
}) {
  const tones = {
    blue: "bg-[#E8F0FE] text-[#246FC1]",
    green: "bg-[#D8F5EB] text-[#178C68]",
    amber: "bg-[#FFF3E0] text-[#B97812]",
    red: "bg-[#FDE8E8] text-[#C94455]",
  };
  return (
    <div className="flex items-center gap-3.5 rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
      <div className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", tones[tone])}>
        <Icon size={20} />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[#6C8398]">{label}</p>
        <p className="truncate text-lg font-extrabold text-[#102F4B]">{value}</p>
        {sub && <p className="truncate text-[11px] text-[#6C8398]">{sub}</p>}
      </div>
    </div>
  );
}

export function AdminSubscriptionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get("tab") as TabKey) || "suscripciones";
  const [tab, setTab] = useState<TabKey>(
    ["suscripciones", "cobros", "vencimientos", "consumo"].includes(initialTab) ? initialTab : "suscripciones"
  );

  const queryClient = useQueryClient();
  const { data: currentUser } = useCurrentUser();
  const canManage = !!currentUser && (currentUser.is_superuser || currentUser.admin_role === "superadmin");
  const canFinance = !!currentUser && (currentUser.is_superuser || currentUser.admin_role === "superadmin" || currentUser.admin_role === "finance");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [einvoiceFilter, setEinvoiceFilter] = useState<"" | "true" | "false">("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const switchTab = (next: TabKey) => {
    setTab(next);
    setSearchParams(next === "suscripciones" ? {} : { tab: next }, { replace: true });
  };

  const summaryQuery = useQuery({
    queryKey: ["billing-summary"],
    queryFn: async () => (await apiClient.get<BillingSummary>("/subscriptions/billing-summary/")).data,
  });

  const subQueryString = useMemo(() => {
    const p = new URLSearchParams({ page: String(page) });
    if (search.trim()) p.set("search", search.trim());
    if (statusFilter) p.set("status", statusFilter);
    if (einvoiceFilter) p.set("requires_electronic_invoice", einvoiceFilter);
    return p.toString();
  }, [page, search, statusFilter, einvoiceFilter]);

  const listQuery = useQuery({
    queryKey: ["subscriptions", subQueryString],
    queryFn: async () => (await apiClient.get<ApiResponse<Subscription>>(`/subscriptions/?${subQueryString}`)).data,
    placeholderData: keepPreviousData,
  });

  const subscriptions = listQuery.data?.results ?? [];
  const totalPages = Math.max(1, Math.ceil((listQuery.data?.count ?? 0) / PAGE_SIZE));
  const activeId = selectedId ?? subscriptions[0]?.id ?? null;

  const detailQuery = useQuery({
    queryKey: ["subscription", activeId],
    enabled: activeId !== null && tab === "suscripciones",
    queryFn: async () => (await apiClient.get<Subscription>(`/subscriptions/${activeId}/`)).data,
  });

  const plansQuery = useQuery({
    queryKey: ["subscription-offer-plans"],
    queryFn: async () => (await apiClient.get<ApiResponse<Plan> | Plan[]>("/plans/")).data,
  });
  const bundlesQuery = useQuery({
    queryKey: ["subscription-offer-bundles"],
    queryFn: async () => (await apiClient.get<ApiResponse<PlanBundle> | PlanBundle[]>("/plan-bundles/")).data,
  });

  const plans = useMemo(
    () => (Array.isArray(plansQuery.data) ? plansQuery.data : plansQuery.data?.results ?? []).filter((p) => p.is_active),
    [plansQuery.data]
  );
  const bundles = useMemo(
    () => (Array.isArray(bundlesQuery.data) ? bundlesQuery.data : bundlesQuery.data?.results ?? []).filter((b) => b.is_active),
    [bundlesQuery.data]
  );

  const invalidateAll = async (subId?: number | null) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["subscriptions"] }),
      queryClient.invalidateQueries({ queryKey: ["subscription-payments"] }),
      queryClient.invalidateQueries({ queryKey: ["billing-summary"] }),
      ...(subId ? [queryClient.invalidateQueries({ queryKey: ["subscription", subId] })] : []),
    ]);
  };

  const summary = summaryQuery.data;

  const tabs: { key: TabKey; label: string; icon: typeof CreditCard; badge?: number }[] = [
    { key: "suscripciones", label: "Suscripciones", icon: RefreshCw, badge: summary?.total_subscriptions },
    { key: "cobros", label: "Cobros y pagos", icon: Wallet, badge: summary?.pending_payments_count },
    {
      key: "vencimientos",
      label: "Vencimientos",
      icon: CalendarClock,
      badge: (summary?.expiring_soon_count ?? 0) + (summary?.past_due_count ?? 0),
    },
    { key: "consumo", label: "Consumo y límites", icon: Gauge },
  ];

  return (
    <main className="mx-auto w-full max-w-[1520px] space-y-5 text-foreground">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#102F4B]">Suscripciones y Cobros</h1>
          <p className="mt-0.5 text-sm text-[#6C8398]">
            Gestión comercial de planes, vigencia, cartera y consumo por cliente
          </p>
        </div>
        {canManage && (
          <Button
            onClick={() => setCreateOpen(true)}
            className="gap-2 rounded-xl bg-[#246FC1] text-white shadow-none hover:bg-[#1D5FA8]"
          >
            <Plus size={16} />
            Nueva suscripción
          </Button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Suscripciones activas"
          value={summary ? `${summary.active_count} / ${summary.total_subscriptions}` : "—"}
          sub={summary ? `${summary.pending_count} pendientes · ${summary.suspended_count} suspendidas` : undefined}
          icon={CheckCircle2}
          tone="green"
        />
        <KpiCard
          label="MRR estimado"
          value={summary ? formatCop(summary.mrr_estimate) : "—"}
          sub={
            summary && typeof summary.non_electronic_invoice_subscriptions_count === "number"
              ? `${summary.electronic_invoice_subscriptions_count ?? 0} con FE · ${summary.non_electronic_invoice_subscriptions_count} sin FE`
              : "Ingreso mensual recurrente activo"
          }
          icon={CreditCard}
          tone="blue"
        />
        <KpiCard
          label="Pagos por verificar"
          value={summary ? formatCop(summary.pending_payments_amount) : "—"}
          sub={
            summary
              ? typeof summary.non_electronic_invoice_pending_count === "number" &&
                summary.non_electronic_invoice_pending_count > 0
                ? `${summary.pending_payments_count} pendiente(s) · ${summary.non_electronic_invoice_pending_count} sin FE`
                : `${summary.pending_payments_count} cobro(s) pendientes`
              : undefined
          }
          icon={Wallet}
          tone="amber"
        />
        <KpiCard
          label="Vencimientos y mora"
          value={summary ? `${summary.expiring_soon_count + summary.past_due_count}` : "—"}
          sub={summary ? `${summary.past_due_count} en mora · ${summary.expiring_soon_count} por vencer (15d)` : undefined}
          icon={AlertTriangle}
          tone={summary && summary.past_due_count > 0 ? "red" : "blue"}
        />
      </div>

      {/* Tab Navigation */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-[#D9ECFA]">
        {tabs.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => switchTab(t.key)}
              className={cn(
                "flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-bold transition-colors",
                active
                  ? "border-[#246FC1] text-[#246FC1]"
                  : "border-transparent text-[#6C8398] hover:text-[#102F4B]"
              )}
            >
              <t.icon size={16} />
              <span>{t.label}</span>
              {typeof t.badge === "number" && (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
                    active ? "bg-[#E8F0FE] text-[#246FC1]" : "bg-[#EEF2F6] text-[#64748B]"
                  )}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Panels */}
      {tab === "suscripciones" && (
        <SubscriptionsTab
          search={search}
          setSearch={(v) => {
            setSearch(v);
            setPage(1);
          }}
          statusFilter={statusFilter}
          setStatusFilter={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
          einvoiceFilter={einvoiceFilter}
          setEinvoiceFilter={(v) => {
            setEinvoiceFilter(v);
            setPage(1);
          }}
          page={page}
          setPage={setPage}
          totalPages={totalPages}
          listQuery={listQuery}
          subscriptions={subscriptions}
          activeId={activeId}
          setSelectedId={setSelectedId}
          detailQuery={detailQuery}
          plans={plans}
          bundles={bundles}
          canManage={canManage}
          canFinance={canFinance}
          onRefresh={invalidateAll}
        />
      )}

      {tab === "cobros" && (
        <PaymentsTab
          canFinance={canFinance}
          subscriptions={subscriptions}
          onOpenSubscription={(id) => {
            setSelectedId(id);
            switchTab("suscripciones");
          }}
          onRefresh={invalidateAll}
        />
      )}

      {tab === "vencimientos" && (
        <ExpirationsTab
          subscriptions={subscriptions}
          isLoading={listQuery.isLoading}
          canManage={canManage}
          onOpenSubscription={(id) => {
            setSelectedId(id);
            switchTab("suscripciones");
          }}
          onRefresh={invalidateAll}
        />
      )}

      {tab === "consumo" && (
        <UsageTab
          subscriptions={subscriptions}
          isLoading={listQuery.isLoading}
          onOpenSubscription={(id) => {
            setSelectedId(id);
            switchTab("suscripciones");
          }}
        />
      )}

      {createOpen && canManage && (
        <CreateSubscriptionModal
          plans={plans}
          bundles={bundles}
          onClose={() => setCreateOpen(false)}
          onCreated={async (id) => {
            setSelectedId(id);
            await invalidateAll(id);
          }}
        />
      )}
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* TAB 1: SUSCRIPCIONES (Master-Detail)                                       */
/* -------------------------------------------------------------------------- */

function SubscriptionsTab({
  search,
  setSearch,
  statusFilter,
  setStatusFilter,
  einvoiceFilter,
  setEinvoiceFilter,
  page,
  setPage,
  totalPages,
  listQuery,
  subscriptions,
  activeId,
  setSelectedId,
  detailQuery,
  plans,
  bundles,
  canManage,
  canFinance,
  onRefresh,
}: {
  search: string;
  setSearch: (v: string) => void;
  statusFilter: string;
  setStatusFilter: (v: string) => void;
  einvoiceFilter: "" | "true" | "false";
  setEinvoiceFilter: (v: "" | "true" | "false") => void;
  page: number;
  setPage: (fn: (p: number) => number) => void;
  totalPages: number;
  listQuery: ReturnType<typeof useQuery<ApiResponse<Subscription>>>;
  subscriptions: Subscription[];
  activeId: number | null;
  setSelectedId: (id: number | null) => void;
  detailQuery: ReturnType<typeof useQuery<Subscription>>;
  plans: Plan[];
  bundles: PlanBundle[];
  canManage: boolean;
  canFinance: boolean;
  onRefresh: (subId?: number | null) => Promise<void>;
}) {
  const [offer, setOffer] = useState("");
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [agreedPrice, setAgreedPrice] = useState("");
  const [effectiveMode, setEffectiveMode] = useState<"immediate" | "next_period">("next_period");
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("manual");
  const [payRef, setPayRef] = useState("");
  const [grantOpen, setGrantOpen] = useState(false);
  const [grantCount, setGrantCount] = useState("5");
  const [grantReason, setGrantReason] = useState("");
  const [grantValidity, setGrantValidity] = useState<"current_period" | "1_month" | "3_months" | "1_year" | "custom">("1_month");
  const [grantCustomDate, setGrantCustomDate] = useState("");
  const [grantPaid, setGrantPaid] = useState(false);
  const [grantAmount, setGrantAmount] = useState("");
  const [grantMethod, setGrantMethod] = useState("manual");
  const [grantRef, setGrantRef] = useState("");
  const [reviewId, setReviewId] = useState<number | null>(null);
  const [reviewDecision, setReviewDecision] = useState<"confirm" | "reject">("confirm");
  const [reviewDate, setReviewDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [reviewRef, setReviewRef] = useState("");
  const [reviewNotes, setReviewNotes] = useState("");

  const sub = detailQuery.data;

  const offerOptions = useMemo<SearchableSelectOption[]>(() => {
    return [
      ...plans.map((p) => ({
        value: `plan:${p.id}`,
        label: p.name,
        sublabel: p.monthly_price ? `${formatCop(p.monthly_price)}/mes` : "Cotización",
        group: "Planes",
        keywords: p.code || "",
      })),
      ...bundles.map((b) => ({
        value: `bundle:${b.id}`,
        label: b.name,
        sublabel: b.monthly_price ? `${formatCop(b.monthly_price)}/mes` : "Cotización",
        group: "Combos",
        keywords: b.slug || "",
      })),
    ];
  }, [plans, bundles]);

  const transitionMutation = useMutation({
    mutationFn: async ({ status, reason }: { status: Subscription["status"]; reason: string }) =>
      (await apiClient.post(`/subscriptions/${activeId}/transition/`, { status, reason: { note: reason } })).data,
    onSuccess: async () => {
      await onRefresh(activeId);
      toast.success("Estado actualizado.");
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const toggleMutation = useMutation({
    mutationFn: async (patch: Partial<Pick<Subscription, "auto_renew" | "whatsapp_reminders_enabled" | "requires_electronic_invoice">>) =>
      (await apiClient.patch(`/subscriptions/${activeId}/`, patch)).data,
    onSuccess: async () => {
      await onRefresh(activeId);
      toast.success("Preferencia actualizada.");
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const renewMutation = useMutation({
    mutationFn: async () => (await apiClient.post(`/subscriptions/${activeId}/renew/`)).data,
    onSuccess: async () => {
      await onRefresh(activeId);
      toast.success("Renovación planificada.");
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const changePlanMutation = useMutation({
    mutationFn: async () => {
      const [kind, id] = offer.split(":");
      const mode =
        sub && (sub.status === "active" || sub.status === "past_due") ? effectiveMode : "immediate";
      const body: Record<string, unknown> = {
        [kind]: Number(id),
        billing_cycle: cycle,
        effective_mode: mode,
      };
      if (agreedPrice.trim()) body.agreed_price = agreedPrice.trim();
      return (await apiClient.post(`/subscriptions/${activeId}/change-plan/`, body)).data;
    },
    onSuccess: async () => {
      const isNext = sub && (sub.status === "active" || sub.status === "past_due") && effectiveMode === "next_period";
      setOffer("");
      setAgreedPrice("");
      await onRefresh(activeId);
      toast.success(
        isNext
          ? "Cambio programado para el próximo período sin afectar el período ni pagos actuales."
          : "Plan actualizado de inmediato y documentos disponibles acumulados."
      );
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const grantDocumentsMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post(`/subscriptions/${activeId}/grant-documents/`, {
          documents_count: Number(grantCount),
          reason: grantReason.trim(),
          validity_preset: grantValidity,
          expires_at: grantValidity === "custom" ? grantCustomDate : undefined,
          paid: grantPaid,
          amount: grantPaid ? grantAmount : "0",
          payment_method: grantMethod,
          provider_reference: grantRef.trim(),
        })
      ).data,
    onSuccess: async () => {
      setGrantOpen(false);
      setGrantCount("5");
      setGrantReason("");
      setGrantPaid(false);
      setGrantAmount("");
      setGrantRef("");
      await onRefresh(activeId);
      toast.success("Documentos adicionales agregados al plan y registrados en el historial.");
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const syncMatiasMutation = useMutation({
    mutationFn: async () => (await apiClient.post(`/subscriptions/${activeId}/matias-quota/`)).data,
    onSuccess: async () => {
      await onRefresh(activeId);
      toast.success("Cuota sincronizada con MATIAS.");
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const refreshMatiasMutation = useMutation({
    mutationFn: async () => (await apiClient.get(`/subscriptions/${activeId}/matias-quota/`)).data,
    onSuccess: async () => {
      await onRefresh(activeId);
      toast.success("Consumo actualizado desde MATIAS.");
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const createPaymentMutation = useMutation({
    mutationFn: async (explicitAmount?: string) => {
      const fallbackAmount = String(
        sub?.planned_period_start && sub.status !== "pending" && sub.pending_plan_change?.price
          ? sub.pending_plan_change.price
          : sub?.price_snapshot || ""
      );
      return (
        await apiClient.post<SubscriptionPayment>("/subscription-payments/", {
          subscription: activeId,
          amount: explicitAmount || payAmount || fallbackAmount,
          payment_kind: sub?.planned_period_start && sub.status !== "pending" ? "renewal" : "initial",
          payment_method: payMethod,
          provider_reference: payRef,
        })
      ).data;
    },
    onSuccess: async () => {
      setPayAmount("");
      setPayRef("");
      await onRefresh(activeId);
      toast.success("Cobro registrado como pendiente.");
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const verifyPaymentMutation = useMutation({
    mutationFn: async (paymentId: number) =>
      (
        await apiClient.post<SubscriptionPayment>(`/subscription-payments/${paymentId}/verify/`, {
          decision: reviewDecision,
          paid_at: reviewDecision === "confirm" ? new Date(reviewDate).toISOString() : null,
          evidence_reference: reviewRef.trim(),
          notes: reviewNotes.trim(),
        })
      ).data,
    onSuccess: async () => {
      setReviewId(null);
      setReviewRef("");
      setReviewNotes("");
      await onRefresh(activeId);
      toast.success("Pago verificado.");
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const [deleteTarget, setDeleteTarget] = useState<Subscription | null>(null);
  const [deletePaymentTarget, setDeletePaymentTarget] = useState<SubscriptionPayment | null>(null);

  const deletePaymentMutation = useMutation({
    mutationFn: async (paymentId: number) => {
      await apiClient.delete(`/subscription-payments/${paymentId}/`);
    },
    onSuccess: async () => {
      setDeletePaymentTarget(null);
      await onRefresh(activeId);
      toast.success("Pago eliminado y estado actualizado.");
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const deleteSubscriptionMutation = useMutation({
    mutationFn: async (subscriptionId: number) => {
      await apiClient.delete(`/subscriptions/${subscriptionId}/`);
    },
    onSuccess: async (_data, deletedId) => {
      setDeleteTarget(null);
      if (activeId === deletedId) setSelectedId(null);
      await onRefresh(null);
      toast.success("Suscripción eliminada.");
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="grid gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-[0_2px_12px_rgba(79,159,240,0.04)] md:grid-cols-[1fr_200px_220px]">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente, NIT, plan o combo..."
            className={`${inputClass} pl-9`}
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={inputClass}>
          <option value="">Todos los estados</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {statusLabels[s]}
            </option>
          ))}
        </select>
        <select
          value={einvoiceFilter}
          onChange={(e) => setEinvoiceFilter(e.target.value as "" | "true" | "false")}
          aria-label="Filtrar por facturación electrónica"
          className={inputClass}
        >
          <option value="">FE: Todas</option>
          <option value="true">Con factura electrónica</option>
          <option value="false">Sin factura electrónica</option>
        </select>
      </div>

      {/* Master-Detail */}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(440px,1fr)]">
        {/* List */}
        <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
          <div className="flex items-center justify-between border-b border-[#EEF6FC] px-5 py-3.5">
            <span className="text-sm font-extrabold text-[#102F4B]">
              Listado ({listQuery.data?.count ?? 0})
            </span>
            <RefreshCw size={15} className={cn("text-[#6C8398]", listQuery.isFetching && "animate-spin")} />
          </div>
          <div className="max-h-[700px] overflow-auto">
            {listQuery.isLoading ? (
              <div className="flex items-center justify-center gap-2 p-12 text-sm text-[#6C8398]">
                <Loader2 size={18} className="animate-spin" />
                Cargando...
              </div>
            ) : subscriptions.length === 0 ? (
              <div className="p-12 text-center text-sm text-[#6C8398]">
                No hay suscripciones para los filtros actuales.
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-[#F8FCFF] text-[11px] uppercase tracking-wide text-[#6C8398]">
                  <tr>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3">Plan y tarifa</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3">Vence</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF6FC]">
                  {subscriptions.map((item) => {
                    const selected = activeId === item.id;
                    return (
                      <tr
                        key={item.id}
                        onClick={() => setSelectedId(item.id)}
                        className={cn(
                          "cursor-pointer transition-colors hover:bg-[#F8FCFF]",
                          selected && "bg-[#E8F0FE]/55"
                        )}
                      >
                        <td className="px-4 py-3.5">
                          <p className="font-bold text-[#102F4B]">{item.tenant_detail?.name || `Cuenta #${item.tenant}`}</p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#6C8398]">
                            <span>#{item.id} {item.auto_renew ? "· Auto" : "· Manual"}</span>
                            {item.requires_electronic_invoice === false && (
                              <span className="inline-flex items-center rounded-full bg-[#FFF3E0] px-2 py-0.5 text-[10px] font-bold text-[#B97812]">
                                Sin FE
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-[#39566F]">{item.plan_snapshot?.name || "Plan"}</p>
                          <p className="text-xs text-[#6C8398]">
                            {formatCop(item.price_snapshot, item.currency)} / {cycleLabels[item.billing_cycle] || item.billing_cycle}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusPill status={item.status} map={statusStyles} labels={statusLabels} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-xs font-medium text-[#39566F]">
                          {formatDate(item.current_period_end)}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            title="Eliminar suscripción"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(item);
                            }}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#FFF1F3] text-[#C94455] transition-colors hover:bg-[#FFE0E5] hover:text-[#9B2C3F]"
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          <div className="flex items-center justify-between border-t border-[#EEF6FC] px-4 py-3">
            <span className="text-xs text-[#6C8398]">
              Página {page} de {totalPages}
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="flex h-8 items-center gap-1 rounded-lg border border-[#D9ECFA] px-2.5 text-xs font-semibold text-[#39566F] disabled:opacity-40"
              >
                <ChevronLeft size={14} /> Anterior
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="flex h-8 items-center gap-1 rounded-lg border border-[#D9ECFA] px-2.5 text-xs font-semibold text-[#39566F] disabled:opacity-40"
              >
                Siguiente <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </section>

        {/* Detail */}
        <div className="space-y-4">
          {!activeId ? (
            <div className="flex min-h-60 items-center justify-center rounded-2xl border border-dashed border-[#C5DBEA] bg-white p-8 text-sm text-[#6C8398]">
              Selecciona una suscripción para administrarla.
            </div>
          ) : detailQuery.isLoading ? (
            <div className="flex min-h-60 items-center justify-center gap-2 rounded-2xl border border-[#D9ECFA] bg-white p-8 text-sm text-[#6C8398]">
              <Loader2 size={18} className="animate-spin" />
              Cargando detalle...
            </div>
          ) : sub ? (
            <>
              {/* Contractual overview + quick actions */}
              <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-[0_2px_12px_rgba(79,159,240,0.04)] space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EEF6FC] pb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">
                      <Building2 size={19} />
                    </div>
                    <div>
                      <h2 className="text-base font-extrabold text-[#102F4B]">{sub.tenant_detail?.name}</h2>
                      <p className="text-xs text-[#6C8398]">
                        {sub.plan_snapshot?.name} · {formatCop(sub.price_snapshot, sub.currency)} / {cycleLabels[sub.billing_cycle]}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold",
                        sub.requires_electronic_invoice === false
                          ? "bg-[#FFF3E0] text-[#B97812]"
                          : "bg-[#E8F0FE] text-[#246FC1]"
                      )}
                    >
                      <FileText size={12} />
                      {sub.requires_electronic_invoice === false ? "Sin factura electrónica" : "Con factura electrónica"}
                    </span>
                    <StatusPill status={sub.status} map={statusStyles} labels={statusLabels} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                  <div className="rounded-xl bg-[#F8FCFF] p-3">
                    <span className="text-[#6C8398]">Inicio período</span>
                    <p className="mt-1 font-bold text-[#102F4B]">{formatDate(sub.current_period_start)}</p>
                  </div>
                  <div className="rounded-xl bg-[#F8FCFF] p-3">
                    <span className="text-[#6C8398]">Vencimiento</span>
                    <p className="mt-1 font-bold text-[#102F4B]">{formatDate(sub.current_period_end)}</p>
                  </div>
                  <div className="rounded-xl bg-[#F8FCFF] p-3">
                    <span className="text-[#6C8398]">Importe período</span>
                    <p className="mt-1 font-bold text-[#246FC1]">
                      {formatCop(sub.pricing_breakdown?.amount_due, sub.currency)}
                    </p>
                  </div>
                </div>

                {/* Preferences & Quick Actions */}
                {canManage && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={toggleMutation.isPending}
                      onClick={() => toggleMutation.mutate({ auto_renew: !sub.auto_renew })}
                      className={cn(
                        "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors",
                        sub.auto_renew
                          ? "border-[#246FC1]/30 bg-[#E8F0FE] text-[#246FC1]"
                          : "border-[#D9ECFA] bg-white text-[#39566F]"
                      )}
                    >
                      <RefreshCw size={13} />
                      {sub.auto_renew ? "Renovación automática" : "Renovación manual"}
                    </button>

                    <button
                      type="button"
                      disabled={toggleMutation.isPending}
                      onClick={() =>
                        toggleMutation.mutate({
                          requires_electronic_invoice: !(sub.requires_electronic_invoice ?? true),
                        })
                      }
                      className={cn(
                        "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors",
                        sub.requires_electronic_invoice === false
                          ? "border-[#F2D39B] bg-[#FFF3E0] text-[#B97812]"
                          : "border-[#A7E6D1] bg-[#EBFBF5] text-[#178C68]"
                      )}
                    >
                      <FileText size={13} />
                      {sub.requires_electronic_invoice === false
                        ? "Sin factura electrónica"
                        : "Factura electrónica activa"}
                    </button>

                    {sub.status === "active" && (
                      <button
                        type="button"
                        disabled={transitionMutation.isPending}
                        onClick={() => transitionMutation.mutate({ status: "suspended", reason: "Suspensión administrativa" })}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#F5C6CB] bg-[#FDE8E8] px-3 text-xs font-bold text-[#C94455]"
                      >
                        <PauseCircle size={13} />
                        Suspender
                      </button>
                    )}

                    {sub.status === "suspended" && (
                      <button
                        type="button"
                        disabled={transitionMutation.isPending}
                        onClick={() => transitionMutation.mutate({ status: "active", reason: "Reactivación administrativa" })}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#246FC1] px-3 text-xs font-bold text-white"
                      >
                        <PlayCircle size={13} />
                        Reactivar
                      </button>
                    )}

                    {!["canceled", "suspended", "archived"].includes(sub.status) && !sub.planned_period_start && (
                      <button
                        type="button"
                        disabled={renewMutation.isPending}
                        onClick={() => renewMutation.mutate()}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-3 text-xs font-bold text-[#244A6B] hover:bg-[#E8F0FE]"
                      >
                        <CalendarClock size={13} />
                        Planificar renovación
                      </button>
                    )}
                  </div>
                )}

                {sub.planned_period_start && (
                  <div className="rounded-xl bg-[#E8F0FE] px-3.5 py-2.5 text-xs font-semibold text-[#244A6B]">
                    Renovación planificada: {formatDate(sub.planned_period_start)} — {formatDate(sub.planned_period_end)}
                  </div>
                )}
              </section>

              {/* Document quota & MATIAS sync */}
              <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-[0_2px_12px_rgba(79,159,240,0.04)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#102F4B]">
                    <FileText size={16} className="text-[#246FC1]" />
                    Cuota de documentos
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                        sub.matias_quota?.sync_status === "synced"
                          ? "bg-[#D8F5EB] text-[#178C68]"
                          : sub.matias_quota?.sync_status === "error"
                          ? "bg-[#FDE8E8] text-[#C94455]"
                          : "bg-[#FFF3E0] text-[#B97812]"
                      )}
                    >
                      {sub.matias_quota?.sync_status === "synced"
                        ? "Sincronizada MATIAS"
                        : sub.matias_quota?.sync_status === "error"
                        ? "Error MATIAS"
                        : "Sin sincronizar"}
                    </span>
                    {canManage && (
                      <button
                        type="button"
                        disabled={syncMatiasMutation.isPending}
                        onClick={() => syncMatiasMutation.mutate()}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#E8F0FE] px-2.5 text-xs font-bold text-[#246FC1] hover:bg-[#D9ECFA] disabled:opacity-50"
                      >
                        <RefreshCw size={12} className={cn(syncMatiasMutation.isPending && "animate-spin")} />
                        Sincronizar cuota
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={refreshMatiasMutation.isPending}
                      onClick={() => refreshMatiasMutation.mutate()}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D9ECFA] bg-white px-2.5 text-xs font-bold text-[#39566F] hover:bg-[#F8FCFF] disabled:opacity-50"
                    >
                      Actualizar consumo
                    </button>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setGrantOpen(true)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#178C68] px-3 text-xs font-bold text-white hover:bg-[#137456]"
                      >
                        <Plus size={13} />
                        Agregar documentos
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-5">
                  <div className="rounded-xl bg-[#F8FCFF] p-3">
                    <span className="text-[#6C8398]">Plan contratado</span>
                    <p className="mt-1 truncate font-bold text-[#102F4B]">{sub.plan_snapshot?.name || "—"}</p>
                  </div>
                  <div className="rounded-xl bg-[#F8FCFF] p-3">
                    <span className="text-[#6C8398]">Asignados</span>
                    <p className="mt-1 text-sm font-extrabold text-[#102F4B]">
                      {sub.matias_quota?.assigned_documents ?? sub.matias_quota?.base_quota ?? 0}
                    </p>
                    {(sub.matias_quota?.rollover_documents ?? 0) > 0 && (
                      <p className="text-[10px] font-semibold text-[#178C68]">
                        +{sub.matias_quota?.rollover_documents} acumulados
                      </p>
                    )}
                  </div>
                  <div className="rounded-xl bg-[#F8FCFF] p-3">
                    <span className="text-[#6C8398]">Consumidos</span>
                    <p className="mt-1 text-sm font-extrabold text-[#102F4B]">
                      {sub.matias_quota?.consumed_documents ?? 0}
                    </p>
                    {(sub.matias_quota?.committed_documents ?? 0) > 0 && (
                      <p className="text-[10px] font-semibold text-[#B97812]">
                        {sub.matias_quota?.committed_documents} en proceso
                      </p>
                    )}
                  </div>
                  <div className="rounded-xl bg-[#F8FCFF] p-3">
                    <span className="text-[#6C8398]">Disponibles</span>
                    <p className="mt-1 text-sm font-extrabold text-[#178C68]">
                      {sub.matias_quota?.available_documents ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8FCFF] p-3">
                    <span className="text-[#6C8398]">Consumo</span>
                    <p className="mt-1 text-sm font-extrabold text-[#246FC1]">
                      {sub.matias_quota?.consumption_percent ?? 0}%
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#EEF6FC]">
                    <div
                      className="h-full rounded-full bg-[#246FC1] transition-all"
                      style={{ width: `${Math.min(100, sub.matias_quota?.consumption_percent ?? 0)}%` }}
                    />
                  </div>
                  {sub.matias_quota?.start_date && sub.matias_quota?.end_date && (
                    <p className="text-[11px] text-[#6C8398]">
                      Vigencia en MATIAS: {sub.matias_quota.start_date} al {sub.matias_quota.end_date}
                    </p>
                  )}
                  {sub.matias_quota?.sync_error && (
                    <p className="rounded-lg bg-[#FFF6F6] px-3 py-2 text-xs font-semibold text-[#C94455]">
                      {sub.matias_quota.sync_error}
                    </p>
                  )}
                </div>

                {/* User limits */}
                <div className="rounded-xl bg-[#F8FCFF] p-3">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#6C8398]">
                    <Users size={13} /> Límites de usuarios del plan
                  </p>
                  <div className="grid grid-cols-3 gap-2 text-xs text-[#39566F]">
                    <div>
                      <span className="text-[#6C8398]">Usuarios máx.</span>
                      <p className="font-bold text-[#102F4B]">{sub.effective_limits?.invoicing?.max_users ?? "—"}</p>
                    </div>
                    <div>
                      <span className="text-[#6C8398]">Contadores</span>
                      <p className="font-bold text-[#102F4B]">{sub.effective_limits?.invoicing?.accountant_users ?? "—"}</p>
                    </div>
                    <div>
                      <span className="text-[#6C8398]">Emisores / Sucursales</span>
                      <p className="font-bold text-[#102F4B]">
                        {sub.effective_limits?.invoicing?.max_issuers ?? "—"} / {sub.effective_limits?.invoicing?.max_branches ?? "—"}
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* Payments for this subscription */}
              <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-[0_2px_12px_rgba(79,159,240,0.04)] space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#102F4B]">
                  <Wallet size={16} className="text-[#246FC1]" />
                  Pagos de la suscripción
                </h3>
                <div className="space-y-2">
                  {sub.payments.length ? (
                    sub.payments.map((p) => (
                      <div key={p.id} className="rounded-xl bg-[#F8FCFF] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-[#102F4B]">
                              {formatCop(p.amount, p.currency)} · {paymentMethodLabels[p.payment_method] || p.payment_method || "Manual"}
                            </p>
                            <p className="text-xs text-[#6C8398]">
                              {p.payment_kind === "renewal" ? "Renovación" : p.payment_kind === "partial" ? "Abono" : "Inicial"}
                              {p.plan_name_snapshot ? ` · ${p.plan_name_snapshot}` : ""}
                              {p.provider_reference ? ` · Ref: ${p.provider_reference}` : ""} · {formatDate(p.created_at)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <StatusPill status={p.status} map={paymentStatusStyles} labels={paymentStatusLabels} />
                            {p.status === "pending" && canFinance && (
                              <button
                                type="button"
                                onClick={() => setReviewId(reviewId === p.id ? null : p.id)}
                                className="rounded-lg border border-[#D9ECFA] bg-white px-2.5 py-1 text-xs font-bold text-[#246FC1] hover:bg-[#E8F0FE]"
                              >
                                {reviewId === p.id ? "Cerrar" : "Verificar"}
                              </button>
                            )}
                            {canFinance && (
                              <button
                                type="button"
                                disabled={deletePaymentMutation.isPending}
                                onClick={() => setDeletePaymentTarget(p)}
                                title="Eliminar pago"
                                aria-label={`Eliminar pago ${p.id}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#F5C6CB] bg-white text-[#C94455] transition-colors hover:bg-[#FDE8E8] disabled:opacity-50"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </div>

                        {reviewId === p.id && (
                          <form
                            className="mt-3 grid gap-2 border-t border-[#D9ECFA] pt-3 sm:grid-cols-2"
                            onSubmit={(e) => {
                              e.preventDefault();
                              verifyPaymentMutation.mutate(p.id);
                            }}
                          >
                            <select
                              value={reviewDecision}
                              onChange={(e) => setReviewDecision(e.target.value as "confirm" | "reject")}
                              className={inputClass}
                            >
                              <option value="confirm">Confirmar pago</option>
                              <option value="reject">Rechazar pago</option>
                            </select>
                            {reviewDecision === "confirm" && (
                              <input
                                required
                                type="datetime-local"
                                value={reviewDate}
                                onChange={(e) => setReviewDate(e.target.value)}
                                className={inputClass}
                              />
                            )}
                            <input
                              required
                              value={reviewRef}
                              onChange={(e) => setReviewRef(e.target.value)}
                              placeholder="Referencia / Comprobante"
                              className={inputClass}
                            />
                            <input
                              required
                              value={reviewNotes}
                              onChange={(e) => setReviewNotes(e.target.value)}
                              placeholder="Observación"
                              className={inputClass}
                            />
                            <Button
                              type="submit"
                              disabled={verifyPaymentMutation.isPending}
                              className="rounded-xl bg-[#246FC1] text-white sm:col-span-2"
                            >
                              {verifyPaymentMutation.isPending ? "Procesando..." : "Guardar verificación"}
                            </Button>
                          </form>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-[#6C8398]">No hay pagos registrados.</p>
                  )}
                </div>

                {canFinance && (() => {
                  const expectedSubAmount = String(
                    sub.planned_period_start && sub.status !== "pending" && sub.pending_plan_change?.price
                      ? sub.pending_plan_change.price
                      : sub.price_snapshot
                  );
                  return (
                    <div className="space-y-2 border-t border-[#EEF6FC] pt-3">
                      <p className="text-[11px] font-semibold text-[#526E85]">
                        Valor exacto de la suscripción: <strong className="text-[#102F4B]">{formatCop(expectedSubAmount, sub.currency)}</strong> (no permite montos arbitrarios; para recargas de documentos usa <em>Agregar documentos</em>).
                      </p>
                      <form
                        className="grid gap-2 sm:grid-cols-4"
                        onSubmit={(e) => {
                          e.preventDefault();
                          createPaymentMutation.mutate(expectedSubAmount);
                        }}
                      >
                        <div className="flex h-10 items-center rounded-xl border border-[#D9ECFA] bg-[#F4F9FD] px-3 text-sm font-extrabold text-[#102F4B]">
                          {formatCop(expectedSubAmount, sub.currency)}
                        </div>
                        <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className={inputClass}>
                          <option value="manual">Manual</option>
                          <option value="bank_transfer">Transferencia</option>
                          <option value="cash">Efectivo</option>
                          <option value="card">Tarjeta</option>
                        </select>
                        <input
                          value={payRef}
                          onChange={(e) => setPayRef(e.target.value)}
                          placeholder="Referencia"
                          className={inputClass}
                        />
                        <Button
                          type="submit"
                          disabled={createPaymentMutation.isPending}
                          className="rounded-xl bg-[#246FC1] text-white"
                        >
                          + Registrar
                        </Button>
                      </form>
                    </div>
                  );
                })()}
              </section>

              {/* Change plan & Contractual history */}
              <div className="grid gap-4 md:grid-cols-2">
                {canManage && (
                  <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
                    <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#102F4B]">
                      <CreditCard size={16} className="text-[#246FC1]" />
                      Cambio de plan y tarifa
                    </h3>
                    {sub.pending_plan_change && (
                      <div className="mb-3 rounded-xl border border-[#D9ECFA] bg-[#E8F0FE]/70 px-3 py-2 text-xs font-semibold text-[#244A6B]">
                        Próximo período: <strong>{sub.pending_plan_change.plan_name}</strong>
                        {sub.pending_plan_change.price ? ` · ${formatCop(sub.pending_plan_change.price)}` : ""}
                      </div>
                    )}
                    <form
                      className="space-y-2.5"
                      onSubmit={(e) => {
                        e.preventDefault();
                        changePlanMutation.mutate();
                      }}
                    >
                      <SearchableSelect
                        options={offerOptions}
                        value={offer}
                        onChange={setOffer}
                        placeholder="Selecciona nuevo plan o combo"
                        searchPlaceholder="Buscar plan o combo..."
                        emptyText="Sin planes disponibles"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <select value={cycle} onChange={(e) => setCycle(e.target.value as BillingCycle)} className={inputClass}>
                          {billingCycles.map((c) => (
                            <option key={c} value={c}>
                              {cycleLabels[c]}
                            </option>
                          ))}
                        </select>
                        <CurrencyInput
                          value={agreedPrice}
                          onChange={setAgreedPrice}
                          placeholder="Tarifa pactada"
                        />
                      </div>
                      {(sub.status === "active" || sub.status === "past_due") && (
                        <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-1.5 text-xs">
                          <button
                            type="button"
                            onClick={() => setEffectiveMode("immediate")}
                            className={cn(
                              "rounded-lg px-2.5 py-2 text-left font-bold transition",
                              effectiveMode === "immediate"
                                ? "bg-white text-[#246FC1] shadow-sm"
                                : "text-[#526E85] hover:text-[#102F4B]"
                            )}
                          >
                            <span className="block">Inmediato</span>
                            <span className="block text-[10px] font-medium text-[#6C8398]">Suma docs disponibles</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEffectiveMode("next_period")}
                            className={cn(
                              "rounded-lg px-2.5 py-2 text-left font-bold transition",
                              effectiveMode === "next_period"
                                ? "bg-white text-[#246FC1] shadow-sm"
                                : "text-[#526E85] hover:text-[#102F4B]"
                            )}
                          >
                            <span className="block">Próximo período</span>
                            <span className="block text-[10px] font-medium text-[#6C8398]">Al renovar</span>
                          </button>
                        </div>
                      )}
                      <Button
                        type="submit"
                        disabled={!offer || changePlanMutation.isPending}
                        className="w-full rounded-xl bg-[#246FC1] text-white"
                      >
                        {sub.status === "active" || sub.status === "past_due"
                          ? effectiveMode === "immediate"
                            ? "Aplicar cambio inmediato"
                            : "Programar para próximo período"
                          : "Aplicar cambio"}
                      </Button>
                    </form>
                  </section>
                )}

                <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#102F4B]">
                    <Clock3 size={16} className="text-[#246FC1]" />
                    Historial contractual
                  </h3>
                  <div className="max-h-48 space-y-2 overflow-auto pr-1">
                    {sub.history.length ? (
                      sub.history.map((h) => (
                        <div key={h.id} className="flex items-start justify-between gap-2 rounded-lg bg-[#F8FCFF] px-3 py-2 text-xs">
                          <div>
                            <p className="font-bold text-[#102F4B]">{historyActionLabels[h.action] || h.action}</p>
                            {h.from_status && h.to_status && h.from_status !== h.to_status && (
                              <p className="text-[#6C8398]">
                                {statusLabels[h.from_status] || h.from_status} → {statusLabels[h.to_status] || h.to_status}
                              </p>
                            )}
                            {h.action === "documents_granted" && h.details && (
                              <p className="text-[#39566F]">
                                +{String(h.details.documents_added || 0)} docs · {String(h.details.reason || "")}
                                {h.details.paid ? ` · Pagó ${formatCop(String(h.details.amount || 0))}` : " · Cortesía"}
                              </p>
                            )}
                            {h.action === "plan_changed" && h.details?.accumulated_documents ? (
                              <p className="text-[#178C68] font-semibold">
                                +{String(h.details.accumulated_documents)} docs acumulados del plan anterior
                              </p>
                            ) : null}
                            {h.action === "payment_created" && h.details?.amount && (
                              <p className="text-[#6C8398]">
                                {formatCop(String(h.details.amount))} · {String(h.details.payment_method || "manual")}
                                {h.details.reference ? ` · Ref: ${String(h.details.reference)}` : ""}
                              </p>
                            )}
                            {h.action === "electronic_invoice_skipped" && (
                              <p className="text-[#B97812]">
                                {String(h.details?.reason || "Registrado solo en finanzas, sin emitir factura electrónica.")}
                              </p>
                            )}
                            {h.action === "electronic_invoice_created" && h.details?.total && (
                              <p className="text-[#178C68]">
                                Borrador/emisión creada por {formatCop(String(h.details.total))}
                              </p>
                            )}
                          </div>
                          <span className="shrink-0 text-[#6C8398]">{formatDate(h.created_at)}</span>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-[#6C8398]">Sin movimientos registrados.</p>
                    )}
                  </div>
                </section>
              </div>
            </>
          ) : null}
        </div>
      </div>

      <Modal
        open={grantOpen}
        onClose={() => !grantDocumentsMutation.isPending && setGrantOpen(false)}
        title="Agregar documentos adicionales"
        size="md"
        busy={grantDocumentsMutation.isPending}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={grantDocumentsMutation.isPending}
              onClick={() => setGrantOpen(false)}
              className="rounded-xl border-[#D9ECFA] bg-white text-[#39566F] hover:bg-[#F1F8FF] hover:text-[#102F4B]"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={
                grantDocumentsMutation.isPending ||
                Number(grantCount) < 1 ||
                grantReason.trim().length < 3 ||
                (grantValidity === "custom" && !grantCustomDate) ||
                (grantPaid && Number(grantAmount) <= 0)
              }
              onClick={() => grantDocumentsMutation.mutate()}
              className="rounded-xl bg-[#178C68] text-white hover:bg-[#137456]"
            >
              {grantDocumentsMutation.isPending ? "Agregando..." : "Confirmar y agregar"}
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          <div>
            <p className="font-bold text-[#102F4B]">Cantidad de documentos</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {["5", "10", "25", "50", "100"].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setGrantCount(preset)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 font-bold transition",
                    grantCount === preset
                      ? "border-[#246FC1] bg-[#E8F0FE] text-[#246FC1]"
                      : "border-[#D9ECFA] bg-white text-[#526E85]"
                  )}
                >
                  +{preset}
                </button>
              ))}
            </div>
            <input
              type="number"
              min={1}
              max={100000}
              value={grantCount}
              onChange={(e) => setGrantCount(e.target.value)}
              className={`${inputClass} mt-2`}
              placeholder="Cantidad personalizada"
            />
          </div>

          <div>
            <label className="font-bold text-[#102F4B]">Motivo</label>
            <input
              value={grantReason}
              onChange={(e) => setGrantReason(e.target.value)}
              placeholder="Ej. Recarga adicional acordada, cortesía soporte, ampliación temporal"
              className={`${inputClass} mt-1`}
            />
          </div>

          <div>
            <label className="font-bold text-[#102F4B]">Vigencia de los documentos</label>
            <select
              value={grantValidity}
              onChange={(e) => setGrantValidity(e.target.value as typeof grantValidity)}
              className={`${inputClass} mt-1`}
            >
              <option value="1_month">1 mes (30 días)</option>
              <option value="3_months">3 meses (90 días)</option>
              <option value="1_year">1 año (365 días)</option>
              <option value="current_period">Mismo vencimiento del período actual</option>
              <option value="custom">Fecha personalizada</option>
            </select>
            {grantValidity === "custom" && (
              <input
                type="date"
                value={grantCustomDate}
                onChange={(e) => setGrantCustomDate(e.target.value)}
                className={`${inputClass} mt-2`}
              />
            )}
          </div>

          <div className="rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3 space-y-2.5">
            <label className="flex items-center gap-2 font-bold text-[#102F4B]">
              <input
                type="checkbox"
                checked={grantPaid}
                onChange={(e) => setGrantPaid(e.target.checked)}
                className="h-4 w-4 rounded border-[#D9ECFA] text-[#246FC1]"
              />
              ¿El cliente pagó por estos documentos adicionales?
            </label>
            {grantPaid && (
              <div className="grid gap-2 sm:grid-cols-3">
                <CurrencyInput value={grantAmount} onChange={setGrantAmount} placeholder="Monto pagado" />
                <select value={grantMethod} onChange={(e) => setGrantMethod(e.target.value)} className={inputClass}>
                  <option value="manual">Manual</option>
                  <option value="bank_transfer">Transferencia</option>
                  <option value="cash">Efectivo</option>
                  <option value="card">Tarjeta</option>
                </select>
                <input
                  value={grantRef}
                  onChange={(e) => setGrantRef(e.target.value)}
                  placeholder="Referencia"
                  className={inputClass}
                />
              </div>
            )}
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(deletePaymentTarget)}
        onClose={() => {
          if (!deletePaymentMutation.isPending) setDeletePaymentTarget(null);
        }}
        title="Eliminar pago"
        description="Esta acción quedará registrada en el historial contractual."
        icon={<Trash2 size={18} />}
        size="sm"
        busy={deletePaymentMutation.isPending}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={deletePaymentMutation.isPending}
              onClick={() => setDeletePaymentTarget(null)}
              className="rounded-xl border-[#D9ECFA] bg-white text-[#39566F] hover:bg-[#F1F8FF] hover:text-[#102F4B]"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={deletePaymentMutation.isPending || !deletePaymentTarget}
              onClick={() => deletePaymentTarget && deletePaymentMutation.mutate(deletePaymentTarget.id)}
              className="rounded-xl bg-[#9B2C3F] text-white hover:bg-[#7F2132]"
            >
              {deletePaymentMutation.isPending ? "Eliminando..." : "Sí, eliminar pago"}
            </Button>
          </div>
        }
      >
        {deletePaymentTarget && (
          <p className="text-sm text-[#39566F]">
            ¿Estás seguro de eliminar el pago de <strong>{formatCop(deletePaymentTarget.amount, deletePaymentTarget.currency)}</strong>
            {deletePaymentTarget.status === "confirmed"
              ? " (Confirmado)? Si corresponde al período actual, el saldo del período volverá a quedar pendiente y todo quedará registrado en el historial."
              : "?"}
          </p>
        )}
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleteSubscriptionMutation.isPending) setDeleteTarget(null);
        }}
        title="Eliminar suscripción"
        size="sm"
        busy={deleteSubscriptionMutation.isPending}
        footer={
          <>
            <button
              type="button"
              disabled={deleteSubscriptionMutation.isPending}
              onClick={() => setDeleteTarget(null)}
              className="rounded-xl border border-[#D9ECFA] bg-white px-4 py-2 text-xs font-bold text-[#39566F] hover:bg-[#F8FCFF] disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={deleteSubscriptionMutation.isPending || !deleteTarget}
              onClick={() => deleteTarget && deleteSubscriptionMutation.mutate(deleteTarget.id)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C94455] px-4 py-2 text-xs font-bold text-white hover:bg-[#A83242] disabled:opacity-50"
            >
              {deleteSubscriptionMutation.isPending ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Trash2 size={14} />
              )}
              {deleteSubscriptionMutation.isPending ? "Eliminando…" : "Sí, eliminar"}
            </button>
          </>
        }
      >
        {deleteTarget && (
          <div className="space-y-3 text-sm text-[#39566F]">
            <div className="flex items-start gap-3 rounded-2xl border border-[#F5C6CD] bg-[#FFF5F6] p-3.5 text-[#9B2C3F]">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <div>
                <p className="font-bold">¿Seguro que deseas borrar esta suscripción?</p>
                <p className="mt-1 text-xs">
                  Se eliminarán la suscripción #{deleteTarget.id} y sus pagos/historial asociados. Esta acción no se puede deshacer.
                </p>
              </div>
            </div>
            <div className="space-y-1 rounded-xl bg-[#F8FCFF] p-3 text-xs">
              <p>
                <span className="font-semibold text-[#6C8398]">Cliente: </span>
                <span className="font-bold text-[#102F4B]">{deleteTarget.tenant_detail?.name || `Cuenta #${deleteTarget.tenant}`}</span>
              </p>
              <p>
                <span className="font-semibold text-[#6C8398]">Plan: </span>
                <span className="font-bold text-[#102F4B]">{deleteTarget.plan_snapshot?.name || "Plan"}</span>
              </p>
              <p>
                <span className="font-semibold text-[#6C8398]">Estado: </span>
                <span>{statusLabels[deleteTarget.status] || deleteTarget.status}</span>
              </p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* TAB 2: COBROS Y PAGOS                                                      */
/* -------------------------------------------------------------------------- */

function PaymentsTab({
  canFinance,
  subscriptions,
  onOpenSubscription,
  onRefresh,
}: {
  canFinance: boolean;
  subscriptions: Subscription[];
  onOpenSubscription: (id: number) => void;
  onRefresh: (subId?: number | null) => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [reviewPayment, setReviewPayment] = useState<SubscriptionPayment | null>(null);
  const [decision, setDecision] = useState<"confirm" | "reject">("confirm");
  const [paidAt, setPaidAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [evidenceRef, setEvidenceRef] = useState("");
  const [notes, setNotes] = useState("");

  const [newOpen, setNewOpen] = useState(false);
  const [newSubId, setNewSubId] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [newMethod, setNewMethod] = useState("bank_transfer");
  const [newRef, setNewRef] = useState("");

  const queryParams = useMemo(() => {
    const p = new URLSearchParams();
    if (search.trim()) p.set("search", search.trim());
    if (statusFilter) p.set("status", statusFilter);
    return p.toString();
  }, [search, statusFilter]);

  const paymentsQuery = useQuery({
    queryKey: ["subscription-payments", queryParams],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<SubscriptionPayment> | SubscriptionPayment[]>(`/subscription-payments/?${queryParams}`)).data,
    placeholderData: keepPreviousData,
  });

  const payments = Array.isArray(paymentsQuery.data)
    ? paymentsQuery.data
    : paymentsQuery.data?.results ?? [];

  const verifyMutation = useMutation({
    mutationFn: async () => {
      if (!reviewPayment) return;
      return (
        await apiClient.post(`/subscription-payments/${reviewPayment.id}/verify/`, {
          decision,
          paid_at: decision === "confirm" ? new Date(paidAt).toISOString() : null,
          evidence_reference: evidenceRef.trim(),
          notes: notes.trim(),
        })
      ).data;
    },
    onSuccess: async () => {
      const subId = reviewPayment?.subscription;
      setReviewPayment(null);
      setEvidenceRef("");
      setNotes("");
      await onRefresh(subId);
      toast.success("Pago verificado correctamente.");
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post("/subscription-payments/", {
          subscription: Number(newSubId),
          amount: newAmount,
          payment_method: newMethod,
          provider_reference: newRef,
        })
      ).data,
    onSuccess: async () => {
      setNewOpen(false);
      setNewAmount("");
      setNewRef("");
      await onRefresh(Number(newSubId));
      toast.success("Cobro registrado.");
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: async (payment: SubscriptionPayment) => {
      await apiClient.delete(`/subscription-payments/${payment.id}/`);
      return payment.subscription;
    },
    onSuccess: async (subId) => {
      await onRefresh(subId);
      toast.success("Pago pendiente eliminado.");
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por cliente, NIT o referencia..."
              className={`${inputClass} pl-9`}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              ["", "Todos"],
              ["pending", "Pendientes"],
              ["confirmed", "Confirmados"],
              ["failed", "Fallidos"],
              ["refunded", "Reembolsados"],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={cn(
                  "h-9 rounded-xl px-3 text-xs font-bold transition-colors",
                  statusFilter === val
                    ? "bg-[#246FC1] text-white"
                    : "bg-[#F8FCFF] text-[#39566F] hover:bg-[#E8F0FE]"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {canFinance && (
          <Button
            onClick={() => setNewOpen(true)}
            className="gap-1.5 rounded-xl bg-[#246FC1] text-white hover:bg-[#1D5FA8]"
          >
            <Plus size={15} />
            Registrar pago
          </Button>
        )}
      </div>

      <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-[#F8FCFF] text-xs uppercase tracking-wide text-[#6C8398]">
              <tr>
                <th className="px-5 py-3">Cliente / Suscripción</th>
                <th className="px-5 py-3">Tipo</th>
                <th className="px-5 py-3">Monto</th>
                <th className="px-5 py-3">Método / Referencia</th>
                <th className="px-5 py-3">Estado</th>
                <th className="px-5 py-3">Fecha</th>
                <th className="px-5 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF6FC]">
              {payments.map((p) => (
                <tr key={p.id} className="hover:bg-[#F8FCFF]">
                  <td className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => onOpenSubscription(p.subscription)}
                      className="text-left hover:underline"
                    >
                      <p className="font-bold text-[#102F4B]">
                        {p.subscription_detail?.tenant_name || `Suscripción #${p.subscription}`}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#6C8398]">
                        <span>{p.subscription_detail?.plan_name || "Plan"} · #{p.subscription}</span>
                        {p.subscription_detail?.requires_electronic_invoice === false ? (
                          <span className="inline-flex items-center rounded-full bg-[#FFF3E0] px-2 py-0.5 text-[10px] font-bold text-[#B97812]">
                            Sin FE
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-[#E8F0FE] px-2 py-0.5 text-[10px] font-bold text-[#246FC1]">
                            FE
                          </span>
                        )}
                      </div>
                    </button>
                  </td>
                  <td className="px-5 py-3.5 text-xs font-semibold text-[#39566F]">
                    {p.payment_kind === "renewal" ? "Renovación" : p.payment_kind === "partial" ? "Abono" : "Inicial"}
                  </td>
                  <td className="px-5 py-3.5 font-extrabold text-[#102F4B]">
                    {formatCop(p.amount, p.currency)}
                  </td>
                  <td className="px-5 py-3.5 text-xs text-[#39566F]">
                    <p className="font-semibold">{p.payment_method || "Manual"}</p>
                    {p.provider_reference && <p className="text-[#6C8398]">Ref: {p.provider_reference}</p>}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusPill status={p.status} map={paymentStatusStyles} labels={paymentStatusLabels} />
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-xs text-[#6C8398]">
                    {formatDate(p.paid_at || p.created_at)}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {canFinance && (
                      <div className="inline-flex items-center gap-1.5">
                        {p.status === "pending" && (
                          <button
                            type="button"
                            onClick={() => {
                              setReviewPayment(p);
                              setDecision("confirm");
                            }}
                            className="rounded-lg bg-[#E8F0FE] px-3 py-1.5 text-xs font-bold text-[#246FC1] hover:bg-[#D9ECFA]"
                          >
                            Verificar
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={deleteMutation.isPending}
                          onClick={() => deleteMutation.mutate(p)}
                          title="Eliminar pago"
                          aria-label={`Eliminar pago ${p.id}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#F5C6CB] bg-white text-[#C94455] transition-colors hover:bg-[#FDE8E8] disabled:opacity-50"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {!paymentsQuery.isLoading && payments.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-sm text-[#6C8398]">
                    No hay cobros o pagos registrados con estos filtros.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {reviewPayment &&
        createPortal(
          <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-[#102F4B]/45 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#102F4B]">
                Verificar pago #{reviewPayment.id}
              </h3>
              <button type="button" onClick={() => setReviewPayment(null)} className="text-[#6C8398]">
                <X size={18} />
              </button>
            </div>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                verifyMutation.mutate();
              }}
            >
              <div className="rounded-xl bg-[#F8FCFF] p-3 text-xs space-y-1">
                <p>
                  <span className="text-[#6C8398]">Importe:</span>{" "}
                  <strong className="text-sm text-[#102F4B]">{formatCop(reviewPayment.amount, reviewPayment.currency)}</strong>
                </p>
                {decision === "confirm" && (
                  <p
                    className={cn(
                      "font-semibold",
                      reviewPayment.subscription_detail?.requires_electronic_invoice === false
                        ? "text-[#B97812]"
                        : "text-[#178C68]"
                    )}
                  >
                    {reviewPayment.subscription_detail?.requires_electronic_invoice === false
                      ? "Solo se registrará en finanzas (sin generar ni enviar factura electrónica)."
                      : "Al confirmar se procesará la factura electrónica según la configuración fiscal."}
                  </p>
                )}
              </div>
              <select
                value={decision}
                onChange={(e) => setDecision(e.target.value as "confirm" | "reject")}
                className={inputClass}
              >
                <option value="confirm">Confirmar pago</option>
                <option value="reject">Rechazar pago</option>
              </select>
              {decision === "confirm" && (
                <input
                  required
                  type="datetime-local"
                  value={paidAt}
                  onChange={(e) => setPaidAt(e.target.value)}
                  className={inputClass}
                />
              )}
              <input
                required
                value={evidenceRef}
                onChange={(e) => setEvidenceRef(e.target.value)}
                placeholder="Referencia / Comprobante"
                className={inputClass}
              />
              <input
                required
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notas de conciliación"
                className={inputClass}
              />
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setReviewPayment(null)} className="rounded-xl border-[#D9ECFA] bg-white text-[#39566F] hover:bg-[#F1F8FF] hover:text-[#102F4B]">
                  Cancelar
                </Button>
                <Button type="submit" disabled={verifyMutation.isPending} className="rounded-xl bg-[#246FC1] text-white">
                  {verifyMutation.isPending ? "Guardando..." : "Confirmar"}
                </Button>
              </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {newOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-[#102F4B]/45 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#102F4B]">Registrar cobro / pago</h3>
              <button type="button" onClick={() => setNewOpen(false)} className="text-[#6C8398]">
                <X size={18} />
              </button>
            </div>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate();
              }}
            >
                {subscriptions.find((s) => String(s.id) === newSubId) && (() => {
                  const selected = subscriptions.find((s) => String(s.id) === newSubId)!;
                  const exactTotal = String(
                    selected.planned_period_start && selected.status !== "pending" && selected.pending_plan_change?.price
                      ? selected.pending_plan_change.price
                      : selected.price_snapshot
                  );
                  return (
                    <div className="rounded-xl border border-[#D9ECFA] bg-[#F4F9FD] px-3.5 py-2.5 text-xs">
                      <span className="text-[#526E85]">Total exacto del plan adquirido: </span>
                      <strong className="text-sm font-extrabold text-[#102F4B]">{formatCop(exactTotal, selected.currency)}</strong>
                    </div>
                  );
                })()}
              <SearchableSelect
                options={subscriptions.map((s) => ({
                  value: String(s.id),
                  label: s.tenant_detail?.name || `Cuenta #${s.tenant}`,
                  sublabel: `${s.plan_snapshot?.name || "Plan"} · #${s.id}`,
                  keywords: s.tenant_detail?.nit || "",
                }))}
                value={newSubId}
                onChange={(val) => {
                  setNewSubId(val);
                  const found = subscriptions.find((s) => String(s.id) === val);
                  if (found) {
                    const exact = String(
                      found.planned_period_start && found.status !== "pending" && found.pending_plan_change?.price
                        ? found.pending_plan_change.price
                        : found.price_snapshot
                    );
                    setNewAmount(exact);
                  } else {
                    setNewAmount("");
                  }
                }}
                placeholder="Selecciona suscripción"
                searchPlaceholder="Buscar cliente o suscripción..."
                emptyText="No se encontraron suscripciones"
              />
              <div className="flex h-10 items-center justify-between rounded-xl border border-[#D9ECFA] bg-[#F4F9FD] px-3 text-sm">
                <span className="text-xs font-semibold text-[#526E85]">Monto a pagar</span>
                <strong className="font-extrabold text-[#102F4B]">
                  {newAmount ? formatCop(newAmount) : "Selecciona una suscripción"}
                </strong>
              </div>
              <select value={newMethod} onChange={(e) => setNewMethod(e.target.value)} className={inputClass}>
                <option value="bank_transfer">Transferencia bancaria</option>
                <option value="manual">Manual</option>
                <option value="cash">Efectivo</option>
                <option value="card">Tarjeta</option>
              </select>
              <input
                value={newRef}
                onChange={(e) => setNewRef(e.target.value)}
                placeholder="Referencia externa (opcional)"
                className={inputClass}
              />
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setNewOpen(false)} className="rounded-xl border-[#D9ECFA] bg-white text-[#39566F] hover:bg-[#F1F8FF] hover:text-[#102F4B]">
                  Cancelar
                </Button>
                <Button type="submit" disabled={createMutation.isPending} className="rounded-xl bg-[#246FC1] text-white">
                  Guardar pago
                </Button>
              </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* TAB 3: VENCIMIENTOS Y RENOVACIONES                                         */
/* -------------------------------------------------------------------------- */

function ExpirationsTab({
  subscriptions,
  isLoading,
  canManage,
  onOpenSubscription,
  onRefresh,
}: {
  subscriptions: Subscription[];
  isLoading: boolean;
  canManage: boolean;
  onOpenSubscription: (id: number) => void;
  onRefresh: (subId?: number | null) => Promise<void>;
}) {
  const dueList = useMemo(() => {
    return subscriptions
      .filter((s) => {
        if (s.status === "past_due" || s.status === "pending") return true;
        const days = daysUntil(s.current_period_end);
        return s.status === "active" && days !== null && days <= 15;
      })
      .sort((a, b) => new Date(a.current_period_end).getTime() - new Date(b.current_period_end).getTime());
  }, [subscriptions]);

  const renewMutation = useMutation({
    mutationFn: async (id: number) => (await apiClient.post(`/subscriptions/${id}/renew/`)).data,
    onSuccess: async (_d, id) => {
      await onRefresh(id);
      toast.success("Renovación planificada.");
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return (
    <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead className="bg-[#F8FCFF] text-xs uppercase tracking-wide text-[#6C8398]">
            <tr>
              <th className="px-5 py-3">Cliente</th>
              <th className="px-5 py-3">Plan</th>
              <th className="px-5 py-3">Vencimiento</th>
              <th className="px-5 py-3">Renovación</th>
              <th className="px-5 py-3">Estado</th>
              <th className="px-5 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF6FC]">
            {dueList.map((s) => {
              const days = daysUntil(s.current_period_end);
              return (
                <tr key={s.id} className="hover:bg-[#F8FCFF]">
                  <td className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => onOpenSubscription(s.id)}
                      className="text-left font-bold text-[#102F4B] hover:underline"
                    >
                      {s.tenant_detail?.name}
                    </button>
                  </td>
                  <td className="px-5 py-3.5 text-xs font-semibold text-[#39566F]">
                    {s.plan_snapshot?.name} · {formatCop(s.price_snapshot, s.currency)}
                  </td>
                  <td className="px-5 py-3.5 text-xs">
                    <p className="font-bold text-[#102F4B]">{formatDate(s.current_period_end)}</p>
                    {days !== null && (
                      <p className={cn("font-semibold", days < 0 ? "text-[#C94455]" : "text-[#B97812]")}>
                        {days < 0 ? `Vencida hace ${Math.abs(days)} días` : `En ${days} días`}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-xs font-semibold text-[#39566F]">
                    {s.auto_renew ? "Automática" : "Manual"}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusPill status={s.status} map={statusStyles} labels={statusLabels} />
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="flex justify-end gap-1.5">
                      {canManage && !s.planned_period_start && s.status !== "pending" && (
                        <button
                          type="button"
                          onClick={() => renewMutation.mutate(s.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#E8F0FE] px-2.5 py-1.5 text-xs font-bold text-[#246FC1]"
                        >
                          <RefreshCw size={13} />
                          Renovar
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!isLoading && dueList.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-12 text-center text-sm text-[#6C8398]">
                  No hay suscripciones próximas a vencer o en mora.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* TAB 4: CONSUMO Y LÍMITES                                                   */
/* -------------------------------------------------------------------------- */

function UsageTab({
  subscriptions,
  isLoading,
  onOpenSubscription,
}: {
  subscriptions: Subscription[];
  isLoading: boolean;
  onOpenSubscription: (id: number) => void;
}) {
  const [poolEnv, setPoolEnv] = useState<"sandbox" | "production">("sandbox");
  const poolQuery = useQuery({
    queryKey: ["matias-pool-summary", poolEnv],
    queryFn: async () =>
      (
        await apiClient.get<{
          connected: boolean;
          environment: string;
          plan_name?: string;
          limit?: number;
          consumed?: number;
          available?: number | null;
          assigned_total?: number;
          valid_until?: string;
          reason?: string;
        }>("/subscriptions/matias-pool-summary/", { params: { environment: poolEnv } })
      ).data,
  });

  const pool = poolQuery.data;

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">
            <ShieldCheck size={19} />
          </div>
          <div>
            <p className="text-sm font-extrabold text-[#102F4B]">
              Bolsa general MATIAS {pool?.plan_name ? `· ${pool.plan_name}` : ""}
            </p>
            <p className="text-xs text-[#6C8398]">
              {pool?.connected
                ? `Disponibles: ${pool.available ?? "Ilimitado"} · Consumidos: ${pool.consumed ?? 0} de ${pool.limit ?? 0}${pool.valid_until ? ` · Vence ${pool.valid_until}` : ""}`
                : pool?.reason || "Consultando capacidad en MATIAS..."}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-1">
          {(["sandbox", "production"] as const).map((env) => (
            <button
              key={env}
              type="button"
              onClick={() => setPoolEnv(env)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-bold transition-colors",
                poolEnv === env ? "bg-[#246FC1] text-white" : "text-[#39566F] hover:text-[#102F4B]"
              )}
            >
              {env === "sandbox" ? "Sandbox" : "Producción"}
            </button>
          ))}
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="bg-[#F8FCFF] text-xs uppercase tracking-wide text-[#6C8398]">
              <tr>
                <th className="px-5 py-3">Cliente</th>
                <th className="px-5 py-3">Plan</th>
                <th className="px-5 py-3">Límites de usuarios</th>
                <th className="px-5 py-3">Cuota MATIAS</th>
                <th className="px-5 py-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF6FC]">
              {subscriptions.map((s) => {
                const limits = s.effective_limits?.invoicing || {};
                const totalConsumed = s.matias_quota?.consumed_documents ?? 0;
                const totalQuota = s.matias_quota?.assigned_documents || s.matias_quota?.base_quota || 0;
                const pct = totalQuota > 0 ? Math.min(100, Math.round((totalConsumed / totalQuota) * 100)) : 0;
                return (
                  <tr key={s.id} className="hover:bg-[#F8FCFF]">
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => onOpenSubscription(s.id)}
                        className="font-bold text-[#102F4B] hover:underline"
                      >
                        {s.tenant_detail?.name}
                      </button>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-semibold text-[#39566F]">{s.plan_snapshot?.name}</td>
                    <td className="px-5 py-3.5 text-xs text-[#39566F]">
                      {limits.max_users ?? "—"} usuarios · {limits.accountant_users ?? 0} contadores
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="w-48 space-y-1">
                        <div className="flex justify-between text-xs font-semibold">
                          <span className="text-[#102F4B]">{totalConsumed} / {totalQuota || "—"}</span>
                          <span className="text-[#246FC1]">{pct}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#D9ECFA]">
                          <div className="h-full rounded-full bg-[#246FC1]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusPill status={s.status} map={statusStyles} labels={statusLabels} />
                    </td>
                  </tr>
                );
              })}
              {!isLoading && subscriptions.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-sm text-[#6C8398]">
                    Sin datos de consumo.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* MODAL: CREAR SUSCRIPCIÓN                                                   */
/* -------------------------------------------------------------------------- */

function CreateSubscriptionModal({
  plans,
  bundles,
  onClose,
  onCreated,
}: {
  plans: Plan[];
  bundles: PlanBundle[];
  onClose: () => void;
  onCreated: (id: number) => Promise<void>;
}) {
  const [tenantId, setTenantId] = useState("");
  const [offerKey, setOfferKey] = useState("");
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [agreedPrice, setAgreedPrice] = useState("");
  const [discountPercent, setDiscountPercent] = useState("0");
  const [autoRenew, setAutoRenew] = useState(true);
  const [requiresElectronicInvoice, setRequiresElectronicInvoice] = useState(true);

  const activeRegisteredCompaniesQuery = useQuery({
    queryKey: ["active-registered-companies-for-subscription"],
    queryFn: async () => {
      const [sandboxRes, prodRes] = await Promise.all([
        apiClient.get<Company[]>("/admin/companies/", {
          params: { environment: "sandbox", local_status: "ACTIVE", provider_status: "REGISTERED" },
        }),
        apiClient.get<Company[]>("/admin/companies/", {
          params: { environment: "production", local_status: "ACTIVE", provider_status: "REGISTERED" },
        }),
      ]);
      const combined = [...(sandboxRes.data || []), ...(prodRes.data || [])].filter(
        (c) =>
          c.local_status === "ACTIVE" &&
          c.provider_link?.provider_status === "REGISTERED" &&
          c.provider_link?.enabled_in_provider &&
          Boolean(c.tenant)
      );
      const seenTenants = new Set<number>();
      return combined.filter((c) => {
        if (!c.tenant || seenTenants.has(c.tenant)) return false;
        seenTenants.add(c.tenant);
        return true;
      });
    },
  });

  const clientOptions = useMemo<SearchableSelectOption[]>(() => {
    return (activeRegisteredCompaniesQuery.data || []).map((c) => ({
      value: String(c.tenant),
      label: c.legal_name,
      sublabel: `NIT ${c.nit}`,
      keywords: `${c.email} ${c.trade_name || ""}`,
    }));
  }, [activeRegisteredCompaniesQuery.data]);

  const offerOptions = useMemo<SearchableSelectOption[]>(() => {
    return [
      ...plans.map((p) => ({
        value: `plan:${p.id}`,
        label: p.name,
        sublabel: p.monthly_price ? `${formatCop(p.monthly_price)}/mes` : "Cotización",
        group: "Planes",
        keywords: p.code || "",
      })),
      ...bundles.map((b) => ({
        value: `bundle:${b.id}`,
        label: b.name,
        sublabel: b.monthly_price ? `${formatCop(b.monthly_price)}/mes` : "Cotización",
        group: "Combos",
        keywords: b.slug || "",
      })),
    ];
  }, [plans, bundles]);

  const createMutation = useMutation({
    mutationFn: async () => {
      const [kind, id] = offerKey.split(":");
      const payload: SubscriptionCreateInput = {
        tenant: Number(tenantId),
        ...(kind === "bundle" ? { bundle: Number(id) } : { plan: Number(id) }),
        billing_cycle: cycle,
        planned_start: new Date(`${startDate}T00:00:00`).toISOString(),
        discount_percent: (Number(discountPercent) || 0).toFixed(2),
        auto_renew: autoRenew,
        requires_electronic_invoice: requiresElectronicInvoice,
        whatsapp_reminders_enabled: true,
        ...(agreedPrice.trim() ? { agreed_price: agreedPrice.trim() } : {}),
      };
      const { data: created } = await apiClient.post<Subscription>("/subscriptions/", payload);
      const due = created.pricing_breakdown?.amount_due;
      if (due && Number(due) > 0) {
        await apiClient.post("/subscription-payments/", {
          subscription: created.id,
          amount: due,
          payment_kind: "initial",
          payment_method: "manual",
        });
      }
      return created;
    },
    onSuccess: async (created) => {
      await onCreated(created.id);
      toast.success("Suscripción creada.");
      onClose();
    },
    onError: (e) => toast.error(apiError(e)),
  });

  return createPortal(
    <div
      className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-[#102F4B]/45 p-4 backdrop-blur-sm"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className="w-full max-w-lg rounded-2xl border border-[#D9ECFA] bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-[#EEF6FC] pb-3">
          <h2 className="text-lg font-extrabold text-[#102F4B]">Nueva suscripción</h2>
          <button type="button" onClick={onClose} className="text-[#6C8398] hover:text-[#102F4B]">
            <X size={18} />
          </button>
        </div>
        <form
          className="space-y-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
        >
          <div className="space-y-1.5">
            <FieldLabel
              label="Cliente registrado y activo"
              required
              hint="Solo se muestran empresas activas en NUVVI y habilitadas ante el proveedor electrónico. La suscripción se vincula a su cuenta comercial."
            />
            <SearchableSelect
              options={clientOptions}
              value={tenantId}
              onChange={setTenantId}
              loading={activeRegisteredCompaniesQuery.isLoading}
              placeholder="Selecciona cliente / empresa"
              searchPlaceholder="Buscar por razón social o NIT..."
              emptyText="No hay clientes activos y registrados en el proveedor"
            />
          </div>

          <div className="space-y-1.5">
            <FieldLabel
              label="Plan o combo"
              required
              hint="Oferta comercial del catálogo cuyas condiciones, límites de usuarios y cupos de documentos quedan congelados en la suscripción."
            />
            <SearchableSelect
              options={offerOptions}
              value={offerKey}
              onChange={setOfferKey}
              placeholder="Selecciona plan o combo"
              searchPlaceholder="Buscar plan o combo..."
              emptyText="No se encontraron planes"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel
                label="Periodicidad"
                required
                hint="Frecuencia de cobro del contrato (mensual, trimestral, semestral o anual). Define la duración del período y su próxima fecha de vencimiento."
              />
              <SearchableSelect
                options={[
                  { value: "monthly", label: "Mensual", sublabel: "Renovación cada mes" },
                  { value: "yearly", label: "Anual", sublabel: "Cobertura de 12 meses" },
                  { value: "quarterly", label: "Trimestral", sublabel: "Cada 3 meses" },
                  { value: "semiannual", label: "Semestral", sublabel: "Cada 6 meses" },
                ]}
                value={cycle}
                onChange={(v) => v && setCycle(v as BillingCycle)}
                placeholder="Selecciona periodicidad"
                searchPlaceholder="Buscar periodicidad..."
              />
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                label="Fecha de inicio"
                required
                hint="Fecha en que inicia la vigencia comercial del contrato. El sistema calcula el vencimiento automáticamente según la periodicidad elegida."
              />
              <DatePicker value={startDate} onChange={setStartDate} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel
                label="Tarifa comercial"
                hint="Valor pactado manualmente que sustituye el precio oficial de catálogo para esta suscripción. Déjalo vacío para usar el precio del plan."
              />
              <CurrencyInput
                value={agreedPrice}
                onChange={setAgreedPrice}
                placeholder="Precio catálogo por defecto"
              />
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                label="Descuento (%)"
                hint="Porcentaje de descuento (0 a 100%) aplicado automáticamente sobre el precio de catálogo cuando no defines una tarifa comercial manual."
              />
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
                placeholder="0"
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-3.5 py-2.5">
            <FieldLabel
              label="Renovación automática"
              hint="Al activar esta opción, el sistema marca el contrato para renovación automática al finalizar el período vigente; si se desactiva, requerirá gestión manual."
            />
            <input
              type="checkbox"
              checked={autoRenew}
              onChange={(e) => setAutoRenew(e.target.checked)}
              className="h-4 w-4 rounded border-[#D9ECFA] text-[#246FC1] focus:ring-[#246FC1]"
            />
          </div>

          <label
            htmlFor="create-sub-electronic-invoice"
            className={cn(
              "flex cursor-pointer items-start justify-between gap-3 rounded-xl border px-3.5 py-3 transition-colors",
              requiresElectronicInvoice
                ? "border-[#D9ECFA] bg-[#F8FCFF]"
                : "border-[#F2D39B] bg-[#FFF9ED]"
            )}
          >
            <div className="space-y-1">
              <FieldLabel
                label="Facturar electrónicamente (DIAN)"
                hint="Si se marca, los pagos confirmados de esta suscripción y sus renovaciones generarán factura electrónica. Si se desmarca, solo contará en finanzas y no se facturará electrónicamente de aquí en adelante."
              />
              <p
                className={cn(
                  "text-[11px] font-medium",
                  requiresElectronicInvoice ? "text-[#178C68]" : "text-[#B97812]"
                )}
              >
                {requiresElectronicInvoice
                  ? "Los cobros confirmados y renovaciones generarán factura electrónica."
                  : "Se incluirá en finanzas, pero no generará ni enviará factura electrónica (ni en renovaciones futuras)."}
              </p>
            </div>
            <input
              id="create-sub-electronic-invoice"
              type="checkbox"
              checked={requiresElectronicInvoice}
              onChange={(e) => setRequiresElectronicInvoice(e.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 rounded border-[#D9ECFA] text-[#246FC1] focus:ring-[#246FC1]"
            />
          </label>

          <div className="flex justify-end gap-2 border-t border-[#EEF6FC] pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="rounded-xl border-[#D9ECFA] bg-white text-[#39566F] hover:bg-[#F8FCFF]"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={createMutation.isPending || !tenantId || !offerKey}
              className="rounded-xl bg-[#246FC1] text-white hover:bg-[#1D5FA8]"
            >
              {createMutation.isPending ? "Creando..." : "Crear suscripción"}
            </Button>
          </div>
        </form>
      </section>
    </div>,
    document.body
  );
}
