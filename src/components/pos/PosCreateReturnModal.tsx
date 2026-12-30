import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { formatMoneyCOP } from "@/pages/portal/billing/money";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { resolveFiscalFeedback } from "@/utils/fiscalFeedback";
import { posApi, type PosPaymentMethod, type PosReturn, type PosSale } from "@/services/posApi";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
  sale: PosSale | null;
  registerId: string;
  paymentMethods: PosPaymentMethod[];
  onCreated: (posReturn: PosReturn) => void;
};

const OPERATIONS = [
  { value: "partial_return", label: "Devolución parcial" },
  { value: "full_return", label: "Devolución total" },
  { value: "void", label: "Anulación" },
  { value: "discount", label: "Descuento posterior" },
  { value: "exchange", label: "Cambio de producto" },
  { value: "debit_increase", label: "Ajuste por aumento (Nota débito)" },
] as const;

const CREDIT_REASONS = [
  { code: "1", label: "Devolución parcial de bienes y/o no aceptación parcial" },
  { code: "2", label: "Anulación de documento electrónico" },
  { code: "3", label: "Rebaja o descuento parcial o total" },
  { code: "4", label: "Ajuste de precio" },
];

const DEBIT_REASONS = [
  { code: "9", label: "Cambio de valor / ajuste por aumento" },
  { code: "7", label: "Gastos por cobrar" },
];

export function PosCreateReturnModal({
  isOpen,
  onClose,
  companyId,
  sale,
  registerId,
  paymentMethods,
  onCreated,
}: Props) {
  const [operationKind, setOperationKind] = useState<(typeof OPERATIONS)[number]["value"]>("partial_return");
  const [reasonCode, setReasonCode] = useState("1");
  const [notes, setNotes] = useState("");
  const [returnToInventory, setReturnToInventory] = useState(true);
  const [itemCondition, setItemCondition] = useState<"good" | "damaged" | "defective">("good");
  const [qtyByLine, setQtyByLine] = useState<Record<string, string>>({});
  const [confirmRefundNow, setConfirmRefundNow] = useState(true);
  const [refundMethodId, setRefundMethodId] = useState("");
  const [refundReference, setRefundReference] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [idemKey, setIdemKey] = useState("");

  const availQuery = useQuery({
    queryKey: ["pos-sale-return-avail", companyId, sale?.id],
    enabled: Boolean(isOpen && companyId && sale?.id),
    queryFn: () => posApi.getReturnAvailability(companyId, sale!.id),
  });

  useEffect(() => {
    if (!isOpen || !sale) return;
    setOperationKind("partial_return");
    setReasonCode("1");
    setNotes("");
    setReturnToInventory(true);
    setItemCondition("good");
    setConfirmRefundNow(true);
    setRefundReference("");
    setIdemKey(
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`
    );
    const activePm = paymentMethods.find((m) => m.is_active && m.affects_cash_drawer) || paymentMethods.find((m) => m.is_active);
    if (activePm) setRefundMethodId(activePm.id);
  }, [isOpen, sale, paymentMethods]);

  useEffect(() => {
    if (!availQuery.data) return;
    const init: Record<string, string> = {};
    for (const l of availQuery.data.lines) {
      init[l.line_id] = operationKind === "full_return" || operationKind === "void" ? l.available_quantity : "0";
    }
    setQtyByLine(init);
  }, [availQuery.data, operationKind]);

  const isDebit = operationKind === "debit_increase";
  const noInventoryOp = operationKind === "discount" || operationKind === "debit_increase";
  const reasons = isDebit ? DEBIT_REASONS : CREDIT_REASONS;

  useEffect(() => {
    setReasonCode(isDebit ? "9" : operationKind === "void" ? "2" : operationKind === "discount" ? "3" : "1");
    if (noInventoryOp) setReturnToInventory(false);
  }, [operationKind, isDebit, noInventoryOp]);

  const estimatedTotal = useMemo(() => {
    if (!availQuery.data) return 0;
    let sum = 0;
    for (const l of availQuery.data.lines) {
      const q = Math.max(0, Number(qtyByLine[l.line_id] || 0));
      sum += q * Number(l.unit_total || 0);
    }
    return Math.round(sum * 100) / 100;
  }, [availQuery.data, qtyByLine]);

  const isCreditSale = Boolean(availQuery.data?.is_credit_sale);
  const maxPaidRefund = Number(availQuery.data?.max_refundable_amount || 0);
  const receivableDebt = Number(availQuery.data?.receivable_balance_due || 0);
  const allowedRefundNow = isCreditSale
    ? Math.max(0, Math.min(maxPaidRefund, Math.round((estimatedTotal - receivableDebt) * 100) / 100))
    : estimatedTotal;

  useEffect(() => {
    if (isCreditSale && allowedRefundNow <= 0) {
      setConfirmRefundNow(false);
    }
  }, [isCreditSale, allowedRefundNow]);

  if (!sale) return null;

  const selectedPm = paymentMethods.find((m) => m.id === refundMethodId);

  const handleConfirm = async () => {
    if (submitting || estimatedTotal <= 0) return;
    const lines = (availQuery.data?.lines || [])
      .filter((l) => Number(qtyByLine[l.line_id] || 0) > 0)
      .map((l) => ({
        original_line_id: l.line_id,
        quantity: qtyByLine[l.line_id],
      }));
    if (lines.length === 0) {
      inventoryToast.error("Indica al menos una cantidad a devolver.");
      return;
    }

    setSubmitting(true);
    try {
      const reasonObj = reasons.find((r) => r.code === reasonCode);
      const shouldRefundNow = !isDebit && confirmRefundNow && allowedRefundNow > 0;
      const res = await posApi.createReturn(companyId, {
        sale_id: sale.id,
        register_id: registerId || sale.register_id,
        idempotency_key: idemKey,
        operation_kind: operationKind,
        reason_code: reasonCode,
        reason_label: reasonObj?.label || "",
        notes,
        lines,
        return_to_inventory: noInventoryOp ? false : returnToInventory,
        item_condition: noInventoryOp || !returnToInventory ? "none" : itemCondition,
        confirm_refund_now: shouldRefundNow,
        refunds:
          shouldRefundNow && refundMethodId
            ? [{ payment_method_id: refundMethodId, amount: String(allowedRefundNow), reference: refundReference }]
            : [],
      });
      const feedback = resolveFiscalFeedback(res.pos_return, {
        label: `Devolución ${res.pos_return.return_number}`,
        operation: "emit",
      });
      inventoryToast[feedback.toastType](feedback.title, feedback.description);
      onCreated(res.pos_return);
      onClose();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "No se pudo registrar la devolución.";
      inventoryToast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={isOpen}
      onClose={submitting ? () => undefined : onClose}
      title="Crear devolución o nota de ajuste"
      description={`Venta: ${sale.sale_number || sale.id.slice(0, 8)} · Cliente: ${sale.customer_name}`}
      size="lg"
      busy={submitting}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-extrabold text-[#102F4B]">
            Total devolución: <span className="text-[#1D74C5]">{formatMoneyCOP(estimatedTotal)}</span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-xl border border-[#D4DFEA] px-4 py-2 text-xs font-bold text-[#4E647B]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={submitting || estimatedTotal <= 0}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white hover:bg-[#165FA5] disabled:opacity-50"
            >
              <RotateCcw size={14} /> {submitting ? "Procesando..." : "Confirmar devolución"}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="font-bold text-[#4E647B]">Tipo de operación</label>
            <select
              value={operationKind}
              onChange={(e) => setOperationKind(e.target.value as (typeof OPERATIONS)[number]["value"])}
              className="mt-1 w-full rounded-xl border border-[#D4DFEA] bg-white px-3 py-2 text-xs font-semibold text-[#102F4B]"
            >
              {OPERATIONS.map((op) => (
                <option key={op.value} value={op.value}>
                  {op.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-bold text-[#4E647B]">Motivo fiscal DIAN</label>
            <select
              value={reasonCode}
              onChange={(e) => setReasonCode(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#D4DFEA] bg-white px-3 py-2 text-xs font-semibold text-[#102F4B]"
            >
              {reasons.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.code} · {r.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Productos y cantidades */}
        <div className="overflow-x-auto rounded-2xl border border-[#DCE6F0]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FBFE] text-[11px] font-bold uppercase text-[#64748B]">
              <tr>
                <th className="px-3 py-2">Producto</th>
                <th className="px-3 py-2 text-right">Vendidos</th>
                <th className="px-3 py-2 text-right">Disp.</th>
                <th className="px-3 py-2 text-right">Devolver</th>
                <th className="px-3 py-2 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3F8]">
              {(availQuery.data?.lines || []).map((l) => {
                const qty = Number(qtyByLine[l.line_id] || 0);
                const sub = qty * Number(l.unit_total || 0);
                return (
                  <tr key={l.line_id}>
                    <td className="px-3 py-2 font-semibold text-[#102F4B]">{l.product_name}</td>
                    <td className="px-3 py-2 text-right font-semibold text-[#102F4B]">{Number(l.sold_quantity)}</td>
                    <td className="px-3 py-2 text-right text-[#13795B] font-bold">{Number(l.available_quantity)}</td>
                    <td className="px-3 py-2 text-right">
                      <input
                        type="number"
                        min={0}
                        max={isDebit ? undefined : Number(l.available_quantity)}
                        step="1"
                        value={qtyByLine[l.line_id] ?? "0"}
                        onChange={(e) => setQtyByLine((prev) => ({ ...prev, [l.line_id]: e.target.value }))}
                        className="w-20 rounded-lg border border-[#D4DFEA] px-2 py-1 text-right font-bold text-[#102F4B]"
                      />
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-[#102F4B]">{formatMoneyCOP(sub)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Inventario y reintegro */}
        {!noInventoryOp && (
          <div className="rounded-2xl border border-[#DCE6F0] bg-[#F8FBFE] p-3 space-y-2">
            <p className="font-bold text-[#102F4B]">¿Regresa la mercancía al inventario?</p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setReturnToInventory(true)}
                className={`rounded-lg border px-3 py-1.5 font-bold ${
                  returnToInventory ? "border-[#1D74C5] bg-[#EFF6FC] text-[#1D74C5]" : "border-[#D4DFEA] bg-white text-[#4E647B]"
                }`}
              >
                Sí, ingresar al Kardex
              </button>
              <button
                type="button"
                onClick={() => setReturnToInventory(false)}
                className={`rounded-lg border px-3 py-1.5 font-bold ${
                  !returnToInventory ? "border-[#1D74C5] bg-[#EFF6FC] text-[#1D74C5]" : "border-[#D4DFEA] bg-white text-[#4E647B]"
                }`}
              >
                No (sin movimiento físico)
              </button>
              {returnToInventory && (
                <select
                  value={itemCondition}
                  onChange={(e) => setItemCondition(e.target.value as "good" | "damaged" | "defective")}
                  className="ml-auto rounded-lg border border-[#D4DFEA] bg-white px-2.5 py-1.5 font-semibold text-[#102F4B]"
                >
                  <option value="good">Buen estado (vendible)</option>
                  <option value="damaged">Dañado (ubicación no vendible)</option>
                  <option value="defective">Defectuoso (cuarentena)</option>
                </select>
              )}
            </div>
          </div>
        )}

        {!isDebit && (
          <div className="space-y-2 rounded-2xl border border-[#DCE6F0] bg-white p-3">
            {isCreditSale && (
              <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FC] px-3 py-2 text-[11px] text-[#102F4B]">
                <p className="font-bold text-[#1D74C5]">Venta a crédito o mixta vinculada a cartera</p>
                <p className="mt-0.5 text-[#526E85]">
                  Pagado real: <strong>{formatMoneyCOP(availQuery.data?.real_paid_total || 0)}</strong> · Saldo pendiente:{" "}
                  <strong>{formatMoneyCOP(receivableDebt)}</strong> · Máximo reintegrable hoy:{" "}
                  <strong>{formatMoneyCOP(allowedRefundNow)}</strong>.
                  {allowedRefundNow <= 0
                    ? " Esta devolución se descontará directamente del saldo en cartera sin salida de caja."
                    : " Si no reintegras ahora, el excedente quedará como saldo a favor explícito."}
                </p>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-[#102F4B]">Reintegro de dinero</p>
              <label className="flex items-center gap-1.5 font-semibold text-[#4E647B]">
                <input
                  type="checkbox"
                  disabled={isCreditSale && allowedRefundNow <= 0}
                  checked={confirmRefundNow && allowedRefundNow > 0}
                  onChange={(e) => setConfirmRefundNow(e.target.checked)}
                />
                Confirmar reintegro ahora ({formatMoneyCOP(allowedRefundNow)})
              </label>
            </div>
            {confirmRefundNow && allowedRefundNow > 0 && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <select
                  value={refundMethodId}
                  onChange={(e) => setRefundMethodId(e.target.value)}
                  className="rounded-xl border border-[#D4DFEA] bg-white px-3 py-2 font-semibold text-[#102F4B]"
                >
                  {paymentMethods
                    .filter((m) => m.is_active)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} {m.affects_cash_drawer ? "(Efectivo caja)" : ""}
                      </option>
                    ))}
                </select>
                {selectedPm?.requires_reference && (
                  <input
                    type="text"
                    value={refundReference}
                    onChange={(e) => setRefundReference(e.target.value)}
                    placeholder="Referencia del reintegro *"
                    className="rounded-xl border border-[#D4DFEA] px-3 py-2 text-[#102F4B]"
                  />
                )}
              </div>
            )}
          </div>
        )}

        <div>
          <label className="font-bold text-[#4E647B]">Observaciones</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Detalle comercial de la devolución o ajuste..."
            className="mt-1 w-full rounded-xl border border-[#D4DFEA] px-3 py-2 text-[#102F4B]"
          />
        </div>
      </div>
    </Modal>
  );
}
