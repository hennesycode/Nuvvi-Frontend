import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Eye,
  FileCheck2,
  Inbox,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
} from "lucide-react";
import apiClient from "@/api/client";
import { Modal } from "@/components/ui/Modal";
import { cn } from "@/lib/utils";
import { inventoryToast } from "../portal/inventoryToast";
import { inventoryApiError } from "../portal/inventoryValidation";
import type { DianReadiness } from "../portal/CompanyConfigPage";
import { radianApi } from "@/services/radianApi";
import { supportDocsApi } from "@/services/supportDocsApi";

interface OverviewRow {
  company_id: string;
  company_name: string;
  nit: string;
  environment: string;
  matias_linked: boolean;
  matias_connected: boolean;
  certificate: { status: string; days_remaining: number | null };
  software_id: string;
  onboarding_stage: string;
  numbering_count: number;
  quota: { quota: number; available: number };
  technical_ready: boolean;
  production_ready: boolean;
  commercial_production_authorized: boolean;
  last_synced_at: string | null;
  overall_status: "operational" | "habilitating" | "configuring" | "attention";
  progress_done: number;
  progress_total: number;
  missing_requirements: string[];
}

const OVERALL_BADGE: Record<string, { label: string; cls: string }> = {
  operational: { label: "Operativa", cls: "border-[#B7EBDC] bg-[#EBFBF5] text-[#178C68]" },
  habilitating: { label: "Habilitación", cls: "border-[#F5D487] bg-[#FFF8E6] text-[#946200]" },
  configuring: { label: "Configuración", cls: "border-[#D9ECFA] bg-[#F4F9FD] text-[#246FC1]" },
  attention: { label: "Requiere atención", cls: "border-[#F5C6CD] bg-[#FFF5F6] text-[#9B2C3F]" },
};

const ENV_BADGE: Record<string, { label: string; cls: string }> = {
  production: { label: "Producción", cls: "border-[#B7EBDC] bg-[#EBFBF5] text-[#178C68]" },
  sandbox: { label: "Sandbox", cls: "border-[#D9ECFA] bg-[#F4F9FD] text-[#526E85]" },
};

const btnPrimary =
  "inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1F5FA8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] focus-visible:ring-offset-1 disabled:opacity-50 [@media(pointer:coarse)]:min-h-11";
const btnSecondary =
  "inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#D9ECFA] bg-white px-3.5 py-2 text-xs font-bold text-[#246FC1] transition hover:bg-[#F8FCFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] focus-visible:ring-offset-1 disabled:opacity-40 [@media(pointer:coarse)]:min-h-11";

const iconBtnBlue =
  "inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-xl border border-[#BFDDFB] bg-[#EDF8FF] text-[#246FC1] shadow-[0_1px_2px_rgba(16,47,75,0.06)] transition-all duration-150 hover:border-[#246FC1] hover:bg-[#246FC1] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] focus-visible:ring-offset-1 disabled:opacity-45 [@media(hover:hover)]:hover:-translate-y-px [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11";

function statusDotClass(status: string) {
  const s = (status || "").toLowerCase();
  if (s.includes("ok") || s.includes("oper") || s.includes("normal") || s.includes("healthy")) {
    return "bg-[#178C68]";
  }
  if (s.includes("warn") || s.includes("degrad") || s.includes("pend")) {
    return "bg-[#B97812]";
  }
  if (s.includes("err") || s.includes("down") || s.includes("crit") || s.includes("incid")) {
    return "bg-[#C94455]";
  }
  return "bg-[#246FC1]";
}

function progressPct(done: number, total: number) {
  if (!total || total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((done / total) * 100)));
}

export function AdminDianPanel() {
  const [search, setSearch] = useState("");
  const [envFilter, setEnvFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | OverviewRow["overall_status"]>("");
  const [selectedId, setSelectedId] = useState("");
  const [selectedReview, setSelectedReview] = useState<any | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [busyReview, setBusyReview] = useState(false);
  const [busyAuth, setBusyAuth] = useState(false);
  const queryClient = useQueryClient();

  const overviewQuery = useQuery({
    queryKey: ["admin-dian-overview", envFilter, search],
    queryFn: async () =>
      (
        await apiClient.get<{
          summary: { operational: number; habilitating: number; configuring: number; attention: number };
          results: OverviewRow[];
        }>("/admin/companies/dian-overview/", {
          params: { environment: envFilter || undefined, search: search || undefined },
        })
      ).data,
  });

  const contingencyQuery = useQuery({
    queryKey: ["admin-contingency-overview"],
    queryFn: async () =>
      (
        await apiClient.get<{
          environments: {
            sandbox: { overall_status: string; active_incidents_count: number };
            production: { overall_status: string; active_incidents_count: number };
          };
          queue_summary: { pending: number; attention: number; regularized: number };
        }>("/invoicing/admin/contingency-overview/")
      ).data,
    refetchInterval: 60_000,
  });

  const detailQuery = useQuery({
    queryKey: ["admin-dian-readiness", selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => (await apiClient.get<DianReadiness>(`/admin/companies/${selectedId}/dian-readiness/`)).data,
  });

  const reviewsQuery = useQuery({
    queryKey: ["admin-fiscal-reviews"],
    queryFn: async () => (await apiClient.get<{ results: any[] }>("/invoicing/admin/review-requests/")).data,
    refetchInterval: 60_000,
  });

  const radianOverviewQuery = useQuery({
    queryKey: ["admin-radian-overview"],
    queryFn: () => radianApi.getAdminOverview(),
  });

  const dsOverviewQuery = useQuery({
    queryKey: ["admin-ds-overview"],
    queryFn: () => supportDocsApi.getAdminOverview(),
  });

  const handleReviewAction = async (reviewId: string, action: "assign_to_me" | "needs_info" | "resolve" | "close") => {
    setBusyReview(true);
    try {
      const res = await apiClient.post(`/invoicing/admin/review-requests/${reviewId}/action/`, {
        action,
        notes: reviewNotes,
      });
      setSelectedReview(res.data.review_request);
      setReviewNotes("");
      await queryClient.invalidateQueries({ queryKey: ["admin-fiscal-reviews"] });
      inventoryToast.success(
        "Solicitud actualizada",
        `${res.data.review_request.reference} → ${res.data.review_request.status_label}`,
      );
    } catch (err: any) {
      inventoryToast.error(
        "Revisión fiscal",
        inventoryApiError(err?.response?.data) || "No se pudo actualizar la solicitud.",
      );
    } finally {
      setBusyReview(false);
    }
  };

  const handleAuthorize = async (companyId: string, authorize: boolean) => {
    setBusyAuth(true);
    try {
      await apiClient.post(`/admin/companies/${companyId}/dian-authorize/`, { authorize });
      await queryClient.invalidateQueries({ queryKey: ["admin-dian-overview"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-dian-readiness", companyId] });
      inventoryToast.success(
        authorize ? "Producción autorizada" : "Autorización revocada",
        authorize ? "La empresa quedó operativa para emisión real." : "Se bloqueó la emisión en producción.",
      );
    } catch (err: any) {
      inventoryToast.error(
        "Gate de producción",
        inventoryApiError(err?.response?.data) || "No se pudo actualizar la autorización.",
      );
    } finally {
      setBusyAuth(false);
    }
  };

  const summary = overviewQuery.data?.summary || { operational: 0, habilitating: 0, configuring: 0, attention: 0 };
  const rawRows = overviewQuery.data?.results || [];
  const rows = useMemo(
    () => (statusFilter ? rawRows.filter((r) => r.overall_status === statusFilter) : rawRows),
    [rawRows, statusFilter],
  );
  const reviews = reviewsQuery.data?.results || [];

  const kpis: {
    key: OverviewRow["overall_status"];
    label: string;
    val: number;
    icon: typeof CheckCircle2;
    iconCls: string;
    valueCls: string;
  }[] = [
    {
      key: "operational",
      label: "Operativas",
      val: summary.operational,
      icon: CheckCircle2,
      iconCls: "bg-[#D8F5EB] text-[#178C68]",
      valueCls: "text-[#178C68]",
    },
    {
      key: "habilitating",
      label: "En habilitación",
      val: summary.habilitating,
      icon: Clock3,
      iconCls: "bg-[#FFF3E0] text-[#B97812]",
      valueCls: "text-[#946200]",
    },
    {
      key: "configuring",
      label: "En configuración",
      val: summary.configuring,
      icon: Settings2,
      iconCls: "bg-[#E8F0FE] text-[#246FC1]",
      valueCls: "text-[#246FC1]",
    },
    {
      key: "attention",
      label: "Requieren atención",
      val: summary.attention,
      icon: AlertTriangle,
      iconCls: "bg-[#FDE8E8] text-[#C94455]",
      valueCls: "text-[#9B2C3F]",
    },
  ];

  const detailProgress = detailQuery.data
    ? progressPct(
        detailQuery.data.steps.filter((s) => s.status === "done").length,
        detailQuery.data.steps.length,
      )
    : 0;

  return (
    <div className="min-w-0 space-y-4">
      {/* Global Fiscal Continuity Strip */}
      {contingencyQuery.data && (
        <section
          aria-label="Continuidad fiscal global"
          className="flex flex-col gap-3 rounded-2xl border border-[#D9ECFA] bg-white px-4 py-3 shadow-[0_2px_12px_rgba(79,159,240,0.04)] lg:flex-row lg:items-center lg:justify-between"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#102F4B]">
              <Activity size={15} aria-hidden="true" className="text-[#246FC1]" />
              Continuidad fiscal
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#D9ECFA] bg-[#F8FCFF] px-2.5 py-0.5 text-[11px] font-semibold text-[#39566F]">
              <span className={cn("h-1.5 w-1.5 rounded-full", statusDotClass(contingencyQuery.data.environments.sandbox.overall_status))} />
              Sandbox: <strong className="text-[#102F4B]">{contingencyQuery.data.environments.sandbox.overall_status}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#D9ECFA] bg-[#F8FCFF] px-2.5 py-0.5 text-[11px] font-semibold text-[#39566F]">
              <span className={cn("h-1.5 w-1.5 rounded-full", statusDotClass(contingencyQuery.data.environments.production.overall_status))} />
              Producción: <strong className="text-[#102F4B]">{contingencyQuery.data.environments.production.overall_status}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold tabular-nums">
            <span className="whitespace-nowrap rounded-lg bg-[#F4F9FD] px-2.5 py-1 text-[#39566F]">
              En cola: <strong className="text-[#102F4B]">{contingencyQuery.data.queue_summary.pending}</strong>
            </span>
            <span className="whitespace-nowrap rounded-lg bg-[#FFF5F6] px-2.5 py-1 text-[#9B2C3F]">
              Atención: <strong>{contingencyQuery.data.queue_summary.attention}</strong>
            </span>
            <span className="whitespace-nowrap rounded-lg bg-[#EBFBF5] px-2.5 py-1 text-[#178C68]">
              Regularizados: <strong>{contingencyQuery.data.queue_summary.regularized}</strong>
            </span>
          </div>
        </section>
      )}

      {/* KPI Strip (clickable to filter) */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((k) => {
          const active = statusFilter === k.key;
          const Icon = k.icon;
          return (
            <button
              key={k.key}
              type="button"
              onClick={() => setStatusFilter((prev) => (prev === k.key ? "" : k.key))}
              aria-pressed={active}
              className={cn(
                "flex min-w-0 items-center gap-3 rounded-2xl border bg-white p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] focus-visible:ring-offset-1 hover:border-[#4F9FF0] sm:p-4",
                active
                  ? "border-[#246FC1] ring-2 ring-[#246FC1]/15"
                  : "border-[#D9ECFA] shadow-[0_2px_12px_rgba(79,159,240,0.04)]",
              )}
            >
              <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", k.iconCls)}>
                <Icon size={18} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold leading-tight text-[#6C8398]">{k.label}</p>
                <p className={cn("mt-0.5 font-manrope text-xl font-extrabold leading-none tabular-nums", k.valueCls)}>
                  {k.val}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <section className="flex flex-col gap-2.5 rounded-2xl border border-[#D9ECFA] bg-white p-3.5 shadow-[0_2px_12px_rgba(79,159,240,0.04)] sm:flex-row sm:items-center sm:p-4">
        <div className="relative min-w-0 flex-1">
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar empresa o NIT..."
            aria-label="Buscar empresa o NIT"
            className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] pl-9 pr-3 text-sm text-[#102F4B] outline-none transition-colors placeholder:text-[#7890A5] focus-visible:border-[#4F9FF0] focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-[#4F9FF0]/25 [@media(pointer:coarse)]:min-h-11"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={envFilter}
            onChange={(e) => setEnvFilter(e.target.value)}
            aria-label="Filtrar ambiente DIAN"
            className="h-10 flex-1 rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm font-medium text-[#102F4B] outline-none focus-visible:border-[#4F9FF0] focus-visible:ring-2 focus-visible:ring-[#4F9FF0]/25 sm:w-[190px] sm:flex-initial [@media(pointer:coarse)]:min-h-11"
          >
            <option value="">Todos los ambientes</option>
            <option value="production">Producción</option>
            <option value="sandbox">Sandbox</option>
          </select>

          <button
            type="button"
            title="Actualizar estado DIAN"
            aria-label="Actualizar estado DIAN"
            disabled={overviewQuery.isFetching}
            onClick={() => void overviewQuery.refetch()}
            className={cn(iconBtnBlue, "min-h-10 min-w-10")}
          >
            <RefreshCw size={16} aria-hidden="true" className={cn(overviewQuery.isFetching && "animate-spin")} />
          </button>
        </div>
      </section>

      {/* Main DIAN Readiness Table (xl+) / Cards (<xl) */}
      <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white shadow-[0_2px_18px_rgba(79,159,240,0.06)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF6FC] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">
              <ShieldCheck size={19} aria-hidden="true" />
            </div>
            <div>
              <h2 id="dian-overview-caption" className="text-sm font-extrabold text-[#102F4B] sm:text-base">
                Empresas en alistamiento: <span className="tabular-nums">{rows.length}</span>
              </h2>
              <p className="text-xs text-[#6C8398]">Estado técnico, certificado, resolución y cupo DIAN.</p>
            </div>
          </div>
          {statusFilter && (
            <button
              type="button"
              onClick={() => setStatusFilter("")}
              className="rounded-full border border-[#D9ECFA] bg-[#F8FCFF] px-3 py-1 text-[11px] font-bold text-[#246FC1] transition hover:bg-[#E8F0FE]"
            >
              Mostrar todas ({rawRows.length})
            </button>
          )}
        </div>

        {/* Desktop (1280px+): 6 spacious columns */}
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="dian-overview-caption"
          className="hidden overflow-x-auto xl:block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#246FC1]"
        >
          <table className="w-full border-separate border-spacing-0 text-left text-sm">
            <thead className="sticky top-0 z-10 bg-[#F8FCFF] text-[11px] font-bold uppercase tracking-wider text-[#6C8398]">
              <tr>
                <th scope="col" className="whitespace-nowrap border-b border-[#EEF6FC] px-5 py-3">Empresa</th>
                <th scope="col" className="whitespace-nowrap border-b border-[#EEF6FC] px-4 py-3">MATIAS / Cert.</th>
                <th scope="col" className="whitespace-nowrap border-b border-[#EEF6FC] px-4 py-3">Habilitación</th>
                <th scope="col" className="whitespace-nowrap border-b border-[#EEF6FC] px-4 py-3">Cupo</th>
                <th scope="col" className="whitespace-nowrap border-b border-[#EEF6FC] px-4 py-3">Estado</th>
                <th scope="col" className="whitespace-nowrap border-b border-[#EEF6FC] px-5 py-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF6FC]">
              {rows.map((r) => {
                const badge = OVERALL_BADGE[r.overall_status] || OVERALL_BADGE.configuring;
                const envBadge = ENV_BADGE[r.environment] || ENV_BADGE.sandbox;
                const pct = progressPct(r.progress_done, r.progress_total);
                return (
                  <tr key={r.company_id} className="transition-colors hover:bg-[#F8FCFF]">
                    <th scope="row" className="min-w-[220px] max-w-[320px] px-5 py-4 text-left font-normal">
                      <p className="font-bold leading-snug text-[#102F4B]">{r.company_name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="whitespace-nowrap font-medium tabular-nums text-[#6C8398]">NIT {r.nit}</span>
                        <span className={cn("inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold leading-none", envBadge.cls)}>
                          {envBadge.label}
                        </span>
                      </div>
                    </th>
                    <td className="whitespace-nowrap px-4 py-4 text-xs">
                      <p className={cn("font-bold", r.matias_linked ? "text-[#178C68]" : "text-[#9B2C3F]")}>
                        {r.matias_linked ? "Vinculada" : "Pendiente"}
                      </p>
                      <p className="mt-0.5 text-[#6C8398]">
                        Cert: {r.certificate.status}
                        {r.software_id ? ` · SW #${r.software_id}` : ""}
                      </p>
                    </td>
                    <td className="min-w-[160px] px-4 py-4 text-xs">
                      <div className="flex items-center justify-between gap-2 font-bold tabular-nums text-[#102F4B]">
                        <span>{r.progress_done}/{r.progress_total} pasos</span>
                        <span className="text-[#246FC1]">{pct}%</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E8F0FE]">
                        <div
                          className={cn("h-full rounded-full transition-all", pct === 100 ? "bg-[#178C68]" : "bg-[#246FC1]")}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="mt-1 whitespace-nowrap text-[11px] text-[#6C8398]">
                        {r.numbering_count > 0 ? `${r.numbering_count} resolución(es) activa(s)` : "Resolución pendiente"}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-xs tabular-nums">
                      <p className="font-bold text-[#102F4B]">{r.quota.available}</p>
                      <p className="text-[#6C8398]">de {r.quota.quota} disp.</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-4">
                      <span className={cn("inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold leading-none", badge.cls)}>
                        {badge.label}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedId(r.company_id)}
                        title={`Revisar checklist DIAN de ${r.company_name}`}
                        aria-label={`Revisar checklist DIAN de ${r.company_name}`}
                        className={iconBtnBlue}
                      >
                        <Eye size={16} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!overviewQuery.isLoading && rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-[#6C8398]">
                    Sin empresas para los filtros seleccionados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Tablet & Mobile (< 1280px): Spacious cards */}
        <div className="divide-y divide-[#EEF6FC] xl:hidden">
          {rows.map((r) => {
            const badge = OVERALL_BADGE[r.overall_status] || OVERALL_BADGE.configuring;
            const envBadge = ENV_BADGE[r.environment] || ENV_BADGE.sandbox;
            const pct = progressPct(r.progress_done, r.progress_total);
            return (
              <article key={r.company_id} className="space-y-3 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold leading-snug text-[#102F4B]">{r.company_name}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="whitespace-nowrap tabular-nums text-[#6C8398]">NIT {r.nit}</span>
                      <span className={cn("inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold leading-none", envBadge.cls)}>
                        {envBadge.label}
                      </span>
                    </div>
                  </div>
                  <span className={cn("inline-flex shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold leading-none", badge.cls)}>
                    {badge.label}
                  </span>
                </div>

                <div className="space-y-1.5 rounded-xl bg-[#F8FCFF] p-3 text-xs">
                  <div className="flex items-center justify-between font-bold text-[#102F4B]">
                    <span>Habilitación DIAN</span>
                    <span className="tabular-nums text-[#246FC1]">{r.progress_done}/{r.progress_total} ({pct}%)</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#DCEBF9]">
                    <div
                      className={cn("h-full rounded-full", pct === 100 ? "bg-[#178C68]" : "bg-[#246FC1]")}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <dl className="grid grid-cols-2 gap-2 pt-2 sm:grid-cols-4">
                    <div>
                      <dt className="text-[10px] font-semibold uppercase text-[#6C8398]">MATIAS</dt>
                      <dd className={cn("font-bold", r.matias_linked ? "text-[#178C68]" : "text-[#9B2C3F]")}>
                        {r.matias_linked ? "Vinculada" : "Pendiente"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-semibold uppercase text-[#6C8398]">Certificado</dt>
                      <dd className="text-[#39566F]">{r.certificate.status}</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-semibold uppercase text-[#6C8398]">Resolución</dt>
                      <dd className="text-[#39566F]">{r.numbering_count > 0 ? `${r.numbering_count} activa(s)` : "Pendiente"}</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-semibold uppercase text-[#6C8398]">Cupo</dt>
                      <dd className="font-bold tabular-nums text-[#102F4B]">{r.quota.available}/{r.quota.quota}</dd>
                    </div>
                  </dl>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setSelectedId(r.company_id)}
                    title={`Revisar checklist DIAN de ${r.company_name}`}
                    aria-label={`Revisar checklist DIAN de ${r.company_name}`}
                    className={iconBtnBlue}
                  >
                    <Eye size={16} aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
          {!overviewQuery.isLoading && rows.length === 0 && (
            <p className="p-6 text-center text-sm text-[#6C8398]">Sin empresas para los filtros seleccionados.</p>
          )}
        </div>
      </section>

      {/* Global RADIAN & Support Documents Metrics */}
      <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-[0_2px_12px_rgba(79,159,240,0.04)] sm:p-5 space-y-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EDF8FF] text-[#246FC1]">
            <FileCheck2 size={18} aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#102F4B]">Supervisión global RADIAN y Documento Soporte</h3>
            <p className="text-xs text-[#6C8398]">Estado agregado de recepción electrónica, buzones, eventos y documentos soporte.</p>
          </div>
        </div>

        {radianOverviewQuery.data ? (
          <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-xl border border-[#EEF6FC] bg-[#F8FCFF] px-3 py-2.5">
              <dt className="text-[11px] font-semibold text-[#6C8398]">Empresas RADIAN</dt>
              <dd className="mt-0.5 font-manrope text-lg font-extrabold tabular-nums text-[#102F4B]">
                {radianOverviewQuery.data.totals.configured}
              </dd>
            </div>
            <div className="rounded-xl border border-[#EEF6FC] bg-[#F8FCFF] px-3 py-2.5">
              <dt className="text-[11px] font-semibold text-[#6C8398]">Documentos</dt>
              <dd className="mt-0.5 font-manrope text-lg font-extrabold tabular-nums text-[#246FC1]">
                {radianOverviewQuery.data.totals.total_documents}
              </dd>
            </div>
            <div className="rounded-xl border border-[#EEF6FC] bg-[#FFF8E6] px-3 py-2.5">
              <dt className="text-[11px] font-semibold text-[#946200]">Eventos pendientes</dt>
              <dd className="mt-0.5 font-manrope text-lg font-extrabold tabular-nums text-[#946200]">
                {radianOverviewQuery.data.totals.pending_events}
              </dd>
            </div>
            {dsOverviewQuery.data && (
              <>
                <div className="rounded-xl border border-[#EEF6FC] bg-[#F8FCFF] px-3 py-2.5">
                  <dt className="text-[11px] font-semibold text-[#6C8398]">Doc. Soporte</dt>
                  <dd className="mt-0.5 font-manrope text-lg font-extrabold tabular-nums text-[#102F4B]">
                    {dsOverviewQuery.data.totals.support_documents}
                  </dd>
                </div>
                <div className="rounded-xl border border-[#EEF6FC] bg-[#F8FCFF] px-3 py-2.5">
                  <dt className="text-[11px] font-semibold text-[#6C8398]">Notas ajuste</dt>
                  <dd className="mt-0.5 font-manrope text-lg font-extrabold tabular-nums text-[#102F4B]">
                    {dsOverviewQuery.data.totals.adjustment_notes}
                  </dd>
                </div>
              </>
            )}
          </dl>
        ) : (
          <p className="text-xs text-[#6C8398]">Cargando métricas agregadas...</p>
        )}
      </section>

      {/* Pending Fiscal Reviews */}
      <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white shadow-[0_2px_12px_rgba(79,159,240,0.04)]">
        <div className="flex items-center justify-between gap-3 border-b border-[#EEF6FC] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF4E5] text-[#B45309]">
              <Inbox size={18} aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#102F4B]">Revisiones fiscales pendientes</h3>
              <p className="text-xs text-[#6C8398]">Solicitudes técnicas registradas por Smart Recovery.</p>
            </div>
          </div>
          <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[#EDF8FF] px-2 text-xs font-extrabold tabular-nums text-[#246FC1]">
            {reviews.length}
          </span>
        </div>

        {reviews.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#6C8398]">
            No hay solicitudes de revisión fiscal registradas.
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div
              tabIndex={0}
              role="region"
              aria-label="Solicitudes de revisión fiscal"
              className="hidden overflow-x-auto xl:block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#246FC1]"
            >
              <table className="w-full divide-y divide-[#EEF6FC] text-left text-xs">
                <thead className="bg-[#F8FCFF] text-[11px] font-bold uppercase tracking-wider text-[#6C8398]">
                  <tr>
                    <th scope="col" className="whitespace-nowrap px-4 py-3">Referencia</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3">Empresa</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3">Documento</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3">Prioridad / Estado</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3">Responsable</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF6FC]">
                  {reviews.map((rev) => (
                    <tr key={rev.id} className="transition-colors hover:bg-[#F8FCFF]">
                      <td className="whitespace-nowrap px-4 py-3 font-bold text-[#102F4B]">{rev.reference}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#102F4B]">{rev.company_name}</p>
                        <p className="text-[11px] text-[#6C8398]">{rev.problem_code}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[#39566F]">
                        {rev.document_number} · {rev.document_kind_label}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="inline-flex rounded-full border border-[#D9ECFA] bg-[#EDF8FF] px-2.5 py-0.5 text-[11px] font-bold text-[#246FC1]">
                          {rev.status_label}
                        </span>
                        <span className="ml-2 text-[11px] text-[#6C8398]">{rev.priority_label}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[#39566F]">{rev.assigned_to_name || "Sin asignar"}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <button
                          type="button"
                          title={`Revisar ${rev.reference}`}
                          aria-label={`Revisar ${rev.reference}`}
                          onClick={() => {
                            setReviewNotes("");
                            setSelectedReview(rev);
                          }}
                          className={iconBtnBlue}
                        >
                          <Eye size={15} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet cards */}
            <div className="divide-y divide-[#EEF6FC] xl:hidden">
              {reviews.map((rev) => (
                <article key={rev.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#102F4B]">{rev.reference} · {rev.company_name}</p>
                      <p className="text-[11px] text-[#6C8398]">{rev.document_number} · {rev.document_kind_label}</p>
                    </div>
                    <span className="inline-flex shrink-0 whitespace-nowrap rounded-full border border-[#D9ECFA] bg-[#EDF8FF] px-2 py-0.5 text-[10px] font-bold text-[#246FC1]">
                      {rev.status_label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#39566F]">
                    <span>{rev.problem_code} · {rev.priority_label} · {rev.assigned_to_name || "Sin asignar"}</span>
                    <button
                      type="button"
                      title={`Revisar ${rev.reference}`}
                      aria-label={`Revisar ${rev.reference}`}
                      onClick={() => {
                        setReviewNotes("");
                        setSelectedReview(rev);
                      }}
                      className={iconBtnBlue}
                    >
                      <Eye size={15} aria-hidden="true" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>

      {/* DIAN Checklist Modal */}
      <Modal
        open={Boolean(selectedId)}
        onClose={() => setSelectedId("")}
        title={detailQuery.data ? `Habilitación DIAN · ${detailQuery.data.company_name}` : "Estado DIAN"}
        description={
          detailQuery.data
            ? `NIT ${detailQuery.data.nit} · ${detailQuery.data.environment === "production" ? "Producción" : "Sandbox"}`
            : "Consultando checklist técnico..."
        }
        icon={<ShieldCheck size={19} />}
        size="lg"
        footer={
          detailQuery.data && (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <div>
                {detailQuery.data.profile.commercial_production_authorized ? (
                  <button
                    type="button"
                    disabled={busyAuth}
                    onClick={() => handleAuthorize(detailQuery.data!.company_id, false)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] px-4 py-2 text-xs font-bold text-[#9B2C3F] transition hover:bg-[#FDE8E8] disabled:opacity-50"
                  >
                    <ShieldOff size={14} aria-hidden="true" /> Revocar producción
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyAuth || !detailQuery.data.technical_ready}
                    onClick={() => handleAuthorize(detailQuery.data!.company_id, true)}
                    className={btnPrimary}
                  >
                    <ShieldCheck size={14} aria-hidden="true" /> Autorizar producción comercial
                  </button>
                )}
              </div>
              <button type="button" onClick={() => setSelectedId("")} className={btnSecondary}>
                Cerrar
              </button>
            </div>
          )
        }
      >
        {detailQuery.isLoading || !detailQuery.data ? (
          <div className="animate-pulse space-y-3 py-2">
            <div className="h-12 rounded-xl bg-[#EDF8FF]" />
            <div className="grid gap-2 sm:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-20 rounded-xl bg-[#F4F9FF]" />
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#102F4B]">
                <span>Progreso de habilitación</span>
                <span className="tabular-nums text-[#246FC1]">{detailProgress}%</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#DCEBF9]">
                <div
                  className={cn("h-full rounded-full transition-all", detailProgress === 100 ? "bg-[#178C68]" : "bg-[#246FC1]")}
                  style={{ width: `${detailProgress}%` }}
                />
              </div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {detailQuery.data.steps.map((s) => (
                <div
                  key={s.key}
                  className={cn(
                    "flex items-start gap-2.5 rounded-xl border p-3.5 text-xs",
                    s.status === "done"
                      ? "border-[#B7EBDC] bg-[#EBFBF5]/60"
                      : "border-[#D9ECFA] bg-[#F8FCFF]",
                  )}
                >
                  {s.status === "done" ? (
                    <CheckCircle2 size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-[#178C68]" />
                  ) : (
                    <ShieldAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-[#946200]" />
                  )}
                  <div className="min-w-0">
                    <p className="font-bold text-[#102F4B]">{s.number}. {s.title}</p>
                    <p className="mt-0.5 text-[#526E85]">{s.detail}</p>
                  </div>
                </div>
              ))}
            </div>

            {detailQuery.data.missing_requirements.length > 0 && (
              <div className="rounded-xl border border-[#F5D487] bg-[#FFF8E6] p-3.5 text-xs text-[#946200]">
                <p className="font-bold">Requisitos pendientes para producción:</p>
                <ul className="mt-1.5 space-y-1">
                  {detailQuery.data.missing_requirements.map((m, idx) => (
                    <li key={idx}>• {m}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Review Request Modal */}
      <Modal
        open={Boolean(selectedReview)}
        onClose={() => setSelectedReview(null)}
        title={`Revisión fiscal · ${selectedReview?.reference || ""}`}
        description={selectedReview ? `${selectedReview.company_name} (${selectedReview.environment})` : undefined}
        icon={<Inbox size={18} />}
        size="md"
        busy={busyReview}
      >
        {selectedReview && (
          <div className="space-y-4 text-xs text-[#102F4B]">
            <dl className="grid gap-2 rounded-xl border border-[#EEF6FC] bg-[#F8FCFF] p-3.5 sm:grid-cols-2">
              <div>
                <dt className="text-[10px] font-semibold uppercase text-[#6C8398]">Empresa</dt>
                <dd className="font-bold text-[#102F4B]">{selectedReview.company_name}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase text-[#6C8398]">Documento</dt>
                <dd className="font-semibold text-[#39566F]">{selectedReview.document_number} ({selectedReview.document_kind_label})</dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase text-[#6C8398]">Estado</dt>
                <dd className="font-bold text-[#246FC1]">{selectedReview.status_label}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase text-[#6C8398]">Prioridad</dt>
                <dd className="font-semibold text-[#39566F]">{selectedReview.priority_label}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[10px] font-semibold uppercase text-[#6C8398]">Motivo</dt>
                <dd className="mt-0.5 text-[#39566F]">{selectedReview.reason}</dd>
              </div>
            </dl>

            <div>
              <label htmlFor="review-notes" className="mb-1.5 block font-semibold text-[#39566F]">
                Observaciones de resolución / información requerida
              </label>
              <textarea
                id="review-notes"
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                rows={3}
                className="w-full rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3 text-sm text-[#102F4B] outline-none transition focus-visible:border-[#4F9FF0] focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-[#4F9FF0]/25"
                placeholder="Describe el hallazgo técnico o la acción ejecutada..."
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-[#EEF6FC] pt-3">
              <button
                type="button"
                disabled={busyReview}
                onClick={() => handleReviewAction(selectedReview.id, "assign_to_me")}
                className={btnSecondary}
              >
                Asignarme
              </button>
              <button
                type="button"
                disabled={busyReview || !reviewNotes.trim()}
                onClick={() => handleReviewAction(selectedReview.id, "needs_info")}
                className={btnSecondary}
              >
                Solicitar info
              </button>
              <button
                type="button"
                disabled={busyReview || !reviewNotes.trim()}
                onClick={() => handleReviewAction(selectedReview.id, "resolve")}
                className={btnPrimary}
              >
                Marcar resuelta
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
