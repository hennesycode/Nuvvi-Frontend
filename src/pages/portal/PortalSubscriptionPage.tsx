import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { CreditCard, FileText, MapPin, RefreshCw, Users, Wallet } from "lucide-react";
import apiClient from "@/api/client";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { cn } from "@/lib/utils";

const statusLabels: Record<string, string> = {
  pending: "Pendiente",
  active: "Activa",
  past_due: "Vencida",
  suspended: "Suspendida",
  inactive: "Inactiva",
  canceled: "Cancelada",
  expired: "Expirada",
};

function formatDate(value?: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : new Intl.DateTimeFormat("es-CO", { dateStyle: "medium" }).format(d);
}

function formatCop(value?: string | number | null) {
  if (value === null || value === undefined || value === "") return "$ 0";
  const n = Number(value);
  return Number.isFinite(n)
    ? new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n)
    : String(value);
}

export function PortalSubscriptionPage() {
  const { portal, isLoading } = useOutletContext<{ portal?: PortalContextData; isLoading: boolean }>();
  const queryClient = useQueryClient();
  const [syncing, setSyncing] = useState(false);
  const sub = portal?.subscription;

  const handleSyncQuota = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      await apiClient.get("/auth/portal-context/", { params: { sync_quota: 1 } });
      await queryClient.invalidateQueries({ queryKey: ["portal-context"] });
      inventoryToast.success("Consumo fiscal sincronizado.");
    } catch {
      inventoryToast.error("No se pudo sincronizar el consumo fiscal.");
    } finally {
      setSyncing(false);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[1400px] space-y-5">
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-8 text-sm text-[#6C8398]">
          Cargando suscripción...
        </div>
      </div>
    );
  }

  if (!sub) {
    return (
      <div className="mx-auto max-w-[1400px] space-y-5">
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-8 text-center">
          <RefreshCw size={28} className="mx-auto text-[#8AA0B3]" />
          <h1 className="mt-3 text-lg font-extrabold text-[#102F4B]">Sin suscripción asignada</h1>
          <p className="mt-1 text-sm text-[#6C8398]">Esta empresa aún no tiene un plan activo registrado en NUVVI.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#102F4B]">Mi suscripción</h1>
        <p className="mt-0.5 text-sm text-[#6C8398]">Plan contratado, cuota de documentos e historial de pagos</p>
      </div>

      <section className="rounded-2xl border border-[#D9ECFA] bg-white p-6 shadow-[0_2px_12px_rgba(79,159,240,0.04)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF6FC] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">
              <CreditCard size={20} />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#102F4B]">{sub.plan_name}</h2>
              <p className="text-xs text-[#6C8398]">
                {formatCop(sub.price_snapshot)} · {sub.billing_cycle === "yearly" ? "Anual" : "Mensual"} ·{" "}
                {sub.auto_renew ? "Renovación automática" : "Renovación manual"}
              </p>
            </div>
          </div>
          <span
            className={cn(
              "rounded-full px-3 py-1 text-xs font-bold",
              sub.status === "active"
                ? "bg-[#D8F5EB] text-[#178C68]"
                : sub.status === "past_due" || sub.status === "suspended"
                ? "bg-[#FDE8E8] text-[#C94455]"
                : "bg-[#FFF3E0] text-[#B97812]"
            )}
          >
            {statusLabels[sub.status] || sub.status}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-xl bg-[#F8FCFF] p-3.5">
            <span className="text-[#6C8398]">Inicio del período</span>
            <p className="mt-1 text-sm font-bold text-[#102F4B]">{formatDate(sub.current_period_start)}</p>
          </div>
          <div className="rounded-xl bg-[#F8FCFF] p-3.5">
            <span className="text-[#6C8398]">Vencimiento</span>
            <p className="mt-1 text-sm font-bold text-[#102F4B]">{formatDate(sub.current_period_end)}</p>
          </div>
          <div className="rounded-xl bg-[#F8FCFF] p-3.5">
            <span className="text-[#6C8398]">Límite de usuarios</span>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-[#102F4B]">
              <Users size={14} className="text-[#246FC1]" />
              {sub.effective_limits?.invoicing?.max_users ?? "—"} usuarios
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[#D9ECFA] bg-white p-6 shadow-[0_2px_12px_rgba(79,159,240,0.04)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#102F4B]">
              <FileText size={16} className="text-[#246FC1]" />
              Cuota de documentos electrónicos
            </h3>
            {sub.quota.last_synced_at && (
              <p className="mt-0.5 text-[11px] text-[#6C8398]">
                Última sincronización fiscal: {formatDate(sub.quota.last_synced_at)}
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSyncQuota()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE4F5] bg-white px-3 py-1.5 text-xs font-bold text-[#102F4B] hover:bg-[#F4F9FE] disabled:opacity-50"
          >
            <RefreshCw size={13} className={syncing ? "animate-spin" : ""} />
            {syncing ? "Sincronizando..." : "Sincronizar consumo"}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-5">
          <div className="rounded-xl bg-[#F8FCFF] p-3.5">
            <span className="text-[#6C8398]">Asignados</span>
            <p className="mt-1 text-base font-extrabold text-[#102F4B]">{sub.quota.assigned_documents}</p>
          </div>
          <div className="rounded-xl bg-[#F8FCFF] p-3.5">
            <span className="text-[#6C8398]">Consumidos</span>
            <p className="mt-1 text-base font-extrabold text-[#102F4B]">{sub.quota.consumed_documents}</p>
          </div>
          <div className="rounded-xl bg-[#F8FCFF] p-3.5">
            <span className="text-[#6C8398]">En proceso</span>
            <p className="mt-1 text-base font-extrabold text-[#B97812]">{sub.quota.committed_documents ?? 0}</p>
          </div>
          <div className="rounded-xl bg-[#F8FCFF] p-3.5">
            <span className="text-[#6C8398]">Disponibles</span>
            <p className="mt-1 text-base font-extrabold text-[#178C68]">{sub.quota.available_documents}</p>
          </div>
          <div className="rounded-xl bg-[#F8FCFF] p-3.5">
            <span className="text-[#6C8398]">Porcentaje</span>
            <p className="mt-1 text-base font-extrabold text-[#246FC1]">{sub.quota.consumption_percent}%</p>
          </div>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#EEF6FC]">
          <div
            className="h-full rounded-full bg-[#246FC1]"
            style={{ width: `${Math.min(100, sub.quota.consumption_percent)}%` }}
          />
        </div>

        {sub.quota.breakdown && (
          <div className="grid gap-4 border-t border-[#EEF6FC] pt-4 sm:grid-cols-2">
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wide text-[#526E85]">Origen por tipo de documento</p>
              <div className="space-y-1.5 text-xs">
                {sub.quota.breakdown.by_module.map((m) => (
                  <div key={m.module} className="flex items-center justify-between rounded-lg bg-[#F8FCFF] px-3 py-2">
                    <span className="text-[#39566F]">{m.module}</span>
                    <span className="font-bold text-[#102F4B]">{m.count}</span>
                  </div>
                ))}
                {sub.quota.breakdown.external_or_unlinked > 0 && (
                  <div className="flex items-center justify-between rounded-lg bg-[#FFF8E6] px-3 py-2">
                    <span className="text-[#8A5A12]">Emitidos externamente fuera de este listado</span>
                    <span className="font-bold text-[#8A5A12]">{sub.quota.breakdown.external_or_unlinked}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#526E85]">
                  <MapPin size={12} className="text-[#246FC1]" /> Origen por empresa y ubicación
                </p>
                {typeof sub.quota.breakdown.location_total_count === "number" && (
                  <span className="text-[11px] font-bold text-[#102F4B]">
                    {sub.quota.breakdown.location_total_count} / {sub.quota.breakdown.nuvvi_validated_total}
                  </span>
                )}
              </div>
              {sub.quota.breakdown.by_location.length === 0 ? (
                <p className="text-xs text-[#6C8398]">Aún no hay documentos validados con ubicación asociada.</p>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {sub.quota.breakdown.by_location.map((loc) => {
                    const chips = loc.details
                      ? [
                          loc.details.fev ? `${loc.details.fev} FEV` : "",
                          loc.details.electronic_notes ? `${loc.details.electronic_notes} Notas` : "",
                          loc.details.pos_sales ? `${loc.details.pos_sales} POS` : "",
                          loc.details.pos_returns ? `${loc.details.pos_returns} Dev. POS` : "",
                          loc.details.support_documents ? `${loc.details.support_documents} DS` : "",
                          loc.details.adjustment_notes ? `${loc.details.adjustment_notes} NAS` : "",
                        ].filter(Boolean)
                      : [];
                    return (
                      <div key={`${loc.company}-${loc.location}`} className="flex items-center justify-between rounded-lg bg-[#F8FCFF] px-3 py-2">
                        <div>
                          <p className="font-semibold text-[#102F4B]">{loc.location}</p>
                          <p className="text-[10px] text-[#6C8398]">
                            {loc.company}
                            {chips.length ? ` · ${chips.join(" · ")}` : ""}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-[#102F4B]">{loc.count} docs</p>
                          <p className="text-[10px] text-[#6C8398]">{formatCop(loc.total)}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-[#D9ECFA] bg-white p-6 shadow-[0_2px_12px_rgba(79,159,240,0.04)] space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#102F4B]">
          <Wallet size={16} className="text-[#246FC1]" />
          Historial de pagos
        </h3>
        {sub.payments.length ? (
          <div className="space-y-2">
            {sub.payments.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-xl bg-[#F8FCFF] px-4 py-3 text-xs">
                <div>
                  <p className="text-sm font-bold text-[#102F4B]">{formatCop(p.amount)}</p>
                  <p className="text-[#6C8398]">
                    {p.plan_name_snapshot || sub.plan_name} · {formatDate(p.paid_at || p.created_at)}
                  </p>
                </div>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 font-bold",
                    p.status === "confirmed"
                      ? "bg-[#D8F5EB] text-[#178C68]"
                      : p.status === "failed"
                      ? "bg-[#FDE8E8] text-[#C94455]"
                      : "bg-[#FFF3E0] text-[#B97812]"
                  )}
                >
                  {p.status === "confirmed" ? "Confirmado" : p.status === "failed" ? "Fallido" : "Pendiente"}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#6C8398]">Sin pagos registrados.</p>
        )}
      </section>
    </div>
  );
}
