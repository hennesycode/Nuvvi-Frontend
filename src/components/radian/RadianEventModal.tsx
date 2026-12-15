import { useState } from "react";
import { Send } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { radianApi, type RadianDocument, type RadianReceptionPerson } from "@/services/radianApi";

const EVENT_LABELS: Record<string, string> = {
  "030": "030 · Acuse de recibo de factura",
  "032": "032 · Recibo del bien o prestación del servicio",
  "033": "033 · Aceptación expresa",
  "031": "031 · Reclamo de la factura electrónica",
  "034": "034 · Aceptación tácita (Emisor)",
};

const CLAIM_CONCEPTS = [
  { code: "01", label: "01 · Documento con inconsistencias" },
  { code: "02", label: "02 · Mercancía no entregada" },
  { code: "03", label: "03 · Mercancía entregada parcialmente" },
  { code: "04", label: "04 · Servicio no prestado" },
];

interface RadianEventModalProps {
  open: boolean;
  onClose: () => void;
  companyId: string;
  document: RadianDocument | null;
  eventCode: "030" | "031" | "032" | "033" | "034";
  people: RadianReceptionPerson[];
  onSent: () => void;
}

export function RadianEventModal({
  open,
  onClose,
  companyId,
  document,
  eventCode,
  people,
  onSent,
}: RadianEventModalProps) {
  const [notes, setNotes] = useState("");
  const [claimCode, setClaimCode] = useState("01");
  const [personUuid, setPersonUuid] = useState("");
  const [sending, setSending] = useState(false);

  if (!document) return null;

  const handleSubmit = async () => {
    setSending(true);
    try {
      if (eventCode === "034") {
        await radianApi.sendTacitAcceptance(companyId, document.id, notes.trim());
      } else {
        await radianApi.sendEvent(companyId, document.id, {
          code: eventCode,
          notes: notes.trim() || undefined,
          claim_code: eventCode === "031" ? claimCode : undefined,
          reception_person_uuid: personUuid || undefined,
        });
      }
      inventoryToast.success(`Evento ${eventCode} transmitido correctamente.`);
      setNotes("");
      onSent();
      onClose();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      inventoryToast.error(msg || `No fue posible emitir el evento ${eventCode}.`);
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={EVENT_LABELS[eventCode] || `Evento ${eventCode}`}
      size="md"
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#CFE4F5] bg-white px-4 py-2 text-xs font-bold text-[#102F4B]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={handleSubmit}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-60 ${
              eventCode === "031" ? "bg-[#B93848] hover:bg-[#9B2C3F]" : "bg-[#1D74C5] hover:bg-[#155FA3]"
            }`}
          >
            <Send size={14} /> {sending ? "Enviando..." : "Confirmar y enviar"}
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        {eventCode === "031" && (
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Motivo oficial DIAN del reclamo *</label>
            <select
              value={claimCode}
              onChange={(e) => setClaimCode(e.target.value)}
              className="w-full rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]"
            >
              {CLAIM_CONCEPTS.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {eventCode !== "034" && people.length > 0 && (
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Persona que firma el evento</label>
            <select
              value={personUuid}
              onChange={(e) => setPersonUuid(e.target.value)}
              className="w-full rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]"
            >
              <option value="">Persona principal de la empresa</option>
              {people.map((p) => (
                <option key={p.id} value={p.matias_uuid}>
                  {p.full_name} ({p.dni})
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-bold text-[#102F4B]">Observaciones (opcional, máx. 200 caracteres)</label>
          <textarea
            rows={3}
            maxLength={200}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              eventCode === "034"
                ? "Si lo dejas vacío, NUVVI genera automáticamente la nota juramentada DIAN."
                : "Detalle comercial o soporte del evento..."
            }
            className="w-full rounded-xl border border-[#CFE4F5] p-3 text-xs text-[#102F4B]"
          />
        </div>
      </div>
    </Modal>
  );
}
