import { useEffect, useState } from "react";
import { useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, FileArchive, FilePenLine, Mail, Pencil, Plus, RefreshCw, Search, Send, Settings } from "lucide-react";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { Modal } from "@/components/ui/Modal";
import { formatMoneyCOP } from "@/pages/portal/billing/money";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { supportDocsApi, type SupportAdjustmentNote } from "@/services/supportDocsApi";
import {
  canEditSupportRecord,
  canReconcileSupportRecord,
  canRetryEmitSupportRecord,
  getSupportDocStatus,
  isResolutionMissingError,
} from "@/utils/supportDocsState";
import { classifyFiscalRequestError, resolveFiscalFeedback } from "@/utils/fiscalFeedback";

export default function AdjustmentNotesPage() {
  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const sourceParamId = searchParams.get("source_id") || "";
  const companyId = portal?.active_company?.id || "";
  const allowSimulated = false;
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [sourceDocId, setSourceDocId] = useState("");
  const [correctionType, setCorrectionType] = useState<"full_cancellation" | "partial_adjustment" | "supplier_correction">(
    "full_cancellation"
  );
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [resolutionAlert, setResolutionAlert] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [scopeFilter, setScopeFilter] = useState<"all" | "real" | "simulated">("all");

  const configQuery = useQuery({
    queryKey: ["ds-config", companyId],
    enabled: Boolean(companyId),
    staleTime: 60_000,
    queryFn: () => supportDocsApi.getConfig(companyId, false),
  });

  const notesQuery = useQuery({
    queryKey: ["ds-adjustment-notes", companyId, scopeFilter],
    enabled: Boolean(companyId),
    queryFn: () => supportDocsApi.listAdjustmentNotesWithKpis(companyId, { scope: scopeFilter }),
  });

  const validatedDocsQuery = useQuery({
    queryKey: ["ds-validated-for-na", companyId],
    enabled: Boolean(companyId && (createOpen || sourceParamId)),
    queryFn: () => supportDocsApi.listDocuments(companyId, { status: "validated", scope: "real" }),
  });

  const preloadedSourceQuery = useQuery({
    queryKey: ["support-document-detail", companyId, sourceDocId || sourceParamId],
    enabled: Boolean(companyId && createOpen && (sourceDocId || sourceParamId)),
    queryFn: () => supportDocsApi.getDetail(companyId, sourceDocId || sourceParamId),
  });

  useEffect(() => {
    if (!sourceParamId) return;
    setEditingNoteId(null);
    setSourceDocId(sourceParamId);
    setResolutionAlert("");
    setCreateOpen(true);
  }, [sourceParamId]);

  const showFiscalFeedback = (feedback: ReturnType<typeof resolveFiscalFeedback>) => {
    inventoryToast[feedback.toastType](feedback.title, feedback.description);
  };

  const refreshNotes = async () => {
    await queryClient.invalidateQueries({ queryKey: ["ds-adjustment-notes", companyId] });
    await queryClient.invalidateQueries({ queryKey: ["support-documents", companyId] });
  };

  const openEditNote = (note: SupportAdjustmentNote) => {
    setEditingNoteId(note.id);
    setSourceDocId(note.source_document_id);
    setCorrectionType(note.correction_type);
    setDescription(note.discrepancy_description || "");
    setResolutionAlert("");
    setCreateOpen(true);
  };

  const handleSaveAndEmit = async () => {
    if ((!editingNoteId && !sourceDocId) || !description.trim()) {
      inventoryToast.error("Selecciona el Documento Soporte original y escribe el motivo.");
      return;
    }
    setSaving(true);
    setResolutionAlert("");
    try {
      const note = editingNoteId
        ? await supportDocsApi.updateAdjustmentNote(companyId, editingNoteId, {
            correction_type: correctionType,
            discrepancy_response_id: "11",
            discrepancy_description: description.trim(),
          })
        : await supportDocsApi.createAdjustmentNote(companyId, {
            source_document_id: sourceDocId,
            correction_type: correctionType,
            discrepancy_response_id: "11",
            discrepancy_description: description.trim(),
          });
      const emitted = await supportDocsApi.emitAdjustmentNote(companyId, note.id, allowSimulated);
      const feedback = resolveFiscalFeedback(emitted, {
        label: "Nota de Ajuste",
        operation: editingNoteId ? "retry" : "emit",
        edited: Boolean(editingNoteId),
      });
      showFiscalFeedback(feedback);
      await refreshNotes();
      if (feedback.shouldCloseModal) {
        setCreateOpen(false);
        setEditingNoteId(null);
        setDescription("");
        if (sourceParamId) {
          const next = new URLSearchParams(searchParams);
          next.delete("source_id");
          setSearchParams(next, { replace: true });
        }
      } else {
        setEditingNoteId(note.id);
      }
    } catch (err: unknown) {
      const info = classifyFiscalRequestError(err, "No se pudo emitir la Nota de Ajuste.");
      if (isResolutionMissingError(info.code, info.message)) {
        setResolutionAlert(info.message || "Configura o sincroniza una resolución activa para Notas de Ajuste (tipo 15).");
      }
      if (info.isNetworkError) {
        inventoryToast.warning(info.title, info.message);
      } else {
        inventoryToast.error(info.message);
      }
      await refreshNotes();
    } finally {
      setSaving(false);
    }
  };

  const handleRetryNote = async (noteId: string) => {
    setRetryingId(noteId);
    setResolutionAlert("");
    try {
      const emitted = await supportDocsApi.emitAdjustmentNote(companyId, noteId, allowSimulated);
      await refreshNotes();
      showFiscalFeedback(
        resolveFiscalFeedback(emitted, {
          label: "Nota de Ajuste",
          operation: "retry",
        })
      );
    } catch (err: unknown) {
      const info = classifyFiscalRequestError(err, "No se pudo reintentar la Nota de Ajuste.");
      if (isResolutionMissingError(info.code, info.message)) {
        setResolutionAlert(info.message || "Falta una resolución activa para Notas de Ajuste (tipo 15).");
      }
      if (info.isNetworkError) {
        inventoryToast.warning(info.title, info.message);
      } else {
        inventoryToast.error(info.message);
      }
      await refreshNotes();
    } finally {
      setRetryingId(null);
    }
  };

  const handleReconcileNote = async (noteId: string) => {
    setRetryingId(noteId);
    try {
      const reconciled = await supportDocsApi.reconcileAdjustmentNote(companyId, noteId);
      await refreshNotes();
      showFiscalFeedback(
        resolveFiscalFeedback(reconciled, {
          label: "Nota de Ajuste",
          operation: "reconcile",
        })
      );
    } catch (err: unknown) {
      const info = classifyFiscalRequestError(err, "No se pudo conciliar la Nota de Ajuste.");
      if (info.isNetworkError) {
        inventoryToast.warning(info.title, info.message);
      } else {
        inventoryToast.error(info.message);
      }
    } finally {
      setRetryingId(null);
    }
  };

  const naMissingResolution = configQuery.data && !configQuery.data.readiness.na_numbering_active;

  const notesKpis = notesQuery.data?.kpis;
  const notes = (notesQuery.data?.results || []).filter((n) => {
    const q = searchTerm.trim().toLowerCase();
    const matchesQ =
      !q ||
      (n.fiscal_number || "").toLowerCase().includes(q) ||
      (n.internal_reference || "").toLowerCase().includes(q) ||
      (n.source_fiscal_number || "").toLowerCase().includes(q) ||
      (n.supplier_name || "").toLowerCase().includes(q) ||
      (n.discrepancy_description || "").toLowerCase().includes(q);
    const matchesStatus = !statusFilter || n.status === statusFilter;
    return matchesQ && matchesStatus;
  });
  const validDocs = (validatedDocsQuery.data?.results || []).filter(
    (d) => d.commercial_status !== "cancelled" && !d.is_simulated && Boolean(d.fiscal_number)
  );
  const selectedSourceDoc =
    preloadedSourceQuery.data?.document || validDocs.find((d) => d.id === sourceDocId) || null;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF4FE] text-[#1D74C5]">
            <FilePenLine size={22} />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-[#102F4B]">Notas de ajuste</h1>
            <p className="text-xs text-[#526E85]">Anulaciones y correcciones referenciadas a Documentos Soporte validados (CUDS).</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingNoteId(null);
            setDescription("");
            setResolutionAlert("");
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white hover:bg-[#155FA3]"
        >
          <Plus size={14} /> Nueva nota de ajuste
        </button>
      </header>

      {(naMissingResolution || resolutionAlert) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F5D487] bg-[#FFF8E6] px-4 py-3 text-xs text-[#946200]">
          <div className="flex items-start gap-2">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <p className="font-semibold">
              {resolutionAlert ||
                "No hay una resolución activa para Notas de Ajuste (tipo 15) sincronizada para este ambiente."}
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

      <section className="grid gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-3 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
          <input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por folio, ref. interna, DS de origen, proveedor o motivo..."
            className="w-full rounded-xl border border-[#CFE4F5] py-2 pl-8 pr-3 text-xs text-[#102F4B]"
          />
        </div>
        <select
          value={scopeFilter}
          onChange={(e) => setScopeFilter(e.target.value as "all" | "real" | "simulated")}
          className="rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]"
        >
          <option value="all">Reales y simuladas</option>
          <option value="real">Solo reales</option>
          <option value="simulated">Solo simuladas</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]"
        >
          <option value="">Todos los estados</option>
          <option value="validated">Validada</option>
          <option value="processing">Procesando</option>
          <option value="verifying">Verificando</option>
          <option value="rejected">Rechazada</option>
          <option value="draft">Borrador</option>
        </select>
      </section>

      {notesKpis && (
        <div className="flex flex-wrap gap-3 text-xs">
          <span className="rounded-xl border border-[#D9ECFA] bg-white px-3 py-1.5 font-bold text-[#102F4B]">
            Notas reales: {notesKpis.total_count}
          </span>
          {notesKpis.simulated_count > 0 && (
            <span className="rounded-xl border border-[#CBD5E1] bg-[#F1F5F9] px-3 py-1.5 font-bold text-[#475569]">
              Simuladas excluidas de cuota: {notesKpis.simulated_count}
            </span>
          )}
        </div>
      )}

      <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
        {notesQuery.isLoading ? (
          <p className="py-10 text-center text-xs text-[#526E85]">Cargando notas de ajuste...</p>
        ) : notes.length === 0 ? (
          <p className="py-10 text-center text-xs text-[#526E85]">No hay Notas de Ajuste registradas.</p>
        ) : (
          <div className="space-y-2">
            {notes.map((n) => {
              const st = getSupportDocStatus(n.status);
              return (
                <div key={n.id} className="space-y-2 rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-[#102F4B]">
                          {n.is_simulated ? (n.internal_reference || "Prueba") : (n.fiscal_number || n.prefix)} · Ref:{" "}
                          {n.source_fiscal_number || "Pendiente"}
                        </p>
                        {n.is_simulated && (
                          <span className="inline-flex rounded-full border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-bold text-[#475569]">
                            Simulado · sin validez fiscal
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#526E85]">
                        {n.supplier_name} · {n.discrepancy_description}
                        {!n.is_simulated && n.internal_reference ? ` · Ref. interna: ${n.internal_reference}` : ""}
                      </p>
                      {n.cuds && (
                        <p className="mt-0.5 break-all font-mono text-[10px] text-[#6C8398]">CUDS: {n.cuds}</p>
                      )}
                      {n.source_cuds && (
                        <p className="mt-0.5 break-all font-mono text-[10px] text-[#6C8398]">CUDS origen: {n.source_cuds}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="whitespace-nowrap font-bold text-[#102F4B]">
                        {formatMoneyCOP(n.total_fiscal)}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${st.pillClass}`}>
                        {st.label}
                      </span>
                      {canReconcileSupportRecord(n.status) && (
                        <button
                          type="button"
                          disabled={retryingId === n.id}
                          onClick={() => handleReconcileNote(n.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#F5D487] bg-[#FFF8E6] px-2.5 py-1 text-[11px] font-bold text-[#946200] disabled:opacity-50"
                        >
                          <RefreshCw size={12} /> Conciliar
                        </button>
                      )}
                      {canEditSupportRecord(n.status) && (
                        <button
                          type="button"
                          onClick={() => openEditNote(n)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1 text-[11px] font-bold text-[#102F4B]"
                        >
                          <Pencil size={12} /> Editar
                        </button>
                      )}
                      {canRetryEmitSupportRecord(n.status) && (
                        <button
                          type="button"
                          disabled={retryingId === n.id}
                          onClick={() => handleRetryNote(n.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#1D74C5] px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-50"
                        >
                          <Send size={12} /> {n.status === "rejected" ? "Reintentar" : "Emitir"}
                        </button>
                      )}
                      {n.status === "validated" && (
                        <>
                          <button
                            type="button"
                            onClick={() => supportDocsApi.downloadAdjustmentNoteZip(companyId, n.id, n.fiscal_number)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1 text-[11px] font-bold text-[#102F4B]"
                            title="Descargar ZIP"
                          >
                            <FileArchive size={12} /> ZIP
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const target = window.prompt("Correo de destino para la Nota de Ajuste:");
                              if (!target?.trim()) return;
                              await supportDocsApi.sendAdjustmentNoteEmail(companyId, n.id, target.trim());
                              inventoryToast.success("Nota de Ajuste enviada por correo.");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1 text-[11px] font-bold text-[#102F4B]"
                            title="Enviar por correo"
                          >
                            <Mail size={12} /> Correo
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  {n.historical_discrepancy && (
                    <div className="rounded-lg border border-[#F5D487] bg-[#FFF8E6] px-3 py-2 text-[11px] text-[#946200]">
                      <p className="font-bold">Inconsistencia histórica de referencia</p>
                      <p className="mt-0.5">{n.historical_discrepancy.message}</p>
                    </div>
                  )}
                  {n.last_error && (
                    <div className="rounded-lg border border-[#F5C6CD] bg-[#FFF5F6] px-3 py-2 text-[11px] text-[#9B2C3F]">
                      {n.last_error}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <Modal
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setEditingNoteId(null);
          if (sourceParamId) {
            const next = new URLSearchParams(searchParams);
            next.delete("source_id");
            setSearchParams(next, { replace: true });
          }
        }}
        title={editingNoteId ? "Editar y reintentar Nota de Ajuste" : "Nueva Nota de Ajuste a Documento Soporte"}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setCreateOpen(false);
                setEditingNoteId(null);
                if (sourceParamId) {
                  const next = new URLSearchParams(searchParams);
                  next.delete("source_id");
                  setSearchParams(next, { replace: true });
                }
              }}
              className="rounded-xl border border-[#CFE4F5] bg-white px-4 py-2 text-xs font-bold text-[#102F4B]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveAndEmit}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white"
            >
              <Send size={13} /> {editingNoteId ? "Guardar y reintentar" : "Emitir nota de ajuste"}
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          {!editingNoteId && (
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Documento Soporte original *</label>
            <select
              value={sourceDocId}
              onChange={(e) => setSourceDocId(e.target.value)}
              className="w-full rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]"
            >
              <option value="">Selecciona un documento validado...</option>
              {validDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fiscal_number} · {d.supplier_name} ($ {Number(d.total_fiscal).toLocaleString("es-CO")})
                </option>
              ))}
            </select>
          </div>
          )}
          {selectedSourceDoc && (
            <div className="rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3 text-xs space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-[#102F4B]">
                  {selectedSourceDoc.fiscal_number || "Sin folio"} · {selectedSourceDoc.supplier_name}
                </p>
                <span className="font-extrabold text-[#178C68]">
                  Saldo ajustable: {formatMoneyCOP(selectedSourceDoc.adjustable_balance || selectedSourceDoc.total_fiscal)}
                </span>
              </div>
              <p className="text-[11px] text-[#526E85]">
                Total original: {formatMoneyCOP(selectedSourceDoc.total_fiscal)} · Fecha: {selectedSourceDoc.operation_date}
              </p>
              {selectedSourceDoc.cuds && (
                <p className="break-all font-mono text-[10px] text-[#6C8398]">CUDS: {selectedSourceDoc.cuds}</p>
              )}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Tipo de ajuste</label>
            <select
              value={correctionType}
              onChange={(e) =>
                setCorrectionType(
                  e.target.value as "full_cancellation" | "partial_adjustment" | "supplier_correction"
                )
              }
              className="w-full rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]"
            >
              <option value="full_cancellation">Anulación total</option>
              <option value="supplier_correction">Corrección por proveedor incorrecto</option>
              <option value="partial_adjustment">Ajuste parcial</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Motivo DIAN de la nota *</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ej. Anulación porque el documento se generó con error en el valor o proveedor..."
              className="w-full rounded-xl border border-[#CFE4F5] p-3 text-xs text-[#102F4B]"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
