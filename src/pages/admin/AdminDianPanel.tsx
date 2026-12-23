import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Eye, RefreshCw, Search, ShieldAlert, ShieldCheck, ShieldOff } from "lucide-react";
import apiClient from "@/api/client";
import { Modal } from "@/components/ui/Modal";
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
  configuring: { label: "Configuración", cls: "border-[#D9ECFA] bg-[#F4F9FD] text-[#526E85]" },
  attention: { label: "Requiere atención", cls: "border-[#F5C6CD] bg-[#FFF5F6] text-[#9B2C3F]" },
};

const btnPrimary =
  "inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1F5FA8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] focus-visible:ring-offset-1 disabled:opacity-50 [@media(pointer:coarse)]:min-h-11";
const btnSecondary =
  "inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#D9ECFA] bg-white px-3.5 py-2 text-xs font-bold text-[#246FC1] transition hover:bg-[#F8FCFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1] focus-visible:ring-offset-1 disabled:opacity-40 [@media(pointer:coarse)]:min-h-11";

export function AdminDianPanel() {
  const [search, setSearch] = useState("");
  const [envFilter, setEnvFilter] = useState("");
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
      inventoryToast.success("Solicitud actualizada", `${res.data.review_request.reference} -> ${res.data.review_request.status_label}`);
    } catch (err: any) {
      inventoryToast.error("Revisión fiscal", inventoryApiError(err?.response?.data) || "No se pudo actualizar la solicitud.");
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
      inventoryToast.error("Gate de producción", inventoryApiError(err?.response?.data) || "No se pudo actualizar la autorización.");
    } finally {
      setBusyAuth(false);
    }
  };

  const summary = overviewQuery.data?.summary || { operational: 0, habilitating: 0, configuring: 0, attention: 0 };
  const radianOverviewQuery = useQuery({
    queryKey: ["admin-radian-overview"],
    queryFn: () => radianApi.getAdminOverview(),
  });

  const dsOverviewQuery = useQuery({
    queryKey: ["admin-ds-overview"],
    queryFn: () => supportDocsApi.getAdminOverview(),
  });

  const rows = overviewQuery.data?.results || [];

  return (
    <div className="space-y-4">
      {contingencyQuery.data && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] px-4 py-3 text-xs text-[#102F4B]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-bold">Continuidad Fiscal Global:</span>
            <span>Sandbox: <strong>{contingencyQuery.data.environments.sandbox.overall_status}</strong></span>
            <span>Producción: <strong>{contingencyQuery.data.environments.production.overall_status}</strong></span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span>En cola: <strong>{contingencyQuery.data.queue_summary.pending}</strong></span>
            <span>Atención: <strong className="text-[#9B2C3F]">{contingencyQuery.data.queue_summary.attention}</strong></span>
            <span>Regularizados: <strong className="text-[#178C68]">{contingencyQuery.data.queue_summary.regularized}</strong></span>
          </div>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Operativas", val: summary.operational, cls: "text-[#178C68]" },
          { label: "En habilitación", val: summary.habilitating, cls: "text-[#946200]" },
          { label: "En configuración", val: summary.configuring, cls: "text-[#246FC1]" },
          { label: "Requieren atención", val: summary.attention, cls: "text-[#9B2C3F]" },
        ].map((k) => (
          <div key={k.label} className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <p className="text-[11px] font-bold uppercase text-[#6C8398]">{k.label}</p>
            <p className={`mt-1 text-2xl font-extrabold ${k.cls}`}>{k.val}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-3.5 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:p-4">
        <div className="relative min-w-0">
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar empresa o NIT..."
            aria-label="Buscar empresa o NIT"
            className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] pl-9 pr-3 text-sm text-[#102F4B] outline-none focus-visible:border-[#246FC1] focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-[#246FC1]/20 [@media(pointer:coarse)]:min-h-11"
          />
        </div>
        <select
          value={envFilter}
          onChange={(e) => setEnvFilter(e.target.value)}
          aria-label="Filtrar ambiente DIAN"
          className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-xs font-bold text-[#102F4B] outline-none focus-visible:border-[#246FC1] focus-visible:ring-2 focus-visible:ring-[#246FC1]/20 sm:w-auto [@media(pointer:coarse)]:min-h-11"
        >
          <option value="">Todos los ambientes</option>
          <option value="production">Producción</option>
          <option value="sandbox">Sandbox</option>
        </select>
        <button type="button" onClick={() => overviewQuery.refetch()} className={btnSecondary}>
          <RefreshCw size={14} aria-hidden="true" /> Actualizar
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white">
        <div
          tabIndex={0}
          role="region"
          aria-label="Resumen de habilitación DIAN"
          className="hidden overflow-x-auto md:block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#246FC1]"
        >
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="border-b border-[#EEF6FC] bg-[#F8FCFF] text-[10px] font-bold uppercase text-[#6C8398]">
              <tr>
                <th scope="col" className="p-3.5">Empresa</th>
                <th scope="col" className="p-3.5">Ambiente</th>
                <th scope="col" className="p-3.5">MATIAS</th>
                <th scope="col" className="p-3.5">Certificado</th>
                <th scope="col" className="p-3.5">Software</th>
                <th scope="col" className="p-3.5">Habilitación</th>
                <th scope="col" className="p-3.5">Resolución</th>
                <th scope="col" className="p-3.5">Cupo</th>
                <th scope="col" className="p-3.5">Estado</th>
                <th scope="col" className="p-3.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF6FC]">
              {rows.map((r) => {
                const badge = OVERALL_BADGE[r.overall_status] || OVERALL_BADGE.configuring;
                return (
                  <tr key={r.company_id} className="hover:bg-[#F8FCFF]">
                    <td className="p-3.5">
                      <p className="font-bold text-[#102F4B]">{r.company_name}</p>
                      <p className="text-[11px] tabular-nums text-[#6C8398]">NIT {r.nit}</p>
                    </td>
                    <td className="whitespace-nowrap p-3.5 font-semibold text-[#39566F]">{r.environment}</td>
                    <td className="whitespace-nowrap p-3.5">{r.matias_linked ? <span className="font-bold text-[#178C68]">Vinculada</span> : <span className="text-[#9B2C3F]">Pendiente</span>}</td>
                    <td className="whitespace-nowrap p-3.5 text-[#39566F]">{r.certificate.status}</td>
                    <td className="whitespace-nowrap p-3.5 tabular-nums text-[#39566F]">{r.software_id ? `#${r.software_id}` : "—"}</td>
                    <td className="whitespace-nowrap p-3.5 font-semibold tabular-nums text-[#102F4B]">{r.progress_done}/{r.progress_total}</td>
                    <td className="whitespace-nowrap p-3.5 text-[#39566F]">{r.numbering_count > 0 ? `${r.numbering_count} activa(s)` : "Pendiente"}</td>
                    <td className="whitespace-nowrap p-3.5 tabular-nums text-[#39566F]">{r.quota.available}/{r.quota.quota}</td>
                    <td className="p-3.5">
                      <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      <button type="button" onClick={() => setSelectedId(r.company_id)} className={btnSecondary} title="Ver checklist DIAN">
                        <Eye size={13} aria-hidden="true" /> Revisar
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!overviewQuery.isLoading && rows.length === 0 && (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-sm text-[#6C8398]">Sin empresas para los filtros seleccionados.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile cards for DIAN overview */}
        <div className="divide-y divide-[#EEF6FC] md:hidden">
          {rows.map((r) => {
            const badge = OVERALL_BADGE[r.overall_status] || OVERALL_BADGE.configuring;
            return (
              <article key={r.company_id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#102F4B]">{r.company_name}</h3>
                    <p className="text-xs tabular-nums text-[#6C8398]">NIT {r.nit} · {r.environment}</p>
                  </div>
                  <span className={`inline-flex shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-2 rounded-xl bg-[#F8FCFF] p-3 text-xs">
                  <div>
                    <dt className="text-[10px] font-semibold uppercase text-[#6C8398]">MATIAS</dt>
                    <dd className="font-bold">{r.matias_linked ? <span className="text-[#178C68]">Vinculada</span> : <span className="text-[#9B2C3F]">Pendiente</span>}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase text-[#6C8398]">Habilitación</dt>
                    <dd className="font-bold tabular-nums text-[#102F4B]">{r.progress_done}/{r.progress_total}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase text-[#6C8398]">Certificado</dt>
                    <dd className="text-[#39566F]">{r.certificate.status}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase text-[#6C8398]">Cupo</dt>
                    <dd className="tabular-nums text-[#39566F]">{r.quota.available}/{r.quota.quota}</dd>
                  </div>
                </dl>
                <button type="button" onClick={() => setSelectedId(r.company_id)} className={`${btnSecondary} w-full`}>
                  <Eye size={14} aria-hidden="true" /> Revisar checklist DIAN
                </button>
              </article>
            );
          })}
          {!overviewQuery.isLoading && rows.length === 0 && (
            <p className="p-6 text-center text-sm text-[#6C8398]">Sin empresas para los filtros seleccionados.</p>
          )}
        </div>
      </div>

      <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-extrabold text-[#102F4B]">Supervisión global RADIAN</p>
            <p className="text-xs text-[#526E85]">Estado agregado de recepción electrónica, buzones y eventos por empresa.</p>
          </div>
          {radianOverviewQuery.data && (
            <div className="flex flex-wrap gap-3 text-xs font-bold text-[#102F4B]">
              <span>Empresas RADIAN: {radianOverviewQuery.data.totals.configured}</span>
              <span>Documentos: {radianOverviewQuery.data.totals.total_documents}</span>
              <span>Eventos pendientes: {radianOverviewQuery.data.totals.pending_events}</span>
              {dsOverviewQuery.data && (
                <>
                  <span>· Doc. Soporte: {dsOverviewQuery.data.totals.support_documents}</span>
                  <span>Notas ajuste: {dsOverviewQuery.data.totals.adjustment_notes}</span>
                </>
              )}
            </div>
          )}
        </div>
      </section>

      <Modal
        open={Boolean(selectedId)}
        onClose={() => setSelectedId("")}
        title={detailQuery.data ? `Habilitación DIAN · ${detailQuery.data.company_name}` : "Estado DIAN"}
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
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] px-4 py-2 text-xs font-bold text-[#9B2C3F]"
                  >
                    <ShieldOff size={14} /> Revocar producción
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyAuth || !detailQuery.data.technical_ready}
                    onClick={() => handleAuthorize(detailQuery.data!.company_id, true)}
                    className={btnPrimary}
                  >
                    <ShieldCheck size={14} /> Autorizar producción comercial
                  </button>
                )}
              </div>
              <button type="button" onClick={() => setSelectedId("")} className={btnSecondary}>Cerrar</button>
            </div>
          )
        }
      >
        {detailQuery.isLoading || !detailQuery.data ? (
          <p className="py-8 text-center text-sm text-[#526E85]">Cargando checklist...</p>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              {detailQuery.data.steps.map((s) => (
                <div key={s.key} className="flex items-start gap-2.5 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3 text-xs">
                  {s.status === "done" ? (
                    <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#178C68]" />
                  ) : (
                    <ShieldAlert size={16} className="mt-0.5 shrink-0 text-[#946200]" />
                  )}
                  <div>
                    <p className="font-bold text-[#102F4B]">{s.number}. {s.title}</p>
                    <p className="text-[#526E85]">{s.detail}</p>
                  </div>
                </div>
              ))}
            </div>
            {detailQuery.data.missing_requirements.length > 0 && (
              <div className="rounded-xl border border-[#F5D487] bg-[#FFF8E6] p-3 text-xs text-[#946200]">
                <p className="font-bold">Requisitos pendientes para producción:</p>
                <ul className="mt-1 space-y-0.5">
                  {detailQuery.data.missing_requirements.map((m, idx) => (
                    <li key={idx}>• {m}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Revisiones fiscales pendientes */}
      <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-[#102F4B]">Revisiones fiscales pendientes</h3>
            <p className="text-xs text-[#526E85]">Solicitudes de revisión técnica registradas por Smart Recovery.</p>
          </div>
          <span className="rounded-full bg-[#F4F9FD] px-2.5 py-0.5 text-xs font-bold text-[#246FC1]">
            {(reviewsQuery.data?.results || []).length}
          </span>
        </div>

        {(reviewsQuery.data?.results || []).length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D9ECFA] p-4 text-center text-xs text-[#6C8398]">
            No hay solicitudes de revisión fiscal registradas.
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label="Solicitudes de revisión fiscal"
            className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#246FC1]"
          >
            <table className="w-full divide-y divide-[#EEF6FC] text-xs">
              <thead className="bg-[#F8FCFF] text-left font-semibold uppercase text-[#5B7690]">
                <tr>
                  <th className="px-3 py-2">Referencia</th>
                  <th className="px-3 py-2">Empresa</th>
                  <th className="px-3 py-2">Documento</th>
                  <th className="px-3 py-2">Problema</th>
                  <th className="px-3 py-2">Prioridad</th>
                  <th className="px-3 py-2">Responsable</th>
                  <th className="px-3 py-2">Estado</th>
                  <th className="px-3 py-2 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF6FC]">
                {(reviewsQuery.data?.results || []).map((rev) => (
                  <tr key={rev.id}>
                    <td className="px-3 py-2 font-bold text-[#0F2942] whitespace-nowrap">{rev.reference}</td>
                    <td className="px-3 py-2 text-[#2B465E]">{rev.company_name}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {rev.document_number} · {rev.document_kind_label}
                    </td>
                    <td className="px-3 py-2 text-[#39566F]">{rev.problem_code}</td>
                    <td className="px-3 py-2">{rev.priority_label}</td>
                    <td className="px-3 py-2">{rev.assigned_to_name || "Sin asignar"}</td>
                    <td className="px-3 py-2 whitespace-nowrap font-semibold text-[#246FC1]">{rev.status_label}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setReviewNotes("");
                          setSelectedReview(rev);
                        }}
                        className={btnSecondary}
                      >
                        <Eye size={13} />
                        Revisar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={Boolean(selectedReview)}
        onClose={() => setSelectedReview(null)}
        title={`Revisión fiscal · ${selectedReview?.reference || ""}`}
        size="md"
      >
        {selectedReview && (
          <div className="space-y-3 text-xs text-[#102F4B]">
            <div className="rounded-xl bg-[#F8FCFF] p-3 space-y-1">
              <div><strong>Empresa:</strong> {selectedReview.company_name} ({selectedReview.environment})</div>
              <div><strong>Documento:</strong> {selectedReview.document_number} ({selectedReview.document_kind_label})</div>
              <div><strong>Estado:</strong> {selectedReview.status_label}</div>
              <div><strong>Motivo:</strong> {selectedReview.reason}</div>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[#39566F]">Observaciones de resolución / información requerida</label>
              <textarea
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                rows={3}
                className="w-full rounded-xl border border-[#D9ECFA] p-2.5 text-xs text-[#102F4B]"
                placeholder="Describe el hallazgo técnico o la acción ejecutada..."
              />
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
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
