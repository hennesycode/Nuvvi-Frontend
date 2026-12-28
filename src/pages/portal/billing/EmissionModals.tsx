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

export type EmissionTaxGroup = {
  tax_id: string;
  code: string;
  name: string;
  rate: number;
  kind: "percent" | "fixed";
  taxable_base: number;
  amount: number;
};

export type EmissionSummary = {
  customerName: string;
  customerDni: string;
  references: number;
  subtotal: number;
  subtotalNet?: number;
  discounts: number;
  taxes: number;
  taxGroups?: EmissionTaxGroup[];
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
  const selectedResolution = resolutions.find((item) => item.id === resolutionId);
  const taxGroups = summary.taxGroups || [];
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
        <div className="grid gap-3 rounded-2xl border border-[#E4F0FA] bg-[#F8FCFF] p-4 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">Cliente</p>
            <p className="mt-0.5 text-sm font-extrabold text-[#102F4B]">{summary.customerName}</p>
            <p className="text-xs font-medium text-[#526E85]">{summary.customerDni}</p>
          </div>
          <div className="flex flex-col justify-between sm:items-end">
            <div className="sm:text-right">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">Operación</p>
              <p className="mt-0.5 text-sm font-bold text-[#102F4B]">{summary.references} {summary.references === 1 ? "referencia" : "referencias"} · {summary.paymentLabel}</p>
            </div>
            <span
              className={`mt-2 inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                environment === "production"
                  ? "bg-[#E6F7F1] text-[#178C68]"
                  : "bg-[#FFF4E0] text-[#8A5A12]"
              }`}
            >
              Ambiente: {environment}
            </span>
          </div>
        </div>

        <label className="block space-y-1.5 text-xs font-bold text-[#39566F]">
          <span>Resolución de numeración</span>
          <select className={field} value={resolutionId} onChange={(event) => setResolutionId(event.target.value)}>
            <option value="">Selecciona una resolución</option>
            {resolutions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.resolution_number} · {item.prefix || "sin prefijo"} ({item.date_from} a {item.date_up})
              </option>
            ))}
          </select>
          {selectedResolution && (
            <p className="text-[11px] font-medium text-[#6C8398]">
              Prefijo <span className="font-bold text-[#102F4B]">{selectedResolution.prefix || "Sin prefijo"}</span> · Vigencia {selectedResolution.date_from} al {selectedResolution.date_up}
            </p>
          )}
        </label>

        <div className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white">
          <div className="space-y-3 p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#39566F]">Subtotal</span>
              <span className="text-base font-bold tabular-nums text-[#102F4B]">{formatMoneyCOP(summary.subtotal)}</span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#39566F]">Descuentos</span>
              <span className={`text-base font-bold tabular-nums ${summary.discounts > 0 ? "text-[#178C68]" : "text-[#526E85]"}`}>
                −{formatMoneyCOP(summary.discounts)}
              </span>
            </div>

            {summary.discounts > 0 && summary.subtotalNet !== undefined && (
              <div className="flex items-center justify-between border-t border-dashed border-[#E4F0FA] pt-2 text-xs font-semibold text-[#526E85]">
                <span>Subtotal neto (base gravable)</span>
                <span className="tabular-nums text-[#102F4B]">{formatMoneyCOP(summary.subtotalNet)}</span>
              </div>
            )}

            <div className="border-t border-[#EEF6FC] pt-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#39566F]">Impuestos</span>
                <span className="text-base font-bold tabular-nums text-[#102F4B]">{formatMoneyCOP(summary.taxes)}</span>
              </div>
              {taxGroups.length > 0 ? (
                <div className="mt-2 space-y-1.5 rounded-xl bg-[#F8FCFF] px-3 py-2.5">
                  {taxGroups.map((group) => {
                    const label = group.name.includes("%")
                      ? group.name
                      : `${group.name} ${group.kind === "percent" ? `${group.rate}%` : "fijo"}`;
                    return (
                      <div key={`${group.tax_id}-${group.rate}-${group.kind}`} className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#526E85]">
                          {label} <span className="font-normal text-[#6C8398]">(base {formatMoneyCOP(group.taxable_base)})</span>
                        </span>
                        <span className="font-bold tabular-nums text-[#102F4B]">{formatMoneyCOP(group.amount)}</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-1.5 text-xs text-[#6C8398]">Sin impuestos aplicables (exento o excluido).</p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between bg-[#102F4B] px-4 py-3.5 text-white">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#B8D8F8]">Total a pagar</p>
              <p className="text-[11px] text-[#9CC5F3]">Incluye subtotal, descuentos e impuestos</p>
            </div>
            <span className="text-2xl font-extrabold tabular-nums">{formatMoneyCOP(summary.total)}</span>
          </div>
        </div>

        {simulatorEnabled && (
          <div className="space-y-2 rounded-xl border border-[#F2D8A8] bg-[#FFF8E8] p-3 text-xs text-[#8A5A12]">
            <p className="flex items-center gap-2 font-bold"><AlertTriangle size={14} /> Simulación local (no envía a la DIAN)</p>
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

export type EmissionDocumentType = "invoice" | "credit_note" | "debit_note";

const DOC_LABELS: Record<EmissionDocumentType, { singular: string; full: string; codeLabel: string; createNew: string }> = {
  invoice: {
    singular: "Factura",
    full: "Factura electrónica",
    codeLabel: "CUFE",
    createNew: "Crear nueva factura",
  },
  credit_note: {
    singular: "Nota crédito",
    full: "Nota crédito electrónica",
    codeLabel: "CUDE",
    createNew: "Crear nueva nota crédito",
  },
  debit_note: {
    singular: "Nota débito",
    full: "Nota débito electrónica",
    codeLabel: "CUDE",
    createNew: "Crear nueva nota débito",
  },
};

export function EmissionProgressModal({
  open,
  state,
  onClose,
  onReconcile,
  reconciling,
  documentType = "invoice",
}: {
  open: boolean;
  state: EmissionState;
  onClose: () => void;
  onReconcile: () => void;
  reconciling: boolean;
  documentType?: EmissionDocumentType;
}) {
  const labels = DOC_LABELS[documentType];
  const final = ["validated", "rejected", "uncertain", "failed"].includes(state.attemptStatus) || ["validated", "rejected", "uncertain"].includes(state.invoiceStatus);
  const steps = [
    { key: "prepared", label: "Información fiscal verificada", done: ["prepared", "sending", "queued", "validated", "rejected", "uncertain"].includes(state.invoiceStatus) },
    { key: "stock", label: "Existencias reservadas", done: ["reserved", "confirmed"].includes(state.inventoryState) },
    { key: "quota", label: "Cupo reservado", done: ["reserved", "consumed"].includes(state.quotaState) },
    { key: "sending", label: state.simulated ? "Documento procesado (simulación local)" : "Documento enviado a la DIAN", done: ["sending", "validated", "rejected", "uncertain"].includes(state.invoiceStatus) || ["sending", "validated", "rejected", "uncertain", "failed"].includes(state.attemptStatus) },
    { key: "result", label: "Resultado fiscal recibido", done: ["validated", "rejected", "uncertain"].includes(state.invoiceStatus) },
  ];
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Procesando ${labels.full.toLowerCase()}`}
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
  onReconcile,
  reconciling,
  documentType = "invoice",
}: {
  open: boolean;
  state: EmissionState;
  total: number;
  pdfUrl?: string;
  documentsPending?: boolean;
  onClose: () => void;
  onView: () => void;
  onNew: () => void;
  onReconcile: () => void;
  reconciling: boolean;
  documentType?: EmissionDocumentType;
}) {
  const labels = DOC_LABELS[documentType];
  const [printing, setPrinting] = useState(false);
  const validated = state.invoiceStatus === "validated";
  const rejected = state.invoiceStatus === "rejected";
  const failed = !validated && !rejected && state.attemptStatus === "failed";
  const uncertain = !validated && !rejected && !failed && (state.invoiceStatus === "uncertain" || state.attemptStatus === "uncertain");
  const errorDetail = !validated ? (state.rejectionReason || state.lastError) : "";
  const footerBtnSecondary = "rounded-xl border border-[#D9ECFA] bg-white px-5 py-2.5 text-sm font-bold text-[#246FC1] hover:bg-[#F8FCFF] disabled:opacity-40";
  const footerBtnPrimary = "rounded-xl bg-[#246FC1] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50";

  const handlePrint = async () => {
    if (!pdfUrl || printing) return;
    setPrinting(true);
    const inlineUrl = `${pdfUrl}${pdfUrl.includes("?") ? "&" : "?"}inline=1`;
    try {
      const response = await fetch(inlineUrl, { credentials: "include" });
      if (!response.ok) throw new Error("pdf_fetch_failed");
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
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

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        validated
          ? `${labels.singular} validada`
          : rejected
            ? `${labels.singular} rechazada`
            : failed
              ? `Error al enviar ${labels.singular.toLowerCase()}`
              : `${labels.singular} pendiente`
      }
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-3">
          <button type="button" className={footerBtnSecondary} onClick={onClose}>Cerrar</button>
          {validated && pdfUrl && <a className={footerBtnSecondary} href={pdfUrl} target="_blank" rel="noreferrer">Descargar PDF</a>}
          {validated && pdfUrl && <button type="button" className={footerBtnSecondary} disabled={printing} onClick={handlePrint}>{printing ? "Preparando…" : "Imprimir"}</button>}
          {uncertain && <button type="button" className={footerBtnSecondary} onClick={onReconcile} disabled={reconciling}>{reconciling ? "Consultando…" : "Consultar estado"}</button>}
          {(rejected || failed) && <button type="button" className={footerBtnSecondary} onClick={onNew}>{labels.createNew}</button>}
          <button type="button" className={footerBtnPrimary} onClick={onView}>Ver resumen</button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className={`flex flex-col items-center rounded-2xl border p-5 text-center ${
          validated
            ? "border-[#BEEAD9] bg-[#F1FBF7]"
            : rejected || failed
              ? "border-[#F5C6CD] bg-[#FFF5F6]"
              : "border-[#F2D8A8] bg-[#FFF9EC]"
        }`}>
          <div className={`grid h-14 w-14 place-items-center rounded-full ${
            validated
              ? "bg-[#D8F5EB] text-[#178C68]"
              : rejected || failed
                ? "bg-[#FDEBED] text-[#9B2C3F]"
                : "bg-[#FFF4E0] text-[#8A5A12]"
          }`}>
            {validated ? <CheckCircle2 size={30} /> : rejected || failed ? <XCircle size={30} /> : <Clock3 size={30} />}
          </div>
          <p className="mt-3 text-lg font-extrabold text-[#102F4B]">
            {validated
              ? `${labels.full} validada por la DIAN`
              : rejected
                ? (state.simulated ? "El documento simulado fue rechazado" : "La DIAN rechazó el documento")
                : failed
                  ? "No se pudo completar el envío"
                  : "Envío en proceso o pendiente"}
          </p>
          {state.fiscalNumber && <p className="mt-1 font-mono text-sm font-bold text-[#246FC1]">{state.fiscalNumber}</p>}
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#102F4B]">{formatMoneyCOP(total)}</p>
        </div>

        {state.simulated && (
          <p className="rounded-xl bg-[#FFF4E0] p-2.5 text-center text-xs font-bold text-[#8A5A12]">
            SIMULACIÓN LOCAL — no es una validación DIAN real.
          </p>
        )}

        <div className="space-y-2 text-xs">
          <StatusRow label="Estado fiscal" value={state.invoiceStatus} tone={validated ? "ok" : rejected || failed ? "error" : "warn"} />
          <StatusRow label="Inventario" value={state.inventoryState || "pendiente"} tone={state.inventoryState === "confirmed" ? "ok" : "warn"} />
          <StatusRow label="Cupo" value={state.quotaState || "pendiente"} tone={state.quotaState === "consumed" ? "ok" : "warn"} />
          {validated && (pdfUrl || documentsPending) && (
            <StatusRow label="Documento PDF" value={pdfUrl ? "Disponible" : "Preparando"} tone={pdfUrl ? "ok" : "warn"} />
          )}
          {state.cufe && <StatusRow label={labels.codeLabel} value={state.cufe} />}
        </div>

        {errorDetail && (
          <div className="rounded-2xl border border-[#F5C6CD] bg-[#FFF5F6] p-4 text-left">
            <p className="text-xs font-extrabold uppercase tracking-wide text-[#9B2C3F]">Detalle del error</p>
            <p className="mt-1 text-sm font-medium text-[#7A1E2E]">{errorDetail}</p>
          </div>
        )}

        {uncertain && (
          <p className="rounded-xl bg-[#FFF8E8] p-3 text-left text-xs text-[#8A5A12]">
            La operación quedó registrada. No se reenviará automáticamente; consulta el estado antes de cualquier reintento.
          </p>
        )}
      </div>
    </Modal>
  );
}
