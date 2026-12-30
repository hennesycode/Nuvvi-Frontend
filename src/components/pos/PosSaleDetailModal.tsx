import { Download, Printer, RefreshCw, RotateCcw } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { formatMoneyCOP } from "@/pages/portal/billing/money";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { posApi, type PosSale } from "@/services/posApi";
import {
  getPosCommercialStatusMeta,
  getPosDeliveryStatusMeta,
  getPosFiscalStatusMeta,
  getPosInventoryStatusMeta,
  getPosPaymentStatusMeta,
} from "@/utils/posLabels";
import { formatDateCO } from "@/utils/receivables";

type Props = {
  isOpen: boolean;
  companyId?: string;
  sale: PosSale | null;
  onClose: () => void;
  onRecoverFiscal?: (sale: PosSale) => void;
  onCreateReturn?: (sale: PosSale) => void;
  isRecovering?: boolean;
};

export function PosSaleDetailModal({
  isOpen,
  companyId = "",
  sale,
  onClose,
  onRecoverFiscal,
  onCreateReturn,
  isRecovering,
}: Props) {
  if (!sale) return null;
  const badge = getPosFiscalStatusMeta(sale.fiscal_status);
  const commercialMeta = getPosCommercialStatusMeta(sale.commercial_status);
  const paymentMeta = getPosPaymentStatusMeta(sale.payment_status);
  const inventoryMeta = getPosInventoryStatusMeta(sale.inventory_status);
  const deliveryMeta = getPosDeliveryStatusMeta(sale.delivery_status);
  const canRecover = onRecoverFiscal && (sale.fiscal_status === "rejected" || sale.fiscal_status === "uncertain");
  const canReturn = onCreateReturn && sale.fiscal_status === "accepted";

  const handlePrint = async () => {
    if (!companyId) return;
    try {
      const html = await posApi.fetchSaleReceiptHtml(companyId, sale.id);
      const w = window.open("", "_blank", "width=420,height=680");
      if (w) {
        w.document.open();
        w.document.write(html);
        w.document.close();
        setTimeout(() => w.print(), 250);
      }
    } catch {
      inventoryToast.error("No se pudo abrir la vista de impresión.");
    }
  };

  const handlePdf = async () => {
    if (!companyId) return;
    try {
      const blob = await posApi.fetchSaleReceiptPdfBlob(companyId, sale.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${sale.fiscal_number || sale.sale_number || "comprobante"}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      inventoryToast.error("No se pudo descargar el PDF.");
    }
  };

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      title={`Venta ${sale.sale_number || sale.id.slice(0, 8)}`}
      description={`${sale.establishment_name || "Establecimiento"} · ${sale.register_name || "Caja"} · ${sale.cashier_email || ""}`}
      size="lg"
      busy={isRecovering}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          {canRecover && (
            <button
              type="button"
              disabled={isRecovering}
              onClick={() => onRecoverFiscal(sale)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2D091] bg-[#FFFBEB] px-3.5 py-2 text-xs font-bold text-[#9A6700] hover:bg-[#FEF3C7] disabled:opacity-50"
            >
              <RefreshCw size={14} className={isRecovering ? "animate-spin" : ""} />
              {isRecovering ? "Conciliando..." : "Recuperar / Reintentar emisión"}
            </button>
          )}
          {canReturn && (
            <button
              type="button"
              onClick={() => onCreateReturn(sale)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFEA] bg-white px-3.5 py-2 text-xs font-bold text-[#1D74C5] hover:bg-[#EFF6FC]"
            >
              <RotateCcw size={14} /> Crear devolución
            </button>
          )}
          {companyId && (
            <>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFEA] px-3 py-2 text-xs font-bold text-[#102F4B] hover:bg-[#F8FBFE]"
              >
                <Printer size={14} /> Imprimir
              </button>
              <button
                type="button"
                onClick={handlePdf}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFEA] px-3 py-2 text-xs font-bold text-[#102F4B] hover:bg-[#F8FBFE]"
              >
                <Download size={14} /> PDF
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#102F4B] px-4 py-2 text-xs font-bold text-white hover:bg-[#19456E]"
          >
            Cerrar
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {/* Estados separados */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <div className="rounded-xl border border-[#DCE6F0] bg-[#F8FBFE] p-2.5">
            <p className="text-[10px] font-bold uppercase text-[#64748B]">Venta</p>
            <p className="mt-1 font-bold text-[#102F4B]">{commercialMeta.label}</p>
          </div>
          <div className={`rounded-xl border p-2.5 ${paymentMeta.cls}`}>
            <p className="text-[10px] font-bold uppercase opacity-75">Pago</p>
            <p className="mt-1 font-bold">{paymentMeta.label}</p>
          </div>
          <div className={`rounded-xl border p-2.5 ${badge.cls}`}>
            <p className="text-[10px] font-bold uppercase opacity-75">Fiscal</p>
            <p className="mt-1 font-bold">{badge.label}</p>
          </div>
          <div className="rounded-xl border border-[#DCE6F0] bg-[#F8FBFE] p-2.5">
            <p className="text-[10px] font-bold uppercase text-[#64748B]">Inventario</p>
            <p className="mt-1 font-bold text-[#102F4B]">{inventoryMeta.label}</p>
          </div>
          <div className="rounded-xl border border-[#DCE6F0] bg-[#F8FBFE] p-2.5">
            <p className="text-[10px] font-bold uppercase text-[#64748B]">Entrega</p>
            <p className="mt-1 font-bold text-[#102F4B]">{deliveryMeta.label}</p>
          </div>
        </div>

        {/* Cliente y documento fiscal */}
        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#DCE6F0] bg-white p-3.5 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-bold uppercase text-[#64748B]">Cliente</p>
            <p className="mt-0.5 font-bold text-[#102F4B]">{sale.customer_name}</p>
            <p className="text-[#64748B]">NIT/CC: {sale.customer_dni}</p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase text-[#64748B]">Documento electrónico</p>
            <p className="mt-0.5 font-bold text-[#102F4B]">
              {sale.document_mode === "fev" ? "Factura electrónica (FEV)" : "POS electrónico (Tipo 20)"} ·{" "}
              {sale.fiscal_number || "Pendiente"}
            </p>
            {sale.cude && <p className="mt-1 break-all font-mono text-[10px] text-[#4E647B]">{sale.cude}</p>}
            {sale.last_fiscal_error && <p className="mt-1 font-semibold text-[#C8374B]">{sale.last_fiscal_error}</p>}
          </div>
        </div>

        {/* Líneas */}
        <div className="overflow-x-auto rounded-2xl border border-[#DCE6F0]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FBFE] text-[11px] font-bold uppercase text-[#64748B]">
              <tr>
                <th className="px-3 py-2">Producto</th>
                <th className="px-3 py-2 text-right">Cant.</th>
                <th className="px-3 py-2 text-right">Vr. Unit.</th>
                <th className="px-3 py-2 text-right">IVA</th>
                <th className="px-3 py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3F8]">
              {sale.lines.map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2 font-semibold text-[#102F4B]">
                    {l.product_name}
                    {l.variant_sku && <span className="ml-1.5 text-[11px] text-[#64748B]">({l.variant_sku})</span>}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold text-[#102F4B]">{Number(l.quantity)}</td>
                  <td className="px-3 py-2 text-right font-medium text-[#102F4B]">{formatMoneyCOP(l.unit_price)}</td>
                  <td className="px-3 py-2 text-right font-medium text-[#102F4B]">{formatMoneyCOP(l.tax_amount)}</td>
                  <td className="px-3 py-2 text-right font-bold text-[#102F4B]">{formatMoneyCOP(l.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagos y totales */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#DCE6F0] bg-white p-3.5">
            <p className="mb-2 text-[11px] font-bold uppercase text-[#64748B]">Pagos registrados</p>
            {sale.payments && sale.payments.length > 0 ? (
              <div className="space-y-1.5">
                {sale.payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between border-b border-[#F1F5F9] pb-1 last:border-0">
                    <div>
                      <span className="font-bold text-[#102F4B]">{p.payment_method_name}</span>
                      {p.reference && <span className="ml-1.5 text-[11px] text-[#64748B]">({p.reference})</span>}
                    </div>
                    <div className="text-right">
                      <span className="font-bold text-[#102F4B]">{formatMoneyCOP(p.applied_amount)}</span>
                      {Number(p.change_amount) > 0 && (
                        <p className="text-[10px] text-[#13795B]">Cambio: {formatMoneyCOP(p.change_amount)}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[#64748B]">Sin pagos registrados.</p>
            )}
          </div>

          <div className="rounded-2xl border border-[#DCE6F0] bg-[#F8FBFE] p-3.5 space-y-1">
            <div className="flex justify-between">
              <span className="text-[#64748B]">Subtotal bruto</span>
              <span className="font-semibold text-[#102F4B]">{formatMoneyCOP(sale.subtotal_gross)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Descuentos</span>
              <span className="font-semibold text-[#C8374B]">-{formatMoneyCOP(sale.discount_total)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Impuestos</span>
              <span className="font-semibold text-[#102F4B]">{formatMoneyCOP(sale.tax_total)}</span>
            </div>
            <div className="flex justify-between border-t border-[#DCE6F0] pt-1.5 text-sm font-extrabold text-[#102F4B]">
              <span>Total</span>
              <span className="tabular-nums">{formatMoneyCOP(sale.total)}</span>
            </div>
            {Number(sale.credit_total || 0) > 0 && (
              <div className="mt-1.5 space-y-1 border-t border-[#DCE6F0] pt-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#13795B]">Recibido hoy</span>
                  <span className="font-bold tabular-nums text-[#13795B]">{formatMoneyCOP(sale.paid_total || 0)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#1D74C5]">Financiado a crédito</span>
                  <span className="font-bold tabular-nums text-[#1D74C5]">{formatMoneyCOP(sale.credit_total)}</span>
                </div>
                {sale.credit_due_date && (
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Vencimiento</span>
                    <span className="font-semibold text-[#102F4B]">{formatDateCO(sale.credit_due_date)}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
