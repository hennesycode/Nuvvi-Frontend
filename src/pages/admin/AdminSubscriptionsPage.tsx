import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Archive,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  FileText,
  Gauge,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { SubscriptionDetailModal, type DetailTabKey } from "./SubscriptionDetailModal";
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
  archived_count?: number;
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
        <p className="text-lg font-extrabold tabular-nums text-[#102F4B]">{value}</p>
        {sub && <p className="text-[11px] leading-snug text-[#6C8398]">{sub}</p>}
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
  const [modalSubId, setModalSubId] = useState<number | null>(null);
  const [modalTab, setModalTab] = useState<DetailTabKey>("resumen");
  const [deleteTarget, setDeleteTarget] = useState<Subscription | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const openDetailModal = (id: number, initialTab: DetailTabKey = "resumen") => {
    setModalTab(initialTab);
    setModalSubId(id);
  };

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

  const deleteSubscriptionMutation = useMutation({
    mutationFn: async (subscriptionId: number) => {
      await apiClient.delete(`/subscriptions/${subscriptionId}/`);
    },
    onSuccess: async (_data, deletedId) => {
      setDeleteTarget(null);
      if (modalSubId === deletedId) setModalSubId(null);
      await invalidateAll(null);
      toast.success("Suscripción archivada", "Se desactivó y archivó correctamente. Sus facturas, pagos e historial siguen intactos.");
    },
    onError: (e) => toast.error("Error al archivar", apiError(e)),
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
          summary={summary}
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
          canManage={canManage}
          onView={(id) => openDetailModal(id, "resumen")}
          onDelete={(sub) => setDeleteTarget(sub)}
        />
      )}

      {tab === "cobros" && (
        <PaymentsTab
          canFinance={canFinance}
          subscriptions={subscriptions}
          onOpenSubscription={(id) => openDetailModal(id, "pagos")}
          onRefresh={invalidateAll}
        />
      )}

      {tab === "vencimientos" && (
        <ExpirationsTab
          subscriptions={subscriptions}
          isLoading={listQuery.isLoading}
          canManage={canManage}
          onOpenSubscription={(id) => openDetailModal(id, "resumen")}
          onRefresh={invalidateAll}
        />
      )}

      {tab === "consumo" && (
        <UsageTab
          subscriptions={subscriptions}
          isLoading={listQuery.isLoading}
          onOpenSubscription={(id) => openDetailModal(id, "cuota")}
        />
      )}

      {createOpen && canManage && (
        <CreateSubscriptionModal
          plans={plans}
          bundles={bundles}
          onClose={() => setCreateOpen(false)}
          onCreated={async (id) => {
            await invalidateAll(id);
            openDetailModal(id, "resumen");
          }}
        />
      )}

      <SubscriptionDetailModal
        subscriptionId={modalSubId}
        initialTab={modalTab}
        plans={plans}
        bundles={bundles}
        canManage={canManage}
        canFinance={canFinance}
        onClose={() => {
          if (!deleteTarget) setModalSubId(null);
        }}
        onRefresh={invalidateAll}
        onRequestDelete={(sub) => setDeleteTarget(sub)}
      />

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleteSubscriptionMutation.isPending) setDeleteTarget(null);
        }}
        title="Desactivar y archivar suscripción"
        description="Nada se borra físicamente: facturas, pagos e historial se conservan."
        icon={<Archive size={18} className="text-[#B45309]" />}
        size="sm"
        busy={deleteSubscriptionMutation.isPending}
        footer={
          <div className="flex w-full justify-end gap-2">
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B45309] px-4 py-2 text-xs font-bold text-white hover:bg-[#92400E] disabled:opacity-50"
            >
              {deleteSubscriptionMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Archive size={14} />}
              {deleteSubscriptionMutation.isPending ? "Archivando…" : "Desactivar y archivar"}
            </button>
          </div>
        }
      >
        {deleteTarget && (
          <div className="space-y-3 text-sm text-[#39566F]">
            <div className="flex items-start gap-3 rounded-2xl border border-[#F5DFA6] bg-[#FFFBEB] p-3.5 text-[#92400E]">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <div>
                <p className="font-bold">¿Desactivar y archivar esta suscripción?</p>
                <p className="mt-1 text-xs leading-relaxed">
                  La suscripción #{deleteTarget.id} pasará a estado <strong>Archivada</strong> y se desactivarán su renovación automática, recordatorios y cupos activos.
                  Todas sus facturas electrónicas, pagos, consumos fiscales e historial se conservan intactos.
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
                <span className="font-semibold text-[#6C8398]">Estado actual: </span>
                <span>{statusLabels[deleteTarget.status] || deleteTarget.status}</span>
              </p>
            </div>
            <p className="text-[11px] text-[#6C8398]">
              Podrás consultarla después eligiendo <strong>Archivada</strong> en el filtro de estado.
            </p>
          </div>
        )}
      </Modal>
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* TAB 1: SUSCRIPCIONES (Tabla completa + Modal modular por pestañas)         */
/* -------------------------------------------------------------------------- */

function SubscriptionsTab({
  summary,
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
  canManage,
  onView,
  onDelete,
}: {
  summary?: BillingSummary;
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
  canManage: boolean;
  onView: (id: number) => void;
  onDelete: (sub: Subscription) => void;
}) {
  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-[#D9ECFA] bg-white p-3.5 shadow-[0_2px_12px_rgba(79,159,240,0.04)] sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_200px_220px] sm:p-4">
        <div className="relative min-w-0 sm:col-span-2 lg:col-span-1">
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente, NIT, plan o combo..."
            aria-label="Buscar suscripciones"
            className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] pl-9 pr-3 text-sm text-[#102F4B] outline-none transition-colors placeholder:text-[#7890A5] focus-visible:border-[#4F9FF0] focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-[#4F9FF0]/25 [@media(pointer:coarse)]:min-h-11"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filtrar por estado"
          className={inputClass}
        >
          <option value="">Estado: Activas y vigentes</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {s === "archived" && (summary?.archived_count ?? 0) > 0
                ? `${statusLabels[s]} (${summary?.archived_count})`
                : statusLabels[s]}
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

      {/* Full-width Table (xl+) / Stacked Cards (<xl) */}
      <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF6FC] px-4 py-3.5 sm:px-5">
          <div>
            <h2 id="subscriptions-table-caption" className="text-sm font-extrabold text-[#102F4B] sm:text-base">
              Suscripciones registradas (<span className="tabular-nums">{listQuery.data?.count ?? 0}</span>)
            </h2>
            <p className="text-xs text-[#6C8398]">
              Haz clic en ver para abrir el detalle por pestañas. Las suscripciones archivadas se consultan en el filtro de estado.
            </p>
          </div>
          <RefreshCw size={15} className={cn("text-[#6C8398]", listQuery.isFetching && "animate-spin")} />
        </div>

        {listQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 p-12 text-sm text-[#6C8398]">
            <Loader2 size={18} className="animate-spin text-[#246FC1]" />
            Cargando suscripciones...
          </div>
        ) : subscriptions.length === 0 ? (
          <div className="p-12 text-center text-sm text-[#6C8398]">
            No hay suscripciones para los filtros actuales.
          </div>
        ) : (
          <>
            {/* Desktop (1280px+): 7 spacious columns */}
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="subscriptions-table-caption"
              className="hidden overflow-x-auto xl:block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#246FC1]"
            >
              <table className="w-full border-separate border-spacing-0 text-left text-sm">
                <thead className="sticky top-0 z-10 bg-[#F8FCFF] text-[11px] font-bold uppercase tracking-wider text-[#6C8398]">
                  <tr>
                    <th scope="col" className="whitespace-nowrap border-b border-[#EEF6FC] px-5 py-3">Cliente</th>
                    <th scope="col" className="whitespace-nowrap border-b border-[#EEF6FC] px-4 py-3">Plan y tarifa</th>
                    <th scope="col" className="whitespace-nowrap border-b border-[#EEF6FC] px-4 py-3">Fact. electrónica</th>
                    <th scope="col" className="whitespace-nowrap border-b border-[#EEF6FC] px-4 py-3">Vigencia</th>
                    <th scope="col" className="whitespace-nowrap border-b border-[#EEF6FC] px-4 py-3">Renovación</th>
                    <th scope="col" className="whitespace-nowrap border-b border-[#EEF6FC] px-4 py-3">Estado</th>
                    <th scope="col" className="whitespace-nowrap border-b border-[#EEF6FC] px-5 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF6FC]">
                  {subscriptions.map((item) => {
                    const days = daysUntil(item.current_period_end);
                    return (
                      <tr
                        key={item.id}
                        onClick={() => onView(item.id)}
                        className="cursor-pointer transition-colors hover:bg-[#F8FCFF]"
                      >
                        <th scope="row" className="min-w-[220px] px-5 py-4 text-left font-normal">
                          <p className="font-bold leading-snug text-[#102F4B]">
                            {item.tenant_detail?.name || `Cuenta #${item.tenant}`}
                          </p>
                          <p className="mt-0.5 text-xs tabular-nums text-[#6C8398]">
                            #{item.id}{item.tenant_detail?.nit ? ` · NIT ${item.tenant_detail.nit}` : ""}
                          </p>
                        </th>
                        <td className="whitespace-nowrap px-4 py-4">
                          <p className="font-semibold text-[#102F4B]">{item.plan_snapshot?.name || "Plan"}</p>
                          <p className="mt-0.5 text-xs tabular-nums text-[#6C8398]">
                            {formatCop(item.price_snapshot, item.currency)} / {cycleLabels[item.billing_cycle] || item.billing_cycle}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold leading-none",
                              item.requires_electronic_invoice === false
                                ? "bg-[#FFF3E0] text-[#B97812]"
                                : "bg-[#E8F0FE] text-[#246FC1]",
                            )}
                          >
                            <FileText size={11} aria-hidden="true" />
                            {item.requires_electronic_invoice === false ? "Sin FE" : "Con FE"}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-xs tabular-nums">
                          <p className="font-semibold text-[#39566F]">
                            {formatDate(item.current_period_start)} → {formatDate(item.current_period_end)}
                          </p>
                          {days !== null && (
                            <p className={cn("mt-0.5 font-semibold", days < 0 ? "text-[#C94455]" : days <= 15 ? "text-[#B97812]" : "text-[#6C8398]")}>
                              {days < 0 ? `Venció hace ${Math.abs(days)}d` : days === 0 ? "Vence hoy" : `Faltan ${days} días`}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-xs font-semibold text-[#39566F]">
                          {item.auto_renew ? "Automática" : "Manual"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4">
                          <StatusPill status={item.status} map={statusStyles} labels={statusLabels} />
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              title={`Ver y gestionar suscripción #${item.id}`}
                              aria-label={`Ver suscripción #${item.id}`}
                              onClick={() => onView(item.id)}
                              className="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-xl border border-[#BFDDFB] bg-[#EDF8FF] text-[#246FC1] shadow-[0_1px_2px_rgba(16,47,75,0.06)] transition-all duration-150 hover:-translate-y-px hover:border-[#246FC1] hover:bg-[#246FC1] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] focus-visible:ring-offset-1"
                            >
                              <Eye size={16} aria-hidden="true" />
                            </button>
                            {canManage && item.status !== "archived" && (
                              <button
                                type="button"
                                title={`Desactivar y archivar suscripción #${item.id}`}
                                aria-label={`Desactivar y archivar suscripción #${item.id}`}
                                onClick={() => onDelete(item)}
                                className="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-xl border border-[#F5DFA6] bg-[#FFFBEB] text-[#B45309] shadow-[0_1px_2px_rgba(16,47,75,0.06)] transition-all duration-150 hover:-translate-y-px hover:border-[#B45309] hover:bg-[#B45309] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B45309] focus-visible:ring-offset-1"
                              >
                                <Archive size={15} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Tablet & Mobile (< 1280px): Stacked cards */}
            <div className="divide-y divide-[#EEF6FC] xl:hidden">
              {subscriptions.map((item) => {
                const days = daysUntil(item.current_period_end);
                return (
                  <article key={item.id} className="space-y-3 p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold leading-snug text-[#102F4B]">
                          {item.tenant_detail?.name || `Cuenta #${item.tenant}`}
                        </h3>
                        <p className="mt-0.5 text-xs tabular-nums text-[#6C8398]">
                          #{item.id} · {item.plan_snapshot?.name || "Plan"} · {formatCop(item.price_snapshot, item.currency)} / {cycleLabels[item.billing_cycle] || item.billing_cycle}
                        </p>
                      </div>
                      <StatusPill status={item.status} map={statusStyles} labels={statusLabels} />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold leading-none",
                          item.requires_electronic_invoice === false
                            ? "bg-[#FFF3E0] text-[#B97812]"
                            : "bg-[#E8F0FE] text-[#246FC1]",
                        )}
                      >
                        <FileText size={11} aria-hidden="true" />
                        {item.requires_electronic_invoice === false ? "Sin FE" : "Con FE"}
                      </span>
                      <span className="whitespace-nowrap rounded-full bg-[#F4F9FD] px-2.5 py-0.5 text-[11px] font-semibold text-[#39566F]">
                        {item.auto_renew ? "Renovación automática" : "Renovación manual"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-[#EEF6FC] pt-3">
                      <div className="text-xs tabular-nums">
                        <p className="font-semibold text-[#39566F]">Vence {formatDate(item.current_period_end)}</p>
                        {days !== null && (
                          <p className={cn("font-semibold", days < 0 ? "text-[#C94455]" : days <= 15 ? "text-[#B97812]" : "text-[#6C8398]")}>
                            {days < 0 ? `Venció hace ${Math.abs(days)}d` : days === 0 ? "Vence hoy" : `Faltan ${days} días`}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          title={`Ver y gestionar suscripción #${item.id}`}
                          aria-label={`Ver suscripción #${item.id}`}
                          onClick={() => onView(item.id)}
                          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[#BFDDFB] bg-[#EDF8FF] text-[#246FC1] transition-colors hover:bg-[#246FC1] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1]"
                        >
                          <Eye size={17} aria-hidden="true" />
                        </button>
                        {canManage && item.status !== "archived" && (
                          <button
                            type="button"
                            title={`Desactivar y archivar suscripción #${item.id}`}
                            aria-label={`Desactivar y archivar suscripción #${item.id}`}
                            onClick={() => onDelete(item)}
                            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[#F5DFA6] bg-[#FFFBEB] text-[#B45309] transition-colors hover:bg-[#B45309] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B45309]"
                          >
                            <Archive size={16} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}

        <div className="flex items-center justify-between border-t border-[#EEF6FC] px-4 py-3 sm:px-5">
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
