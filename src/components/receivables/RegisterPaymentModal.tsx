import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Loader2, Wallet } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { formatMoneyCOP } from "@/pages/portal/billing/money";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { posApi } from "@/services/posApi";
import { receivablesApi, type ReceivableAccount } from "@/services/receivablesApi";
import {
  formatDateCO,
  formatReceivablePaymentError,
  getBogotaTodayISO,
  projectReceivablePayment,
  validateReceivablePayment,
} from "@/utils/receivables";

function makeIdempotencyKey() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `pay-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

interface RegisterPaymentModalProps {
  open: boolean;
  companyId: string;
  account: ReceivableAccount | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export function RegisterPaymentModal({ open, companyId, account, onClose, onSuccess }: RegisterPaymentModalProps) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(() => getBogotaTodayISO());
  const [meansPaymentId, setMeansPaymentId] = useState<number>(10);
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [collectionShiftId, setCollectionShiftId] = useState("");
  const [idemKey, setIdemKey] = useState(makeIdempotencyKey);
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const lastPayloadSigRef = useRef("");

  const meansQuery = useQuery({
    queryKey: ["receivables-payment-means", companyId],
    enabled: Boolean(open && companyId),
    staleTime: 300_000,
    queryFn: () => receivablesApi.getPaymentMeans(companyId),
  });

  const openShiftsQuery = useQuery({
    queryKey: ["pos-open-shifts-for-cartera", companyId],
    enabled: Boolean(open && companyId && meansPaymentId === 10),
    queryFn: () => posApi.listShifts(companyId, "open"),
  });

  useEffect(() => {
    if (open && account) {
      setAmount(Number(account.balance_due) > 0 ? String(Number(account.balance_due).toFixed(2)) : "");
      setPaymentDate(getBogotaTodayISO());
      setMeansPaymentId(10);
      setReference("");
      setNotes("");
      setCollectionShiftId("");
      setSubmitError("");
      setIdemKey(makeIdempotencyKey());
      lastPayloadSigRef.current = "";
    }
  }, [open, account]);

  const balanceDue = Number(account?.balance_due || 0);
  const validationError = useMemo(
    () => validateReceivablePayment(amount, balanceDue, paymentDate),
    [amount, balanceDue, paymentDate]
  );
  const { amount: numericAmount, projectedBalance, willBePaid } = useMemo(
    () => projectReceivablePayment(balanceDue, amount),
    [balanceDue, amount]
  );

  const handleSubmit = async () => {
    if (!account || validationError || submitting) return;
    setSubmitting(true);
    setSubmitError("");
    const payloadBase = {
      amount: numericAmount.toFixed(2),
      payment_date: paymentDate,
      means_payment_id: meansPaymentId,
      reference: reference.trim(),
      notes: notes.trim(),
    };
    const sig = JSON.stringify({ accountId: account.id, ...payloadBase });
    const effectiveKey = !lastPayloadSigRef.current || lastPayloadSigRef.current === sig ? idemKey : makeIdempotencyKey();
    if (effectiveKey !== idemKey) {
      setIdemKey(effectiveKey);
    }
    lastPayloadSigRef.current = sig;
    try {
      const res = await receivablesApi.registerPayment(companyId, account.id, {
        ...payloadBase,
        idempotency_key: effectiveKey,
        ...(meansPaymentId === 10 && collectionShiftId ? { collection_shift_id: collectionShiftId } : {}),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["receivables-summary", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["receivables-accounts", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["receivables-detail", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["receivables-by-invoice", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["invoices", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["pos-open-shifts-for-cartera", companyId] }),
      ]);
      inventoryToast.success(
        `Recaudo ${res.payment.receipt_number} registrado`,
        willBePaid ? "La factura quedó pagada en su totalidad." : `Nuevo saldo pendiente: ${formatMoneyCOP(res.account.balance_due)}.`
      );
      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      const msg = formatReceivablePaymentError(err);
      setSubmitError(msg);
      inventoryToast.error("No se pudo registrar el abono", msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (!account) return null;

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="Registrar abono"
      description={`${account.source_number} · ${account.customer_name}`}
      size="md"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="w-full rounded-xl border border-[#CFE4F5] bg-white px-4 py-2.5 text-xs font-bold text-[#102F4B] disabled:opacity-50 sm:w-auto sm:py-2"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={Boolean(validationError) || submitting}
            onClick={handleSubmit}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#155FA3] disabled:opacity-50 sm:w-auto sm:py-2"
          >
            {submitting ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
            {submitError ? "Reintentar abono" : "Confirmar abono"}
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3 sm:grid-cols-2">
          <div>
            <p className="text-[10px] font-bold uppercase text-[#6C8398]">Saldo pendiente actual</p>
            <p className="mt-0.5 text-lg font-extrabold tabular-nums text-[#102F4B]">{formatMoneyCOP(balanceDue)}</p>
          </div>
          <div className="sm:text-right">
            <p className="text-[10px] font-bold uppercase text-[#6C8398]">Vencimiento</p>
            <p className="mt-0.5 text-sm font-bold text-[#102F4B]">{formatDateCO(account.due_date)}</p>
            {account.aging.days_overdue > 0 && (
              <p className="text-[10px] font-bold text-[#9B2C3F]">{account.aging.days_overdue} día(s) vencido</p>
            )}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="rcv-amount" className="mb-1 block font-bold text-[#102F4B]">
              Valor a abonar ({account.currency}) *
            </label>
            <input
              id="rcv-amount"
              type="number"
              min="0.01"
              step="0.01"
              max={balanceDue}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#CFE4F5] bg-white px-3 text-sm font-bold text-[#102F4B] focus:border-[#1D74C5] focus:outline-none"
              placeholder="0.00"
            />
            <div className="mt-1.5 flex gap-1.5">
              <button
                type="button"
                onClick={() => setAmount((balanceDue / 2).toFixed(2))}
                className="rounded-lg border border-[#CFE4F5] bg-[#F8FCFF] px-2 py-0.5 text-[10px] font-bold text-[#1D74C5]"
              >
                50%
              </button>
              <button
                type="button"
                onClick={() => setAmount(balanceDue.toFixed(2))}
                className="rounded-lg border border-[#CFE4F5] bg-[#F8FCFF] px-2 py-0.5 text-[10px] font-bold text-[#178C68]"
              >
                Saldo total
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="rcv-date" className="mb-1 block font-bold text-[#102F4B]">
              Fecha de pago (hora Colombia) *
            </label>
            <input
              id="rcv-date"
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="h-10 w-full min-w-0 rounded-xl border border-[#CFE4F5] bg-white px-3 text-sm text-[#102F4B] focus:border-[#1D74C5] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="rcv-mean" className="mb-1 block font-bold text-[#102F4B]">
              Medio de pago *
            </label>
            <select
              id="rcv-mean"
              value={meansPaymentId}
              onChange={(e) => setMeansPaymentId(Number(e.target.value))}
              className="h-10 w-full rounded-xl border border-[#CFE4F5] bg-white px-3 text-xs font-semibold text-[#102F4B] focus:border-[#1D74C5] focus:outline-none"
            >
              {(meansQuery.data || [
                { value: 10, label: "Efectivo" },
                { value: 47, label: "Transferencia débito bancaria" },
                { value: 49, label: "Tarjeta débito" },
                { value: 48, label: "Tarjeta de crédito" },
              ]).map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="rcv-ref" className="mb-1 block font-bold text-[#102F4B]">
              Referencia / soporte
            </label>
            <input
              id="rcv-ref"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Ej. Comprobante bancario o transferencia"
              className="h-10 w-full rounded-xl border border-[#CFE4F5] bg-white px-3 text-xs text-[#102F4B] focus:border-[#1D74C5] focus:outline-none"
            />
          </div>
        </div>

        {meansPaymentId === 10 && (openShiftsQuery.data || []).length > 0 && (
          <div>
            <label htmlFor="rcv-shift" className="mb-1 block font-bold text-[#102F4B]">
              Ingresar efectivo en turno abierto (opcional)
            </label>
            <select
              id="rcv-shift"
              value={collectionShiftId}
              onChange={(e) => setCollectionShiftId(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#CFE4F5] bg-white px-3 text-xs font-semibold text-[#102F4B] focus:border-[#1D74C5] focus:outline-none"
            >
              <option value="">Solo registrar en cartera (sin mover caja)</option>
              {(openShiftsQuery.data || []).map((sh) => (
                <option key={sh.id} value={sh.id}>
                  {sh.register_name} · {sh.shift_number || sh.id.slice(0, 8)} ({sh.cashier_email})
                </option>
              ))}
            </select>
            <p className="mt-1 text-[10px] text-[#6C8398]">
              El ingreso se registra en el turno de recaudo seleccionado; nunca altera el turno original de la venta ni cierres históricos.
            </p>
          </div>
        )}

        <div>
          <label htmlFor="rcv-notes" className="mb-1 block font-bold text-[#102F4B]">
            Observaciones
          </label>
          <textarea
            id="rcv-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notas internas opcionales del recaudo..."
            className="w-full rounded-xl border border-[#CFE4F5] bg-white p-2.5 text-xs text-[#102F4B] focus:border-[#1D74C5] focus:outline-none"
          />
        </div>

        {submitError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] px-3 py-2.5 text-[#9B2C3F]"
          >
            <AlertCircle size={15} className="mt-0.5 shrink-0" />
            <p className="font-semibold">{submitError}</p>
          </div>
        )}

        {validationError ? (
          <p className="rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] px-3 py-2 font-semibold text-[#9B2C3F]">
            {validationError}
          </p>
        ) : (
          <div className="flex items-center justify-between rounded-xl border border-[#B7EBDC] bg-[#EBFBF5] px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-[#178C68]">
              <Wallet size={15} />
              <span className="font-bold">
                {willBePaid ? "La factura quedará Pagada" : "Saldo proyectado tras abono"}
              </span>
            </div>
            <span className="text-sm font-extrabold text-[#102F4B]">{formatMoneyCOP(projectedBalance)}</span>
          </div>
        )}

        <p className="text-[11px] text-[#6C8398]">
          El recaudo genera un comprobante interno sin alterar el XML fiscal ni consumir cupo documental.
        </p>
      </div>
    </Modal>
  );
}
