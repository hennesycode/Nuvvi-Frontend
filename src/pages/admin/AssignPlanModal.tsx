import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CreditCard, FileText, Loader2, MessageSquare, RefreshCw, X } from "lucide-react";
import { toast } from "@/lib/notify";
import apiClient from "@/api/client";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/CurrencyInput";
import { DatePicker } from "@/components/ui/DatePicker";
import { FieldLabel } from "@/components/ui/FieldLabel";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/SearchableSelect";
import { cn } from "@/lib/utils";
import type { ApiResponse, Company, Plan, PlanBundle, Subscription, SubscriptionCreateInput, SubscriptionPayment } from "@/types";

type Cycle = "monthly" | "yearly";

const inputClass =
  "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] outline-none transition-all focus:ring-2 focus:ring-[#4F9FF0]/25";

function todayDateInput() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addCycleToDateInput(startStr: string, cycle: Cycle): string {
  if (!startStr) return "";
  const [y, m, d] = startStr.split("-").map(Number);
  if (!y || !m || !d) return "";
  const date = new Date(y, m - 1, d);
  if (cycle === "yearly") {
    date.setFullYear(date.getFullYear() + 1);
  } else {
    date.setMonth(date.getMonth() + 1);
  }
  const ny = date.getFullYear();
  const nm = String(date.getMonth() + 1).padStart(2, "0");
  const nd = String(date.getDate()).padStart(2, "0");
  return `${ny}-${nm}-${nd}`;
}

function formatCop(value: number) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(value);
}

function getBasePrice(offer: Plan | PlanBundle | undefined, cycle: Cycle): number | null {
  if (!offer) return null;
  if (cycle === "yearly" && offer.yearly_price !== null && offer.yearly_price !== undefined && offer.yearly_price !== "") {
    const val = Number(offer.yearly_price);
    return Number.isFinite(val) ? val : null;
  }
  if (offer.monthly_price !== null && offer.monthly_price !== undefined && offer.monthly_price !== "") {
    const val = Number(offer.monthly_price) * (cycle === "yearly" ? 12 : 1);
    return Number.isFinite(val) ? val : null;
  }
  return null;
}

export function AssignPlanModal({
  company,
  onClose,
  onAssigned,
}: {
  company: Company;
  onClose: () => void;
  onAssigned?: (subscriptionId: number) => void;
}) {
  const queryClient = useQueryClient();
  const [offerKey, setOfferKey] = useState("");
  const [cycle, setCycle] = useState<Cycle>("monthly");
  const [discountPercent, setDiscountPercent] = useState("0");
  const [commercialRate, setCommercialRate] = useState("");
  const [rateTouched, setRateTouched] = useState(false);
  const [startDate, setStartDate] = useState(todayDateInput);
  const [endDate, setEndDate] = useState(() => addCycleToDateInput(todayDateInput(), "monthly"));
  const [endTouched, setEndTouched] = useState(false);
  const [autoRenew, setAutoRenew] = useState(true);
  const [requiresElectronicInvoice, setRequiresElectronicInvoice] = useState(true);
  const [whatsappReminders, setWhatsappReminders] = useState(true);

  const plansQuery = useQuery({
    queryKey: ["subscription-offer-plans"],
    queryFn: async () => (await apiClient.get<ApiResponse<Plan> | Plan[]>("/plans/")).data,
  });
  const bundlesQuery = useQuery({
    queryKey: ["subscription-offer-bundles"],
    queryFn: async () => (await apiClient.get<ApiResponse<PlanBundle> | PlanBundle[]>("/plan-bundles/")).data,
  });
  const existingSubQuery = useQuery({
    queryKey: ["tenant-subscriptions", company.tenant],
    enabled: !!company.tenant,
    queryFn: async () =>
      (await apiClient.get<ApiResponse<Subscription>>(`/subscriptions/?tenant=${company.tenant}`)).data,
  });

  const plans = useMemo(
    () => (Array.isArray(plansQuery.data) ? plansQuery.data : plansQuery.data?.results ?? []).filter((p) => p.is_active),
    [plansQuery.data]
  );
  const bundles = useMemo(
    () => (Array.isArray(bundlesQuery.data) ? bundlesQuery.data : bundlesQuery.data?.results ?? []).filter((b) => b.is_active),
    [bundlesQuery.data]
  );

  const existingSubs = useMemo(
    () =>
      (existingSubQuery.data?.results || []).filter(
        (s) => s.status !== "canceled" && s.status !== "archived" && s.status !== "expired"
      ),
    [existingSubQuery.data]
  );
  const hasExistingSub = existingSubs.length > 0;

  const selectedOffer = useMemo(() => {
    const [kind, id] = offerKey.split(":");
    if (!id) return undefined;
    return kind === "bundle"
      ? bundles.find((b) => b.id === Number(id))
      : plans.find((p) => p.id === Number(id));
  }, [offerKey, plans, bundles]);

  const catalogBase = useMemo(() => getBasePrice(selectedOffer, cycle), [selectedOffer, cycle]);

  useEffect(() => {
    if (rateTouched) return;
    if (catalogBase === null) {
      setCommercialRate("");
      return;
    }
    const disc = Math.min(100, Math.max(0, Number(discountPercent) || 0));
    const computed = Math.round(catalogBase * (1 - disc / 100) * 100) / 100;
    setCommercialRate(String(computed));
  }, [catalogBase, discountPercent, rateTouched]);

  useEffect(() => {
    if (!endTouched) {
      setEndDate(addCycleToDateInput(startDate, cycle));
    }
  }, [startDate, cycle, endTouched]);

  const activeExisting = existingSubQuery.data?.results?.find((s) =>
    ["active", "pending", "past_due"].includes(s.status)
  );

  const assignMutation = useMutation({
    mutationFn: async () => {
      if (!company.tenant) throw new Error("Este cliente no tiene cuenta comercial (Tenant) asociada.");
      const [kind, id] = offerKey.split(":");
      if (!id) throw new Error("Selecciona un plan o combo.");
      if (!startDate || !endDate) throw new Error("Indica las fechas de inicio y vencimiento.");
      const rateNum = Number(commercialRate);
      if (!Number.isFinite(rateNum) || rateNum < 0) {
        throw new Error("Indica una tarifa comercial válida.");
      }

      const startIso = new Date(`${startDate}T00:00:00`).toISOString();
      const endIso = new Date(`${endDate}T23:59:59`).toISOString();
      const discNum = Math.min(100, Math.max(0, Number(discountPercent) || 0));

      const payload: SubscriptionCreateInput = {
        tenant: company.tenant,
        ...(kind === "bundle" ? { bundle: Number(id) } : { plan: Number(id) }),
        billing_cycle: cycle,
        planned_start: startIso,
        planned_end: endIso,
        agreed_price: rateNum.toFixed(2),
        discount_percent: discNum.toFixed(2),
        auto_renew: autoRenew,
        requires_electronic_invoice: requiresElectronicInvoice,
        whatsapp_reminders_enabled: whatsappReminders,
      };

      const { data: created } = await apiClient.post<Subscription>("/subscriptions/", payload);
      const due = created.pricing_breakdown?.amount_due;
      if (due && Number(due) > 0) {
        await apiClient.post<SubscriptionPayment>("/subscription-payments/", {
          subscription: created.id,
          amount: due,
          payment_kind: "initial",
          payment_method: "manual",
        });
      }
      return created;
    },
    onSuccess: async (created) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["subscriptions"] }),
        queryClient.invalidateQueries({ queryKey: ["subscription-payments"] }),
        queryClient.invalidateQueries({ queryKey: ["billing-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["tenant-subscriptions", company.tenant] }),
      ]);
      toast.success("Plan asignado", `Suscripción #${created.id} generada para ${company.legal_name}.`);
      onAssigned?.(created.id);
      onClose();
    },
    onError: (error: unknown) => {
      const msg =
        (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        (error instanceof Error ? error.message : "No se pudo asignar el plan.");
      toast.error("Error al asignar plan", msg);
    },
  });

  const isCatalogLoading = plansQuery.isLoading || bundlesQuery.isLoading;

  const offerOptions = useMemo<SearchableSelectOption[]>(() => {
    const planOpts: SearchableSelectOption[] = plans.map((plan) => ({
      value: `plan:${plan.id}`,
      label: plan.name,
      sublabel: plan.monthly_price ? `${formatCop(Number(plan.monthly_price))}/mes` : "Cotización",
      group: "Planes",
      keywords: plan.code || "",
    }));
    const bundleOpts: SearchableSelectOption[] = bundles.map((bundle) => ({
      value: `bundle:${bundle.id}`,
      label: bundle.name,
      sublabel: bundle.monthly_price ? `${formatCop(Number(bundle.monthly_price))}/mes` : "Cotización",
      group: "Combos",
      keywords: bundle.slug || "",
    }));
    return [...planOpts, ...bundleOpts];
  }, [plans, bundles]);

  return createPortal(
    <div
      className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-[#102F4B]/45 p-4 backdrop-blur-sm"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="assign-plan-title"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-2xl sm:p-6"
      >
        <div className="mb-5 flex items-start justify-between gap-4 border-b border-[#EEF6FC] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">
              <CreditCard size={20} />
            </div>
            <div>
              <h2 id="assign-plan-title" className="text-lg font-extrabold text-[#102F4B]">
                Asignar plan
              </h2>
              <p className="text-xs text-[#6C8398]">
                {company.legal_name} · NIT {company.nit}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-xl p-2 text-[#6C8398] transition-colors hover:bg-[#F8FCFF] hover:text-[#102F4B]"
          >
            <X size={18} />
          </button>
        </div>

        {activeExisting && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-[#39566F]">
              Suscripción vigente: <strong className="text-[#102F4B]">{activeExisting.plan_snapshot?.name || `Plan #${activeExisting.plan}`}</strong> ({activeExisting.status})
            </span>
            <span className="font-bold text-[#246FC1]">#{activeExisting.id}</span>
          </div>
        )}

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            assignMutation.mutate();
          }}
        >
          <div className="space-y-1.5">
            <FieldLabel
              label="Plan contratado"
              required
              hint="Oferta comercial del catálogo cuyas condiciones, límites de usuarios y cupos de documentos quedan congelados en la suscripción."
            />
            <SearchableSelect
              options={offerOptions}
              value={offerKey}
              onChange={(val) => {
                setOfferKey(val);
                setRateTouched(false);
              }}
              loading={isCatalogLoading}
              placeholder="Selecciona un plan o combo"
              searchPlaceholder="Buscar plan o combo..."
              emptyText="No se encontraron planes con ese criterio"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel
                label="Periodicidad"
                required
                hint="Frecuencia de cobro del contrato (mensual o anual). Define la duración del período y el valor base."
              />
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-1">
                {([
                  ["monthly", "Mensual"],
                  ["yearly", "Anual"],
                ] as [Cycle, string][]).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setCycle(key);
                      setRateTouched(false);
                    }}
                    className={cn(
                      "h-8 rounded-lg text-xs font-bold transition-all",
                      cycle === key
                        ? "bg-[#246FC1] text-white shadow-sm"
                        : "text-[#39566F] hover:text-[#102F4B]"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                label="Renovación"
                hint="Define si al vencer el período la suscripción se renueva automáticamente o requiere confirmación manual."
              />
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-1">
                {[
                  { value: true, label: "Automática" },
                  { value: false, label: "Manual" },
                ].map((opt) => (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setAutoRenew(opt.value)}
                    className={cn(
                      "h-8 rounded-lg text-xs font-bold transition-all",
                      autoRenew === opt.value
                        ? "bg-[#102F4B] text-white shadow-sm"
                        : "text-[#39566F] hover:text-[#102F4B]"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel
                label="Tarifa comercial"
                required
                hint="Valor final pactado que se cobrará al cliente. Se calcula automáticamente desde el catálogo y puedes ajustarlo manualmente."
              />
              <CurrencyInput
                required
                value={commercialRate}
                onChange={(val) => {
                  setRateTouched(true);
                  setCommercialRate(val);
                }}
                placeholder="0"
              />
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                label="Descuento opcional (%)"
                hint="Porcentaje de descuento (0 a 100%) aplicado sobre el precio oficial de catálogo para recalcular la tarifa comercial."
              />
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={discountPercent}
                onChange={(e) => {
                  setRateTouched(false);
                  setDiscountPercent(e.target.value);
                }}
                placeholder="0"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel
                label="Fecha de inicio"
                required
                hint="Día en que inicia la vigencia comercial del plan y el período de facturación."
              />
              <DatePicker value={startDate} onChange={setStartDate} />
            </div>

            <div className="space-y-1.5">
              <FieldLabel
                label="Fecha de vencimiento"
                required
                hint="Fecha límite de vigencia del período contratado. Se calcula según la periodicidad o puedes ajustarla manualmente."
              />
              <DatePicker
                value={endDate}
                min={startDate}
                onChange={(val) => {
                  setEndTouched(true);
                  setEndDate(val);
                }}
              />
            </div>
          </div>

          <label
            htmlFor="assign-plan-electronic-invoice"
            className={cn(
              "flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-colors",
              requiresElectronicInvoice
                ? "border-[#D9ECFA] bg-[#F8FCFF]"
                : "border-[#F2D39B] bg-[#FFF9ED]"
            )}
          >
            <div className="flex items-start gap-2.5">
              <FileText
                size={16}
                className={cn("mt-0.5 shrink-0", requiresElectronicInvoice ? "text-[#246FC1]" : "text-[#B97812]")}
              />
              <div>
                <p className="text-xs font-bold text-[#102F4B]">Facturar electrónicamente (DIAN)</p>
                <p className="text-[11px] text-[#6C8398]">
                  {requiresElectronicInvoice
                    ? "Generar factura electrónica en los pagos confirmados y renovaciones"
                    : "Solo registrar en finanzas; no se generará ni enviará factura electrónica"}
                </p>
              </div>
            </div>
            <input
              id="assign-plan-electronic-invoice"
              type="checkbox"
              checked={requiresElectronicInvoice}
              onChange={(e) => setRequiresElectronicInvoice(e.target.checked)}
              className="h-4 w-4 shrink-0 rounded border-[#D9ECFA] text-[#246FC1] focus:ring-[#246FC1]"
            />
          </label>

          <div className="flex items-center justify-between rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <MessageSquare size={16} className="text-[#178C68]" />
              <div>
                <p className="text-xs font-bold text-[#102F4B]">Recordatorios automáticos por WhatsApp</p>
                <p className="text-[11px] text-[#6C8398]">Notificar vencimientos y renovaciones al contacto</p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={whatsappReminders}
              onChange={(e) => setWhatsappReminders(e.target.checked)}
              className="h-4 w-4 rounded border-[#D9ECFA] text-[#246FC1] focus:ring-[#246FC1]"
            />
          </div>

          {hasExistingSub && (
            <div className="rounded-xl border border-[#F3C5CE] bg-[#FDEEEF] px-4 py-3 text-xs font-semibold text-[#9B2C3F]">
              Esta empresa ya tiene una suscripción registrada (#{existingSubs[0].id} · {existingSubs[0].plan_snapshot?.name || "Plan"}). No puedes crear una segunda suscripción; administra o cambia su plan desde <strong>Suscripciones</strong>.
            </div>
          )}

          {commercialRate !== "" && Number.isFinite(Number(commercialRate)) && (
            <div className="flex items-center justify-between rounded-xl bg-[#E8F0FE]/60 px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#244A6B]">
                <RefreshCw size={14} className="text-[#246FC1]" />
                <span>Total {cycle === "yearly" ? "anual" : "mensual"} · {autoRenew ? "Renovación automática" : "Renovación manual"}</span>
              </div>
              <span className="text-base font-extrabold text-[#102F4B]">
                {formatCop(Number(commercialRate))}
              </span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#EEF6FC] pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="rounded-xl border-[#D9ECFA] bg-white text-[#39566F]"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={assignMutation.isPending || !offerKey || !commercialRate || !company.tenant || hasExistingSub}
              className="gap-2 rounded-xl bg-[#246FC1] text-white hover:bg-[#1D5FA8]"
            >
              {assignMutation.isPending ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Guardando...
                </>
              ) : (
                <>
                  <CheckCircle2 size={16} />
                  Guardar suscripción
                </>
              )}
            </Button>
          </div>
        </form>
      </section>
    </div>,
    document.body
  );
}
