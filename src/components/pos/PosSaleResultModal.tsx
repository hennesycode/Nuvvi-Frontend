import { AlertTriangle, CheckCircle2, Clock, Eye, PlusCircle, RefreshCw } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { formatMoneyCOP } from "@/pages/portal/billing/money";
import type { PosSale } from "@/services/posApi";

type Props = {
  isOpen: boolean;
  sale: PosSale | null;
  isRecovering?: boolean;
  onNewSale: () => void;
  onViewDetail: (sale: PosSale) => void;
  onRecoverFiscal: (sale: PosSale) => void;
};

export function PosSaleResultModal({
  isOpen,
  sale,
  isRecovering,
  onNewSale,
  onViewDetail,
  onRecoverFiscal,
}: Props) {
  if (!sale) return null;

  const isAccepted = sale.fiscal_status === "accepted";
  const isRejected = sale.fiscal_status === "rejected";

  return (
    <Modal
      open={isOpen}
      onClose={onNewSale}
      title={isAccepted ? "Venta confirmada y validada" : "Cobro registrado · Seguimiento fiscal"}
      description={`Referencia comercial: ${sale.sale_number || sale.id.slice(0, 8)}`}
      size="md"
      busy={isRecovering}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          {!isAccepted && (
            <button
              type="button"
              disabled={isRecovering}
              onClick={() => onRecoverFiscal(sale)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2D091] bg-[#FFFBEB] px-3.5 py-2 text-xs font-bold text-[#9A6700] hover:bg-[#FEF3C7] disabled:opacity-50"
            >
              <RefreshCw size={14} className={isRecovering ? "animate-spin" : ""} />
              {isRecovering ? "Conciliando..." : isRejected ? "Reintentar emisión" : "Consultar / Conciliar"}
            </button>
          )}
          <button
            type="button"
            onClick={() => onViewDetail(sale)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFEA] px-3.5 py-2 text-xs font-bold text-[#102F4B] hover:bg-[#F8FBFE]"
          >
            <Eye size={14} /> Ver documento
          </button>
          <button
            type="button"
            onClick={onNewSale}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white hover:bg-[#165FA5]"
          >
            <PlusCircle size={14} /> Nueva venta
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div
          className={`flex items-start gap-3 rounded-2xl border p-4 ${
            isAccepted
              ? "border-[#BCE2D5] bg-[#F2FBF8]"
              : isRejected
                ? "border-[#F5C6CD] bg-[#FFF5F6]"
                : "border-[#F2D091] bg-[#FFFBEB]"
          }`}
        >
          {isAccepted ? (
            <CheckCircle2 className="mt-0.5 shrink-0 text-[#13795B]" size={22} />
          ) : isRejected ? (
            <AlertTriangle className="mt-0.5 shrink-0 text-[#C8374B]" size={22} />
          ) : (
            <Clock className="mt-0.5 shrink-0 text-[#B45309]" size={22} />
          )}
          <div className="text-xs">
            <p className="font-bold text-[#102F4B]">
              {isAccepted
                ? "Documento electrónico validado ante la DIAN."
                : isRejected
                  ? "Pago registrado en caja, pero el documento fiscal fue rechazado."
                  : "Pago registrado en caja. Documento pendiente de validación."}
            </p>
            <p className="mt-1 text-[#4E647B]">
              {isAccepted
                ? "El inventario fue descontado, el cupo fue consumido y el movimiento quedó asentado en el turno."
                : sale.last_fiscal_error ||
                  "El dinero recibido y la reserva de inventario están protegidos. Puedes continuar con una nueva venta mientras se concilia el documento."}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#DCE6F0] bg-[#F8FBFE] p-4 text-xs">
          <div>
            <p className="text-[#64748B]">Total pagado</p>
            <p className="mt-0.5 text-base font-extrabold text-[#102F4B]">{formatMoneyCOP(sale.paid_total || sale.total)}</p>
          </div>
          <div>
            <p className="text-[#64748B]">Cambio entregado</p>
            <p className="mt-0.5 text-base font-extrabold text-[#13795B]">{formatMoneyCOP(sale.change_total || "0")}</p>
          </div>
          <div>
            <p className="text-[#64748B]">Documento fiscal</p>
            <p className="mt-0.5 font-bold text-[#102F4B]">
              {sale.document_mode === "fev" ? "Factura electrónica" : "POS electrónico"} ·{" "}
              {sale.fiscal_number || "Pendiente"}
            </p>
          </div>
          <div>
            <p className="text-[#64748B]">Estado fiscal</p>
            <p className="mt-0.5 font-bold uppercase text-[#102F4B]">{sale.fiscal_status}</p>
          </div>
        </div>

        {sale.cude && (
          <div className="rounded-xl border border-[#DCE6F0] bg-white p-3 text-[11px]">
            <p className="font-bold text-[#4E647B]">{sale.document_mode === "fev" ? "CUFE" : "CUDE"}</p>
            <p className="mt-1 break-all font-mono text-[#102F4B]">{sale.cude}</p>
          </div>
        )}
      </div>
    </Modal>
  );
}
