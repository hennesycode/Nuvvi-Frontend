import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Download, RotateCcw, Wallet } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { formatMoneyCOP } from "@/pages/portal/billing/money";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { inventoryApiError } from "@/pages/portal/inventoryValidation";
import {
  formatDateCO,
  formatDateTimeCO,
  getReceivableStatusMeta,
  receivablesApi,
  type ReceivableAccount,
  type ReceivablePayment,
} from "@/services/receivablesApi";
import { RegisterPaymentModal } from "./RegisterPaymentModal";

interface ReceivableDetailModalProps {
  open: boolean;
  companyId: string;
  accountId: string | null;
  onClose: () => void;
}

export function ReceivableDetailModal({ open, companyId, accountId, onClose }: ReceivableDetailModalProps) {
  const queryClient = useQueryClient();
  const [payOpen, setPayOpen] = useState(false);
  const [reverseTarget, setReverseTarget] = useState<ReceivablePayment | null>(null);
  const [reverseReason, setReverseReason] = useState("");
  const [reversing, setReversing] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const handleDownloadReceipt = async (payment: ReceivablePayment) => {
    if (downloadingId) return;
    setDownloadingId(payment.id);
    try {
      await receivablesApi.downloadReceipt(companyId, payment.id, payment.receipt_number);
    } catch {
      inventoryToast.error("No se pudo descargar", "Intenta descargar el comprobante nuevamente.");
    } finally {
      setDownloadingId(null);
    }
  };

  const detailQuery = useQuery({
    queryKey: ["receivables-detail", companyId, accountId],
    enabled: Boolean(open && companyId && accountId),
    queryFn: () => receivablesApi.getDetail(companyId, accountId!),
  });

  const detail = detailQuery.data;
  const meta = detail ? getReceivableStatusMeta(detail.status) : null;

  const handleConfirmReverse = async () => {
    if (!reverseTarget || reverseReason.trim().length < 4 || reversing) return;
    setReversing(true);
    try {
      await receivablesApi.reversePayment(companyId, reverseTarget.id, reverseReason.trim());
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["receivables-summary", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["receivables-accounts", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["receivables-detail", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["receivables-by-invoice", companyId] }),
      ]);
      inventoryToast.success(
        `Pago ${reverseTarget.receipt_number} reversado`,
        "El saldo fue restaurado conservando el historial completo."
      );
      setReverseTarget(null);
      setReverseReason("");
    } catch (err: unknown) {
      const msg = inventoryApiError((err as { response?: { data?: unknown } })?.response?.data);
      inventoryToast.error("No se pudo reversar el pago", msg || "Intenta nuevamente.");
    } finally {
      setReversing(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={detail ? `Cartera · ${detail.source_number}` : "Detalle de cartera"}
        description={detail ? `${detail.customer_name} · ${detail.location_name}` : undefined}
        size="lg"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#CFE4F5] bg-white px-4 py-2 text-xs font-bold text-[#102F4B]"
            >
              Cerrar
            </button>
            {detail && Number(detail.balance_due) > 0 && (
              <button
                type="button"
                onClick={() => setPayOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white hover:bg-[#155FA3]"
              >
                <Wallet size={14} /> Registrar abono
              </button>
            )}
          </div>
        }
      >
        {detailQuery.isLoading ? (
          <p className="py-10 text-center text-xs text-[#526E85]">Cargando estado de cartera...</p>
        ) : detailQuery.isError || !detail ? (
          <div role="alert" className="rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] p-5 text-center text-xs text-[#9B2C3F]">
            <p className="font-bold">No se pudo cargar el detalle de cartera.</p>
            <button
              type="button"
              onClick={() => void detailQuery.refetch()}
              className="mt-2 rounded-lg border border-[#F5C6CD] bg-white px-3 py-1.5 font-bold text-[#9B2C3F]"
            >
              Reintentar
            </button>
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
                <p className="text-[10px] font-bold uppercase text-[#6C8398]">Saldo a crédito</p>
                <p className="mt-1 font-extrabold tabular-nums text-[#102F4B]">{formatMoneyCOP(detail.original_amount)}</p>
                {Number(detail.initial_cash_paid || 0) > 0 && (
                  <p className="mt-0.5 text-[10px] text-[#526E85]">
                    Factura: {formatMoneyCOP(detail.original_invoice_total || detail.original_amount)} · Contado:{" "}
                    {formatMoneyCOP(detail.initial_cash_paid || 0)}
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
                <p className="text-[10px] font-bold uppercase text-[#6C8398]">Abonado</p>
                <p className="mt-1 font-extrabold tabular-nums text-[#178C68]">{formatMoneyCOP(detail.paid_total)}</p>
              </div>
              <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
                <p className="text-[10px] font-bold uppercase text-[#6C8398]">Saldo pendiente</p>
                <p className="mt-1 font-extrabold tabular-nums text-[#102F4B]">{formatMoneyCOP(detail.balance_due)}</p>
              </div>
              <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
                <p className="text-[10px] font-bold uppercase text-[#6C8398]">Estado</p>
                {meta && (
                  <span className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.cls}`}>
                    {meta.label}
                  </span>
                )}
                <p className="mt-1 text-[10px] text-[#6C8398]">Vence: {formatDateCO(detail.due_date)}</p>
              </div>
            </div>

            {Number(detail.credit_balance) > 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-[#C5DAF7] bg-[#E8F0FE] px-3 py-2 text-[#1D74C5]">
                <AlertTriangle size={15} className="shrink-0" />
                <p className="font-semibold">
                  Esta factura refleja un <strong>saldo a favor del cliente de {formatMoneyCOP(detail.credit_balance)}</strong>{" "}
                  por notas crédito, devoluciones o abonos aplicados.
                </p>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#526E85]">Pagos y comprobantes</p>
              {detail.payments.length === 0 ? (
                <p className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] px-3 py-4 text-center text-[#6C8398]">
                  Aún no se han registrado abonos para esta factura.
                </p>
              ) : (
                <div className="space-y-2">
                  {detail.payments.map((p) => (
                    <div
                      key={p.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 ${
                        p.status === "reversed"
                          ? "border-[#F5C6CD] bg-[#FFF5F6]"
                          : "border-[#E4F0FA] bg-[#F8FCFF]"
                      }`}
                    >
                      <div>
                        <p className="font-bold text-[#102F4B]">
                          {p.receipt_number} · {formatMoneyCOP(p.amount)}
                          <span className="ml-2 font-medium text-[#526E85]">{p.means_payment_name}</span>
                        </p>
                        <p className="text-[11px] text-[#526E85]">
                          {formatDateCO(p.payment_date)}
                          {p.reference ? ` · Ref: ${p.reference}` : ""}
                          {p.collection_shift_number ? ` · Turno recaudo: ${p.collection_shift_number}` : ""}
                          {p.sale_shift_number && p.sale_shift_number !== p.collection_shift_number
                            ? ` · Turno venta: ${p.sale_shift_number}`
                            : ""}
                          {p.status === "reversed" ? ` · Reversado: ${p.reversal_reason}` : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={downloadingId === p.id}
                          onClick={() => void handleDownloadReceipt(p)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#102F4B] disabled:opacity-50"
                        >
                          <Download size={12} /> {downloadingId === p.id ? "Descargando..." : "Comprobante"}
                        </button>
                        {p.status === "active" && (
                          <button
                            type="button"
                            onClick={() => {
                              setReverseTarget(p);
                              setReverseReason("");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#F5C6CD] bg-white px-2.5 py-1 text-[11px] font-bold text-[#9B2C3F]"
                          >
                            <RotateCcw size={12} /> Reversar
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 border-t border-[#E4F0FA] pt-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#526E85]">Línea de tiempo</p>
              <div className="space-y-2">
                {detail.timeline.map((ev, idx) => (
                  <div key={`${ev.type}-${ev.at}-${idx}`} className="flex items-start justify-between gap-3 rounded-lg bg-[#F8FCFF] px-3 py-2">
                    <div>
                      <p className="font-bold text-[#102F4B]">{ev.title}</p>
                      <p className="text-[11px] text-[#526E85]">
                        {ev.type === "invoice_issued" || ev.type === "reversal"
                          ? formatDateTimeCO(ev.at)
                          : formatDateCO(ev.date)}{" "}
                        · {ev.detail}
                      </p>
                    </div>
                    <span
                      className={`whitespace-nowrap font-bold tabular-nums ${
                        ev.direction === "credit" ? "text-[#178C68]" : "text-[#102F4B]"
                      }`}
                    >
                      {ev.direction === "credit" ? "− " : "+ "}
                      {formatMoneyCOP(ev.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <RegisterPaymentModal
        open={payOpen}
        companyId={companyId}
        account={detail as ReceivableAccount | null}
        onClose={() => setPayOpen(false)}
      />

      <Modal
        open={Boolean(reverseTarget)}
        onClose={() => {
          if (!reversing) setReverseTarget(null);
        }}
        title="Confirmar reverso de pago"
        description={
          reverseTarget
            ? `${reverseTarget.receipt_number} · ${formatMoneyCOP(reverseTarget.amount)}`
            : undefined
        }
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={reversing}
              onClick={() => setReverseTarget(null)}
              className="rounded-xl border border-[#CFE4F5] bg-white px-4 py-2 text-xs font-bold text-[#102F4B]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={reverseReason.trim().length < 4 || reversing}
              onClick={handleConfirmReverse}
              className="rounded-xl bg-[#9B2C3F] px-4 py-2 text-xs font-bold text-white hover:bg-[#7D2232] disabled:opacity-50"
            >
              {reversing ? "Reversando..." : "Confirmar reverso"}
            </button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <p className="rounded-xl border border-[#F5D487] bg-[#FFF8E6] p-3 text-[#946200]">
            El pago histórico <strong>no se elimina</strong>. Se marcará como reversado y el saldo pendiente se
            restaurará automáticamente sin alterar la factura electrónica.
          </p>
          <div>
            <label htmlFor="rev-reason" className="mb-1 block font-bold text-[#102F4B]">
              Motivo del reverso *
            </label>
            <textarea
              id="rev-reason"
              rows={3}
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              placeholder="Describe el motivo (ej. transferencia rechazada, error de registro)..."
              className="w-full rounded-xl border border-[#CFE4F5] bg-white p-2.5 text-xs text-[#102F4B] focus:border-[#9B2C3F] focus:outline-none"
            />
          </div>
        </div>
      </Modal>
    </>
  );
}
