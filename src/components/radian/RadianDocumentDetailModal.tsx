import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Mail,
  RefreshCw,
  ShieldAlert,
  Trash2,
  XCircle,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { radianApi, type RadianDocument } from "@/services/radianApi";

const EVENT_NAMES: Record<string, string> = {
  "030": "030 · Acuse de recibo",
  "032": "032 · Recibo del bien/servicio",
  "033": "033 · Aceptación expresa",
  "031": "031 · Reclamo",
  "034": "034 · Aceptación tácita",
};

interface RadianDocumentDetailModalProps {
  open: boolean;
  onClose: () => void;
  companyId: string;
  documentId: string | null;
  onTriggerEvent: (doc: RadianDocument, code: "030" | "031" | "032" | "033" | "034") => void;
  onChanged: () => void;
}

export function RadianDocumentDetailModal({
  open,
  onClose,
  companyId,
  documentId,
  onTriggerEvent,
  onChanged,
}: RadianDocumentDetailModalProps) {
  const [busyAction, setBusyAction] = useState("");

  const detailQuery = useQuery({
    queryKey: ["radian-doc-detail", companyId, documentId],
    enabled: Boolean(open && companyId && documentId),
    queryFn: () => radianApi.getDocumentDetail(companyId, documentId!),
  });

  const doc = detailQuery.data?.document;
  const diagnosis = detailQuery.data?.diagnosis;
  const canDelete = Boolean(
    doc &&
      doc.direction === "received" &&
      !doc.events.some((e) => e.status === "ACCEPTED" || e.status === "PROCESSING")
  );

  const handleDiagnose = async () => {
    if (!doc) return;
    setBusyAction("diagnose");
    try {
      await radianApi.diagnoseDocument(companyId, doc.id);
      await detailQuery.refetch();
      onChanged();
      inventoryToast.success("Diagnóstico y conciliación ejecutados.");
    } catch {
      inventoryToast.error("No fue posible completar el diagnóstico.");
    } finally {
      setBusyAction("");
    }
  };

  const handleSyncFiles = async () => {
    if (!doc) return;
    setBusyAction("files");
    try {
      await radianApi.syncDocumentFiles(companyId, doc.id);
      await detailQuery.refetch();
      inventoryToast.success("Archivos actualizados.");
    } catch {
      inventoryToast.error("No se pudieron recuperar los archivos del proveedor fiscal.");
    } finally {
      setBusyAction("");
    }
  };

  const handleDelete = async () => {
    if (!doc) return;
    setBusyAction("delete");
    try {
      await radianApi.deleteDocument(companyId, doc.id);
      inventoryToast.success("Recepción eliminada.");
      onChanged();
      onClose();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      inventoryToast.error(msg || "No fue posible eliminar la recepción.");
    } finally {
      setBusyAction("");
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={doc ? `Documento ${doc.folio || doc.cufe_cude.slice(0, 14)}` : "Detalle RADIAN"}
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {canDelete && (
              <button
                type="button"
                disabled={busyAction === "delete"}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] px-3 py-2 text-xs font-bold text-[#9B2C3F]"
              >
                <Trash2 size={13} /> Eliminar recepción
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {doc?.available_actions?.allowed?.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onTriggerEvent(doc, code as "030" | "031" | "032" | "033" | "034")}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold text-white ${
                  code === "031" ? "bg-[#B93848] hover:bg-[#9B2C3F]" : "bg-[#1D74C5] hover:bg-[#155FA3]"
                }`}
              >
                Emitir {code}
              </button>
            ))}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#CFE4F5] bg-white px-4 py-2 text-xs font-bold text-[#102F4B]"
            >
              Cerrar
            </button>
          </div>
        </div>
      }
    >
      {detailQuery.isLoading || !doc ? (
        <p className="py-10 text-center text-xs text-[#526E85]">Cargando trazabilidad RADIAN...</p>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
              <p className="text-[11px] font-bold uppercase text-[#526E85]">Contraparte</p>
              <p className="mt-1 text-xs font-bold text-[#102F4B]">
                {doc.direction === "received" ? doc.issuer_name || "Sin nombre" : doc.receiver_name || "Cliente"}
              </p>
              <p className="text-[11px] text-[#526E85]">
                NIT: {doc.direction === "received" ? doc.issuer_nit : doc.receiver_nit}
              </p>
            </div>
            <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
              <p className="text-[11px] font-bold uppercase text-[#526E85]">Total y forma</p>
              <p className="mt-1 whitespace-nowrap text-sm font-extrabold text-[#102F4B]">
                $ {Number(doc.total_amount || 0).toLocaleString("es-CO")}
              </p>
              <p className="text-[11px] text-[#526E85]">
                {doc.payment_form === "cash" ? "Contado (No aplica RADIAN)" : "Crédito · Apto RADIAN"}
              </p>
            </div>
            <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
              <p className="text-[11px] font-bold uppercase text-[#526E85]">Plazo legal (3 días hábiles)</p>
              {doc.deadline ? (
                <>
                  <p className="mt-1 text-xs font-bold text-[#102F4B]">
                    {new Date(doc.deadline.deadline_at).toLocaleString("es-CO")}
                  </p>
                  <p className="text-[11px] text-[#526E85]">Estado: {doc.deadline.status}</p>
                </>
              ) : (
                <p className="mt-1 text-xs text-[#526E85]">Inicia al aceptar evento 032.</p>
              )}
            </div>
          </div>

          {diagnosis && diagnosis.status !== "healthy" && (
            <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#F5D487] bg-[#FFF8E6] p-3.5 text-xs text-[#946200]">
              <div className="flex items-start gap-2">
                <ShieldAlert size={16} className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-extrabold">{diagnosis.title}</p>
                  <p className="mt-0.5">{diagnosis.description}</p>
                  <p className="mt-1 text-[11px] font-bold">Responsable: {diagnosis.responsible}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {diagnosis.can_auto_recover && (
                  <button
                    type="button"
                    disabled={busyAction === "diagnose"}
                    onClick={handleDiagnose}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#946200] px-3 py-1.5 text-[11px] font-bold text-white"
                  >
                    <RefreshCw size={12} /> {diagnosis.action_label}
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyAction === "escalate"}
                  onClick={async () => {
                    setBusyAction("escalate");
                    try {
                      const res = await radianApi.escalateDocument(companyId, doc.id, diagnosis.description);
                      inventoryToast.success(`Solicitud ${res.reference} registrada para revisión técnica.`);
                    } catch {
                      inventoryToast.error("No se pudo registrar la solicitud de revisión.");
                    } finally {
                      setBusyAction("");
                    }
                  }}
                  className="rounded-lg border border-[#D4A74A] bg-white px-3 py-1.5 text-[11px] font-bold text-[#946200]"
                >
                  Solicitar revisión
                </button>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-[#D9ECFA] bg-white p-3.5">
            <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-[#102F4B]">Línea de eventos DIAN</p>
            {doc.events.length === 0 ? (
              <p className="text-xs text-[#526E85]">Aún no hay eventos registrados para este documento.</p>
            ) : (
              <div className="space-y-2">
                {doc.events.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3 text-xs"
                  >
                    <div className="flex items-start gap-2">
                      {ev.status === "ACCEPTED" ? (
                        <CheckCircle2 size={15} className="mt-0.5 text-[#178C68]" />
                      ) : ev.status === "REJECTED" ? (
                        <XCircle size={15} className="mt-0.5 text-[#9B2C3F]" />
                      ) : (
                        <Clock size={15} className="mt-0.5 text-[#946200]" />
                      )}
                      <div>
                        <p className="font-bold text-[#102F4B]">
                          {EVENT_NAMES[ev.event_code] || ev.event_code} ·{" "}
                          <span className="font-semibold text-[#526E85]">{ev.status}</span>
                        </p>
                        {ev.event_number && <p className="text-[11px] text-[#526E85]">Número: {ev.event_number}</p>}
                        {ev.last_error_message && <p className="text-[11px] text-[#9B2C3F]">{ev.last_error_message}</p>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {(ev.status === "UNKNOWN" || ev.status === "PROCESSING") && (
                        <button
                          type="button"
                          onClick={async () => {
                            await radianApi.reconcileEvent(companyId, ev.id);
                            await detailQuery.refetch();
                          }}
                          className="rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1 text-[11px] font-bold text-[#102F4B]"
                        >
                          Conciliar
                        </button>
                      )}
                      {ev.status === "PENDING" && ev.matias_event_id && (
                        <button
                          type="button"
                          onClick={async () => {
                            await radianApi.cancelEvent(companyId, ev.id);
                            await detailQuery.refetch();
                            onChanged();
                          }}
                          className="rounded-lg border border-[#F5C6CD] bg-white px-2.5 py-1 text-[11px] font-bold text-[#9B2C3F]"
                        >
                          Cancelar
                        </button>
                      )}
                      {ev.status === "ACCEPTED" && ev.matias_event_id && ev.send_mail_count < 4 && (
                        <button
                          type="button"
                          onClick={async () => {
                            await radianApi.resendEventEmail(companyId, ev.id);
                            await detailQuery.refetch();
                            inventoryToast.success("Correo del evento reenviado.");
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1 text-[11px] font-bold text-[#102F4B]"
                        >
                          <Mail size={11} /> Reenviar ({ev.send_mail_count}/4)
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#D9ECFA] bg-white p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-extrabold uppercase tracking-wide text-[#102F4B]">Archivos custodiados</p>
              {doc.matias_reception_id && (
                <button
                  type="button"
                  disabled={busyAction === "files"}
                  onClick={handleSyncFiles}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1D74C5]"
                >
                  <RefreshCw size={12} /> Sincronizar archivos
                </button>
              )}
            </div>
            {doc.files.length === 0 ? (
              <p className="text-xs text-[#526E85]">No hay archivos descargados localmente para este documento.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {doc.files.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => radianApi.downloadDocumentFile(companyId, doc.id, f.id, f.file_name)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE4F5] bg-[#F8FCFF] px-3 py-1.5 text-xs font-bold text-[#102F4B] hover:bg-[#EAF4FE]"
                  >
                    <FileText size={13} className="text-[#1D74C5]" /> {f.file_name} <Download size={12} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
