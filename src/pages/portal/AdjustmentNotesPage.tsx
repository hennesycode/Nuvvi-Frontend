import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileArchive, FilePenLine, Mail, Plus, Search, Send } from "lucide-react";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { Modal } from "@/components/ui/Modal";
import { formatMoneyCOP } from "@/pages/portal/billing/money";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { supportDocsApi } from "@/services/supportDocsApi";

const NOTE_STATUS_LABELS: Record<string, { label: string; tone: string }> = {
  validated: { label: "Validada", tone: "bg-[#EBFBF5] text-[#178C68]" },
  rejected: { label: "Rechazada", tone: "bg-[#FFF5F6] text-[#9B2C3F]" },
  processing: { label: "Procesando", tone: "bg-[#EAF4FE] text-[#1D74C5]" },
  verifying: { label: "Verificando", tone: "bg-[#FFF8E6] text-[#946200]" },
  draft: { label: "Borrador", tone: "bg-[#F1F5F9] text-[#475569]" },
};

export default function AdjustmentNotesPage() {
  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const companyId = portal?.active_company?.id || "";
  const isSandbox = portal?.active_company?.environment === "sandbox";
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [sourceDocId, setSourceDocId] = useState("");
  const [correctionType, setCorrectionType] = useState<"full_cancellation" | "partial_adjustment" | "supplier_correction">(
    "full_cancellation"
  );
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const notesQuery = useQuery({
    queryKey: ["ds-adjustment-notes", companyId],
    enabled: Boolean(companyId),
    queryFn: () => supportDocsApi.listAdjustmentNotes(companyId),
  });

  const validatedDocsQuery = useQuery({
    queryKey: ["ds-validated-for-na", companyId],
    enabled: Boolean(companyId && createOpen),
    queryFn: () => supportDocsApi.listDocuments(companyId, { status: "validated" }),
  });

  const handleCreateAndEmit = async () => {
    if (!sourceDocId || !description.trim()) {
      inventoryToast.error("Selecciona el Documento Soporte original y escribe el motivo.");
      return;
    }
    setSaving(true);
    try {
      const note = await supportDocsApi.createAdjustmentNote(companyId, {
        source_document_id: sourceDocId,
        correction_type: correctionType,
        discrepancy_response_id: "11",
        discrepancy_description: description.trim(),
      });
      await supportDocsApi.emitAdjustmentNote(companyId, note.id, isSandbox);
      inventoryToast.success("Nota de Ajuste emitida.");
      setCreateOpen(false);
      setDescription("");
      await queryClient.invalidateQueries({ queryKey: ["ds-adjustment-notes", companyId] });
      await queryClient.invalidateQueries({ queryKey: ["support-documents", companyId] });
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      inventoryToast.error(msg || "No se pudo emitir la Nota de Ajuste.");
    } finally {
      setSaving(false);
    }
  };

  const notes = (notesQuery.data || []).filter((n) => {
    const q = searchTerm.trim().toLowerCase();
    const matchesQ =
      !q ||
      (n.fiscal_number || "").toLowerCase().includes(q) ||
      (n.source_fiscal_number || "").toLowerCase().includes(q) ||
      (n.supplier_name || "").toLowerCase().includes(q) ||
      (n.discrepancy_description || "").toLowerCase().includes(q);
    const matchesStatus = !statusFilter || n.status === statusFilter;
    return matchesQ && matchesStatus;
  });
  const validDocs = (validatedDocsQuery.data?.results || []).filter((d) => d.commercial_status !== "cancelled");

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
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white hover:bg-[#155FA3]"
        >
          <Plus size={14} /> Nueva nota de ajuste
        </button>
      </header>

      <section className="grid gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-3 sm:grid-cols-3">
        <div className="relative sm:col-span-2">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
          <input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por folio, DS de origen, proveedor o motivo..."
            className="w-full rounded-xl border border-[#CFE4F5] py-2 pl-8 pr-3 text-xs text-[#102F4B]"
          />
        </div>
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

      <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
        {notesQuery.isLoading ? (
          <p className="py-10 text-center text-xs text-[#526E85]">Cargando notas de ajuste...</p>
        ) : notes.length === 0 ? (
          <p className="py-10 text-center text-xs text-[#526E85]">No hay Notas de Ajuste registradas.</p>
        ) : (
          <div className="space-y-2">
            {notes.map((n) => (
              <div key={n.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3 text-xs">
                <div>
                  <p className="font-bold text-[#102F4B]">
                    {n.fiscal_number || n.prefix} · Ref: {n.source_fiscal_number}
                  </p>
                  <p className="text-[11px] text-[#526E85]">
                    {n.supplier_name} · {n.discrepancy_description}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="whitespace-nowrap font-bold text-[#102F4B]">
                    {formatMoneyCOP(n.total_fiscal)}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      NOTE_STATUS_LABELS[n.status]?.tone || "bg-[#F1F5F9] text-[#475569]"
                    }`}
                  >
                    {NOTE_STATUS_LABELS[n.status]?.label || n.status}
                  </span>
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
            ))}
          </div>
        )}
      </section>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Nueva Nota de Ajuste a Documento Soporte"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-[#CFE4F5] bg-white px-4 py-2 text-xs font-bold text-[#102F4B]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleCreateAndEmit}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white"
            >
              <Send size={13} /> Emitir nota de ajuste
            </button>
          </div>
        }
      >
        <div className="space-y-3">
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
