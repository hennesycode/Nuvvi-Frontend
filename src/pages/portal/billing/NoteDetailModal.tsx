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

type NoteTab = "summary" | "document" | "invoice" | "inventory" | "files" | "emails" | "activity";

const btnSecondary = "rounded-xl border border-[#D9ECFA] bg-white px-3.5 py-2 text-xs font-bold text-[#246FC1] hover:bg-[#F8FCFF] disabled:opacity-40";
const btnPrimary = "rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50";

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
  const pdfUrl = pdfFile ? `${API_URL}${pdfFile.signed_path}` : "";

  const copyCude = async () => {
    if (!note?.cude) return;
    await navigator.clipboard.writeText(note.cude);
    setCopiedCude(true);
    window.setTimeout(() => setCopiedCude(false), 1800);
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
                  <p className="text-[11px] font-bold uppercase text-[#6C8398]">Cliente</p>
                  <p className="text-sm font-bold text-[#102F4B]">{note.customer_name}</p>
                  <p className="text-xs text-[#526E85]">ID {note.customer_dni}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase text-[#6C8398]">Motivo DIAN ({note.correction_code})</p>
                  <p className="text-xs font-semibold text-[#102F4B]">{note.correction_name}</p>
                  <p className="text-[11px] text-[#6C8398]">{note.adjustment_kind_label}</p>
                </div>
                <div className="sm:text-right">
                  <p className="text-[11px] font-bold uppercase text-[#6C8398]">Total nota</p>
                  <p className="text-xl font-extrabold text-[#246FC1]">{formatMoneyCOP(note.total)}</p>
                  <p className="text-xs font-semibold text-[#178C68]">{note.status}</p>
                </div>
              </div>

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

              <div className="overflow-x-auto rounded-2xl border border-[#D9ECFA]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FCFF] text-[10px] font-bold uppercase text-[#526E85]">
                    <tr>
                      <th className="p-2.5">Concepto</th>
                      <th className="p-2.5 text-right">Cant.</th>
                      <th className="p-2.5 text-right">Vr. Unit.</th>
                      <th className="p-2.5 text-right">Impuestos</th>
                      <th className="p-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF6FC]">
                    {(note.lines || []).map((l) => (
                      <tr key={l.id}>
                        <td className="p-2.5 font-semibold text-[#102F4B]">{l.product_name}</td>
                        <td className="p-2.5 text-right">{Number(l.quantity)}</td>
                        <td className="p-2.5 text-right">{formatMoneyCOP(l.unit_price)}</td>
                        <td className="p-2.5 text-right">{formatMoneyCOP(l.tax_total)}</td>
                        <td className="p-2.5 text-right font-bold text-[#102F4B]">{formatMoneyCOP(l.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "document" && (
            <div className="space-y-3">
              {pdfUrl ? (
                <iframe title="Vista PDF" src={`${pdfUrl}${pdfUrl.includes("?") ? "&" : "?"}inline=1`} className="h-[520px] w-full rounded-2xl border border-[#D9ECFA]" />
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
            <div className="space-y-3 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4 text-sm">
              <p><strong>Factura original:</strong> {note.source_invoice_number}</p>
              <p><strong>Fecha factura:</strong> {note.source_invoice_date || "—"}</p>
              <p className="break-all font-mono text-xs"><strong>CUFE original:</strong> {note.source_invoice_cufe || "—"}</p>
              {onOpenInvoice && (
                <button type="button" className={btnSecondary} onClick={() => { onClose(); onOpenInvoice(note.source_invoice); }}>
                  Ver factura original
                </button>
              )}
            </div>
          )}

          {tab === "inventory" && (
            <div className="space-y-3 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4 text-sm">
              <p className="flex items-center gap-2 font-bold text-[#102F4B]">
                <PackageCheck size={17} className="text-[#178C68]" />
                Estado de inventario: {note.inventory_state}
              </p>
              <p className="text-xs text-[#526E85]">
                {note.physical_return
                  ? "Esta nota crédito contempla devolución física al inventario tras su validación DIAN."
                  : "Esta nota no genera movimiento físico de inventario (ajuste de valor o nota débito)."}
              </p>
              {note.physical_return && note.status === "validated" && note.inventory_state !== "confirmed" && canWrite && (
                <button type="button" onClick={reconfirmInventory} disabled={confirmingInv} className={btnPrimary}>
                  {confirmingInv ? "Registrando…" : "Confirmar entrada en Kardex"}
                </button>
              )}
            </div>
          )}

          {tab === "files" && (
            <div className="space-y-2">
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
                    <p className="font-bold text-[#102F4B]">{f.name}</p>
                    <p className="text-[#6C8398]">{f.document_type.toUpperCase()} · {(f.size_bytes / 1024).toFixed(1)} KB</p>
                  </div>
                  <a href={`${API_URL}${f.signed_path}`} target="_blank" rel="noreferrer" className={btnSecondary}>
                    <Download size={13} className="mr-1 inline" /> Descargar
                  </a>
                </div>
              ))}
              {(!note.document_files || note.document_files.length === 0) && (
                <p className="py-6 text-center text-sm text-[#6C8398]">Sin archivos generados todavía.</p>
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
                    className="h-9 flex-1 rounded-xl border border-[#D9ECFA] bg-white px-3 text-xs"
                  />
                  <button type="button" onClick={sendEmail} disabled={sendingEmail} className={btnPrimary}>
                    <Send size={13} className="mr-1 inline" /> {sendingEmail ? "Enviando…" : "Enviar correo"}
                  </button>
                </div>
              )}
              {(note.deliveries || []).map((d) => (
                <div key={d.id} className="rounded-xl border border-[#D9ECFA] bg-white p-3 text-xs">
                  <p className="font-bold text-[#102F4B]"><Mail size={13} className="mr-1 inline text-[#246FC1]" /> Intento #{d.attempt} · {d.status}</p>
                  <p className="text-[#526E85]">Destinatarios: {(d.recipients || []).join(", ")}</p>
                  {d.error && <p className="text-[#9B2C3F]">{d.error}</p>}
                </div>
              ))}
              {(!note.deliveries || note.deliveries.length === 0) && (
                <p className="py-6 text-center text-sm text-[#6C8398]">No hay envíos de correo registrados.</p>
              )}
            </div>
          )}

          {tab === "activity" && (
            <div className="space-y-2 text-xs text-[#39566F]">
              <p><strong>Creada:</strong> {new Date(note.created_at).toLocaleString("es-CO")}</p>
              {note.issued_at && <p><strong>Emitida:</strong> {new Date(note.issued_at).toLocaleString("es-CO")}</p>}
              {note.validated_at && <p><strong>Validada DIAN:</strong> {new Date(note.validated_at).toLocaleString("es-CO")}</p>}
              {note.attempt && <p><strong>Último intento (#{note.attempt.attempt_number}):</strong> {note.attempt.status} · {note.attempt.message}</p>}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
