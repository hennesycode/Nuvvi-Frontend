import { useEffect, useMemo, useState } from "react";
import { Banknote, CheckCircle2, CreditCard, Delete, FileText, Layers, Plus, Receipt, Smartphone, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { formatMoneyCOP } from "@/pages/portal/billing/money";
import type { PosPaymentMethod } from "@/services/posApi";

type PaymentLineDraft = {
  key: string;
  payment_method_id: string;
  received_amount: string;
  reference: string;
};

type Props = {
  isOpen: boolean;
  onClose: () => void;
  totalAmount: number;
  defaultDocumentMode: "pos_equivalent" | "fev";
  paymentMethods: PosPaymentMethod[];
  isSubmitting: boolean;
  errorMessage?: string | null;
  onConfirm: (payload: {
    document_mode: "pos_equivalent" | "fev";
    payments: Array<{ payment_method_id: string; received_amount: string; reference?: string }>;
  }) => void;
};

const QUICK_CASH_VALUES = [10000, 20000, 50000, 100000, 200000];

export function PosCheckoutModal({
  isOpen,
  onClose,
  totalAmount,
  defaultDocumentMode,
  paymentMethods,
  isSubmitting,
  errorMessage,
  onConfirm,
}: Props) {
  const activeMethods = useMemo(() => paymentMethods.filter((m) => m.is_active), [paymentMethods]);
  const cashMethod = useMemo(() => activeMethods.find((m) => m.affects_cash_drawer) || activeMethods[0], [activeMethods]);

  const [documentMode, setDocumentMode] = useState<"pos_equivalent" | "fev">(defaultDocumentMode);
  const [combinedMode, setCombinedMode] = useState(false);
  const [lines, setLines] = useState<PaymentLineDraft[]>([]);
  const [focusedKey, setFocusedKey] = useState<string>("");

  useEffect(() => {
    if (!isOpen) return;
    setDocumentMode(defaultDocumentMode);
    setCombinedMode(false);
    if (cashMethod) {
      const k = `pay-${Date.now()}`;
      setLines([
        {
          key: k,
          payment_method_id: cashMethod.id,
          received_amount: String(Math.round(totalAmount)),
          reference: "",
        },
      ]);
      setFocusedKey(k);
    }
  }, [isOpen, defaultDocumentMode, cashMethod, totalAmount]);

  const methodMap = useMemo(() => new Map(activeMethods.map((m) => [m.id, m])), [activeMethods]);

  const summary = useMemo(() => {
    let remaining = Math.round(totalAmount * 100) / 100;
    let appliedTotal = 0;
    let changeTotal = 0;
    let hasElectronicOverpay = false;
    let missingReference = false;

    const nonCashFirst = [...lines].sort((a, b) => {
      const ma = methodMap.get(a.payment_method_id)?.affects_cash_drawer ? 1 : 0;
      const mb = methodMap.get(b.payment_method_id)?.affects_cash_drawer ? 1 : 0;
      return ma - mb;
    });

    for (const l of nonCashFirst) {
      const pm = methodMap.get(l.payment_method_id);
      const val = Math.max(0, Number(l.received_amount || 0));
      if (!pm || val <= 0) continue;
      if (pm.requires_reference && !l.reference.trim()) {
        missingReference = true;
      }
      if (pm.affects_cash_drawer) {
        const applied = remaining > 0 ? Math.min(val, remaining) : 0;
        const change = Math.max(0, val - applied);
        remaining = Math.max(0, Math.round((remaining - applied) * 100) / 100);
        appliedTotal += applied;
        changeTotal += change;
      } else {
        if (val > remaining + 0.001) {
          hasElectronicOverpay = true;
        }
        const applied = val;
        remaining = Math.max(0, Math.round((remaining - applied) * 100) / 100);
        appliedTotal += applied;
      }
    }

    const totalRounded = Math.round(totalAmount * 100) / 100;
    const appliedRounded = Math.round(appliedTotal * 100) / 100;
    const validSum = Math.abs(appliedRounded - totalRounded) < 0.01 && totalRounded > 0;
    return {
      remaining,
      appliedTotal: appliedRounded,
      changeTotal: Math.round(changeTotal * 100) / 100,
      hasElectronicOverpay,
      missingReference,
      canConfirm: validSum && !hasElectronicOverpay && !missingReference,
    };
  }, [lines, methodMap, totalAmount]);

  const focusedLine = lines.find((l) => l.key === focusedKey) || lines[0];
  const focusedMethod = focusedLine ? methodMap.get(focusedLine.payment_method_id) : undefined;

  const updateLine = (key: string, patch: Partial<PaymentLineDraft>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const selectSingleMethod = (pm: PosPaymentMethod) => {
    setCombinedMode(false);
    const k = lines[0]?.key || `pay-${Date.now()}`;
    setLines([
      {
        key: k,
        payment_method_id: pm.id,
        received_amount: String(Math.round(totalAmount)),
        reference: "",
      },
    ]);
    setFocusedKey(k);
  };

  const addCombinedLine = () => {
    const fallback = activeMethods.find((m) => !lines.some((l) => l.payment_method_id === m.id)) || activeMethods[0];
    if (!fallback) return;
    const k = `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setLines((prev) => [
      ...prev,
      {
        key: k,
        payment_method_id: fallback.id,
        received_amount: summary.remaining > 0 ? String(Math.round(summary.remaining)) : "0",
        reference: "",
      },
    ]);
    setFocusedKey(k);
  };

  const handlePadDigit = (token: string) => {
    if (!focusedLine) return;
    const cur = focusedLine.received_amount === "0" ? "" : focusedLine.received_amount;
    if (token === "C") {
      updateLine(focusedLine.key, { received_amount: "0" });
      return;
    }
    if (token === "BACK") {
      const next = cur.slice(0, -1);
      updateLine(focusedLine.key, { received_amount: next || "0" });
      return;
    }
    updateLine(focusedLine.key, { received_amount: `${cur}${token}`.slice(0, 12) });
  };

  const methodIcon = (pm: PosPaymentMethod) => {
    if (pm.category === "cash") return <Banknote size={15} />;
    if (pm.category === "card") return <CreditCard size={15} />;
    if (pm.category === "transfer") return <Smartphone size={15} />;
    return <Receipt size={15} />;
  };

  const handleConfirm = () => {
    if (!summary.canConfirm || isSubmitting) return;
    onConfirm({
      document_mode: documentMode,
      payments: lines
        .filter((l) => Number(l.received_amount || 0) > 0)
        .map((l) => ({
          payment_method_id: l.payment_method_id,
          received_amount: String(Number(l.received_amount || 0)),
          reference: l.reference.trim() || undefined,
        })),
    });
  };

  return (
    <Modal
      open={isOpen}
      onClose={isSubmitting ? () => undefined : onClose}
      title="Cobrar venta POS"
      description="Registra los medios de pago recibidos y selecciona el documento electrónico."
      size="lg"
      busy={isSubmitting}
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-[#64748B]">
            {summary.hasElectronicOverpay ? (
              <span className="font-semibold text-[#C8374B]">Los medios electrónicos no pueden exceder el saldo restante.</span>
            ) : summary.missingReference ? (
              <span className="font-semibold text-[#C8374B]">Ingresa la referencia de operación en los pagos electrónicos.</span>
            ) : summary.remaining > 0 ? (
              <span className="font-semibold text-[#B45309]">Falta por aplicar: {formatMoneyCOP(summary.remaining)}</span>
            ) : (
              <span className="font-semibold text-[#13795B]">Cobro cuadrado · Listo para confirmar</span>
            )}
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="rounded-xl border border-[#D4DFEA] px-4 py-2.5 text-sm font-semibold text-[#4E647B] hover:bg-[#F8FBFE] disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!summary.canConfirm || isSubmitting}
              onClick={handleConfirm}
              className="inline-flex items-center gap-2 rounded-xl bg-[#1D74C5] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#165FA5] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCircle2 size={16} />
              {isSubmitting ? "Confirmando y emitiendo..." : "Confirmar venta"}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {errorMessage && (
          <div className="rounded-xl border border-[#F3B8C0] bg-[#FFF5F6] px-3.5 py-2.5 text-xs font-semibold text-[#9B2C3F]">
            {errorMessage}
          </div>
        )}
        {/* Total destacado */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-[#102F4B] p-4 text-white sm:col-span-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-sky-200">Total a pagar</p>
            <p className="mt-1 text-3xl font-black tracking-tight">{formatMoneyCOP(totalAmount)}</p>
          </div>
          <div className="rounded-2xl border border-[#DCE6F0] bg-[#F8FBFE] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Cambio a entregar</p>
            <p className="mt-1 text-2xl font-black text-[#13795B]">{formatMoneyCOP(summary.changeTotal)}</p>
          </div>
        </div>

        {/* Selección rápida de medios de pago */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-[#4E647B]">Medio de pago</span>
            <button
              type="button"
              onClick={() => {
                setCombinedMode((v) => !v);
                if (!combinedMode && lines.length === 1 && cashMethod) {
                  setFocusedKey(lines[0].key);
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                combinedMode
                  ? "border-[#1D74C5] bg-[#EFF6FC] text-[#1D74C5]"
                  : "border-[#D4DFEA] bg-white text-[#4E647B] hover:bg-[#F8FBFE]"
              }`}
            >
              <Layers size={13} /> Pago combinado
            </button>
          </div>

          {!combinedMode && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {activeMethods.map((pm) => {
                const selected = lines[0]?.payment_method_id === pm.id;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => selectSingleMethod(pm)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                      selected
                        ? "border-[#1D74C5] bg-[#EFF6FC] text-[#102F4B] ring-1 ring-[#1D74C5]"
                        : "border-[#DCE6F0] bg-white text-[#4E647B] hover:border-[#B6CAE0]"
                    }`}
                  >
                    <span className="text-[#1D74C5]">{methodIcon(pm)}</span>
                    <span className="truncate">{pm.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Detalle de pagos + teclado táctil */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-7">
            {lines.map((line, idx) => {
              const pm = methodMap.get(line.payment_method_id);
              const isFocused = focusedLine?.key === line.key;
              return (
                <div
                  key={line.key}
                  onClick={() => setFocusedKey(line.key)}
                  className={`rounded-xl border p-3 transition ${
                    isFocused ? "border-[#1D74C5] bg-[#F8FBFE]" : "border-[#DCE6F0] bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    {combinedMode ? (
                      <select
                        value={line.payment_method_id}
                        onChange={(e) => updateLine(line.key, { payment_method_id: e.target.value })}
                        className="rounded-lg border border-[#D4DFEA] bg-white px-2.5 py-1.5 text-xs font-bold text-[#102F4B]"
                      >
                        {activeMethods.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-xs font-bold text-[#102F4B]">
                        {pm?.name || "Pago"} {pm?.affects_cash_drawer ? "(Efectivo en caja)" : "(Medio electrónico)"}
                      </span>
                    )}
                    {combinedMode && lines.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLines((prev) => prev.filter((x) => x.key !== line.key));
                        }}
                        className="rounded-lg p-1 text-[#C8374B] hover:bg-[#FFF5F6]"
                        aria-label={`Quitar pago ${idx + 1}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="text-[11px] font-semibold text-[#64748B]">Valor recibido</label>
                      <input
                        type="number"
                        min={0}
                        step="100"
                        value={line.received_amount}
                        onFocus={() => setFocusedKey(line.key)}
                        onChange={(e) => updateLine(line.key, { received_amount: e.target.value })}
                        className="mt-1 w-full rounded-xl border border-[#D4DFEA] bg-white px-3 py-2 text-base font-extrabold text-[#102F4B]"
                      />
                    </div>
                    {pm?.requires_reference && (
                      <div>
                        <label className="text-[11px] font-semibold text-[#64748B]">Referencia / Aprobación *</label>
                        <input
                          type="text"
                          value={line.reference}
                          placeholder="Ej. APROB-4821"
                          onChange={(e) => updateLine(line.key, { reference: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-[#D4DFEA] bg-white px-3 py-2 text-sm text-[#102F4B]"
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {combinedMode && (
              <button
                type="button"
                onClick={addCombinedLine}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#9DBAD6] py-2 text-xs font-bold text-[#1D74C5] hover:bg-[#F8FBFE]"
              >
                <Plus size={14} /> Agregar otro medio de pago
              </button>
            )}

            {/* Sugeridos de efectivo */}
            {focusedMethod?.affects_cash_drawer && focusedLine && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    updateLine(focusedLine.key, {
                      received_amount: String(Math.round(summary.remaining + Number(focusedLine.received_amount || 0))),
                    })
                  }
                  className="rounded-lg border border-[#BCE2D5] bg-[#F2FBF8] px-2.5 py-1 text-xs font-bold text-[#13795B]"
                >
                  Pago exacto
                </button>
                {QUICK_CASH_VALUES.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => updateLine(focusedLine.key, { received_amount: String(val) })}
                    className="rounded-lg border border-[#DCE6F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#102F4B] hover:bg-[#F8FBFE]"
                  >
                    {formatMoneyCOP(val)}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Teclado numérico táctil */}
          <div className="rounded-2xl border border-[#DCE6F0] bg-[#F8FBFE] p-3 lg:col-span-5">
            <div className="grid grid-cols-3 gap-1.5">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0"].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handlePadDigit(d)}
                  className="rounded-xl border border-[#DCE6F0] bg-white py-2.5 text-sm font-extrabold text-[#102F4B] shadow-2xs hover:bg-[#EFF6FC] active:scale-95"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handlePadDigit("BACK")}
                className="flex items-center justify-center rounded-xl border border-[#DCE6F0] bg-white py-2.5 text-[#4E647B] hover:bg-[#FFF5F6]"
                aria-label="Borrar dígito"
              >
                <Delete size={16} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => handlePadDigit("C")}
              className="mt-1.5 w-full rounded-xl border border-[#DCE6F0] bg-white py-1.5 text-xs font-bold text-[#64748B] hover:bg-[#F1F5F9]"
            >
              Limpiar monto
            </button>
          </div>
        </div>

        {/* Documento fiscal */}
        <div className="rounded-2xl border border-[#DCE6F0] bg-[#F8FBFE] p-3">
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#4E647B]">Documento electrónico a emitir</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setDocumentMode("pos_equivalent")}
              className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                documentMode === "pos_equivalent"
                  ? "border-[#1D74C5] bg-white ring-1 ring-[#1D74C5]"
                  : "border-[#DCE6F0] bg-white/70"
              }`}
            >
              <Receipt size={18} className="text-[#1D74C5]" />
              <div>
                <p className="text-xs font-bold text-[#102F4B]">POS electrónico (Documento 20)</p>
                <p className="text-[11px] text-[#64748B]">Documento equivalente con CUDE</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setDocumentMode("fev")}
              className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                documentMode === "fev"
                  ? "border-[#1D74C5] bg-white ring-1 ring-[#1D74C5]"
                  : "border-[#DCE6F0] bg-white/70"
              }`}
            >
              <FileText size={18} className="text-[#1D74C5]" />
              <div>
                <p className="text-xs font-bold text-[#102F4B]">Factura electrónica (FEV)</p>
                <p className="text-[11px] text-[#64748B]">Factura de venta con CUFE</p>
              </div>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
