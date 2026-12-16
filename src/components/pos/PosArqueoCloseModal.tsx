import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Coins, Download, Lock, Printer } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { formatMoneyCOP } from "@/pages/portal/billing/money";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { posApi, type PosShift } from "@/services/posApi";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
  shift: PosShift | null;
  denominations: number[];
  blindCashCount?: boolean;
  onClosed: (closedShift: PosShift) => void;
};

const DEFAULT_DENOMS = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50];

export function PosArqueoCloseModal({
  isOpen,
  onClose,
  companyId,
  shift,
  denominations,
  blindCashCount = false,
  onClosed,
}: Props) {
  const denomList = denominations.length > 0 ? denominations : DEFAULT_DENOMS;
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [countMode, setCountMode] = useState<"direct" | "denominations">("direct");
  const [directCount, setDirectCount] = useState("0");
  const [denomCounts, setDenomCounts] = useState<Record<string, number>>({});
  const [cashDelivered, setCashDelivered] = useState("0");
  const [cashKept, setCashKept] = useState("0");
  const [nextBase, setNextBase] = useState("0");
  const [differenceReason, setDifferenceReason] = useState("");
  const [closingNotes, setClosingNotes] = useState("");
  const [idemKey, setIdemKey] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [closedResult, setClosedResult] = useState<PosShift | null>(null);

  useEffect(() => {
    if (!isOpen || !shift) return;
    setStep(1);
    setCountMode("direct");
    setDirectCount(shift.expected_cash_amount ? String(Math.round(Number(shift.expected_cash_amount))) : "0");
    setDenomCounts({});
    setCashDelivered("0");
    setCashKept("0");
    setNextBase("0");
    setDifferenceReason("");
    setClosingNotes("");
    setClosedResult(null);
    setIdemKey(
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`
    );
  }, [isOpen, shift]);

  const countedTotal = useMemo(() => {
    if (countMode === "direct") {
      return Math.max(0, Math.round(Number(directCount || 0) * 100) / 100);
    }
    return denomList.reduce((acc, d) => acc + d * Math.max(0, Number(denomCounts[String(d)] || 0)), 0);
  }, [countMode, directCount, denomCounts, denomList]);

  useEffect(() => {
    setCashKept(String(countedTotal));
    setCashDelivered("0");
  }, [countedTotal]);

  if (!shift) return null;

  const isBlind = blindCashCount && shift.expected_cash_amount === null;
  const expectedVal = shift.expected_cash_amount !== null ? Number(shift.expected_cash_amount) : null;
  const diffVal = expectedVal !== null ? Math.round((countedTotal - expectedVal) * 100) / 100 : null;
  const hasDiff = diffVal !== null && Math.abs(diffVal) > 0.01;

  const handleConfirmClose = async () => {
    if (submitting) return;
    if (hasDiff && !differenceReason.trim() && !closingNotes.trim()) {
      inventoryToast.error("Indica el motivo de la diferencia antes de confirmar el cierre.");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        ...(countMode === "denominations"
          ? { denomination_counts: denomCounts }
          : { counted_cash_amount: String(countedTotal) }),
        closing_notes: closingNotes,
        difference_reason: differenceReason,
        cash_delivered_amount: cashDelivered || "0",
        cash_kept_in_drawer: cashKept || "0",
        next_shift_base_amount: nextBase || "0",
        closing_idempotency_key: idemKey,
      };
      const res = await posApi.closeShift(companyId, shift.id, payload);
      setClosedResult(res);
      inventoryToast.success(`Turno ${res.shift_number || res.register_name} cerrado correctamente.`);
      onClosed(res);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "No se pudo cerrar el turno.";
      inventoryToast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrintClose = async () => {
    if (!closedResult) return;
    const html = await posApi.fetchShiftCloseReceiptHtml(companyId, closedResult.id);
    const w = window.open("", "_blank", "width=420,height=680");
    if (w) {
      w.document.open();
      w.document.write(html);
      w.document.close();
      setTimeout(() => w.print(), 250);
    }
  };

  const handleDownloadPdf = async () => {
    if (!closedResult) return;
    const blob = await posApi.fetchShiftCloseReceiptPdfBlob(companyId, closedResult.id);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cierre_${closedResult.shift_number || closedResult.id}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Modal
      open={isOpen}
      onClose={submitting ? () => undefined : onClose}
      title={closedResult ? "Cierre de turno registrado" : `Arqueo y cierre · ${shift.register_name}`}
      description={`${shift.establishment_name} · Turno ${shift.shift_number || shift.id.slice(0, 8)} · Cajero: ${shift.cashier_email}`}
      size="lg"
      busy={submitting}
      footer={
        closedResult ? (
          <div className="flex w-full flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={handlePrintClose}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFEA] px-3.5 py-2 text-xs font-bold text-[#102F4B]"
            >
              <Printer size={14} /> Imprimir cierre
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFEA] px-3.5 py-2 text-xs font-bold text-[#102F4B]"
            >
              <Download size={14} /> Descargar PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-[#102F4B] px-4 py-2 text-xs font-bold text-white"
            >
              Finalizar
            </button>
          </div>
        ) : (
          <div className="flex w-full items-center justify-between gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={step === 1 ? onClose : () => setStep((s) => (s === 3 ? 2 : 1))}
              className="rounded-xl border border-[#D4DFEA] px-4 py-2 text-xs font-bold text-[#4E647B]"
            >
              {step === 1 ? "Cancelar" : "Anterior"}
            </button>
            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                className="rounded-xl bg-[#1D74C5] px-5 py-2 text-xs font-bold text-white hover:bg-[#165FA5]"
              >
                Continuar
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmClose}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#13795B] px-5 py-2 text-xs font-bold text-white hover:bg-[#0F634A] disabled:opacity-50"
              >
                <Lock size={14} /> {submitting ? "Confirmando cierre..." : "Confirmar cierre"}
              </button>
            )}
          </div>
        )
      }
    >
      {closedResult ? (
        <div className="space-y-4 text-xs">
          <div className="flex items-start gap-3 rounded-2xl border border-[#BCE2D5] bg-[#F2FBF8] p-4">
            <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-[#13795B]" />
            <div>
              <p className="font-bold text-[#102F4B]">Cierre conciliado y bloqueado correctamente.</p>
              <p className="mt-0.5 text-[#4E647B]">
                El comprobante interno de cierre queda disponible para impresión térmica (58/80 mm) o PDF Carta.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 rounded-2xl border border-[#DCE6F0] bg-[#F8FBFE] p-4">
            <div>
              <p className="text-[#64748B]">Efectivo esperado</p>
              <p className="mt-0.5 text-base font-extrabold text-[#102F4B]">
                {formatMoneyCOP(closedResult.reconciled_expected_cash || closedResult.expected_cash_amount || 0)}
              </p>
            </div>
            <div>
              <p className="text-[#64748B]">Efectivo contado</p>
              <p className="mt-0.5 text-base font-extrabold text-[#102F4B]">
                {formatMoneyCOP(closedResult.counted_cash_amount || 0)}
              </p>
            </div>
            <div>
              <p className="text-[#64748B]">Diferencia</p>
              <p
                className={`mt-0.5 text-base font-extrabold ${
                  Number(closedResult.cash_difference || 0) === 0 ? "text-[#13795B]" : "text-[#C8374B]"
                }`}
              >
                {formatMoneyCOP(closedResult.cash_difference || 0)}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4 text-xs">
          {/* Indicador de pasos */}
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[#DCE6F0] bg-[#F8FBFE] p-2">
            {[
              { id: 1, label: "1. Conteo de efectivo" },
              { id: 2, label: "2. Conciliación" },
              { id: 3, label: "3. Confirmación" },
            ].map((item) => (
              <div
                key={item.id}
                className={`rounded-xl px-3 py-2 text-center font-bold transition ${
                  step === item.id ? "bg-[#1D74C5] text-white shadow-2xs" : "text-[#64748B]"
                }`}
              >
                {item.label}
              </div>
            ))}
          </div>

          {step === 1 && (
            <div className="space-y-3">
              {isBlind && (
                <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FC] p-3 text-[#1E3A8A]">
                  <strong>Arqueo ciego habilitado:</strong> registra el conteo físico antes de visualizar el efectivo esperado por el sistema.
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCountMode("direct")}
                  className={`rounded-xl border px-3.5 py-2 font-bold ${
                    countMode === "direct" ? "border-[#1D74C5] bg-[#EFF6FC] text-[#1D74C5]" : "border-[#D4DFEA] text-[#4E647B]"
                  }`}
                >
                  Digitar total contado
                </button>
                <button
                  type="button"
                  onClick={() => setCountMode("denominations")}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 font-bold ${
                    countMode === "denominations"
                      ? "border-[#1D74C5] bg-[#EFF6FC] text-[#1D74C5]"
                      : "border-[#D4DFEA] text-[#4E647B]"
                  }`}
                >
                  <Coins size={14} /> Contar billetes y monedas
                </button>
              </div>

              {countMode === "direct" ? (
                <div className="rounded-2xl border border-[#DCE6F0] bg-white p-4">
                  <label className="font-bold text-[#102F4B]">Total efectivo físico contado</label>
                  <input
                    type="number"
                    min={0}
                    step="100"
                    value={directCount}
                    onChange={(e) => setDirectCount(e.target.value)}
                    className="mt-2 w-full rounded-xl border border-[#D4DFEA] px-4 py-3 text-xl font-black text-[#102F4B]"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#DCE6F0] bg-white p-3 sm:grid-cols-3">
                  {denomList.map((d) => {
                    const cnt = denomCounts[String(d)] || 0;
                    return (
                      <div key={d} className="rounded-xl border border-[#EEF3F8] bg-[#F8FBFE] p-2.5">
                        <div className="flex items-center justify-between font-bold text-[#102F4B]">
                          <span>{formatMoneyCOP(d)}</span>
                          <span className="text-[11px] text-[#1D74C5]">{formatMoneyCOP(d * cnt)}</span>
                        </div>
                        <input
                          type="number"
                          min={0}
                          value={cnt || ""}
                          placeholder="0"
                          onChange={(e) =>
                            setDenomCounts((prev) => ({ ...prev, [String(d)]: Math.max(0, Number(e.target.value || 0)) }))
                          }
                          className="mt-1.5 w-full rounded-lg border border-[#D4DFEA] bg-white px-2.5 py-1.5 text-right font-bold text-[#102F4B]"
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-between rounded-2xl bg-[#102F4B] p-4 text-white">
                <span className="font-bold uppercase tracking-wide text-sky-200">Total contado</span>
                <span className="text-2xl font-black">{formatMoneyCOP(countedTotal)}</span>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#DCE6F0] bg-[#F8FBFE] p-3.5">
                  <p className="text-[#64748B]">Efectivo esperado</p>
                  <p className="mt-1 text-lg font-extrabold text-[#102F4B]">
                    {expectedVal !== null ? formatMoneyCOP(expectedVal) : "Oculto (arqueo ciego)"}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#DCE6F0] bg-[#F8FBFE] p-3.5">
                  <p className="text-[#64748B]">Efectivo contado</p>
                  <p className="mt-1 text-lg font-extrabold text-[#102F4B]">{formatMoneyCOP(countedTotal)}</p>
                </div>
                <div
                  className={`rounded-2xl border p-3.5 ${
                    diffVal === null
                      ? "border-[#DCE6F0] bg-[#F8FBFE]"
                      : diffVal === 0
                        ? "border-[#BCE2D5] bg-[#F2FBF8]"
                        : "border-[#F5C6CD] bg-[#FFF5F6]"
                  }`}
                >
                  <p className="text-[#64748B]">Diferencia</p>
                  <p className="mt-1 text-lg font-extrabold text-[#102F4B]">
                    {diffVal !== null ? formatMoneyCOP(diffVal) : "Se calculará al confirmar"}
                  </p>
                </div>
              </div>

              {shift.payment_breakdown && !shift.payment_breakdown.blind_mode && (
                <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#DCE6F0] bg-white p-3 sm:grid-cols-4">
                  <div>
                    <p className="text-[#64748B]">Ventas efectivo</p>
                    <p className="font-bold text-[#102F4B]">{formatMoneyCOP(shift.payment_breakdown.cash_sales_net || 0)}</p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">Tarjetas</p>
                    <p className="font-bold text-[#102F4B]">{formatMoneyCOP(shift.payment_breakdown.card_sales_total || 0)}</p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">Transferencias / Billeteras</p>
                    <p className="font-bold text-[#102F4B]">{formatMoneyCOP(shift.payment_breakdown.transfer_sales_total || 0)}</p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">Devoluciones efectivo</p>
                    <p className="font-bold text-[#C8374B]">-{formatMoneyCOP(shift.payment_breakdown.cash_refunds_total || 0)}</p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#DCE6F0] bg-white p-3.5 sm:grid-cols-3">
                <div>
                  <label className="font-bold text-[#4E647B]">Efectivo entregado</label>
                  <input
                    type="number"
                    min={0}
                    value={cashDelivered}
                    onChange={(e) => {
                      const d = Math.max(0, Number(e.target.value || 0));
                      setCashDelivered(e.target.value);
                      setCashKept(String(Math.max(0, countedTotal - d)));
                    }}
                    className="mt-1 w-full rounded-xl border border-[#D4DFEA] px-3 py-2 font-bold text-[#102F4B]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#4E647B]">Queda físicamente en caja</label>
                  <input
                    type="number"
                    min={0}
                    value={cashKept}
                    onChange={(e) => setCashKept(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D4DFEA] px-3 py-2 font-bold text-[#102F4B]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#4E647B]">Base siguiente turno</label>
                  <input
                    type="number"
                    min={0}
                    value={nextBase}
                    onChange={(e) => setNextBase(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D4DFEA] px-3 py-2 font-bold text-[#102F4B]"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              {hasDiff && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-[#F5C6CD] bg-[#FFF5F6] p-3.5 text-[#9B2C3F]">
                  <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                  <div>
                    <p className="font-bold">Se detectó una diferencia de {formatMoneyCOP(diffVal || 0)}.</p>
                    <p className="mt-0.5">Registra el motivo de la diferencia; si la política lo exige, requiere usuario administrador.</p>
                  </div>
                </div>
              )}
              <div>
                <label className="font-bold text-[#102F4B]">Motivo de la diferencia {hasDiff ? "*" : "(opcional)"}</label>
                <input
                  type="text"
                  value={differenceReason}
                  onChange={(e) => setDifferenceReason(e.target.value)}
                  placeholder="Explica el sobrante o faltante si aplica..."
                  className="mt-1 w-full rounded-xl border border-[#D4DFEA] px-3 py-2 text-[#102F4B]"
                />
              </div>
              <div>
                <label className="font-bold text-[#102F4B]">Observaciones generales de cierre</label>
                <textarea
                  rows={2}
                  value={closingNotes}
                  onChange={(e) => setClosingNotes(e.target.value)}
                  placeholder="Notas operativas del turno..."
                  className="mt-1 w-full rounded-xl border border-[#D4DFEA] px-3 py-2 text-[#102F4B]"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
