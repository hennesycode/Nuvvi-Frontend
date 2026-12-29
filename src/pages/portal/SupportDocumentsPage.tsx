import { useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Copy, Download, Eye, FileArchive, FilePenLine, FileText, Mail, Pencil, Plus, RefreshCw, Search, Send, Settings, ShieldAlert, Trash2 } from "lucide-react";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { Modal } from "@/components/ui/Modal";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { supportDocsApi, type SupportDocument } from "@/services/supportDocsApi";
import {
  canEditSupportRecord,
  canReconcileSupportRecord,
  canRetryEmitSupportRecord,
  getSupportDocStatus,
  isResolutionMissingError,
} from "@/utils/supportDocsState";
import { classifyFiscalRequestError, resolveFiscalFeedback } from "@/utils/fiscalFeedback";

const EMPTY_FORM = () => ({
  supplier_id: "",
  generation_mode: "individual" as "individual" | "weekly_accumulated",
  operation_date: new Date().toISOString().slice(0, 10),
  payment_method: "cash",
  description: "",
  quantity: "1",
  unit_price: "0",
  tax_percent: "0",
  rete_renta_percent: "0",
  notes: "",
});

export default function SupportDocumentsPage() {
  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const navigate = useNavigate();
  const companyId = portal?.active_company?.id || "";
  const allowSimulated = false;
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<"documents" | "weekly">("documents");
  const [statusFilter, setStatusFilter] = useState("");
  const [scopeFilter, setScopeFilter] = useState<"all" | "real" | "simulated">("all");
  const [query, setQuery] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [quickSupplierOpen, setQuickSupplierOpen] = useState(false);
  const [quickSupplier, setQuickSupplier] = useState({ dni: "", company_name: "", email: "", phone: "" });
  const [detailId, setDetailId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [resolutionAlert, setResolutionAlert] = useState<string>("");

  const [form, setForm] = useState(EMPTY_FORM);

  const configQuery = useQuery({
    queryKey: ["ds-config", companyId],
    enabled: Boolean(companyId),
    staleTime: 60_000,
    queryFn: () => supportDocsApi.getConfig(companyId, false),
  });

  const docsQuery = useQuery({
    queryKey: ["support-documents", companyId, statusFilter, scopeFilter, query],
    enabled: Boolean(companyId && tab === "documents"),
    queryFn: () =>
      supportDocsApi.listDocuments(companyId, {
        status: statusFilter || undefined,
        scope: scopeFilter,
        query: query || undefined,
      }),
  });

  const suppliersQuery = useQuery({
    queryKey: ["suppliers-select", companyId],
    enabled: Boolean(companyId),
    queryFn: () => supportDocsApi.listSuppliers(companyId, { obligation: "not_obligated" }),
  });

  const opsQuery = useQuery({
    queryKey: ["support-operations", companyId],
    enabled: Boolean(companyId && tab === "weekly"),
    queryFn: () => supportDocsApi.listOperations(companyId),
  });

  const detailQuery = useQuery({
    queryKey: ["support-document-detail", companyId, detailId],
    enabled: Boolean(companyId && detailId),
    queryFn: () => supportDocsApi.getDetail(companyId, detailId!),
  });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["support-documents", companyId] }),
      queryClient.invalidateQueries({ queryKey: ["support-operations", companyId] }),
      queryClient.invalidateQueries({ queryKey: ["support-document-detail", companyId] }),
    ]);
  };

  const openCreateModal = () => {
    setEditingDocId(null);
    setForm(EMPTY_FORM());
    setResolutionAlert("");
    setCreateOpen(true);
  };

  const openEditModal = (doc: SupportDocument) => {
    const firstLine = doc.lines?.[0];
    setEditingDocId(doc.id);
    setForm({
      supplier_id: doc.supplier_id,
      generation_mode: doc.generation_mode || "individual",
      operation_date: doc.operation_date || new Date().toISOString().slice(0, 10),
      payment_method: doc.payment_method || "cash",
      description: firstLine?.description || "",
      quantity: firstLine ? String(Number(firstLine.quantity)) : "1",
      unit_price: firstLine ? String(Number(firstLine.unit_price)) : "0",
      tax_percent:
        firstLine && Number(firstLine.line_extension_amount) > 0 && Number(firstLine.tax_amount) > 0
          ? String(Math.round((Number(firstLine.tax_amount) * 100) / Number(firstLine.line_extension_amount)))
          : "0",
      rete_renta_percent:
        firstLine && Number(firstLine.line_extension_amount) > 0 && Number(firstLine.retention_amount) > 0
          ? String(Math.round((Number(firstLine.retention_amount) * 100) / Number(firstLine.line_extension_amount)))
          : "0",
      notes: doc.notes || "",
    });
    setResolutionAlert("");
    setDetailId(null);
    setCreateOpen(true);
  };

  const showFiscalFeedback = (feedback: ReturnType<typeof resolveFiscalFeedback>) => {
    inventoryToast[feedback.toastType](feedback.title, feedback.description);
  };

  const handleSave = async (emitNow: boolean) => {
    if (!form.supplier_id || !form.description.trim()) {
      inventoryToast.error("Selecciona un proveedor no obligado y describe el concepto.");
      return;
    }
    setSaving(true);
    setResolutionAlert("");
    try {
      const retentions =
        Number(form.rete_renta_percent) > 0 ? [{ tax_id: "6", percent: form.rete_renta_percent }] : [];
      const payload = {
        supplier_id: form.supplier_id,
        generation_mode: form.generation_mode,
        operation_date: form.operation_date,
        payment_method: form.payment_method,
        notes: form.notes,
        lines: [
          {
            description: form.description,
            quantity: form.quantity,
            unit_price: form.unit_price,
            tax_percent: form.tax_percent,
            retentions,
          },
        ],
      };
      const saved = editingDocId
        ? await supportDocsApi.updateDraft(companyId, editingDocId, payload)
        : await supportDocsApi.createDraft(companyId, payload);
      if (emitNow) {
        const emitted = await supportDocsApi.emitDocument(companyId, saved.id, allowSimulated);
        const feedback = resolveFiscalFeedback(emitted, {
          label: "Documento Soporte",
          operation: editingDocId ? "retry" : "emit",
          edited: Boolean(editingDocId),
        });
        showFiscalFeedback(feedback);
        await refresh();
        if (feedback.shouldCloseModal) {
          setCreateOpen(false);
          setEditingDocId(null);
        } else {
          setEditingDocId(saved.id);
        }
      } else {
        inventoryToast.success(editingDocId ? "Cambios guardados en el mismo documento." : "Borrador guardado.");
        setCreateOpen(false);
        setEditingDocId(null);
        await refresh();
      }
    } catch (err: unknown) {
      const info = classifyFiscalRequestError(err, "No fue posible procesar el Documento Soporte.");
      if (isResolutionMissingError(info.code, info.message)) {
        setResolutionAlert(info.message || "Configura o sincroniza una resolución activa de Documento Soporte antes de emitir.");
      }
      if (info.isNetworkError) {
        inventoryToast.warning(info.title, info.message);
      } else {
        inventoryToast.error(info.message);
      }
      await refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleRetryEmit = async (docId: string) => {
    setRetryingId(docId);
    setResolutionAlert("");
    try {
      const emitted = await supportDocsApi.emitDocument(companyId, docId, allowSimulated);
      await refresh();
      if (detailId === docId) await detailQuery.refetch();
      const feedback = resolveFiscalFeedback(emitted, {
        label: "Documento Soporte",
        operation: "retry",
      });
      showFiscalFeedback(feedback);
    } catch (err: unknown) {
      const info = classifyFiscalRequestError(err, "No se pudo reintentar la emisión.");
      if (isResolutionMissingError(info.code, info.message)) {
        setResolutionAlert(info.message || "Falta una resolución activa de Documento Soporte.");
      }
      if (info.isNetworkError) {
        inventoryToast.warning(info.title, info.message);
      } else {
        inventoryToast.error(info.message);
      }
      await refresh();
    } finally {
      setRetryingId(null);
    }
  };

  const dsMissingResolution =
    configQuery.data && !configQuery.data.readiness.ds_numbering_active;

  const kpis = docsQuery.data?.kpis;
  const rows = docsQuery.data?.results || [];
  const suppliers = suppliersQuery.data?.results || [];
  const detailDoc = detailQuery.data?.document;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF4FE] text-[#1D74C5]">
            <FileText size={22} />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-[#102F4B]">Documento soporte</h1>
            <p className="text-xs text-[#526E85]">Gestiona las adquisiciones a proveedores no obligados a facturar.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white hover:bg-[#155FA3]"
        >
          <Plus size={14} /> Nuevo documento
        </button>
      </header>

      {(dsMissingResolution || resolutionAlert) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F5D487] bg-[#FFF8E6] px-4 py-3 text-xs text-[#946200]">
          <div className="flex items-start gap-2">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <p className="font-semibold">
              {resolutionAlert ||
                "No hay una resolución activa de Documento Soporte (tipo 11) sincronizada para este ambiente."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate("/app/configuracion?tab=dian")}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#946200] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#7A5000]"
          >
            <Settings size={12} /> Ir a configuración
          </button>
        </div>
      )}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#526E85]">Documentos reales</p>
          <p className="mt-1 text-2xl font-extrabold text-[#102F4B]">{kpis?.total_count ?? 0}</p>
          {(kpis?.simulated_count ?? 0) > 0 && (
            <p className="mt-1 text-[11px] font-semibold text-[#64748B]">
              {kpis?.simulated_count} simulado(s) excluido(s) de cuota
            </p>
          )}
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#526E85]">Valor total</p>
          <p className="mt-1 whitespace-nowrap text-2xl font-extrabold text-[#178C68]">
            $ {Number(kpis?.total_value || 0).toLocaleString("es-CO")}
          </p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#526E85]">Pendientes</p>
          <p className="mt-1 text-2xl font-extrabold text-[#946200]">{kpis?.pending_count ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#526E85]">Ajustados</p>
          <p className="mt-1 text-2xl font-extrabold text-[#1D74C5]">{kpis?.adjusted_count ?? 0}</p>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D9ECFA] bg-white p-2">
        <div className="flex gap-1">
          {[
            { id: "documents", label: "Documentos" },
            { id: "weekly", label: "Acumulado semanal" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as "documents" | "weekly")}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
                tab === item.id ? "bg-[#102F4B] text-white" : "text-[#526E85]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {tab === "documents" && (
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7B96AD]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar número, CUDS o proveedor..."
                className="w-56 rounded-xl border border-[#CFE4F5] py-1.5 pl-8 pr-3 text-xs text-[#102F4B]"
              />
            </div>
            <select
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value as "all" | "real" | "simulated")}
              className="rounded-xl border border-[#CFE4F5] bg-white px-3 py-1.5 text-xs text-[#102F4B]"
            >
              <option value="all">Reales y simulados</option>
              <option value="real">Solo reales</option>
              <option value="simulated">Solo simulados</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-[#CFE4F5] bg-white px-3 py-1.5 text-xs text-[#102F4B]"
            >
              <option value="">Todos los estados</option>
              <option value="validated">Validados</option>
              <option value="draft">Borradores</option>
              <option value="rejected">Rechazados</option>
            </select>
          </div>
        )}
      </div>

      {tab === "documents" && (
        <section className="rounded-2xl border border-[#D9ECFA] bg-white">
          {docsQuery.isLoading ? (
            <p className="py-12 text-center text-xs text-[#526E85]">Cargando documentos soporte...</p>
          ) : rows.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#526E85]">Aún no hay Documentos Soporte registrados.</p>
          ) : (
            <>
              <div className="hidden overflow-x-auto xl:block">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E4F0FA] bg-[#F8FCFF] text-[11px] font-bold uppercase text-[#526E85]">
                    <tr>
                      <th className="px-4 py-3">Número</th>
                      <th className="px-4 py-3">Proveedor</th>
                      <th className="px-4 py-3">Fecha op.</th>
                      <th className="px-4 py-3 text-right">Total fiscal</th>
                      <th className="px-4 py-3">Estado</th>
                      <th className="px-4 py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFF6FC]">
                    {rows.map((d) => {
                      const b = getSupportDocStatus(d.status);
                      return (
                        <tr key={d.id} className="hover:bg-[#F8FCFF]">
                          <td className="px-4 py-3">
                            <p className="font-bold text-[#102F4B]">
                              {d.is_simulated ? (d.internal_reference || "Prueba") : (d.fiscal_number || "Borrador")}
                            </p>
                            {d.is_simulated ? (
                              <span className="mt-0.5 inline-flex rounded-full border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-bold text-[#475569]">
                                Simulado · sin validez fiscal
                              </span>
                            ) : d.internal_reference ? (
                              <p className="text-[10px] text-[#6C8398]">Ref: {d.internal_reference}</p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#102F4B]">{d.supplier_name}</p>
                            <p className="text-[11px] text-[#526E85]">ID {d.supplier_dni}</p>
                          </td>
                          <td className="px-4 py-3 text-[#526E85]">{d.operation_date}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-[#102F4B]">
                            $ {Number(d.total_fiscal).toLocaleString("es-CO")}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${b.badgeClass}`}>
                              {b.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {canRetryEmitSupportRecord(d.status) && d.status === "rejected" && (
                                <button
                                  type="button"
                                  disabled={retryingId === d.id}
                                  onClick={() => handleRetryEmit(d.id)}
                                  title="Reintentar emisión del mismo documento"
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#1D74C5] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#155FA3] disabled:opacity-50"
                                >
                                  <RefreshCw size={12} /> Reintentar
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setDetailId(d.id)}
                                title="Ver detalle"
                                className="rounded-lg border border-[#CFE4F5] bg-white p-1.5 text-[#102F4B]"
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
                {rows.map((d) => {
                  const b = getSupportDocStatus(d.status);
                  return (
                    <div key={d.id} className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold text-[#102F4B]">
                            {d.is_simulated ? (d.internal_reference || "Prueba") : (d.fiscal_number || "Borrador")}
                          </p>
                          {d.is_simulated && (
                            <span className="mt-0.5 inline-flex rounded-full border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-bold text-[#475569]">
                              Simulado · sin validez fiscal
                            </span>
                          )}
                          <p className="text-[11px] text-[#526E85]">{d.supplier_name}</p>
                        </div>
                        <span className="whitespace-nowrap text-sm font-extrabold text-[#102F4B]">
                          $ {Number(d.total_fiscal).toLocaleString("es-CO")}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${b.badgeClass}`}>
                          {b.label}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {canRetryEmitSupportRecord(d.status) && d.status === "rejected" && (
                            <button
                              type="button"
                              disabled={retryingId === d.id}
                              onClick={() => handleRetryEmit(d.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#1D74C5] px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-50"
                            >
                              <RefreshCw size={11} /> Reintentar
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDetailId(d.id)}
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

      {tab === "weekly" && (
        <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4 space-y-3">
          <p className="text-xs text-[#526E85]">
            Operaciones individuales registradas para acumularse en un Documento Soporte semanal antes del último día hábil colombiano.
          </p>
          {(opsQuery.data || []).length === 0 ? (
            <p className="py-8 text-center text-xs text-[#526E85]">No hay operaciones semanales registradas.</p>
          ) : (
            <div className="space-y-2">
              {opsQuery.data!.map((op) => (
                <div key={op.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3 text-xs">
                  <div>
                    <p className="font-bold text-[#102F4B]">{op.description}</p>
                    <p className="text-[11px] text-[#526E85]">
                      {op.supplier_name} · Semana {op.fiscal_week} · Límite {op.deadline_date}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="whitespace-nowrap font-bold text-[#102F4B]">
                      $ {Number(op.total_amount).toLocaleString("es-CO")}
                    </span>
                    {op.status === "pending" && (
                      <button
                        type="button"
                        onClick={async () => {
                          await supportDocsApi.groupOperations(companyId, {
                            supplier_id: op.supplier_id,
                            fiscal_week: op.fiscal_week,
                          });
                          inventoryToast.success("Documento Soporte semanal generado como borrador.");
                          setTab("documents");
                          await refresh();
                        }}
                        className="rounded-lg bg-[#1D74C5] px-3 py-1 text-[11px] font-bold text-white"
                      >
                        Generar acumulado
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <Modal
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setEditingDocId(null);
        }}
        title={editingDocId ? "Editar y corregir Documento Soporte" : "Nuevo Documento Soporte"}
        size="lg"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setCreateOpen(false);
                setEditingDocId(null);
              }}
              className="rounded-xl border border-[#CFE4F5] bg-white px-4 py-2 text-xs font-bold text-[#102F4B]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(false)}
              className="rounded-xl border border-[#CFE4F5] bg-[#F8FCFF] px-4 py-2 text-xs font-bold text-[#102F4B]"
            >
              {editingDocId ? "Guardar cambios" : "Guardar borrador"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white"
            >
              <Send size={13} /> {editingDocId ? "Guardar y reintentar" : "Emitir"}
            </button>
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-[#102F4B]">Proveedor no obligado a facturar *</label>
              <button
                type="button"
                onClick={() => setQuickSupplierOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#CFE4F5] bg-[#F8FCFF] px-2.5 py-1 text-[11px] font-bold text-[#1D74C5] hover:bg-[#EAF4FD]"
              >
                <Plus size={12} /> Crear proveedor
              </button>
            </div>
            <select
              value={form.supplier_id}
              onChange={(e) => setForm((f) => ({ ...f, supplier_id: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]"
            >
              <option value="">Selecciona un proveedor...</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.company_name} ({s.dni})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Fecha de operación *</label>
            <input
              type="date"
              value={form.operation_date}
              onChange={(e) => setForm((f) => ({ ...f, operation_date: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Modalidad</label>
            <select
              value={form.generation_mode}
              onChange={(e) =>
                setForm((f) => ({ ...f, generation_mode: e.target.value as "individual" | "weekly_accumulated" }))
              }
              className="w-full rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]"
            >
              <option value="individual">Individual por operación</option>
              <option value="weekly_accumulated">Acumulado semanal</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Concepto / Servicio / Producto *</label>
            <input
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Cantidad</label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={form.quantity}
              onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Costo unitario *</label>
            <input
              type="number"
              min="0"
              step="1"
              value={form.unit_price}
              onChange={(e) => setForm((f) => ({ ...f, unit_price: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">IVA %</label>
            <input
              type="number"
              min="0"
              max="19"
              value={form.tax_percent}
              onChange={(e) => setForm((f) => ({ ...f, tax_percent: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">ReteRenta % (informativa)</label>
            <input
              type="number"
              min="0"
              step="0.5"
              value={form.rete_renta_percent}
              onChange={(e) => setForm((f) => ({ ...f, rete_renta_percent: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(detailId)}
        onClose={() => setDetailId(null)}
        title={
          detailDoc
            ? detailDoc.is_simulated
              ? `Documento Soporte Simulado ${detailDoc.internal_reference || ""}`
              : `Documento Soporte ${detailDoc.fiscal_number || "Borrador"}`
            : "Detalle Documento Soporte"
        }
        size="lg"
        footer={
          detailDoc ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                {detailDoc.status === "draft" && (
                  <button
                    type="button"
                    onClick={async () => {
                      await supportDocsApi.deleteDraft(companyId, detailDoc.id);
                      setDetailId(null);
                      await refresh();
                      inventoryToast.success("Borrador eliminado.");
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] px-3 py-2 text-xs font-bold text-[#9B2C3F]"
                  >
                    <Trash2 size={13} /> Eliminar
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await supportDocsApi.cloneDocument(companyId, detailDoc.id);
                    await refresh();
                    inventoryToast.success("Borrador clonado.");
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs font-bold text-[#102F4B]"
                >
                  <Copy size={13} /> Clonar
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {canReconcileSupportRecord(detailDoc.status) && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const reconciled = await supportDocsApi.reconcileDocument(companyId, detailDoc.id);
                        await refresh();
                        await detailQuery.refetch();
                        showFiscalFeedback(
                          resolveFiscalFeedback(reconciled, {
                            label: "Documento Soporte",
                            operation: "reconcile",
                          })
                        );
                      } catch (err: unknown) {
                        const info = classifyFiscalRequestError(err, "No se pudo conciliar el Documento Soporte.");
                        inventoryToast[info.isNetworkError ? "warning" : "error"](
                          info.isNetworkError ? info.title : info.message,
                          info.isNetworkError ? info.message : undefined
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#F5D487] bg-[#FFF8E6] px-3 py-2 text-xs font-bold text-[#946200]"
                  >
                    <RefreshCw size={13} /> Conciliar
                  </button>
                )}
                {canEditSupportRecord(detailDoc.status) && (
                  <button
                    type="button"
                    onClick={() => openEditModal(detailDoc)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#CFE4F5] bg-[#F8FCFF] px-3 py-2 text-xs font-bold text-[#102F4B]"
                  >
                    <Pencil size={13} /> Editar
                  </button>
                )}
                {canRetryEmitSupportRecord(detailDoc.status) && (
                  <button
                    type="button"
                    disabled={retryingId === detailDoc.id}
                    onClick={() => handleRetryEmit(detailDoc.id)}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                  >
                    <Send size={13} /> {detailDoc.status === "rejected" ? "Reintentar emisión" : "Emitir"}
                  </button>
                )}
                {(detailDoc.status === "rejected" || detailDoc.status === "verifying") && (
                  <button
                    type="button"
                    onClick={async () => {
                      await supportDocsApi.escalateDocument(companyId, detailDoc.id, detailDoc.last_error || "Revisión solicitada desde portal");
                      inventoryToast.success("Solicitud de revisión registrada.");
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] px-3 py-2 text-xs font-bold text-[#9B2C3F]"
                  >
                    <ShieldAlert size={13} /> Solicitar revisión
                  </button>
                )}
                {detailDoc.status === "validated" && (
                  <>
                    <button
                      type="button"
                      onClick={() => supportDocsApi.downloadZip(companyId, detailDoc.id, detailDoc.fiscal_number)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#CFE4F5] bg-[#F8FCFF] px-3 py-2 text-xs font-bold text-[#102F4B]"
                    >
                      <FileArchive size={13} /> Descargar ZIP
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const target = window.prompt("Correo de destino para enviar el Documento Soporte:");
                        if (!target?.trim()) return;
                        await supportDocsApi.sendEmail(companyId, detailDoc.id, target.trim());
                        inventoryToast.success("Documento Soporte enviado por correo.");
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#CFE4F5] bg-[#F8FCFF] px-3 py-2 text-xs font-bold text-[#102F4B]"
                    >
                      <Mail size={13} /> Enviar correo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDetailId(null);
                        navigate(`/app/compras/notas-ajuste?source_id=${detailDoc.id}`);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#1D74C5] px-3 py-2 text-xs font-bold text-white"
                    >
                      <FilePenLine size={13} /> Crear nota de ajuste
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setDetailId(null)}
                  className="rounded-xl border border-[#CFE4F5] px-4 py-2 text-xs font-bold text-[#102F4B]"
                >
                  Cerrar
                </button>
              </div>
            </div>
          ) : null
        }
      >
        {detailQuery.isLoading || !detailDoc ? (
          <p className="py-8 text-center text-xs text-[#526E85]">Cargando detalle...</p>
        ) : (
          <div className="space-y-3 text-xs">
            {detailDoc.is_simulated && (
              <div className="rounded-xl border border-[#CBD5E1] bg-[#F1F5F9] p-3 text-[#334155]">
                <p className="font-bold">Simulado · sin validez fiscal</p>
                <p className="mt-0.5 text-[11px]">
                  Este registro de prueba no consume cuota ni ocupa numeración fiscal real.
                  {detailDoc.internal_reference ? ` Referencia interna: ${detailDoc.internal_reference}.` : ""}
                </p>
              </div>
            )}
            {(detailDoc.last_error || detailQuery.data?.diagnosis?.status === "rejected" || detailQuery.data?.diagnosis?.status === "reconcile_pending") && (
              <div className="rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] p-3 text-[#9B2C3F]">
                <p className="font-bold">{detailQuery.data?.diagnosis?.title || "Detalle fiscal"}</p>
                <p className="mt-1 break-words text-[11px]">
                  {detailDoc.last_error || detailQuery.data?.diagnosis?.description}
                </p>
                {isResolutionMissingError(null, detailDoc.last_error) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDetailId(null);
                      navigate("/app/configuracion?tab=dian");
                    }}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#9B2C3F] px-3 py-1.5 text-[11px] font-bold text-white"
                  >
                    <Settings size={12} /> Ir a configuración
                  </button>
                )}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
                <p className="text-[11px] font-bold uppercase text-[#526E85]">Proveedor</p>
                <p className="mt-1 font-bold text-[#102F4B]">{detailDoc.supplier_name}</p>
                <p className="text-[11px] text-[#526E85]">ID {detailDoc.supplier_dni}</p>
              </div>
              <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
                <p className="text-[11px] font-bold uppercase text-[#526E85]">Total fiscal</p>
                <p className="mt-1 whitespace-nowrap font-extrabold text-[#102F4B]">
                  $ {Number(detailDoc.total_fiscal).toLocaleString("es-CO")}
                </p>
                <p className="text-[11px] text-[#526E85]">
                  Retenciones: $ {Number(detailDoc.retention_total).toLocaleString("es-CO")}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
                <p className="text-[11px] font-bold uppercase text-[#526E85]">CUDS</p>
                <p className="mt-1 break-all font-mono text-[10px] text-[#102F4B]">
                  {detailDoc.cuds || "Sin asignar"}
                </p>
              </div>
            </div>

            {detailDoc.files.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {detailDoc.files.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => supportDocsApi.downloadFile(companyId, f.id, f.file_name)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE4F5] bg-[#F8FCFF] px-3 py-1.5 font-bold text-[#102F4B]"
                  >
                    <Download size={12} /> {f.file_name}
                  </button>
                ))}
              </div>
            )}

            {(detailQuery.data?.adjustment_notes || []).length > 0 && (
              <div className="space-y-2 border-t border-[#E4F0FA] pt-3">
                <p className="text-[11px] font-bold uppercase text-[#526E85]">Notas de ajuste asociadas</p>
                {(detailQuery.data?.adjustment_notes || []).map((na) => (
                  <div key={na.id} className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-2.5">
                    <p className="font-bold text-[#102F4B]">
                      {na.is_simulated ? (na.internal_reference || "Prueba") : (na.fiscal_number || na.prefix)} ·{" "}
                      {na.discrepancy_description}
                    </p>
                    {na.is_simulated && (
                      <span className="mt-0.5 inline-flex rounded-full border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-bold text-[#475569]">
                        Simulado · sin validez fiscal
                      </span>
                    )}
                    {na.historical_discrepancy && (
                      <p className="mt-1 rounded-lg border border-[#F5D487] bg-[#FFF8E6] px-2.5 py-1.5 text-[11px] font-semibold text-[#946200]">
                        {na.historical_discrepancy.message}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={quickSupplierOpen}
        onClose={() => setQuickSupplierOpen(false)}
        title="Crear proveedor rápido"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setQuickSupplierOpen(false)}
              className="rounded-xl border border-[#CFE4F5] bg-white px-4 py-2 text-xs font-bold text-[#102F4B]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!quickSupplier.dni.trim() || !quickSupplier.company_name.trim()}
              onClick={async () => {
                const created = await supportDocsApi.createSupplier(companyId, {
                  ...quickSupplier,
                  invoicing_obligation: "not_obligated",
                  tax_residence: "resident",
                });
                await queryClient.invalidateQueries({ queryKey: ["suppliers-select", companyId] });
                await queryClient.invalidateQueries({ queryKey: ["suppliers", companyId] });
                setForm((f) => ({ ...f, supplier_id: created.id }));
                setQuickSupplier({ dni: "", company_name: "", email: "", phone: "" });
                setQuickSupplierOpen(false);
                inventoryToast.success("Proveedor creado y seleccionado.");
              }}
              className="rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              Guardar proveedor
            </button>
          </div>
        }
      >
        <div className="grid gap-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Identificación / NIT *</label>
            <input
              value={quickSupplier.dni}
              onChange={(e) => setQuickSupplier((s) => ({ ...s, dni: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Nombre o razón social *</label>
            <input
              value={quickSupplier.company_name}
              onChange={(e) => setQuickSupplier((s) => ({ ...s, company_name: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#102F4B]">Correo</label>
              <input
                type="email"
                value={quickSupplier.email}
                onChange={(e) => setQuickSupplier((s) => ({ ...s, email: e.target.value }))}
                className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#102F4B]">Teléfono</label>
              <input
                value={quickSupplier.phone}
                onChange={(e) => setQuickSupplier((s) => ({ ...s, phone: e.target.value }))}
                className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]"
              />
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
