import { useState } from "react";
import { FileSpreadsheet, KeyRound, ListChecks, Upload } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { radianApi, type RadianReceptionPerson } from "@/services/radianApi";

interface RadianImportModalProps {
  open: boolean;
  onClose: () => void;
  companyId: string;
  people: RadianReceptionPerson[];
  onImported: () => void;
}

export function RadianImportModal({ open, onClose, companyId, people, onImported }: RadianImportModalProps) {
  const [tab, setTab] = useState<"track" | "excel" | "bulk">("track");
  const [trackId, setTrackId] = useState("");
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [bulkText, setBulkText] = useState("");
  const [personUuid, setPersonUuid] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      if (tab === "track") {
        if (trackId.trim().length < 10) {
          inventoryToast.error("Ingresa un CUFE o CUDE válido.");
          setSubmitting(false);
          return;
        }
        await radianApi.importTrackId(companyId, trackId.trim(), personUuid);
        inventoryToast.success("Documento encolado para importación.");
        setTrackId("");
      } else if (tab === "excel") {
        if (!excelFile) {
          inventoryToast.error("Selecciona un archivo Excel (.xlsx o .xls).");
          setSubmitting(false);
          return;
        }
        await radianApi.importExcel(companyId, excelFile, personUuid);
        inventoryToast.success("Archivo Excel procesado en RADIAN.");
        setExcelFile(null);
      } else {
        const keys = bulkText
          .split(/[\s,;]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (keys.length === 0) {
          inventoryToast.error("Ingresa al menos un CUFE/CUDE.");
          setSubmitting(false);
          return;
        }
        await radianApi.importBulkKeys(companyId, keys, personUuid);
        inventoryToast.success(`${keys.length} claves enviadas a importación masiva.`);
        setBulkText("");
      }
      onImported();
      onClose();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      inventoryToast.error(msg || "No fue posible importar los documentos.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Importar documentos a RADIAN"
      size="lg"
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
            disabled={submitting}
            onClick={handleSubmit}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white hover:bg-[#155FA3] disabled:opacity-60"
          >
            <Upload size={14} /> {submitting ? "Importando..." : "Importar"}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "track", label: "Por CUFE / CUDE", icon: KeyRound },
            { id: "excel", label: "Excel DIAN (.xlsx)", icon: FileSpreadsheet },
            { id: "bulk", label: "Lote de claves", icon: ListChecks },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as "track" | "excel" | "bulk")}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${
                  tab === item.id
                    ? "border-[#1D74C5] bg-[#EAF4FE] text-[#1D74C5]"
                    : "border-[#D9ECFA] bg-white text-[#526E85]"
                }`}
              >
                <Icon size={14} /> {item.label}
              </button>
            );
          })}
        </div>

        {tab === "track" && (
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">CUFE o CUDE de la factura *</label>
            <input
              value={trackId}
              onChange={(e) => setTrackId(e.target.value)}
              placeholder="Pega aquí los 96 caracteres del CUFE"
              className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2.5 font-mono text-xs text-[#102F4B]"
            />
          </div>
        )}

        {tab === "excel" && (
          <div className="rounded-xl border border-dashed border-[#CFE4F5] bg-[#F8FCFF] p-5 text-center">
            <input
              type="file"
              accept=".xlsx,.xls"
              onChange={(e) => setExcelFile(e.target.files?.[0] || null)}
              className="text-xs text-[#102F4B]"
            />
            <p className="mt-2 text-[11px] text-[#526E85]">Máximo 500 filas y 5 MB. Exportado directamente desde la DIAN.</p>
          </div>
        )}

        {tab === "bulk" && (
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Listado de CUFEs (uno por línea)</label>
            <textarea
              rows={5}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder="Pega uno o varios CUFEs separados por salto de línea"
              className="w-full rounded-xl border border-[#CFE4F5] p-3 font-mono text-xs text-[#102F4B]"
            />
          </div>
        )}

        {people.length > 0 && (
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Persona de recepción (opcional)</label>
            <select
              value={personUuid}
              onChange={(e) => setPersonUuid(e.target.value)}
              className="w-full rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]"
            >
              <option value="">Usar persona principal de la empresa</option>
              {people.map((p) => (
                <option key={p.id} value={p.matias_uuid}>
                  {p.full_name} ({p.dni})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </Modal>
  );
}
