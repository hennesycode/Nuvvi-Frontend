import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Banknote, CalendarClock, CheckCircle2, CreditCard, Delete, FileText, Layers, Plus, Receipt, Smartphone, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { formatMoneyCOP } from "@/pages/portal/billing/money";
import type { PosPaymentMethod } from "@/services/posApi";
import { getBogotaTodayISO } from "@/utils/receivables";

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
  customer?: { id: string | null; name: string; dni: string };
  isSubmitting: boolean;
  errorMessage?: string | null;
  onConfirm: (payload: {
    document_mode: "pos_equivalent" | "fev";
    payments: Array<{ payment_method_id: string; received_amount: string; reference?: string }>;
    credit_amount?: string;
    credit_due_date?: string;
  }) => void;
};

const QUICK_CASH_VALUES = [10000, 20000, 50000, 100000, 200000];

function addDaysISO(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function PosCheckoutModal({
  isOpen,
  onClose,
  totalAmount,
  defaultDocumentMode,
  paymentMethods,
  customer,
  isSubmitting,
  errorMessage,
  onConfirm,
}: Props) {
  const activeMethods = useMemo(() => paymentMethods.filter((m) => m.is_active), [paymentMethods]);
  const cashMethod = useMemo(() => activeMethods.find((m) => m.affects_cash_drawer) || activeMethods[0], [activeMethods]);

  const [documentMode, setDocumentMode] = useState<"pos_equivalent" | "fev">(defaultDocumentMode);
  const [saleTerms, setSaleTerms] = useState<"cash" | "credit">("cash");
  const [creditDueDate, setCreditDueDate] = useState(() => addDaysISO(getBogotaTodayISO(), 30));
  const [combinedMode, setCombinedMode] = useState(false);
  const [lines, setLines] = useState<PaymentLineDraft[]>([]);
  const [focusedKey, setFocusedKey] = useState<string>("");

  const hasIdentifiedCustomer = Boolean(
    customer?.id && String(customer.dni || "").trim() && String(customer.dni || "").trim() !== "222222222222"
  );

  useEffect(() => {
    if (!isOpen) return;
    setDocumentMode(defaultDocumentMode);
    setSaleTerms("cash");
    setCreditDueDate(addDaysISO(getBogotaTodayISO(), 30));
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

  const switchTerms = (next: "cash" | "credit") => {
    setSaleTerms(next);
    if (next === "credit") {
      setDocumentMode("fev");
      setCombinedMode(false);
      if (cashMethod) {
        const k = lines[0]?.key || `pay-${Date.now()}`;
        setLines([
          {
            key: k,
            payment_method_id: cashMethod.id,
            received_amount: "0",
            reference: "",
          },
        ]);
        setFocusedKey(k);
      }
    } else if (cashMethod) {
      setDocumentMode(defaultDocumentMode);
      const k = lines[0]?.key || `pay-${Date.now()}`;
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
  };

  const methodMap = useMemo(() => new Map(activeMethods.map((m) => [m.id, m])), [activeMethods]);

  const summary = useMemo(() => {
    const totalRounded = Math.round(totalAmount * 100) / 100;
    let remaining = totalRounded;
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

    const appliedRounded = Math.round(appliedTotal * 100) / 100;
    const creditAmount = saleTerms === "credit" ? Math.max(0, Math.round((totalRounded - appliedRounded) * 100) / 100) : 0;
    const validSum =
      saleTerms === "credit"
        ? totalRounded > 0 && creditAmount > 0 && appliedRounded <= totalRounded
        : Math.abs(appliedRounded - totalRounded) < 0.01 && totalRounded > 0;
    const todayIso = getBogotaTodayISO();
    const validDueDate = saleTerms !== "credit" || (Boolean(creditDueDate) && creditDueDate >= todayIso);
    const customerOk = saleTerms !== "credit" || hasIdentifiedCustomer;
    const docOk = saleTerms !== "credit" || documentMode === "fev";

    return {
      remaining,
      appliedTotal: appliedRounded,
      creditAmount,
      changeTotal: Math.round(changeTotal * 100) / 100,
      hasElectronicOverpay,
      missingReference,
      validDueDate,
      customerOk,
      docOk,
      canConfirm: validSum && !hasElectronicOverpay && !missingReference && validDueDate && customerOk && docOk,
    };
  }, [lines, methodMap, totalAmount, saleTerms, creditDueDate, hasIdentifiedCustomer, documentMode]);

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
        received_amount: saleTerms === "credit" ? (lines[0]?.received_amount || "0") : String(Math.round(totalAmount)),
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
    const paidLines = lines
      .filter((l) => Number(l.received_amount || 0) > 0)
      .map((l) => ({
        payment_method_id: l.payment_method_id,
        received_amount: String(Number(l.received_amount || 0)),
        reference: l.reference.trim() || undefined,
      }));
    onConfirm({
      document_mode: saleTerms === "credit" ? "fev" : documentMode,
      payments: paidLines,
      ...(saleTerms === "credit"
        ? {
            credit_amount: summary.creditAmount.toFixed(2),
            credit_due_date: creditDueDate,
          }
        : {}),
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
            {saleTerms === "credit" && !summary.customerOk ? (
              <span className="font-semibold text-[#C8374B]">Selecciona un cliente identificado antes de vender a crédito.</span>
            ) : saleTerms === "credit" && !summary.validDueDate ? (
              <span className="font-semibold text-[#C8374B]">El vencimiento no puede estar en el pasado.</span>
            ) : saleTerms === "credit" && summary.creditAmount <= 0 ? (
              <span className="font-semibold text-[#B45309]">El valor a crédito debe ser mayor a $ 0 (o cambia a Contado).</span>
            ) : summary.hasElectronicOverpay ? (
              <span className="font-semibold text-[#C8374B]">Los medios electrónicos no pueden exceder el saldo restante.</span>
            ) : summary.missingReference ? (
              <span className="font-semibold text-[#C8374B]">Ingresa la referencia de operación en los pagos electrónicos.</span>
            ) : saleTerms !== "credit" && summary.remaining > 0 ? (
              <span className="font-semibold text-[#B45309]">Falta por aplicar: {formatMoneyCOP(summary.remaining)}</span>
            ) : saleTerms === "credit" ? (
              <span className="font-semibold text-[#13795B]">
                Recibido hoy: {formatMoneyCOP(summary.appliedTotal)} · Cartera: {formatMoneyCOP(summary.creditAmount)}
              </span>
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
        {/* Selector Contado vs Crédito o Mixto */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#DCE6F0] bg-[#F8FBFE] p-1.5">
          <button
            type="button"
            onClick={() => switchTerms("cash")}
            className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
              saleTerms === "cash" ? "bg-white text-[#102F4B] shadow-sm ring-1 ring-[#DCE6F0]" : "text-[#64748B]"
            }`}
          >
            Pago de contado
          </button>
          <button
            type="button"
            onClick={() => switchTerms("credit")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
              saleTerms === "credit" ? "bg-white text-[#1D74C5] shadow-sm ring-1 ring-[#BFDBFE]" : "text-[#64748B]"
            }`}
          >
            <CalendarClock size={14} /> Crédito o mixto
          </button>
        </div>

        {/* Total destacado */}
        <div className={`grid grid-cols-1 gap-3 ${saleTerms === "credit" ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
          <div className={`rounded-2xl bg-[#102F4B] p-4 text-white ${saleTerms === "credit" ? "sm:col-span-2" : "sm:col-span-2"}`}>
            <p className="text-[11px] font-bold uppercase tracking-wider text-sky-200">Total venta</p>
            <p className="mt-1 text-2xl font-black tabular-nums tracking-tight sm:text-3xl">{formatMoneyCOP(totalAmount)}</p>
          </div>
          {saleTerms === "credit" ? (
            <>
              <div className="rounded-2xl border border-[#BCE2D5] bg-[#F2FBF8] p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#13795B]">Recibido hoy</p>
                <p className="mt-1 text-lg font-black tabular-nums text-[#13795B]">{formatMoneyCOP(summary.appliedTotal)}</p>
              </div>
              <div className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FC] p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#1D74C5]">A crédito (cartera)</p>
                <p className="mt-1 text-lg font-black tabular-nums text-[#1D74C5]">{formatMoneyCOP(summary.creditAmount)}</p>
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-[#DCE6F0] bg-[#F8FBFE] p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Cambio a entregar</p>
              <p className="mt-1 text-2xl font-black tabular-nums text-[#13795B]">{formatMoneyCOP(summary.changeTotal)}</p>
            </div>
          )}
        </div>

        {saleTerms === "credit" && (
          <div className="space-y-2.5 rounded-2xl border border-[#BFDBFE] bg-[#F4F9FE] p-3.5 text-xs">
            {!hasIdentifiedCustomer && (
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] p-2.5 text-[#9B2C3F]">
                <AlertCircle size={15} className="mt-0.5 shrink-0" />
                <p className="font-semibold">
                  Las ventas a crédito requieren un cliente identificado (no Consumidor final). Cierra este modal y selecciona un cliente.
                </p>
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="pos-credit-due" className="block text-[11px] font-bold text-[#102F4B]">
                  Fecha de vencimiento (Colombia) *
                </label>
                <input
                  id="pos-credit-due"
                  type="date"
                  min={getBogotaTodayISO()}
                  value={creditDueDate}
                  onChange={(e) => setCreditDueDate(e.target.value)}
                  className="mt-1 h-10 w-full min-w-0 rounded-xl border border-[#CFE4F5] bg-white px-3 text-xs font-semibold text-[#102F4B]"
                />
              </div>
              <div className="flex flex-wrap items-end gap-1.5">
                {[
                  { label: "Hoy", days: 0 },
                  { label: "+15d", days: 15 },
                  { label: "+30d", days: 30 },
                  { label: "+60d", days: 60 },
                ].map((opt) => (
                  <button
                    key={opt.days}
                    type="button"
                    onClick={() => setCreditDueDate(addDaysISO(getBogotaTodayISO(), opt.days))}
                    className="h-9 rounded-lg border border-[#CFE4F5] bg-white px-2.5 text-[11px] font-bold text-[#1D74C5] hover:bg-[#EAF4FE]"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[11px] text-[#526E85]">
              Deja el valor recibido en <strong>$ 0</strong> para venta totalmente a crédito, o ingresa el abono inicial para venta mixta. Solo el dinero recibido hoy entra a caja.
            </p>
          </div>
        )}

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
              disabled={saleTerms === "credit"}
              onClick={() => setDocumentMode("pos_equivalent")}
              className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                saleTerms === "credit"
                  ? "cursor-not-allowed border-[#E2E8F0] bg-[#F1F5F9] opacity-55"
                  : documentMode === "pos_equivalent"
                    ? "border-[#1D74C5] bg-white ring-1 ring-[#1D74C5]"
                    : "border-[#DCE6F0] bg-white/70"
              }`}
            >
              <Receipt size={18} className="text-[#1D74C5]" />
              <div>
                <p className="text-xs font-bold text-[#102F4B]">POS electrónico (Documento 20)</p>
                <p className="text-[11px] text-[#64748B]">
                  {saleTerms === "credit" ? "Solo para ventas de contado" : "Documento equivalente con CUDE"}
                </p>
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
