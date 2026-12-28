import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  FileCheck2,
  Inbox,
  Mail,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Upload,
} from "lucide-react";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { RadianDocumentDetailModal } from "@/components/radian/RadianDocumentDetailModal";
import { RadianEventModal } from "@/components/radian/RadianEventModal";
import { RadianImportModal } from "@/components/radian/RadianImportModal";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { radianApi, type RadianDocument } from "@/services/radianApi";

const STATE_BADGES: Record<string, { label: string; cls: string }> = {
  pending_030: { label: "Pendiente acuse (030)", cls: "bg-[#FFF8E6] text-[#946200] border-[#F5D487]" },
  acked_030: { label: "Acusada (030)", cls: "bg-[#EAF4FE] text-[#1D74C5] border-[#BBDDFB]" },
  received_032: { label: "Bien recibido (032)", cls: "bg-[#EAF4FE] text-[#1D74C5] border-[#BBDDFB]" },
  accepted_033: { label: "Aceptada (033)", cls: "bg-[#EBFBF5] text-[#178C68] border-[#B7EBDC]" },
  tacit_accepted_034: { label: "Aceptación tácita (034)", cls: "bg-[#EBFBF5] text-[#178C68] border-[#B7EBDC]" },
  claimed_031: { label: "Con reclamo (031)", cls: "bg-[#FFF5F6] text-[#9B2C3F] border-[#F5C6CD]" },
  not_applicable: { label: "No aplica (Contado/Nota)", cls: "bg-[#F3F6FA] text-[#526E85] border-[#D9E2EC]" },
  requires_attention: { label: "Requiere atención", cls: "bg-[#FFF5F6] text-[#9B2C3F] border-[#F5C6CD]" },
};

export default function RadianPage({ companyIdOverride }: { companyIdOverride?: string } = {}) {
  const outletCtx = useOutletContext<{ portal?: PortalContextData } | undefined>();
  const companyId = companyIdOverride || outletCtx?.portal?.active_company?.id || "";
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<"received" | "issued" | "mailbox" | "history">("received");
  const [search, setSearch] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [detailDocId, setDetailDocId] = useState<string | null>(null);
  const [eventModal, setEventModal] = useState<{
    doc: RadianDocument | null;
    code: "030" | "031" | "032" | "033" | "034";
  } | null>(null);

  const summaryQuery = useQuery({
    queryKey: ["radian-summary", companyId],
    enabled: Boolean(companyId),
    queryFn: () => radianApi.getSummary(companyId),
  });

  const configQuery = useQuery({
    queryKey: ["radian-config", companyId],
    enabled: Boolean(companyId),
    queryFn: () => radianApi.getConfig(companyId, false),
  });

  const docsQuery = useQuery({
    queryKey: ["radian-documents", companyId, tab, stateFilter, search],
    enabled: Boolean(companyId && (tab === "received" || tab === "issued")),
    queryFn: () =>
      radianApi.listDocuments(companyId, {
        direction: tab === "issued" ? "issued" : "received",
        state: stateFilter || undefined,
        query: search || undefined,
      }),
  });

  const mailboxQuery = useQuery({
    queryKey: ["radian-mailbox", companyId, search],
    enabled: Boolean(companyId && tab === "mailbox"),
    queryFn: () => radianApi.listMailbox(companyId, { query: search || undefined }),
  });

  const historyQuery = useQuery({
    queryKey: ["radian-import-history", companyId],
    enabled: Boolean(companyId && tab === "history"),
    queryFn: () => radianApi.getImportHistory(companyId),
  });

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["radian-summary", companyId] }),
      queryClient.invalidateQueries({ queryKey: ["radian-documents", companyId] }),
      queryClient.invalidateQueries({ queryKey: ["radian-mailbox", companyId] }),
      queryClient.invalidateQueries({ queryKey: ["radian-import-history", companyId] }),
    ]);
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      if (tab === "mailbox") {
        await radianApi.syncMailbox(companyId);
      } else {
        await radianApi.syncDocuments(companyId, tab === "issued" ? "issued" : "all");
      }
      await refreshAll();
      inventoryToast.success("Sincronización RADIAN completada.");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      inventoryToast.error(msg || "No se pudo sincronizar el estado fiscal.");
    } finally {
      setSyncing(false);
    }
  };

  const handleBulkAck = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await radianApi.sendBulkAck(companyId, selectedIds.slice(0, 50));
      inventoryToast.success(res?.message || "Acuses 030 enviados en bloque.");
      setSelectedIds([]);
      await refreshAll();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      inventoryToast.error(msg || "No fue posible enviar el acuse en bloque.");
    } finally {
      setBulkBusy(false);
    }
  };

  const kpis = summaryQuery.data?.kpis;
  const cfg = summaryQuery.data?.config;
  const people = configQuery.data?.people || [];
  const docs = docsQuery.data || [];

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF4FE] text-[#1D74C5]">
            <FileCheck2 size={22} />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-[#102F4B]">RADIAN</h1>
            <p className="text-xs text-[#526E85]">
              Recepción electrónica, acuses, recibo de bienes, aceptación y seguimiento de facturas a crédito.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={handleSyncNow}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE4F5] bg-white px-3.5 py-2 text-xs font-bold text-[#102F4B] hover:bg-[#F3F8FD] disabled:opacity-60"
          >
            <RefreshCw size={14} className={syncing ? "animate-spin" : ""} /> Sincronizar
          </button>
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white hover:bg-[#155FA3]"
          >
            <Upload size={14} /> Importar CUFE / Excel
          </button>
        </div>
      </header>

      {cfg?.last_plan_status === "reception_not_in_plan" && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#F5D487] bg-[#FFF8E6] p-3.5 text-xs text-[#946200]">
          <ShieldAlert size={16} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-bold">Plan del proveedor sin módulo de recepción</p>
            <p>{cfg.last_plan_message}</p>
          </div>
        </div>
      )}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#526E85]">Recibidas</p>
          <p className="mt-1 text-2xl font-extrabold text-[#102F4B]">{kpis?.received_total ?? 0}</p>
          <p className="mt-0.5 text-[11px] text-[#526E85]">Facturas de proveedores</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#526E85]">Por gestionar</p>
          <p className="mt-1 text-2xl font-extrabold text-[#1D74C5]">{kpis?.pending_management ?? 0}</p>
          <p className="mt-0.5 text-[11px] text-[#526E85]">Pendientes de 030 / 032 / 033</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#526E85]">Aceptadas</p>
          <p className="mt-1 text-2xl font-extrabold text-[#178C68]">{kpis?.accepted_total ?? 0}</p>
          <p className="mt-0.5 text-[11px] text-[#526E85]">Expresa (033) o tácita (034)</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#526E85]">Requieren atención</p>
          <p className="mt-1 text-2xl font-extrabold text-[#9B2C3F]">{kpis?.requires_attention ?? 0}</p>
          <p className="mt-0.5 text-[11px] text-[#526E85]">
            {kpis?.expiring_deadlines ? `${kpis.expiring_deadlines} plazos por vencer` : "Reclamos o incidencias"}
          </p>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D9ECFA] bg-white p-2">
        <div className="flex flex-wrap gap-1">
          {[
            { id: "received", label: "Recibidos" },
            { id: "issued", label: "Emitidos" },
            { id: "mailbox", label: "Buzón" },
            { id: "history", label: "Historial" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id as typeof tab);
                setSelectedIds([]);
              }}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                tab === item.id ? "bg-[#102F4B] text-white" : "text-[#526E85] hover:bg-[#F3F8FD]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {(tab === "received" || tab === "issued" || tab === "mailbox") && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7B96AD]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar folio, NIT, proveedor o CUFE..."
                className="w-60 rounded-xl border border-[#CFE4F5] py-1.5 pl-8 pr-3 text-xs text-[#102F4B]"
              />
            </div>
            {tab !== "mailbox" && (
              <select
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
                className="rounded-xl border border-[#CFE4F5] bg-white px-3 py-1.5 text-xs text-[#102F4B]"
              >
                <option value="">Todos los estados</option>
                <option value="pending_030">Pendiente acuse (030)</option>
                <option value="acked_030">Acusada (030)</option>
                <option value="received_032">Bien recibido (032)</option>
                <option value="accepted_033">Aceptada (033)</option>
                <option value="tacit_accepted_034">Aceptación tácita (034)</option>
                <option value="claimed_031">Con reclamo (031)</option>
                <option value="requires_attention">Requiere atención</option>
              </select>
            )}
          </div>
        )}
      </div>

      {tab === "received" && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#BBDDFB] bg-[#EAF4FE] px-4 py-2.5 text-xs">
          <span className="font-bold text-[#102F4B]">{selectedIds.length} documento(s) seleccionados</span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await radianApi.exportDocumentsZip(companyId, selectedIds);
                  inventoryToast.success(res.export_id ? `Exportación ZIP iniciada (${res.export_id}).` : "Exportación ZIP solicitada.");
                } catch {
                  inventoryToast.error("No se pudo iniciar la exportación ZIP en RADIAN.");
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE4F5] bg-white px-3.5 py-1.5 text-xs font-bold text-[#102F4B]"
            >
              Exportar ZIP
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={handleBulkAck}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-60"
            >
              <Send size={13} /> {bulkBusy ? "Enviando..." : "Enviar acuse 030 en bloque"}
            </button>
          </div>
        </div>
      )}

      {(tab === "received" || tab === "issued") && (
        <section className="rounded-2xl border border-[#D9ECFA] bg-white">
          {docsQuery.isLoading ? (
            <p className="py-12 text-center text-xs text-[#526E85]">Cargando documentos RADIAN...</p>
          ) : docs.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#526E85]">
              No hay documentos en esta vista. Usa <strong>Sincronizar</strong> o <strong>Importar CUFE / Excel</strong>.
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto xl:block">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E4F0FA] bg-[#F8FCFF] text-[11px] font-bold uppercase text-[#526E85]">
                    <tr>
                      {tab === "received" && <th className="px-3 py-3 w-8" />}
                      <th className="px-4 py-3">Documento</th>
                      <th className="px-4 py-3">{tab === "received" ? "Emisor" : "Adquiriente"}</th>
                      <th className="px-4 py-3">Fecha</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3">Estado RADIAN</th>
                      <th className="px-4 py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFF6FC]">
                    {docs.map((doc) => {
                      const badge = STATE_BADGES[doc.radian_state] || STATE_BADGES.pending_030;
                      const nextCode = doc.available_actions?.allowed?.[0];
                      return (
                        <tr key={doc.id} className="hover:bg-[#F8FCFF]">
                          {tab === "received" && (
                            <td className="px-3 py-3">
                              {doc.matias_reception_id && doc.radian_state === "pending_030" && (
                                <input
                                  type="checkbox"
                                  checked={selectedIds.includes(doc.id)}
                                  onChange={() => toggleSelect(doc.id)}
                                />
                              )}
                            </td>
                          )}
                          <td className="px-4 py-3">
                            <p className="font-bold text-[#102F4B]">{doc.folio || "Sin folio"}</p>
                            <p className="font-mono text-[10px] text-[#7B96AD]">{doc.cufe_cude.slice(0, 18)}...</p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#102F4B]">
                              {tab === "received" ? doc.issuer_name || "Proveedor" : doc.receiver_name || "Cliente"}
                            </p>
                            <p className="text-[11px] text-[#526E85]">
                              NIT {tab === "received" ? doc.issuer_nit : doc.receiver_nit}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-[#526E85]">{doc.issue_date || "—"}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-[#102F4B]">
                            $ {Number(doc.total_amount || 0).toLocaleString("es-CO")}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {nextCode && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEventModal({
                                      doc,
                                      code: nextCode as "030" | "031" | "032" | "033" | "034",
                                    })
                                  }
                                  className="rounded-lg bg-[#EAF4FE] px-2.5 py-1 text-[11px] font-bold text-[#1D74C5] hover:bg-[#DCEDFD]"
                                >
                                  Emitir {nextCode}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setDetailDocId(doc.id)}
                                className="rounded-lg border border-[#CFE4F5] bg-white p-1.5 text-[#102F4B] hover:bg-[#F3F8FD]"
                                title="Ver detalle"
                              >
                                <Eye size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-3 p-3 xl:hidden">
                {docs.map((doc) => {
                  const badge = STATE_BADGES[doc.radian_state] || STATE_BADGES.pending_030;
                  const nextCode = doc.available_actions?.allowed?.[0];
                  return (
                    <div key={doc.id} className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold text-[#102F4B]">{doc.folio || "Sin folio"}</p>
                          <p className="text-[11px] text-[#526E85]">
                            {tab === "received" ? doc.issuer_name : doc.receiver_name}
                          </p>
                        </div>
                        <span className="whitespace-nowrap text-sm font-extrabold text-[#102F4B]">
                          $ {Number(doc.total_amount || 0).toLocaleString("es-CO")}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {nextCode && (
                            <button
                              type="button"
                              onClick={() =>
                                setEventModal({
                                  doc,
                                  code: nextCode as "030" | "031" | "032" | "033" | "034",
                                })
                              }
                              className="rounded-lg bg-[#1D74C5] px-2.5 py-1 text-[11px] font-bold text-white"
                            >
                              Emitir {nextCode}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDetailDocId(doc.id)}
                            className="rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1 text-[11px] font-bold text-[#102F4B]"
                          >
                            Ver
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {tab === "mailbox" && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <div className="flex items-center gap-2.5">
              <Mail size={18} className="text-[#1D74C5]" />
              <div>
                <p className="text-xs font-extrabold text-[#102F4B]">
                  {mailboxQuery.data?.address || cfg?.mailbox_address || "Buzón pendiente de activación"}
                </p>
                <p className="text-[11px] text-[#526E85]">
                  Entrega automática a esta dirección para recepción de XML/ZIP de proveedores.
                </p>
              </div>
            </div>
            {(mailboxQuery.data?.address || cfg?.mailbox_address) && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(mailboxQuery.data?.address || cfg?.mailbox_address || "");
                  inventoryToast.success("Buzón copiado.");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE4F5] px-3 py-1.5 text-xs font-bold text-[#102F4B]"
              >
                <Copy size={13} /> Copiar dirección
              </button>
            )}
          </div>

          <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
            {mailboxQuery.isLoading ? (
              <p className="py-8 text-center text-xs text-[#526E85]">Cargando bandeja...</p>
            ) : (mailboxQuery.data?.results || []).length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-center text-xs text-[#526E85]">
                <Inbox size={26} className="text-[#7B96AD]" />
                <p>No hay correos en el buzón todavía.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {mailboxQuery.data!.results.map((msg) => (
                  <div
                    key={msg.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#102F4B]">{msg.subject || "Sin asunto"}</p>
                      <p className="text-[11px] text-[#526E85]">
                        De: {msg.from_email} · {msg.status}
                        {msg.document_folio ? ` · Doc ${msg.document_folio}` : ""}
                      </p>
                      {msg.error_message && <p className="mt-0.5 text-[11px] text-[#9B2C3F]">{msg.error_message}</p>}
                    </div>
                    {msg.can_retry && (
                      <button
                        type="button"
                        onClick={async () => {
                          await radianApi.retryMailboxMessage(companyId, msg.matias_message_id);
                          await mailboxQuery.refetch();
                          inventoryToast.success("Correo reencolado.");
                        }}
                        className="rounded-lg bg-[#1D74C5] px-3 py-1.5 text-[11px] font-bold text-white"
                      >
                        Reintentar
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {tab === "history" && (
        <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          {historyQuery.isLoading ? (
            <p className="py-8 text-center text-xs text-[#526E85]">Cargando historial de importaciones...</p>
          ) : ((historyQuery.data as Array<{
              id: string;
              import_type: string;
              status: string;
              total_rows: number;
              queued_count: number;
              skipped_count: number;
              cash_count: number;
              created_at: string;
            }>) || []).length === 0 ? (
            <p className="py-8 text-center text-xs text-[#526E85]">Aún no hay importaciones registradas.</p>
          ) : (
            <div className="space-y-2">
              {(
                historyQuery.data as Array<{
                  id: string;
                  import_type: string;
                  status: string;
                  total_rows: number;
                  queued_count: number;
                  skipped_count: number;
                  cash_count: number;
                  created_at: string;
                }>
              ).map((job) => (
                <div
                  key={job.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3 text-xs"
                >
                  <div className="flex items-center gap-2">
                    {job.status === "completed" ? (
                      <CheckCircle2 size={15} className="text-[#178C68]" />
                    ) : (
                      <Clock size={15} className="text-[#946200]" />
                    )}
                    <div>
                      <p className="font-bold text-[#102F4B]">Importación {job.import_type.toUpperCase()}</p>
                      <p className="text-[11px] text-[#526E85]">
                        Encolados: {job.queued_count} · Contado: {job.cash_count} · Omitidos: {job.skipped_count}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] text-[#526E85]">
                    {new Date(job.created_at).toLocaleString("es-CO")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <RadianImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        companyId={companyId}
        people={people}
        onImported={refreshAll}
      />

      <RadianDocumentDetailModal
        open={Boolean(detailDocId)}
        onClose={() => setDetailDocId(null)}
        companyId={companyId}
        documentId={detailDocId}
        onTriggerEvent={(doc, code) => setEventModal({ doc, code })}
        onChanged={refreshAll}
      />

      <RadianEventModal
        open={Boolean(eventModal)}
        onClose={() => setEventModal(null)}
        companyId={companyId}
        document={eventModal?.doc || null}
        eventCode={eventModal?.code || "030"}
        people={people}
        onSent={refreshAll}
      />
    </div>
  );
}
