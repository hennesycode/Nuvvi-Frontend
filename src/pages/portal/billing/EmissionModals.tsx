import { useState } from "react";
import { AlertTriangle, CheckCircle2, Clock3, Loader2, ReceiptText, XCircle } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { formatMoneyCOP } from "./money";

export type EmissionResolution = {
  id: string;
  resolution_number: string;
  prefix: string;
  date_from: string;
  date_up: string;
};

export type EmissionSummary = {
  customerName: string;
  customerDni: string;
  references: number;
  subtotal: number;
  discounts: number;
  taxes: number;
  total: number;
  paymentLabel: string;
  environment: string;
};

export type EmissionState = {
  invoiceStatus: string;
  attemptStatus: string;
  fiscalNumber: string;
  cufe: string;
  inventoryState: string;
  quotaState: string;
  lastError: string;
  rejectionReason: string;
  simulated: boolean;
  validatedAt?: string | null;
};

const field = "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]";
const primary = "rounded-xl bg-[#246FC1] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50";
const secondary = "rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-xs font-bold text-[#246FC1] disabled:opacity-40";

function statusLabel(value: string) {
  return {
    prepared: "Preparada",
    queued: "En cola",
    sending: "Enviando",
    pending: "Pendiente",
    validated: "Validada",
    rejected: "Rechazada",
    uncertain: "Estado incierto",
    failed: "Fallida",
    reserved: "Reservado",
    confirmed: "Confirmado",
    consumed: "Consumido",
    released: "Liberado",
    pending_validation: "Pendiente de validación",
  }[value] || value || "—";
}

function StatusRow({ label, value, tone = "muted" }: { label: string; value: string; tone?: "ok" | "warn" | "error" | "muted" }) {
  const color = tone === "ok" ? "text-[#178C68]" : tone === "warn" ? "text-[#8A5A12]" : tone === "error" ? "text-[#9B2C3F]" : "text-[#526E85]";
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F8FCFF] px-3 py-2 text-xs">
      <span className="text-[#526E85]">{label}</span>
      <span className={`font-bold ${color}`}>{statusLabel(value)}</span>
    </div>
  );
}

export function EmissionConfirmModal({
  open,
  summary,
  resolutions,
  environment,
  simulatorEnabled,
  realEmissionEnabled = false,
  onCancel,
  onConfirm,
  busy,
}: {
  open: boolean;
  summary: EmissionSummary;
  resolutions: EmissionResolution[];
  environment: string;
  simulatorEnabled: boolean;
  realEmissionEnabled?: boolean;
  onCancel: () => void;
  onConfirm: (resolutionId: string, simulate: boolean, scenario: string) => void;
  busy: boolean;
}) {
  const [resolutionId, setResolutionId] = useState(resolutions.length === 1 ? resolutions[0].id : "");
  const [simulate, setSimulate] = useState(simulatorEnabled && !realEmissionEnabled);
  const [scenario, setScenario] = useState("success");
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title="Confirmar factura electrónica"
      size="lg"
      busy={busy}
      footer={
        <>
          <button type="button" className={secondary} onClick={onCancel} disabled={busy}>Cancelar</button>
          <button type="button" className={primary} disabled={busy || !resolutionId} onClick={() => onConfirm(resolutionId, simulate, scenario)}>
            {busy ? <Loader2 size={14} className="mr-1 inline animate-spin" /> : <ReceiptText size={14} className="mr-1 inline" />}
            {busy ? "Enviando…" : "Confirmar y facturar"}
          </button>
        </>
      }
    >
      <div className="space-y-4 text-sm text-[#39566F]">
        <div className="grid gap-3 rounded-2xl bg-[#F8FCFF] p-4 sm:grid-cols-2">
          <div><p className="text-[10px] font-bold uppercase text-[#6C8398]">Cliente</p><p className="font-bold text-[#102F4B]">{summary.customerName}</p><p>{summary.customerDni}</p></div>
          <div><p className="text-[10px] font-bold uppercase text-[#6C8398]">Operación</p><p>{summary.references} referencias</p><p>{summary.paymentLabel}</p></div>
        </div>
        <label className="space-y-1 text-xs font-semibold text-[#39566F]">Resolución
          <select className={field} value={resolutionId} onChange={(event) => setResolutionId(event.target.value)}>
            <option value="">Selecciona una resolución</option>
            {resolutions.map((item) => <option key={item.id} value={item.id}>{item.resolution_number} · {item.prefix || "sin prefijo"}</option>)}
          </select>
        </label>
        <div className="space-y-1 rounded-xl border border-[#EEF6FC] p-3 text-xs">
          <div className="flex justify-between"><span>Subtotal</span><span>{formatMoneyCOP(summary.subtotal)}</span></div>
          <div className="flex justify-between"><span>Descuentos</span><span>−{formatMoneyCOP(summary.discounts)}</span></div>
          <div className="flex justify-between"><span>Impuestos</span><span>{formatMoneyCOP(summary.taxes)}</span></div>
          <div className="mt-2 flex items-end justify-between border-t border-[#EEF6FC] pt-2">
            <span className="text-[10px] font-bold uppercase text-[#6C8398]">Total a facturar</span>
            <span className="text-xl font-extrabold text-[#102F4B]">{formatMoneyCOP(summary.total)}</span>
          </div>
        </div>
        <p className="text-xs font-semibold text-[#39566F]">Ambiente: <span className="uppercase">{environment}</span></p>
        {simulatorEnabled && (
          <div className="space-y-2 rounded-xl border border-[#F2D8A8] bg-[#FFF8E8] p-3 text-xs text-[#8A5A12]">
            <p className="flex items-center gap-2 font-bold"><AlertTriangle size={14} /> Simulación local (no envía a MATIAS)</p>
            <label className="flex items-center gap-2"><input type="checkbox" checked={simulate} onChange={(event) => setSimulate(event.target.checked)} /> Usar proveedor simulado</label>
            {simulate && (
              <label className="block space-y-1">Escenario
                <select className={field} value={scenario} onChange={(event) => setScenario(event.target.value)}>
                  <option value="success">Aceptada (simulada)</option>
                  <option value="rejected">Rechazada (simulada)</option>
                  <option value="uncertain">Estado incierto (simulado)</option>
                </select>
              </label>
            )}
            <p>El resultado simulado se identifica como tal y no constituye validación DIAN.</p>
          </div>
        )}
      </div>
    </Modal>
  );
}

export function EmissionProgressModal({
  open,
  state,
  onClose,
  onReconcile,
  reconciling,
}: {
  open: boolean;
  state: EmissionState;
  onClose: () => void;
  onReconcile: () => void;
  reconciling: boolean;
}) {
  const final = ["validated", "rejected", "uncertain", "failed"].includes(state.attemptStatus) || ["validated", "rejected", "uncertain"].includes(state.invoiceStatus);
  const steps = [
    { key: "prepared", label: "Información fiscal verificada", done: ["prepared", "sending", "queued", "validated", "rejected", "uncertain"].includes(state.invoiceStatus) },
    { key: "stock", label: "Existencias reservadas", done: ["reserved", "confirmed"].includes(state.inventoryState) },
    { key: "quota", label: "Cupo reservado", done: ["reserved", "consumed"].includes(state.quotaState) },
    { key: "sending", label: state.simulated ? "Documento procesado (simulación local)" : "Documento enviado a MATIAS", done: ["sending", "validated", "rejected", "uncertain"].includes(state.invoiceStatus) || ["sending", "validated", "rejected", "uncertain", "failed"].includes(state.attemptStatus) },
    { key: "result", label: "Resultado fiscal recibido", done: ["validated", "rejected", "uncertain"].includes(state.invoiceStatus) },
  ];
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Procesando factura electrónica"
      size="md"
      footer={
        <>
          <button type="button" className={secondary} onClick={onClose}>{final ? "Cerrar" : "Seguir en segundo plano"}</button>
          {(state.invoiceStatus === "uncertain" || state.attemptStatus === "uncertain") && (
            <button type="button" className={primary} onClick={onReconcile} disabled={reconciling}>
              {reconciling ? "Consultando…" : "Consultar estado"}
            </button>
          )}
        </>
      }
    >
      <div className="space-y-3 text-sm text-[#39566F]">
        <div className="flex items-center gap-3 rounded-xl bg-[#F8FCFF] p-3">
          {final ? <CheckCircle2 size={20} className="text-[#178C68]" /> : <Loader2 size={20} className="animate-spin text-[#246FC1]" />}
          <div>
            <p className="font-bold text-[#102F4B]">{final ? "Operación finalizada" : "Procesando…"}</p>
            <p className="text-xs text-[#526E85]">Estado: {statusLabel(state.invoiceStatus)} · intento {statusLabel(state.attemptStatus)}</p>
          </div>
        </div>
        <ul className="space-y-2">
          {steps.map((step) => (
            <li key={step.key} className="flex items-center gap-2 text-xs">
              {step.done ? <CheckCircle2 size={14} className="text-[#178C68]" /> : <Clock3 size={14} className="text-[#8AA0B3]" />}
              {step.label}
            </li>
          ))}
        </ul>
        {state.lastError && <p className="rounded-xl bg-[#FFF4E0] p-2 text-xs text-[#8A5A12]">{state.lastError}</p>}
      </div>
    </Modal>
  );
}

export function EmissionResultModal({
  open,
  state,
  total,
  pdfUrl,
  documentsPending,
  onClose,
  onView,
  onNew,
  onEmail,
  onReconcile,
  reconciling,
}: {
  open: boolean;
  state: EmissionState;
  total: number;
  pdfUrl?: string;
  documentsPending?: boolean;
  onClose: () => void;
  onView: () => void;
  onNew: () => void;
  onEmail: () => void;
  onReconcile: () => void;
  reconciling: boolean;
}) {
  const validated = state.invoiceStatus === "validated";
  const rejected = state.invoiceStatus === "rejected";
  const uncertain = state.invoiceStatus === "uncertain" || state.attemptStatus === "uncertain";
  return (
    <Modal open={open} onClose={onClose} title={validated ? "Factura validada" : rejected ? "Factura rechazada" : "Factura pendiente"} size="md"
      footer={
        <>
          <button type="button" className={secondary} onClick={onClose}>Cerrar</button>
          {validated && pdfUrl && <a className={secondary} href={pdfUrl} target="_blank" rel="noreferrer">Descargar PDF</a>}
          {validated && pdfUrl && <button type="button" className={secondary} onClick={() => window.open(`${pdfUrl}${pdfUrl.includes("?") ? "&" : "?"}inline=1`, "_blank", "noopener,noreferrer")}>Imprimir</button>}
          {validated && <button type="button" className={secondary} onClick={onNew}>Crear nueva factura</button>}
          {validated && <button type="button" className={secondary} onClick={onEmail}>Enviar por correo</button>}
          {validated && <button type="button" className={primary} onClick={onView}>Ver factura</button>}
          {uncertain && <button type="button" className={primary} onClick={onReconcile} disabled={reconciling}>{reconciling ? "Consultando…" : "Consultar estado"}</button>}
          {rejected && <button type="button" className={primary} onClick={onNew}>Crear nueva factura</button>}
        </>
      }>
      <div className="space-y-4 text-center">
        <div className={`mx-auto grid h-14 w-14 place-items-center rounded-full ${validated ? "bg-[#D8F5EB] text-[#178C68]" : rejected ? "bg-[#FDEBED] text-[#9B2C3F]" : "bg-[#FFF4E0] text-[#8A5A12]"}`}>
          {validated ? <CheckCircle2 size={30} /> : rejected ? <XCircle size={30} /> : <Clock3 size={30} />}
        </div>
        <div>
          <p className="text-lg font-extrabold text-[#102F4B]">{validated ? "Factura electrónica validada" : rejected ? (state.simulated ? "El documento simulado fue rechazado" : "La DIAN rechazó el documento") : "Resultado pendiente"}</p>
          {state.fiscalNumber && <p className="mt-1 font-mono text-sm font-bold text-[#246FC1]">{state.fiscalNumber}</p>}
          <p className="mt-1 text-xl font-extrabold text-[#102F4B]">{formatMoneyCOP(total)}</p>
        </div>
        {state.simulated && <p className="rounded-xl bg-[#FFF4E0] p-2 text-xs font-bold text-[#8A5A12]">SIMULACIÓN LOCAL — no es una validación DIAN real.</p>}
        <div className="space-y-2 text-left text-xs">
          <StatusRow label="Estado fiscal" value={state.invoiceStatus} tone={validated ? "ok" : rejected ? "error" : "warn"} />
          <StatusRow label="Inventario" value={state.inventoryState || "pendiente"} tone={state.inventoryState === "confirmed" ? "ok" : "warn"} />
          <StatusRow label="Cupo" value={state.quotaState || "pendiente"} tone={state.quotaState === "consumed" ? "ok" : "warn"} />
          {validated && <StatusRow label="Documento PDF" value={pdfUrl ? "Disponible" : documentsPending ? "Preparando" : "No disponible"} tone={pdfUrl ? "ok" : "warn"} />}
          {state.cufe && <StatusRow label="CUFE" value={state.cufe} />}
        </div>
        {rejected && state.rejectionReason && <p className="rounded-xl bg-[#FFF6F7] p-3 text-left text-xs text-[#9B2C3F]">{state.rejectionReason}</p>}
        {uncertain && <p className="rounded-xl bg-[#FFF8E8] p-3 text-left text-xs text-[#8A5A12]">La operación quedó registrada. No se reenviará automáticamente; consulta el estado antes de cualquier reintento.</p>}
        {state.lastError && <p className="rounded-xl bg-[#FFF4E0] p-3 text-left text-xs text-[#8A5A12]">{state.lastError}</p>}
      </div>
    </Modal>
  );
}
