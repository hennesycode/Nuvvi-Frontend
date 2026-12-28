import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Archive,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock3,
  CreditCard,
  FileText,
  Gauge,
  Info,
  Loader2,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "@/lib/notify";
import apiClient from "@/api/client";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { Modal } from "@/components/ui/Modal";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/SearchableSelect";
import { cn } from "@/lib/utils";
import type { Plan, PlanBundle, Subscription, SubscriptionPayment } from "@/types";

export type DetailTabKey = "resumen" | "cuota" | "pagos" | "plan" | "historial";
type BillingCycle = "monthly" | "quarterly" | "semiannual" | "yearly";

const billingCycles: BillingCycle[] = ["monthly", "quarterly", "semiannual", "yearly"];

export const statusLabels: Record<string, string> = {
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

export const statusStyles: Record<string, string> = {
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

export const statusDescriptions: Record<string, string> = {
  pending: "La suscripción fue creada y está esperando la verificación de su pago inicial para activarse.",
  active: "El período está cubierto y el cliente tiene acceso habilitado a las funciones de su plan.",
  past_due: "El período venció y está dentro del plazo de gracia o pendiente de regularización de pago.",
  suspended: "El acceso está pausado administrativamente hasta confirmar pago vigente o reactivarla.",
  inactive: "La suscripción no tiene acceso activo actualmente.",
  archived: "Registro archivado para consulta histórica.",
  trialing: "Período de prueba heredado.",
  canceled: "Contrato cancelado definitivamente.",
  expired: "Vigencia finalizada sin renovación.",
};

export const paymentStatusLabels: Record<string, string> = {
  pending: "Pendiente",
  confirmed: "Confirmado",
  failed: "Fallido",
  refunded: "Reembolsado",
};

export const paymentStatusStyles: Record<string, string> = {
  pending: "bg-[#FFF3E0] text-[#B97812]",
  confirmed: "bg-[#D8F5EB] text-[#178C68]",
  failed: "bg-[#FDE8E8] text-[#C94455]",
  refunded: "bg-[#EEF2F6] text-[#64748B]",
};

export const cycleLabels: Record<string, string> = {
  monthly: "Mensual",
  quarterly: "Trimestral",
  semiannual: "Semestral",
  yearly: "Anual",
};

export const historyActionLabels: Record<string, string> = {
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
  payment_deleted: "Pago eliminado",
  payment_failed: "Pago fallido",
  archived: "Suscripción archivada",
  payment_refunded: "Pago reembolsado",
  payment_coverage_activated: "Período activado por pago",
  plan_changed: "Plan y tarifa actualizados",
  plan_change_scheduled: "Cambio de plan programado",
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
  wompi_payment_activated: "Activada por pago Wompi",
};

export const paymentMethodLabels: Record<string, string> = {
  manual: "Manual",
  bank_transfer: "Transferencia",
  cash: "Efectivo",
  card: "Tarjeta",
  auto_renewal: "Renovación automática",
  wompi: "Wompi",
};

const inputClass =
  "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] outline-none transition-all focus-visible:border-[#4F9FF0] focus-visible:ring-2 focus-visible:ring-[#4F9FF0]/25 [@media(pointer:coarse)]:min-h-11";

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

function Pill({ label, cls }: { label: string; cls: string }) {
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold leading-none", cls)}>
      {label}
    </span>
  );
}

function SectionHint({ children, tone = "blue" }: { children: React.ReactNode; tone?: "blue" | "amber" | "green" }) {
  const tones = {
    blue: "border-[#D9ECFA] bg-[#F4F9FD] text-[#39566F]",
    amber: "border-[#F2D39B] bg-[#FFF9ED] text-[#8A5A12]",
    green: "border-[#A7E6D1] bg-[#EBFBF5] text-[#145943]",
  };
  return (
    <div className={cn("flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed", tones[tone])}>
      <Info size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function SubscriptionDetailModal({
  subscriptionId,
  initialTab = "resumen",
  plans,
  bundles,
  canManage,
  canFinance,
  onClose,
  onRefresh,
  onRequestDelete,
}: {
  subscriptionId: number | null;
  initialTab?: DetailTabKey;
  plans: Plan[];
  bundles: PlanBundle[];
  canManage: boolean;
  canFinance: boolean;
  onClose: () => void;
  onRefresh: (subId?: number | null) => Promise<void>;
  onRequestDelete?: (sub: Subscription) => void;
}) {
  const [activeTab, setActiveTab] = useState<DetailTabKey>(initialTab);
  const [offer, setOffer] = useState("");
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [agreedPrice, setAgreedPrice] = useState("");
  const [effectiveMode, setEffectiveMode] = useState<"immediate" | "next_period">("next_period");
  const [payMethod, setPayMethod] = useState("manual");
  const [payRef, setPayRef] = useState("");
  const [reviewId, setReviewId] = useState<number | null>(null);
  const [reviewDecision, setReviewDecision] = useState<"confirm" | "reject">("confirm");
  const [reviewDate, setReviewDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [reviewRef, setReviewRef] = useState("");
  const [reviewNotes, setReviewNotes] = useState("");

  // Sub-modals
  const [grantOpen, setGrantOpen] = useState(false);
  const [grantCount, setGrantCount] = useState("5");
  const [grantReason, setGrantReason] = useState("");
  const [grantValidity, setGrantValidity] = useState<"current_period" | "1_month" | "3_months" | "1_year" | "custom">("1_month");
  const [grantCustomDate, setGrantCustomDate] = useState("");
  const [grantPaid, setGrantPaid] = useState(false);
  const [grantAmount, setGrantAmount] = useState("");
  const [grantMethod, setGrantMethod] = useState("manual");
  const [grantRef, setGrantRef] = useState("");
  const [deletePaymentTarget, setDeletePaymentTarget] = useState<SubscriptionPayment | null>(null);

  useEffect(() => {
    if (subscriptionId !== null) {
      setActiveTab(initialTab);
      setReviewId(null);
      setOffer("");
      setAgreedPrice("");
      setPayRef("");
    }
  }, [subscriptionId, initialTab]);

  const detailQuery = useQuery({
    queryKey: ["subscription", subscriptionId],
    enabled: subscriptionId !== null,
    queryFn: async () => (await apiClient.get<Subscription>(`/subscriptions/${subscriptionId}/`)).data,
  });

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
      (await apiClient.post(`/subscriptions/${subscriptionId}/transition/`, { status, reason: { note: reason } })).data,
    onSuccess: async () => {
      await onRefresh(subscriptionId);
      toast.success("Estado actualizado", "El cambio quedó registrado en el historial.");
    },
    onError: (e) => toast.error("No se pudo actualizar", apiError(e)),
  });

  const toggleMutation = useMutation({
    mutationFn: async (patch: Partial<Pick<Subscription, "auto_renew" | "whatsapp_reminders_enabled" | "requires_electronic_invoice">>) =>
      (await apiClient.patch(`/subscriptions/${subscriptionId}/`, patch)).data,
    onSuccess: async () => {
      await onRefresh(subscriptionId);
      toast.success("Preferencia guardada", "La configuración de la suscripción fue actualizada.");
    },
    onError: (e) => toast.error("Error al actualizar", apiError(e)),
  });

  const renewMutation = useMutation({
    mutationFn: async () => (await apiClient.post(`/subscriptions/${subscriptionId}/renew/`)).data,
    onSuccess: async () => {
      await onRefresh(subscriptionId);
      toast.success("Renovación planificada", "Se creó el próximo período pendiente de cobro.");
    },
    onError: (e) => toast.error("No se pudo renovar", apiError(e)),
  });

  const changePlanMutation = useMutation({
    mutationFn: async () => {
      const [kind, id] = offer.split(":");
      const mode = sub && (sub.status === "active" || sub.status === "past_due") ? effectiveMode : "immediate";
      const body: Record<string, unknown> = {
        [kind]: Number(id),
        billing_cycle: cycle,
        effective_mode: mode,
      };
      if (agreedPrice.trim()) body.agreed_price = agreedPrice.trim();
      return (await apiClient.post(`/subscriptions/${subscriptionId}/change-plan/`, body)).data;
    },
    onSuccess: async () => {
      const isNext = sub && (sub.status === "active" || sub.status === "past_due") && effectiveMode === "next_period";
      setOffer("");
      setAgreedPrice("");
      await onRefresh(subscriptionId);
      toast.success(
        isNext ? "Cambio programado" : "Plan actualizado",
        isNext
          ? "Se aplicará en el próximo período sin alterar el actual."
          : "Plan actualizado de inmediato y documentos disponibles acumulados.",
      );
    },
    onError: (e) => toast.error("Error al cambiar plan", apiError(e)),
  });

  const grantDocumentsMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post(`/subscriptions/${subscriptionId}/grant-documents/`, {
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
      await onRefresh(subscriptionId);
      toast.success("Documentos agregados", "La recarga quedó reflejada en la cuota y el historial.");
    },
    onError: (e) => toast.error("Error al agregar documentos", apiError(e)),
  });

  const syncMatiasMutation = useMutation({
    mutationFn: async () => (await apiClient.post(`/subscriptions/${subscriptionId}/matias-quota/`)).data,
    onSuccess: async () => {
      await onRefresh(subscriptionId);
      toast.success("Cuota sincronizada", "Estado actualizado con MATIAS.");
    },
    onError: (e) => toast.error("Error MATIAS", apiError(e)),
  });

  const refreshMatiasMutation = useMutation({
    mutationFn: async () => (await apiClient.get(`/subscriptions/${subscriptionId}/matias-quota/`)).data,
    onSuccess: async () => {
      await onRefresh(subscriptionId);
      toast.success("Consumo actualizado", "Se consultó el consumo actual en MATIAS.");
    },
    onError: (e) => toast.error("Error al consultar consumo", apiError(e)),
  });

  const createPaymentMutation = useMutation({
    mutationFn: async (explicitAmount: string) =>
      (
        await apiClient.post<SubscriptionPayment>("/subscription-payments/", {
          subscription: subscriptionId,
          amount: explicitAmount,
          payment_kind: sub?.planned_period_start && sub.status !== "pending" ? "renewal" : "initial",
          payment_method: payMethod,
          provider_reference: payRef,
        })
      ).data,
    onSuccess: async () => {
      setPayRef("");
      await onRefresh(subscriptionId);
      toast.success("Cobro registrado", "El pago quedó pendiente de verificación.");
    },
    onError: (e) => toast.error("Error al registrar pago", apiError(e)),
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
      await onRefresh(subscriptionId);
      toast.success(
        reviewDecision === "confirm" ? "Pago confirmado" : "Pago rechazado",
        reviewDecision === "confirm"
          ? sub?.requires_electronic_invoice === false
            ? "Registrado en finanzas (sin generar factura electrónica)."
            : "Período actualizado y factura electrónica en proceso."
          : "El pago fue marcado como rechazado.",
      );
    },
    onError: (e) => toast.error("Error al verificar", apiError(e)),
  });

  const deletePaymentMutation = useMutation({
    mutationFn: async (paymentId: number) => {
      await apiClient.delete(`/subscription-payments/${paymentId}/`);
    },
    onSuccess: async () => {
      setDeletePaymentTarget(null);
      await onRefresh(subscriptionId);
      toast.success("Pago eliminado", "El estado y saldo de la suscripción fueron recalculados.");
    },
    onError: (e) => toast.error("Error al eliminar pago", apiError(e)),
  });

  const anySubModalOpen = grantOpen || Boolean(deletePaymentTarget);
  const anyPending =
    transitionMutation.isPending ||
    toggleMutation.isPending ||
    renewMutation.isPending ||
    changePlanMutation.isPending ||
    syncMatiasMutation.isPending ||
    createPaymentMutation.isPending ||
    verifyPaymentMutation.isPending;

  const remainingDays = daysUntil(sub?.current_period_end);
  const pendingPaymentsCount = sub?.payments?.filter((p) => p.status === "pending").length ?? 0;

  const modalTabs: { key: DetailTabKey; label: string; icon: typeof Building2; badge?: number }[] = [
    { key: "resumen", label: "Resumen", icon: Building2 },
    { key: "cuota", label: "Cuota y uso", icon: Gauge },
    { key: "pagos", label: "Pagos", icon: Wallet, badge: pendingPaymentsCount || sub?.payments?.length },
    { key: "plan", label: "Plan y tarifa", icon: CreditCard },
    { key: "historial", label: "Historial", icon: Clock3, badge: sub?.history?.length },
  ];

  const expectedSubAmount = sub
    ? String(
        sub.planned_period_start && sub.status !== "pending" && sub.pending_plan_change?.price
          ? sub.pending_plan_change.price
          : sub.price_snapshot,
      )
    : "0";

  return (
    <>
      <Modal
        open={subscriptionId !== null}
        onClose={() => {
          if (!anySubModalOpen && !anyPending) onClose();
        }}
        size="xl"
        busy={anySubModalOpen || anyPending}
        title={sub ? sub.tenant_detail?.name || `Suscripción #${sub.id}` : "Cargando suscripción..."}
        description={
          sub
            ? `Suscripción #${sub.id}${sub.tenant_detail?.nit ? ` · NIT ${sub.tenant_detail.nit}` : ""} · ${sub.plan_snapshot?.name || "Plan"} · ${formatCop(sub.price_snapshot, sub.currency)} / ${cycleLabels[sub.billing_cycle] || sub.billing_cycle}`
            : "Obteniendo detalles del contrato, cuota y pagos."
        }
        icon={<Building2 size={19} />}
        bodyClassName="space-y-4"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {sub && (
                <>
                  <Pill label={statusLabels[sub.status] || sub.status} cls={statusStyles[sub.status] || "bg-[#EEF2F6] text-[#64748B]"} />
                  <Pill
                    label={sub.requires_electronic_invoice === false ? "Sin FE (solo finanzas)" : "Con factura electrónica"}
                    cls={sub.requires_electronic_invoice === false ? "bg-[#FFF3E0] text-[#B97812]" : "bg-[#E8F0FE] text-[#246FC1]"}
                  />
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              {canManage && sub && onRequestDelete && sub.status !== "archived" && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onRequestDelete(sub)}
                  title="Desactivar y archivar suscripción (sin borrado físico)"
                  className="min-h-10 gap-1.5 rounded-xl border-[#F5DFA6] bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]"
                >
                  <Archive size={15} />
                  <span className="hidden sm:inline">Archivar</span>
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={anyPending}
                className="min-h-10 rounded-xl border-[#D9ECFA] bg-white text-[#39566F] hover:bg-[#F8FCFF]"
              >
                Cerrar
              </Button>
            </div>
          </div>
        }
      >
        {detailQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-[#6C8398]">
            <Loader2 size={20} className="animate-spin text-[#246FC1]" />
            Cargando información de la suscripción...
          </div>
        ) : detailQuery.isError || !sub ? (
          <div className="rounded-2xl border border-[#F5C6CD] bg-[#FFF5F6] p-5 text-sm text-[#9B2C3F]">
            No pudimos cargar el detalle de esta suscripción. Intenta cerrar y volver a abrirla.
          </div>
        ) : (
          <div className="space-y-4">
            {sub.status === "archived" && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-[#DCE4EE] bg-[#F4F7FA] px-4 py-3 text-xs text-[#475569]">
                <Archive size={16} className="mt-0.5 shrink-0 text-[#64748B]" aria-hidden="true" />
                <p className="leading-relaxed">
                  <strong>Suscripción desactivada y archivada.</strong> Sus facturas electrónicas, pagos, consumos fiscales e historial se conservan intactos solo para consulta histórica.
                </p>
              </div>
            )}
            {/* Tab Navigation inside modal */}
            <nav
              role="tablist"
              aria-label="Secciones de la suscripción"
              className="flex items-center gap-1 overflow-x-auto border-b border-[#D9ECFA]"
            >
              {modalTabs.map((t) => {
                const active = activeTab === t.key;
                const Icon = t.icon;
                return (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(t.key)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#246FC1] sm:text-sm [@media(pointer:coarse)]:min-h-11",
                      active
                        ? "border-[#246FC1] text-[#246FC1]"
                        : "border-transparent text-[#6C8398] hover:text-[#102F4B]",
                    )}
                  >
                    <Icon size={15} aria-hidden="true" />
                    <span>{t.label}</span>
                    {typeof t.badge === "number" && t.badge > 0 && (
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                          t.key === "pagos" && pendingPaymentsCount > 0
                            ? "bg-[#FFF3E0] text-[#B97812]"
                            : active
                            ? "bg-[#E8F0FE] text-[#246FC1]"
                            : "bg-[#EEF2F6] text-[#64748B]",
                        )}
                      >
                        {t.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* TAB 1: RESUMEN */}
            {activeTab === "resumen" && (
              <div className="space-y-4">
                <SectionHint>
                  <strong>¿Qué ves aquí?</strong> El estado actual del contrato, las fechas de vigencia, el valor del período y las preferencias automáticas de renovación y facturación electrónica.
                </SectionHint>

                {/* Status explanation card */}
                <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={16} className={sub.status === "active" ? "text-[#178C68]" : "text-[#B97812]"} />
                      <p className="text-sm font-extrabold text-[#102F4B]">
                        Estado: {statusLabels[sub.status] || sub.status}
                      </p>
                    </div>
                    {remainingDays !== null && (
                      <span
                        className={cn(
                          "whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold",
                          remainingDays < 0
                            ? "bg-[#FDE8E8] text-[#C94455]"
                            : remainingDays <= 15
                            ? "bg-[#FFF3E0] text-[#B97812]"
                            : "bg-[#E8F0FE] text-[#246FC1]",
                        )}
                      >
                        {remainingDays < 0
                          ? `Venció hace ${Math.abs(remainingDays)} día(s)`
                          : remainingDays === 0
                          ? "Vence hoy"
                          : `Faltan ${remainingDays} día(s)`}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#526E85]">
                    {statusDescriptions[sub.status] || "Estado contractual registrado en NUVVI."}
                  </p>
                </div>

                {/* Key contract cards */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                  {[
                    { label: "Inicio período", value: formatDate(sub.current_period_start) },
                    { label: "Vencimiento", value: formatDate(sub.current_period_end) },
                    { label: "Importe período", value: formatCop(sub.pricing_breakdown?.amount_due, sub.currency), accent: true },
                    { label: "Periodicidad", value: cycleLabels[sub.billing_cycle] || sub.billing_cycle },
                    { label: "Moneda", value: sub.currency || "COP" },
                    { label: "Renovación", value: sub.auto_renew ? "Automática" : "Manual" },
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl border border-[#EEF6FC] bg-white p-3">
                      <p className="text-[11px] font-semibold text-[#6C8398]">{item.label}</p>
                      <p className={cn("mt-1 text-sm font-extrabold tabular-nums", item.accent ? "text-[#246FC1]" : "text-[#102F4B]")}>
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>

                {sub.certificate_summary && (
                  <div className="rounded-2xl border border-[#A7E6D1] bg-[#EBFBF5] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#178C68] ring-1 ring-[#A7E6D1]">
                          <ShieldCheck size={18} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-extrabold text-[#102F4B]">
                              Certificado digital anual
                            </h3>
                            <Pill
                              label={sub.certificate_summary.included_with_annual ? "Incluido" : "Pagado"}
                              cls="bg-[#178C68] text-white"
                            />
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[#145943]">
                            {sub.certificate_summary.included_with_annual
                              ? `Incluido sin costo adicional por contratar plan anual. Vigente hasta el ${formatDate(sub.certificate_summary.valid_until)}.`
                              : `Pago único registrado por ${formatCop(sub.certificate_summary.amount_cop, sub.currency)}. Vigente por 1 año hasta el ${formatDate(sub.certificate_summary.valid_until)}; tu suscripción mensual se renueva aparte cada mes.`}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[11px] font-semibold text-[#145943]">Valor certificado</p>
                        <p className="font-manrope text-base font-extrabold tabular-nums text-[#102F4B]">
                          {sub.certificate_summary.included_with_annual
                            ? "Incluido"
                            : formatCop(sub.certificate_summary.amount_cop, sub.currency)}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {(sub.planned_period_start || sub.pending_plan_change) && (
                  <SectionHint tone="green">
                    {sub.planned_period_start && (
                      <p>
                        <strong>Renovación planificada:</strong> del {formatDate(sub.planned_period_start)} al {formatDate(sub.planned_period_end)}.
                      </p>
                    )}
                    {sub.pending_plan_change && (
                      <p className={sub.planned_period_start ? "mt-1" : ""}>
                        <strong>Próximo plan programado:</strong> {sub.pending_plan_change.plan_name}
                        {sub.pending_plan_change.price ? ` · ${formatCop(sub.pending_plan_change.price, sub.currency)}` : ""}.
                      </p>
                    )}
                  </SectionHint>
                )}

                {/* Preferences & Quick Actions */}
                {canManage && (
                  <section className="space-y-3 rounded-2xl border border-[#D9ECFA] bg-white p-4">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#102F4B]">Preferencias y acciones rápidas</h3>
                      <p className="text-xs text-[#6C8398]">Cada ajuste se aplica de inmediato y queda registrado en la pestaña Historial.</p>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      <button
                        type="button"
                        disabled={toggleMutation.isPending}
                        onClick={() => toggleMutation.mutate({ auto_renew: !sub.auto_renew })}
                        className={cn(
                          "flex items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors",
                          sub.auto_renew
                            ? "border-[#BFDDFB] bg-[#EDF8FF]"
                            : "border-[#D9ECFA] bg-[#F8FCFF] hover:bg-white",
                        )}
                      >
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#102F4B]">
                            <RefreshCw size={14} className={sub.auto_renew ? "text-[#246FC1]" : "text-[#6C8398]"} />
                            Renovación {sub.auto_renew ? "automática" : "manual"}
                          </p>
                          <p className="mt-1 text-[11px] leading-relaxed text-[#526E85]">
                            {sub.auto_renew
                              ? "Al vencer el período, el sistema programa el siguiente cobro pendiente automáticamente."
                              : "Al vencer, requerirá planificación manual desde esta misma ventana."}
                          </p>
                        </div>
                        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold", sub.auto_renew ? "bg-[#246FC1] text-white" : "bg-[#E2E8F0] text-[#475569]")}>
                          {sub.auto_renew ? "Activa" : "Manual"}
                        </span>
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
                          "flex items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors",
                          sub.requires_electronic_invoice === false
                            ? "border-[#F2D39B] bg-[#FFF9ED]"
                            : "border-[#A7E6D1] bg-[#EBFBF5]",
                        )}
                      >
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#102F4B]">
                            <FileText size={14} className={sub.requires_electronic_invoice === false ? "text-[#B97812]" : "text-[#178C68]"} />
                            {sub.requires_electronic_invoice === false ? "Sin factura electrónica" : "Facturación electrónica DIAN"}
                          </p>
                          <p className="mt-1 text-[11px] leading-relaxed text-[#526E85]">
                            {sub.requires_electronic_invoice === false
                              ? "Los cobros entran en finanzas, pero no se genera ni envía factura electrónica."
                              : "Cada pago confirmado genera factura electrónica (borrador o emisión según gates MATIAS)."}
                          </p>
                        </div>
                        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold", sub.requires_electronic_invoice === false ? "bg-[#B97812] text-white" : "bg-[#178C68] text-white")}>
                          {sub.requires_electronic_invoice === false ? "Sin FE" : "Con FE"}
                        </span>
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2 border-t border-[#EEF6FC] pt-3">
                      {!["canceled", "suspended", "archived"].includes(sub.status) && !sub.planned_period_start && (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={renewMutation.isPending}
                          onClick={() => renewMutation.mutate()}
                          className="min-h-10 gap-1.5 rounded-xl border-[#D9ECFA] bg-[#F8FCFF] text-[#244A6B] hover:bg-[#E8F0FE]"
                        >
                          <CalendarClock size={14} />
                          Planificar renovación
                        </Button>
                      )}
                      {sub.status === "active" && (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={transitionMutation.isPending}
                          onClick={() => transitionMutation.mutate({ status: "suspended", reason: "Suspensión administrativa" })}
                          className="min-h-10 gap-1.5 rounded-xl border-[#F5C6CB] bg-[#FFF5F6] text-[#C94455] hover:bg-[#FDE8E8]"
                        >
                          <PauseCircle size={14} />
                          Suspender suscripción
                        </Button>
                      )}
                      {sub.status === "suspended" && (
                        <Button
                          type="button"
                          disabled={transitionMutation.isPending}
                          onClick={() => transitionMutation.mutate({ status: "active", reason: "Reactivación administrativa" })}
                          className="min-h-10 gap-1.5 rounded-xl bg-[#246FC1] text-white hover:bg-[#1D5FA8]"
                        >
                          <PlayCircle size={14} />
                          Reactivar suscripción
                        </Button>
                      )}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* TAB 2: CUOTA Y USO */}
            {activeTab === "cuota" && (
              <div className="space-y-4">
                <SectionHint>
                  <strong>¿Qué ves aquí?</strong> La capacidad de documentos electrónicos del cliente, su consumo sincronizado con MATIAS y los límites de usuarios, emisores y sucursales que incluye su plan.
                </SectionHint>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-3.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold",
                        sub.matias_quota?.sync_status === "synced"
                          ? "bg-[#D8F5EB] text-[#178C68]"
                          : sub.matias_quota?.sync_status === "error"
                          ? "bg-[#FDE8E8] text-[#C94455]"
                          : "bg-[#FFF3E0] text-[#B97812]",
                      )}
                    >
                      {sub.matias_quota?.sync_status === "synced"
                        ? "Sincronizada con MATIAS"
                        : sub.matias_quota?.sync_status === "error"
                        ? "Error de sincronización MATIAS"
                        : "Sin sincronizar con MATIAS"}
                    </span>
                    {sub.matias_quota?.start_date && sub.matias_quota?.end_date && (
                      <span className="hidden text-xs text-[#6C8398] sm:inline">
                        Vigencia: {sub.matias_quota.start_date} → {sub.matias_quota.end_date}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canManage && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={syncMatiasMutation.isPending}
                        onClick={() => syncMatiasMutation.mutate()}
                        className="h-9 gap-1.5 rounded-xl border-[#BFDDFB] bg-white px-3 text-xs font-bold text-[#246FC1] hover:bg-[#E8F0FE]"
                      >
                        <RefreshCw size={13} className={cn(syncMatiasMutation.isPending && "animate-spin")} />
                        Sincronizar cuota
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      disabled={refreshMatiasMutation.isPending}
                      onClick={() => refreshMatiasMutation.mutate()}
                      className="h-9 rounded-xl border-[#D9ECFA] bg-white px-3 text-xs font-bold text-[#39566F] hover:bg-[#F8FCFF]"
                    >
                      Actualizar consumo
                    </Button>
                    {canManage && (
                      <Button
                        type="button"
                        onClick={() => setGrantOpen(true)}
                        className="h-9 gap-1 rounded-xl bg-[#178C68] px-3 text-xs font-bold text-white hover:bg-[#137456]"
                      >
                        <Plus size={14} />
                        Agregar documentos
                      </Button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  <div className="rounded-xl border border-[#EEF6FC] bg-white p-3.5">
                    <p className="text-[11px] font-semibold text-[#6C8398]">Plan contratado</p>
                    <p className="mt-1 truncate text-sm font-extrabold text-[#102F4B]">{sub.plan_snapshot?.name || "—"}</p>
                  </div>
                  <div className="rounded-xl border border-[#EEF6FC] bg-white p-3.5">
                    <p className="text-[11px] font-semibold text-[#6C8398]">Asignados</p>
                    <p className="mt-1 text-lg font-extrabold tabular-nums text-[#102F4B]">
                      {sub.matias_quota?.assigned_documents ?? sub.matias_quota?.base_quota ?? 0}
                    </p>
                    {(sub.matias_quota?.rollover_documents ?? 0) > 0 && (
                      <p className="text-[10px] font-semibold text-[#178C68]">+{sub.matias_quota?.rollover_documents} acumulados</p>
                    )}
                  </div>
                  <div className="rounded-xl border border-[#EEF6FC] bg-white p-3.5">
                    <p className="text-[11px] font-semibold text-[#6C8398]">Consumidos</p>
                    <p className="mt-1 text-lg font-extrabold tabular-nums text-[#102F4B]">
                      {sub.matias_quota?.consumed_documents ?? 0}
                    </p>
                    {(sub.matias_quota?.committed_documents ?? 0) > 0 && (
                      <p className="text-[10px] font-semibold text-[#B97812]">{sub.matias_quota?.committed_documents} en proceso</p>
                    )}
                  </div>
                  <div className="rounded-xl border border-[#A7E6D1] bg-[#EBFBF5]/60 p-3.5">
                    <p className="text-[11px] font-semibold text-[#145943]">Disponibles</p>
                    <p className="mt-1 text-lg font-extrabold tabular-nums text-[#178C68]">
                      {sub.matias_quota?.available_documents ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#BFDDFB] bg-[#EDF8FF]/60 p-3.5">
                    <p className="text-[11px] font-semibold text-[#244A6B]">Consumo</p>
                    <p className="mt-1 text-lg font-extrabold tabular-nums text-[#246FC1]">
                      {sub.matias_quota?.consumption_percent ?? 0}%
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 rounded-xl border border-[#EEF6FC] bg-white p-3.5">
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E8F0FE]">
                    <div
                      className="h-full rounded-full bg-[#246FC1] transition-all"
                      style={{ width: `${Math.min(100, sub.matias_quota?.consumption_percent ?? 0)}%` }}
                    />
                  </div>
                  {sub.matias_quota?.sync_error && (
                    <p className="mt-2 rounded-lg bg-[#FFF5F6] px-3 py-2 text-xs font-semibold text-[#C94455]">
                      {sub.matias_quota.sync_error}
                    </p>
                  )}
                </div>

                <section className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#526E85]">
                    <Users size={14} className="text-[#246FC1]" />
                    Límites incluidos en el plan
                  </h3>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      { label: "Usuarios máximos", value: sub.effective_limits?.invoicing?.max_users ?? "—" },
                      { label: "Contadores", value: sub.effective_limits?.invoicing?.accountant_users ?? "—" },
                      { label: "Emisores", value: sub.effective_limits?.invoicing?.max_issuers ?? "—" },
                      { label: "Sucursales", value: sub.effective_limits?.invoicing?.max_branches ?? "—" },
                    ].map((l) => (
                      <div key={l.label} className="rounded-xl bg-white p-3">
                        <p className="text-[11px] text-[#6C8398]">{l.label}</p>
                        <p className="mt-1 text-base font-extrabold tabular-nums text-[#102F4B]">{l.value}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {/* TAB 3: PAGOS */}
            {activeTab === "pagos" && (
              <div className="space-y-4">
                <SectionHint tone={sub.requires_electronic_invoice === false ? "amber" : "blue"}>
                  <strong>¿Cómo funcionan los pagos?</strong> Registrar un cobro lo deja como <em>Pendiente</em>. Al <strong>confirmarlo</strong> con comprobante se activa el período{" "}
                  {sub.requires_electronic_invoice === false
                    ? "y solo se registra en finanzas (esta suscripción está marcada Sin FE)."
                    : "y se procesa automáticamente su factura electrónica."}
                </SectionHint>

                <div className="space-y-2.5">
                  {sub.payments.length ? (
                    sub.payments.map((p) => (
                      <div key={p.id} className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <p className="text-sm font-extrabold text-[#102F4B] tabular-nums">
                              {formatCop(p.amount, p.currency)} · {paymentMethodLabels[p.payment_method] || p.payment_method || "Manual"}
                            </p>
                            <p className="text-xs text-[#6C8398]">
                              {p.payment_kind === "renewal" ? "Renovación" : p.payment_kind === "partial" ? "Recarga / Abono" : "Pago inicial"}
                              {p.plan_name_snapshot ? ` · ${p.plan_name_snapshot}` : ""}
                              {p.provider_reference ? ` · Ref: ${p.provider_reference}` : ""} · {formatDate(p.paid_at || p.created_at)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Pill label={paymentStatusLabels[p.status] || p.status} cls={paymentStatusStyles[p.status] || "bg-[#EEF2F6] text-[#64748B]"} />
                            {p.status === "pending" && canFinance && (
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => setReviewId(reviewId === p.id ? null : p.id)}
                                className="h-8 rounded-lg border-[#BFDDFB] bg-white px-2.5 text-xs font-bold text-[#246FC1] hover:bg-[#E8F0FE]"
                              >
                                {reviewId === p.id ? "Cerrar" : "Verificar"}
                              </Button>
                            )}
                            {canFinance && (
                              <button
                                type="button"
                                disabled={deletePaymentMutation.isPending}
                                onClick={() => setDeletePaymentTarget(p)}
                                title="Eliminar pago"
                                aria-label={`Eliminar pago ${p.id}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#F5C6CB] bg-white text-[#C94455] transition hover:bg-[#FDE8E8] disabled:opacity-50"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </div>

                        {reviewId === p.id && (
                          <form
                            className="mt-3 grid gap-3 border-t border-[#D9ECFA] pt-3 sm:grid-cols-2"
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
                              placeholder="Observación de conciliación"
                              className={inputClass}
                            />
                            <Button
                              type="submit"
                              disabled={verifyPaymentMutation.isPending}
                              className="min-h-10 rounded-xl bg-[#246FC1] text-white sm:col-span-2"
                            >
                              {verifyPaymentMutation.isPending ? "Procesando..." : "Guardar verificación"}
                            </Button>
                          </form>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#C5DBEA] p-6 text-center text-xs text-[#6C8398]">
                      No hay pagos registrados en esta suscripción.
                    </div>
                  )}
                </div>

                {canFinance && (
                  <section className="space-y-3 rounded-2xl border border-[#D9ECFA] bg-white p-4">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#102F4B]">Registrar nuevo cobro</h3>
                      <p className="text-xs text-[#6C8398]">
                        Valor exacto del período: <strong className="text-[#102F4B]">{formatCop(expectedSubAmount, sub.currency)}</strong> (para recargas de documentos usa la pestaña <em>Cuota y uso → Agregar documentos</em>).
                      </p>
                    </div>
                    <form
                      className="grid gap-3 sm:grid-cols-[150px_160px_1fr_auto]"
                      onSubmit={(e) => {
                        e.preventDefault();
                        createPaymentMutation.mutate(expectedSubAmount);
                      }}
                    >
                      <div className="flex h-10 items-center rounded-xl border border-[#D9ECFA] bg-[#F4F9FD] px-3 text-sm font-extrabold tabular-nums text-[#102F4B]">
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
                        placeholder="Referencia / soporte (opcional)"
                        className={inputClass}
                      />
                      <Button
                        type="submit"
                        disabled={createPaymentMutation.isPending}
                        className="min-h-10 whitespace-nowrap rounded-xl bg-[#246FC1] px-4 text-white hover:bg-[#1D5FA8]"
                      >
                        <Plus size={15} className="mr-1" />
                        Registrar
                      </Button>
                    </form>
                  </section>
                )}
              </div>
            )}

            {/* TAB 4: PLAN Y TARIFA */}
            {activeTab === "plan" && (
              <div className="space-y-4">
                <SectionHint>
                  <strong>¿Cuándo usar cada modo?</strong> En <strong>Próximo período</strong> el plan actual y sus pagos quedan intactos hasta renovar. En <strong>Inmediato</strong> se cambia hoy mismo, se acumulan los documentos disponibles y se genera un nuevo cobro pendiente.
                </SectionHint>

                {sub.pending_plan_change && (
                  <div className="rounded-2xl border border-[#BFDDFB] bg-[#EDF8FF] p-4 text-xs text-[#244A6B]">
                    <p className="font-extrabold text-[#102F4B]">Cambio programado para el próximo período</p>
                    <p className="mt-1">
                      Plan destino: <strong>{sub.pending_plan_change.plan_name}</strong> · Ciclo:{" "}
                      <strong>{cycleLabels[sub.pending_plan_change.billing_cycle] || sub.pending_plan_change.billing_cycle}</strong>
                      {sub.pending_plan_change.price ? ` · Tarifa: ${formatCop(sub.pending_plan_change.price, sub.currency)}` : ""}
                    </p>
                  </div>
                )}

                {canManage ? (
                  <form
                    className="space-y-4 rounded-2xl border border-[#D9ECFA] bg-white p-5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      changePlanMutation.mutate();
                    }}
                  >
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#39566F]">Nuevo plan o combo</label>
                      <SearchableSelect
                        options={offerOptions}
                        value={offer}
                        onChange={setOffer}
                        placeholder="Selecciona un plan o combo..."
                        searchPlaceholder="Buscar plan o combo..."
                        emptyText="Sin planes disponibles"
                      />
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label htmlFor="sub-modal-cycle" className="block text-xs font-bold text-[#39566F]">
                          Periodicidad
                        </label>
                        <select
                          id="sub-modal-cycle"
                          value={cycle}
                          onChange={(e) => setCycle(e.target.value as BillingCycle)}
                          className={inputClass}
                        >
                          {billingCycles.map((c) => (
                            <option key={c} value={c}>
                              {cycleLabels[c]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-bold text-[#39566F]">Tarifa pactada (opcional)</label>
                        <CurrencyInput
                          value={agreedPrice}
                          onChange={setAgreedPrice}
                          placeholder="Usa precio oficial del catálogo"
                        />
                      </div>
                    </div>

                    {(sub.status === "active" || sub.status === "past_due") && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-bold text-[#39566F]">¿Cuándo se aplica el cambio?</p>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          <button
                            type="button"
                            onClick={() => setEffectiveMode("next_period")}
                            className={cn(
                              "rounded-xl border p-3.5 text-left transition",
                              effectiveMode === "next_period"
                                ? "border-[#246FC1] bg-[#EDF8FF] ring-2 ring-[#246FC1]/12"
                                : "border-[#D9ECFA] bg-[#F8FCFF] hover:bg-white",
                            )}
                          >
                            <p className="text-xs font-extrabold text-[#102F4B]">Próximo período (recomendado)</p>
                            <p className="mt-1 text-[11px] text-[#526E85]">No altera el período ni los pagos actuales; aplica al renovar.</p>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEffectiveMode("immediate")}
                            className={cn(
                              "rounded-xl border p-3.5 text-left transition",
                              effectiveMode === "immediate"
                                ? "border-[#246FC1] bg-[#EDF8FF] ring-2 ring-[#246FC1]/12"
                                : "border-[#D9ECFA] bg-[#F8FCFF] hover:bg-white",
                            )}
                          >
                            <p className="text-xs font-extrabold text-[#102F4B]">Aplicar hoy mismo</p>
                            <p className="mt-1 text-[11px] text-[#526E85]">Suma los documentos disponibles del plan anterior y genera cobro pendiente.</p>
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex justify-end border-t border-[#EEF6FC] pt-3">
                      <Button
                        type="submit"
                        disabled={!offer || changePlanMutation.isPending}
                        className="min-h-10 w-full rounded-xl bg-[#246FC1] px-5 text-sm font-bold text-white hover:bg-[#1D5FA8] sm:w-auto"
                      >
                        {changePlanMutation.isPending
                          ? "Aplicando cambio..."
                          : sub.status === "active" || sub.status === "past_due"
                          ? effectiveMode === "immediate"
                            ? "Aplicar cambio inmediato"
                            : "Programar para próximo período"
                          : "Aplicar cambio de plan"}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <p className="rounded-xl bg-[#F8FCFF] p-4 text-xs text-[#6C8398]">
                    Solo un superadministrador puede modificar el plan o la tarifa de la suscripción.
                  </p>
                )}
              </div>
            )}

            {/* TAB 5: HISTORIAL */}
            {activeTab === "historial" && (
              <div className="space-y-4">
                <SectionHint>
                  <strong>Auditoría completa:</strong> cada creación, cambio de estado, modificación de facturación electrónica, pago, recarga de documentos o cambio de plan queda registrado con fecha.
                </SectionHint>

                <div className="space-y-2.5">
                  {sub.history.length ? (
                    sub.history.map((h) => (
                      <div key={h.id} className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-[#EEF6FC] bg-[#F8FCFF] px-4 py-3 text-xs">
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-extrabold text-[#102F4B]">{historyActionLabels[h.action] || h.action}</p>
                          {h.from_status && h.to_status && h.from_status !== h.to_status && (
                            <p className="text-[#526E85]">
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
                            <p className="font-semibold text-[#178C68]">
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
                            <p className="font-semibold text-[#B97812]">
                              {String(h.details?.reason || "Registrado solo en finanzas, sin emitir factura electrónica.")}
                            </p>
                          )}
                          {h.action === "electronic_invoice_created" && h.details?.total && (
                            <p className="font-semibold text-[#178C68]">
                              Factura electrónica creada por {formatCop(String(h.details.total))}
                            </p>
                          )}
                          {h.action === "updated" && Array.isArray(h.details?.fields) && (
                            <p className="text-[#6C8398]">
                              Campos actualizados: {(h.details.fields as string[]).join(", ")}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 whitespace-nowrap font-medium tabular-nums text-[#6C8398]">
                          {formatDate(h.created_at)}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#C5DBEA] p-6 text-center text-xs text-[#6C8398]">
                      Sin movimientos registrados todavía.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Sub-modal: Agregar documentos adicionales */}
      <Modal
        open={grantOpen}
        onClose={() => !grantDocumentsMutation.isPending && setGrantOpen(false)}
        title="Agregar documentos adicionales"
        description="Suma capacidad extra a la cuota del cliente y deja trazabilidad en el historial."
        icon={<Plus size={18} />}
        size="md"
        busy={grantDocumentsMutation.isPending}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={grantDocumentsMutation.isPending}
              onClick={() => setGrantOpen(false)}
              className="rounded-xl border-[#D9ECFA] bg-white text-[#39566F]"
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
                      : "border-[#D9ECFA] bg-white text-[#526E85]",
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
              placeholder="Ej. Recarga adicional acordada, cortesía soporte..."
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

          <div className="space-y-2.5 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3">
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

      {/* Sub-modal: Eliminar pago */}
      <Modal
        open={Boolean(deletePaymentTarget)}
        onClose={() => !deletePaymentMutation.isPending && setDeletePaymentTarget(null)}
        title="Eliminar pago"
        description="Esta acción quedará registrada en el historial contractual."
        icon={<Trash2 size={18} className="text-[#C94455]" />}
        size="sm"
        busy={deletePaymentMutation.isPending}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={deletePaymentMutation.isPending}
              onClick={() => setDeletePaymentTarget(null)}
              className="rounded-xl border-[#D9ECFA] bg-white text-[#39566F]"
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
              ? " (Confirmado)? Si corresponde al período actual, el saldo volverá a quedar pendiente."
              : "?"}
          </p>
        )}
      </Modal>
    </>
  );
}
