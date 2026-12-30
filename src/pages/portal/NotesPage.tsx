import { useEffect, useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, CheckCircle2, Eye, FileMinus2, FilePlus2, Pencil, Plus, ReceiptText, RotateCw, Search, TimerReset, Trash2, XCircle } from "lucide-react";
import apiClient from "@/api/client";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { Modal } from "@/components/ui/Modal";
import { inventoryToast } from "./inventoryToast";
import { inventoryApiError } from "./inventoryValidation";
import { useDebouncedValue } from "./useInventoryAvailability";
import { InvoiceDetailModal } from "./billing/InvoiceDetailModal";
import { NoteDetailModal } from "./billing/NoteDetailModal";
import { NoteFormModal } from "./billing/NoteFormModal";
import { formatMoneyCOP } from "./billing/money";
import { formatNoteReasonLabel } from "@/utils/posLabels";
import type { ElectronicNoteRow, NoteReasonOption, NoteSummary, NoteType } from "./billing/noteTypes";

const PAGE_SIZE = 20;
const fieldCls = "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]";
const btnPrimary = "rounded-xl bg-[#246FC1] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50";
const btnSecondary = "rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-xs font-bold text-[#246FC1] disabled:opacity-40";

const STATUS_STYLE: Record<string, string> = {
  draft: "bg-[#FFF4E0] text-[#8A5A12]",
  prepared: "bg-[#E8F0FE] text-[#246FC1]",
  sending: "bg-[#E8F0FE] text-[#246FC1]",
  pending: "bg-[#FFF4E0] text-[#8A5A12]",
  validated: "bg-[#D8F5EB] text-[#178C68]",
  rejected: "bg-[#FDEBED] text-[#9B2C3F]",
  uncertain: "bg-[#FFF4E0] text-[#8A5A12]",
};

const STATUS_LABEL: Record<string, string> = {
  draft: "Borrador",
  prepared: "Preparada",
  sending: "Enviando",
  pending: "Pendiente",
  validated: "Validada",
  rejected: "Rechazada",
  uncertain: "Incierta",
};

export function NotesPage({ noteType }: { noteType: NoteType }) {
  const isCredit = noteType === "credit";
  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const company = portal?.active_company;
  const companyId = company?.id || "";
  const canManage = ["Titular", "Owner", "Admin", "Accountant", "Seller"].includes(company?.role_label || "");
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput, 340);
  const [status, setStatus] = useState("");
  const [reason, setReason] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editDraft, setEditDraft] = useState<ElectronicNoteRow | null>(null);
  const [detailId, setDetailId] = useState(() => searchParams.get("note") || "");
  const [invoiceDetailId, setInvoiceDetailId] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ElectronicNoteRow | null>(null);
  const [retryingId, setRetryingId] = useState("");

  useEffect(() => {
    setPage(1);
    setStatus("");
    setReason("");
    setSearchInput("");
  }, [companyId, noteType]);

  const summaryQuery = useQuery({
    queryKey: ["note-summary", companyId, noteType],
    enabled: Boolean(companyId),
    queryFn: async () =>
      (await apiClient.get<NoteSummary>("/invoicing/notes-summary/", { params: { company_id: companyId, note_type: noteType } })).data,
  });

  const catalogsQuery = useQuery({
    queryKey: ["note-catalogs", companyId],
    enabled: Boolean(companyId),
    staleTime: 120_000,
    queryFn: async () =>
      (await apiClient.get<{ credit_reasons: NoteReasonOption[]; debit_reasons: NoteReasonOption[] }>("/invoicing/notes-catalogs/", { params: { company_id: companyId } })).data,
  });

  const listQuery = useQuery({
    queryKey: ["notes", companyId, noteType, page, search, status, reason, dateFrom, dateTo],
    enabled: Boolean(companyId),
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await apiClient.get<{ count: number; next: string | null; previous: string | null; results: ElectronicNoteRow[] }>("/invoicing/notes/", {
          params: {
            company_id: companyId,
            note_type: noteType,
            page,
            page_size: PAGE_SIZE,
            search: search || undefined,
            status: status || undefined,
            correction_code: reason || undefined,
            date_from: dateFrom || undefined,
            date_to: dateTo || undefined,
          },
        })
      ).data,
  });

  const removeMutation = useMutation({
    mutationFn: async (note: ElectronicNoteRow) => {
      await apiClient.delete(`/invoicing/notes/${note.id}/`, { params: { company_id: companyId } });
    },
    onSuccess: () => {
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["notes", companyId] });
      queryClient.invalidateQueries({ queryKey: ["note-summary", companyId] });
      inventoryToast.success("Borrador eliminado", "La nota en borrador fue eliminada.");
    },
    onError: (err: any) => {
      inventoryToast.error("No se pudo eliminar", inventoryApiError(err?.response?.data) || "Intenta de nuevo.");
    },
  });

  const retryNote = async (row: ElectronicNoteRow) => {
    setRetryingId(row.id);
    try {
      await apiClient.post(`/invoicing/notes/${row.id}/issue/`, {}, { params: { company_id: companyId } });
      queryClient.invalidateQueries({ queryKey: ["notes", companyId] });
      queryClient.invalidateQueries({ queryKey: ["note-summary", companyId] });
      inventoryToast.success("Reintento enviado", `${row.display_number} reenviada a validación.`);
    } catch (err: any) {
      inventoryToast.error("Error al reintentar", inventoryApiError(err?.response?.data) || "No se pudo reenviar la nota.");
    } finally {
      setRetryingId("");
    }
  };

  const reasons = (() => {
    const raw = isCredit ? catalogsQuery.data?.credit_reasons || [] : catalogsQuery.data?.debit_reasons || [];
    const seen = new Set<string>();
    return raw.filter((r) => {
      const key = `${String(r.code || "").trim()}::${String(r.name || "").trim().toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  })();
  const Icon = isCredit ? FileMinus2 : FilePlus2;
  const s = summaryQuery.data;

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex gap-3.5">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#E8F0FE] text-[#246FC1]"><Icon size={22} /></span>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#102F4B]">
              {isCredit ? "Notas crédito electrónicas" : "Notas débito electrónicas"}
            </h1>
            <p className="mt-1 text-sm text-[#526E85]">
              {isCredit
                ? "Anulaciones, devoluciones y descuentos posteriores referenciados a facturas validadas."
                : "Ajustes positivos, intereses y cargos adicionales referenciados a facturas validadas."}
            </p>
          </div>
        </div>
        {canManage && (
          <button type="button" className={btnPrimary} onClick={() => { setEditDraft(null); setFormOpen(true); }}>
            <Plus size={15} className="mr-1 inline" /> Crear nota {isCredit ? "crédito" : "débito"}
          </button>
        )}
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          { label: "Hoy", value: formatMoneyCOP(s?.total_today || 0), icon: ReceiptText, tone: "bg-[#E2F7EE] text-[#178C68]" },
          { label: "Este mes", value: formatMoneyCOP(s?.total_month || 0), icon: ArrowUpRight, tone: "bg-[#E8F0FE] text-[#246FC1]" },
          { label: "Validadas", value: String(s?.validated_count ?? 0), icon: CheckCircle2, tone: "bg-[#D8F5EB] text-[#178C68]" },
          { label: "Pendientes", value: String(s?.pending_count ?? 0), icon: TimerReset, tone: "bg-[#FFF4E0] text-[#8A5A12]" },
          { label: "Rechazadas", value: String(s?.rejected_count ?? 0), icon: XCircle, tone: "bg-[#FDEBED] text-[#9B2C3F]" },
        ].map((m) => (
          <article key={m.label} className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <div className="flex items-start gap-3">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${m.tone}`}><m.icon size={18} /></span>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wide text-[#6C8398]">{m.label}</p>
                <p className="mt-0.5 text-xl font-extrabold tabular-nums text-[#102F4B]">{m.value}</p>
              </div>
            </div>
          </article>
        ))}
      </section>

      <section aria-label="Filtros de notas" className="grid gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="min-w-0 sm:col-span-2">
          <span className="mb-1 block text-xs font-semibold text-[#39566F]">Buscar</span>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
            <input
              value={searchInput}
              onChange={(e) => { setSearchInput(e.target.value); setPage(1); }}
              placeholder="Número NC/ND, factura o cliente..."
              className={`${fieldCls} pl-9`}
            />
          </div>
        </div>
        <label className="min-w-0 space-y-1 text-xs font-semibold text-[#39566F]">Estado
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className={fieldCls}>
            <option value="">Todos</option>
            {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="min-w-0 space-y-1 text-xs font-semibold text-[#39566F]">Motivo
          <select value={reason} onChange={(e) => { setReason(e.target.value); setPage(1); }} className={fieldCls}>
            <option value="">Todos</option>
            {reasons.map((r) => (
              <option key={r.code} value={r.code}>
                {formatNoteReasonLabel(r.code, r.name, isCredit)}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0 space-y-1 text-xs font-semibold text-[#39566F]">Desde
          <input type="date" value={dateFrom} max={dateTo || undefined} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} className={fieldCls} />
        </label>
        <label className="min-w-0 space-y-1 text-xs font-semibold text-[#39566F]">Hasta
          <input type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} className={fieldCls} />
        </label>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white">
        {listQuery.isLoading ? (
          <p className="p-8 text-center text-sm text-[#526E85]">Cargando notas electrónicas...</p>
        ) : !listQuery.data?.results?.length ? (
          <div className="p-10 text-center">
            <p className="text-sm font-bold text-[#102F4B]">No hay notas {isCredit ? "crédito" : "débito"} registradas</p>
            <p className="mt-1 text-xs text-[#6C8398]">Crea una nota desde aquí o directamente desde una factura validada.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#EEF6FC] bg-[#F8FCFF] text-[10px] font-bold uppercase text-[#6C8398]">
                <tr>
                  <th className="p-3.5">Número</th>
                  <th className="p-3.5">Factura rel.</th>
                  <th className="p-3.5">Cliente</th>
                  <th className="p-3.5">Motivo</th>
                  <th className="p-3.5">Fecha</th>
                  <th className="p-3.5 text-right">Valor</th>
                  <th className="p-3.5">Estado</th>
                  <th className="p-3.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF6FC]">
                {listQuery.data.results.map((row) => (
                  <tr key={row.id} className="hover:bg-[#F8FCFF]">
                    <td className="p-3.5 font-extrabold text-[#102F4B]">{row.display_number}</td>
                    <td className="p-3.5 font-semibold text-[#246FC1]">{row.source_invoice_number}</td>
                    <td className="p-3.5">
                      <p className="font-bold text-[#102F4B]">{row.customer_name}</p>
                      <p className="text-[11px] text-[#6C8398]">{row.customer_dni}</p>
                    </td>
                    <td className="p-3.5 max-w-[220px] truncate text-[#39566F]" title={formatNoteReasonLabel(row.correction_code, row.correction_name, isCredit)}>
                      {formatNoteReasonLabel(row.correction_code, row.correction_name, isCredit)}
                    </td>
                    <td className="p-3.5 text-[#526E85]">{new Date(row.created_at).toLocaleDateString("es-CO")}</td>
                    <td className="p-3.5 text-right font-extrabold text-[#102F4B]">{formatMoneyCOP(row.total)}</td>
                    <td className="p-3.5">
                      <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_STYLE[row.status] || "bg-[#F4F9FD] text-[#526E85]"}`}>
                        {STATUS_LABEL[row.status] || row.status}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <div className="flex justify-end gap-1.5">
                        {row.status === "draft" && canManage && (
                          <button type="button" title="Editar borrador" className={btnSecondary} onClick={() => { setEditDraft(row); setFormOpen(true); }}>
                            <Pencil size={13} />
                          </button>
                        )}
                        {row.status === "rejected" && canManage && (
                          <button type="button" title="Reintentar envío" disabled={retryingId === row.id} onClick={() => retryNote(row)} className="rounded-xl border border-[#F5D487] bg-[#FFF8E6] px-2.5 py-2 text-xs font-bold text-[#946200]">
                            <RotateCw size={13} className={retryingId === row.id ? "animate-spin" : ""} />
                          </button>
                        )}
                        {canManage && !row.fiscal_number && !row.cude && !row.matias_uuid && (row.status === "draft" || row.status === "rejected") && (
                          <button
                            type="button"
                            title="Eliminar nota no registrada"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] text-[#9B2C3F] transition hover:bg-[#FFE8EC]"
                            onClick={() => setDeleteTarget(row)}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                        <button type="button" title="Ver detalle" onClick={() => setDetailId(row.id)} className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#D9ECFA] bg-white text-[#246FC1] transition hover:bg-[#F4F9FD]">
                          <Eye size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {formOpen && companyId && (
        <NoteFormModal
          open
          companyId={companyId}
          noteType={noteType}
          draftNote={editDraft}
          onClose={() => { setFormOpen(false); setEditDraft(null); }}
          onOpenNoteDetail={(id) => setDetailId(id)}
        />
      )}

      {detailId && companyId && (
        <NoteDetailModal
          noteId={detailId}
          companyId={companyId}
          canWrite={canManage}
          onClose={() => { setDetailId(""); if (searchParams.has("note")) setSearchParams({}, { replace: true }); }}
          onOpenInvoice={(invId) => setInvoiceDetailId(invId)}
        />
      )}

      {invoiceDetailId && companyId && (
        <InvoiceDetailModal
          invoiceId={invoiceDetailId}
          companyId={companyId}
          canWrite={canManage}
          onClose={() => setInvoiceDetailId("")}
        />
      )}

      <Modal open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title="Eliminar nota no registrada" size="sm">
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#FFF5F6] text-[#9B2C3F]">
            <Trash2 size={18} />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold text-[#102F4B]">
              ¿Seguro que deseas eliminar {deleteTarget?.display_number || "este borrador"}?
            </p>
            <p className="text-xs text-[#526E85]">
              Esta nota aún no tiene registro fiscal en el proveedor ni en la DIAN, por lo que puede eliminarse de forma segura.
            </p>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className={btnSecondary} onClick={() => setDeleteTarget(null)}>Cancelar</button>
          <button
            type="button"
            className="inline-flex items-center justify-center rounded-xl bg-[#B42318] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#912018] disabled:opacity-50"
            disabled={removeMutation.isPending}
            onClick={() => deleteTarget && removeMutation.mutate(deleteTarget)}
          >
            {removeMutation.isPending ? "Eliminando…" : "Sí, eliminar"}
          </button>
        </div>
      </Modal>
    </div>
  );
}
