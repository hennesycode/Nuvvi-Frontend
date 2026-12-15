import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Download, FileText, Mail, PackageCheck, Printer, RefreshCw, Send } from "lucide-react";
import apiClient from "@/api/client";
import { Modal } from "@/components/ui/Modal";
import { API_URL } from "@/config/env";
import { inventoryToast } from "../inventoryToast";
import { inventoryApiError } from "../inventoryValidation";
import { formatMoneyCOP } from "./money";
import type { ElectronicNoteRow } from "./noteTypes";
import { PdfViewer } from "./PdfViewer";

type NoteTab = "summary" | "document" | "invoice" | "inventory" | "files" | "emails" | "activity";

const btnSecondary = "rounded-xl border border-[#D9ECFA] bg-white px-3.5 py-2 text-xs font-bold text-[#246FC1] hover:bg-[#F8FCFF] disabled:opacity-40";
const btnPrimary = "rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50";

function buildNoteSignedUrl(path: string, inline = false) {
  const cleanBase = API_URL.replace(/\/+$/, "");
  const cleanPath = cleanBase.endsWith("/api") && path.startsWith("/api/") ? path.slice(4) : path;
  return `${cleanBase}${cleanPath}${inline ? "&inline=1" : ""}`;
}

const NOTE_STATUS_META: Record<string, { label: string; cls: string }> = {
  draft: { label: "Borrador", cls: "bg-[#F4F9FD] text-[#526E85] border-[#D9ECFA]" },
  sending: { label: "Enviando", cls: "bg-[#E8F0FE] text-[#246FC1] border-[#C5DAF7]" },
  pending: { label: "Pendiente DIAN", cls: "bg-[#FFF8E6] text-[#946200] border-[#F5D487]" },
  validated: { label: "Validada DIAN", cls: "bg-[#EBFBF5] text-[#178C68] border-[#B7EBDC]" },
  rejected: { label: "Rechazada", cls: "bg-[#FFF5F6] text-[#9B2C3F] border-[#F5C6CD]" },
  uncertain: { label: "Por conciliar", cls: "bg-[#FFF8E6] text-[#946200] border-[#F5D487]" },
};

const INV_STATE_META: Record<string, { label: string; cls: string }> = {
  not_applicable: { label: "No aplica (ajuste monetario)", cls: "bg-[#F4F9FD] text-[#526E85] border-[#D9ECFA]" },
  pending: { label: "Pendiente de validación DIAN", cls: "bg-[#FFF8E6] text-[#946200] border-[#F5D487]" },
  confirmed: { label: "Confirmado en Kardex", cls: "bg-[#EBFBF5] text-[#178C68] border-[#B7EBDC]" },
  failed: { label: "Error local (pendiente reintento)", cls: "bg-[#FFF5F6] text-[#9B2C3F] border-[#F5C6CD]" },
};

const DOC_TYPE_LABEL: Record<string, string> = {
  pdf: "Representación gráfica (PDF NUVVI)",
  xml: "Documento XML firmado",
  attached_document: "Contenedor AttachedDocument",
  zip: "Paquete fiscal DIAN (.zip)",
};

export function NoteDetailModal({
  noteId,
  companyId,
  canWrite,
  onClose,
  onOpenInvoice,
}: {
  noteId: string;
  companyId: string;
  canWrite: boolean;
  onClose: () => void;
  onOpenInvoice?: (invoiceId: string) => void;
}) {
  const [tab, setTab] = useState<NoteTab>("summary");
  const [copiedCude, setCopiedCude] = useState(false);
  const [copiedCufe, setCopiedCufe] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [recoveringDocs, setRecoveringDocs] = useState(false);
  const [confirmingInv, setConfirmingInv] = useState(false);
  const queryClient = useQueryClient();

  const detailQuery = useQuery({
    queryKey: ["note-detail", companyId, noteId],
    enabled: Boolean(companyId && noteId),
    queryFn: async () =>
      (
        await apiClient.get<
          ElectronicNoteRow & {
            documents: Record<string, any>;
            document_files: Array<{ id: string; document_type: string; name: string; size_bytes: number; signed_path: string }>;
            deliveries: Array<{ id: string; attempt: number; status: string; recipients: string[]; error: string; sent_at: string | null; created_at: string }>;
            attempt: { id: string; status: string; attempt_number: number; simulated: boolean; message: string } | null;
          }
        >(`/invoicing/notes/${noteId}/`, { params: { company_id: companyId } })
      ).data,
  });

  const note = detailQuery.data;
  const pdfFile = note?.document_files?.find((d) => d.document_type === "pdf");
  const pdfUrl = pdfFile ? buildNoteSignedUrl(pdfFile.signed_path, false) : "";
  const pdfInlineUrl = pdfFile ? buildNoteSignedUrl(pdfFile.signed_path, true) : "";

  const copyCude = async () => {
    if (!note?.cude) return;
    await navigator.clipboard.writeText(note.cude);
    setCopiedCude(true);
    window.setTimeout(() => setCopiedCude(false), 1800);
  };

  const copySourceCufe = async () => {
    if (!note?.source_invoice_cufe) return;
    await navigator.clipboard.writeText(note.source_invoice_cufe);
    setCopiedCufe(true);
    window.setTimeout(() => setCopiedCufe(false), 1800);
  };

  const printInline = async () => {
    if (!pdfUrl || printing) return;
    setPrinting(true);
    const inlineUrl = `${pdfUrl}${pdfUrl.includes("?") ? "&" : "?"}inline=1`;
    try {
      const resp = await fetch(inlineUrl, { credentials: "include" });
      if (!resp.ok) throw new Error("pdf_fetch_failed");
      const blob = await resp.blob();
      const blobUrl = URL.createObjectURL(blob);
      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      iframe.src = blobUrl;
      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          window.open(blobUrl, "_blank", "noopener,noreferrer");
        }
        window.setTimeout(() => {
          URL.revokeObjectURL(blobUrl);
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 60000);
      };
      document.body.appendChild(iframe);
    } catch {
      window.open(inlineUrl, "_blank", "noopener,noreferrer");
    } finally {
      setPrinting(false);
    }
  };

  const recoverDocs = async () => {
    setRecoveringDocs(true);
    try {
      await apiClient.post(`/invoicing/notes/${noteId}/documents/recover/`, {}, { params: { company_id: companyId } });
      await detailQuery.refetch();
      inventoryToast.success("Documentos actualizados", "PDF, XML y ZIP DIAN recuperados.");
    } catch (err: any) {
      inventoryToast.error("Error documental", inventoryApiError(err?.response?.data) || "No se pudieron recuperar los documentos.");
    } finally {
      setRecoveringDocs(false);
    }
  };

  const sendEmail = async () => {
    const email = (recipientEmail || note?.customer_snapshot?.email || "").trim();
    if (!email) {
      inventoryToast.warning("Falta correo", "Ingresa un correo destinatario.");
      return;
    }
    setSendingEmail(true);
    try {
      await apiClient.post(`/invoicing/notes/${noteId}/send-email/`, { recipients: [email], force: true }, { params: { company_id: companyId } });
      await detailQuery.refetch();
      queryClient.invalidateQueries({ queryKey: ["notes", companyId] });
      inventoryToast.success("Correo procesado", `Enviado a ${email}.`);
    } catch (err: any) {
      inventoryToast.error("Error de envío", inventoryApiError(err?.response?.data) || "No se pudo enviar el correo.");
    } finally {
      setSendingEmail(false);
    }
  };

  const reconfirmInventory = async () => {
    setConfirmingInv(true);
    try {
      await apiClient.post(`/invoicing/notes/${noteId}/reconfirm-inventory/`, {}, { params: { company_id: companyId } });
      await detailQuery.refetch();
      inventoryToast.success("Inventario confirmado", "Se registró la entrada física en el Kardex.");
    } catch (err: any) {
      inventoryToast.error("Error de inventario", inventoryApiError(err?.response?.data) || "No se pudo confirmar el inventario.");
    } finally {
      setConfirmingInv(false);
    }
  };

  const tabs: Array<{ id: NoteTab; label: string }> = [
    { id: "summary", label: "Resumen" },
    { id: "document", label: "Documento" },
    { id: "invoice", label: "Factura original" },
    { id: "inventory", label: "Inventario" },
    { id: "files", label: "Archivos" },
    { id: "emails", label: "Envíos" },
    { id: "activity", label: "Actividad" },
  ];

  return (
    <Modal
      open
      onClose={onClose}
      title={note ? `${note.note_type_label} ${note.display_number}` : "Detalle de nota electrónica"}
      size="xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {pdfUrl && (
              <>
                <a href={pdfUrl} target="_blank" rel="noreferrer" className={btnSecondary}>
                  <Download size={14} className="mr-1 inline" /> Descargar PDF
                </a>
                <button type="button" onClick={printInline} disabled={printing} className={btnSecondary}>
                  <Printer size={14} className="mr-1 inline" /> {printing ? "Preparando…" : "Imprimir"}
                </button>
              </>
            )}
          </div>
          <button type="button" onClick={onClose} className={btnPrimary}>Cerrar</button>
        </div>
      }
    >
      {detailQuery.isLoading || !note ? (
        <p className="py-10 text-center text-sm text-[#526E85]">Cargando detalle de la nota...</p>
      ) : (
        <div className="space-y-4">
          <div role="tablist" className="flex gap-1 overflow-x-auto rounded-xl bg-[#F4F9FD] p-1">
            {tabs.map((item) => (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  tab === item.id ? "bg-white text-[#246FC1] shadow-sm" : "text-[#526E85] hover:text-[#102F4B]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === "summary" && (
            <div className="space-y-4">
              <div className="grid gap-3 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4 sm:grid-cols-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">Cliente</p>
                  <p className="mt-0.5 text-sm font-bold text-[#102F4B]">{note.customer_name}</p>
                  <p className="text-xs text-[#526E85]">ID {note.customer_dni}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">Motivo DIAN ({note.correction_code})</p>
                  <p className="mt-0.5 text-xs font-semibold text-[#102F4B]">{note.correction_name}</p>
                  <p className="text-[11px] text-[#526E85]">{note.adjustment_kind_label}</p>
                </div>
                <div className="sm:text-right">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">Total nota</p>
                  <p className="mt-0.5 text-xl font-extrabold text-[#246FC1]">{formatMoneyCOP(note.total)}</p>
                  <span className={`mt-1 inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${(NOTE_STATUS_META[note.status] || NOTE_STATUS_META.draft).cls}`}>
                    {(NOTE_STATUS_META[note.status] || { label: note.status }).label}
                  </span>
                </div>
              </div>

              {note.last_error && note.status === "rejected" && (
                <div className="rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] p-3 text-xs text-[#9B2C3F]">
                  <p className="font-bold">Motivo del rechazo</p>
                  <p className="mt-0.5">{note.last_error}</p>
                </div>
              )}

              {note.cude && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D9ECFA] bg-white p-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase text-[#6C8398]">CUDE</p>
                    <p className="break-all font-mono text-xs text-[#102F4B]">{note.cude}</p>
                  </div>
                  <button type="button" onClick={copyCude} className={btnSecondary}>
                    {copiedCude ? <Check size={14} className="mr-1 inline text-[#178C68]" /> : <Copy size={14} className="mr-1 inline" />}
                    {copiedCude ? "Copiado" : "Copiar CUDE"}
                  </button>
                </div>
              )}

              <div className="overflow-x-auto rounded-2xl border border-[#D9ECFA] bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FCFF] text-[10px] font-bold uppercase text-[#526E85]">
                    <tr>
                      <th className="p-3">Concepto</th>
                      <th className="p-3 text-right">Cant.</th>
                      <th className="p-3 text-right">Vr. Unit.</th>
                      <th className="p-3 text-right">Impuestos</th>
                      <th className="p-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF6FC]">
                    {(note.lines || []).map((l) => (
                      <tr key={l.id} className="bg-white">
                        <td className="p-3 font-semibold text-[#102F4B]">{l.product_name}</td>
                        <td className="p-3 text-right font-medium text-[#39566F]">{Number(l.quantity)}</td>
                        <td className="p-3 text-right font-medium text-[#39566F]">{formatMoneyCOP(l.unit_price)}</td>
                        <td className="p-3 text-right font-medium text-[#39566F]">{formatMoneyCOP(l.tax_total)}</td>
                        <td className="p-3 text-right font-bold text-[#102F4B]">{formatMoneyCOP(l.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-3 rounded-2xl border border-[#102F4B] bg-[#102F4B] p-4 text-xs text-white sm:grid-cols-3">
                <div><span className="text-[#9CC5F3]">Subtotal base:</span> <strong className="ml-1 text-sm">{formatMoneyCOP(note.subtotal_net)}</strong></div>
                <div><span className="text-[#9CC5F3]">Impuestos:</span> <strong className="ml-1 text-sm">{formatMoneyCOP(note.tax_total)}</strong></div>
                <div className="sm:text-right"><span className="text-[#9CC5F3]">Total nota:</span> <strong className="ml-1 text-base font-extrabold">{formatMoneyCOP(note.total)}</strong></div>
              </div>

              {note.notes && (
                <div className="rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3 text-xs text-[#39566F]">
                  <span className="font-bold text-[#102F4B]">Observaciones:</span> {note.notes}
                </div>
              )}
            </div>
          )}

          {tab === "document" && (
            <div className="space-y-3">
              {pdfFile && pdfInlineUrl ? (
                <PdfViewer url={pdfInlineUrl} fileName={pdfFile.name} />
              ) : (
                <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-8 text-center">
                  <FileText size={28} className="mx-auto text-[#246FC1]" />
                  <p className="mt-2 text-sm font-bold text-[#102F4B]">PDF aún no disponible</p>
                  {note.status === "validated" && canWrite && (
                    <button type="button" onClick={recoverDocs} disabled={recoveringDocs} className={`${btnPrimary} mt-3`}>
                      <RefreshCw size={14} className="mr-1 inline" /> {recoveringDocs ? "Generando…" : "Generar / recuperar documentos"}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === "invoice" && (
            <div className="space-y-4 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[#D9ECFA] bg-white p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">Factura original referenciada</p>
                  <p className="mt-1 text-base font-extrabold text-[#102F4B]">{note.source_invoice_number}</p>
                </div>
                <div className="rounded-xl border border-[#D9ECFA] bg-white p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">Fecha de factura</p>
                  <p className="mt-1 text-sm font-bold text-[#102F4B]">{note.source_invoice_date || "—"}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9ECFA] bg-white p-3.5">
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">CUFE original</p>
                  <p className="mt-1 break-all font-mono text-xs text-[#102F4B]">{note.source_invoice_cufe || "—"}</p>
                </div>
                {note.source_invoice_cufe && (
                  <button type="button" onClick={copySourceCufe} className={btnSecondary}>
                    {copiedCufe ? <Check size={14} className="mr-1 inline text-[#178C68]" /> : <Copy size={14} className="mr-1 inline" />}
                    {copiedCufe ? "Copiado" : "Copiar CUFE"}
                  </button>
                )}
              </div>
              {onOpenInvoice && (
                <div className="flex justify-end">
                  <button type="button" className={btnSecondary} onClick={() => { onClose(); onOpenInvoice(note.source_invoice); }}>
                    Ver factura original completa
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === "inventory" && (
            <div className="space-y-3 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 font-bold text-[#102F4B]">
                  <PackageCheck size={18} className="text-[#178C68]" />
                  Movimiento de inventario y Kardex
                </p>
                <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${(INV_STATE_META[note.inventory_state] || INV_STATE_META.not_applicable).cls}`}>
                  {(INV_STATE_META[note.inventory_state] || { label: note.inventory_state }).label}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#39566F]">
                {note.physical_return
                  ? "Esta nota crédito contempla devolución física al inventario. El ingreso al Kardex se registra automáticamente una sola vez cuando la DIAN valida el documento."
                  : "Esta nota no genera movimiento físico de inventario (ajuste monetario, descuento posterior o nota débito)."}
              </p>
              {note.physical_return && note.status === "validated" && note.inventory_state !== "confirmed" && canWrite && (
                <button type="button" onClick={reconfirmInventory} disabled={confirmingInv} className={btnPrimary}>
                  {confirmingInv ? "Registrando…" : "Confirmar entrada en Kardex"}
                </button>
              )}
            </div>
          )}

          {tab === "files" && (
            <div className="space-y-2.5">
              {note.status === "validated" && canWrite && (
                <div className="flex justify-end">
                  <button type="button" onClick={recoverDocs} disabled={recoveringDocs} className={btnSecondary}>
                    <RefreshCw size={13} className="mr-1 inline" /> {recoveringDocs ? "Actualizando…" : "Actualizar / generar"}
                  </button>
                </div>
              )}
              {(note.document_files || []).map((f) => (
                <div key={f.id} className="flex items-center justify-between rounded-xl border border-[#D9ECFA] bg-white px-4 py-3 text-xs">
                  <div>
                    <p className="font-bold text-[#102F4B]">{DOC_TYPE_LABEL[f.document_type] || f.document_type.toUpperCase()}</p>
                    <p className="mt-0.5 text-[#526E85]">{f.name} · {(f.size_bytes / 1024).toFixed(1)} KB</p>
                  </div>
                  <a href={buildNoteSignedUrl(f.signed_path, false)} target="_blank" rel="noreferrer" className={btnSecondary}>
                    <Download size={13} className="mr-1 inline" /> Descargar
                  </a>
                </div>
              ))}
              {(!note.document_files || note.document_files.length === 0) && (
                <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] py-8 text-center text-sm text-[#526E85]">
                  Sin archivos electrónicos generados todavía.
                </div>
              )}
            </div>
          )}

          {tab === "emails" && (
            <div className="space-y-3">
              {note.status === "validated" && canWrite && (
                <div className="flex flex-wrap gap-2 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-3">
                  <input
                    type="email"
                    value={recipientEmail || note.customer_snapshot?.email || ""}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder="correo@cliente.com"
                    className="h-9 flex-1 rounded-xl border border-[#D9ECFA] bg-white px-3 text-xs font-semibold text-[#102F4B] focus:border-[#246FC1] focus:outline-none"
                  />
                  <button type="button" onClick={sendEmail} disabled={sendingEmail} className={btnPrimary}>
                    <Send size={13} className="mr-1 inline" /> {sendingEmail ? "Enviando…" : "Enviar correo"}
                  </button>
                </div>
              )}
              {(note.deliveries || []).map((d) => (
                <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D9ECFA] bg-white p-3.5 text-xs">
                  <div>
                    <p className="font-bold text-[#102F4B]">
                      <Mail size={13} className="mr-1 inline text-[#246FC1]" /> Intento #{d.attempt}
                    </p>
                    <p className="mt-0.5 text-[#526E85]">Destinatarios: {(d.recipients || []).join(", ")}</p>
                    {d.error && <p className="mt-1 text-[#9B2C3F]">{d.error}</p>}
                  </div>
                  <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${d.status === "sent" ? "border-[#B7EBDC] bg-[#EBFBF5] text-[#178C68]" : "border-[#F5C6CD] bg-[#FFF5F6] text-[#9B2C3F]"}`}>
                    {d.status === "sent" ? "Enviado" : d.status === "failed" ? "Fallido" : d.status}
                  </span>
                </div>
              ))}
              {(!note.deliveries || note.deliveries.length === 0) && (
                <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] py-8 text-center text-sm text-[#526E85]">
                  No hay envíos de correo registrados.
                </div>
              )}
            </div>
          )}

          {tab === "activity" && (
            <div className="space-y-2.5 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-[#D9ECFA] bg-white px-3.5 py-2.5">
                <span className="font-bold text-[#102F4B]">Creada</span>
                <span className="text-[#526E85]">{new Date(note.created_at).toLocaleString("es-CO")}</span>
              </div>
              {note.issued_at && (
                <div className="flex items-center justify-between rounded-xl border border-[#D9ECFA] bg-white px-3.5 py-2.5">
                  <span className="font-bold text-[#102F4B]">Emitida</span>
                  <span className="text-[#526E85]">{new Date(note.issued_at).toLocaleString("es-CO")}</span>
                </div>
              )}
              {note.validated_at && (
                <div className="flex items-center justify-between rounded-xl border border-[#B7EBDC] bg-[#EBFBF5] px-3.5 py-2.5">
                  <span className="font-bold text-[#178C68]">Validada DIAN</span>
                  <span className="font-semibold text-[#178C68]">{new Date(note.validated_at).toLocaleString("es-CO")}</span>
                </div>
              )}
              {note.attempt && (
                <div className="rounded-xl border border-[#D9ECFA] bg-white px-3.5 py-2.5">
                  <p className="font-bold text-[#102F4B]">Último intento (#{note.attempt.attempt_number}) · {(NOTE_STATUS_META[note.attempt.status] || { label: note.attempt.status }).label}</p>
                  {note.attempt.message && <p className="mt-0.5 text-[#526E85]">{note.attempt.message}</p>}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
