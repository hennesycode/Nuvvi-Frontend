import { useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Download, Eye, Mail, PlusCircle, Printer, RefreshCw } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { formatMoneyCOP } from "@/pages/portal/billing/money";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { posApi, type PosSale } from "@/services/posApi";
import { getPosFiscalStatusMeta } from "@/utils/posLabels";
import { formatDateCO } from "@/utils/receivables";

type Props = {
  isOpen: boolean;
  companyId?: string;
  sale: PosSale | null;
  isRecovering?: boolean;
  onNewSale: () => void;
  onViewDetail: (sale: PosSale) => void;
  onRecoverFiscal: (sale: PosSale) => void;
};

export function PosSaleResultModal({
  isOpen,
  companyId = "",
  sale,
  isRecovering,
  onNewSale,
  onViewDetail,
  onRecoverFiscal,
}: Props) {
  const [emailInput, setEmailInput] = useState("");
  const [emailBoxOpen, setEmailBoxOpen] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);

  if (!sale) return null;

  const isAccepted = sale.fiscal_status === "accepted";
  const isRejected = sale.fiscal_status === "rejected";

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

  const handleDownloadPdf = async () => {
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

  const handleSendEmail = async () => {
    if (!companyId || !emailInput.trim() || sendingEmail) return;
    setSendingEmail(true);
    try {
      await posApi.sendSaleReceiptEmail(companyId, sale.id, emailInput.trim());
      inventoryToast.success("Comprobante enviado por correo electrónico.");
      setEmailBoxOpen(false);
    } catch {
      inventoryToast.error("No se pudo enviar el correo.");
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <Modal
      open={isOpen}
      onClose={onNewSale}
      title={isAccepted ? "Venta confirmada y validada" : "Cobro registrado · Seguimiento fiscal"}
      description={`Referencia comercial: ${sale.sale_number || sale.id.slice(0, 8)}`}
      size="md"
      busy={isRecovering || sendingEmail}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          {!isAccepted && (
            <button
              type="button"
              disabled={isRecovering}
              onClick={() => onRecoverFiscal(sale)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2D091] bg-[#FFFBEB] px-3 py-2 text-xs font-bold text-[#9A6700] hover:bg-[#FEF3C7] disabled:opacity-50"
            >
              <RefreshCw size={14} className={isRecovering ? "animate-spin" : ""} />
              {isRecovering ? "Conciliando..." : isRejected ? "Reintentar emisión" : "Consultar / Conciliar"}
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
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFEA] px-3 py-2 text-xs font-bold text-[#102F4B] hover:bg-[#F8FBFE]"
              >
                <Download size={14} /> PDF
              </button>
              <button
                type="button"
                onClick={() => setEmailBoxOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFEA] px-3 py-2 text-xs font-bold text-[#102F4B] hover:bg-[#F8FBFE]"
              >
                <Mail size={14} /> Correo
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => onViewDetail(sale)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFEA] px-3 py-2 text-xs font-bold text-[#102F4B] hover:bg-[#F8FBFE]"
          >
            <Eye size={14} /> Ver detalle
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
                  "El dinero recibido y la reserva de inventario están protegidos. Puedes imprimir la constancia comercial o continuar con una nueva venta."}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#DCE6F0] bg-[#F8FBFE] p-4 text-xs">
          <div>
            <p className="text-[#64748B]">Recibido hoy</p>
            <p className="mt-0.5 text-base font-extrabold tabular-nums text-[#102F4B]">{formatMoneyCOP(sale.paid_total || 0)}</p>
          </div>
          {Number(sale.credit_total || 0) > 0 ? (
            <div>
              <p className="text-[#1D74C5]">Financiado a crédito</p>
              <p className="mt-0.5 text-base font-extrabold tabular-nums text-[#1D74C5]">{formatMoneyCOP(sale.credit_total)}</p>
              {sale.credit_due_date && (
                <p className="text-[11px] font-semibold text-[#526E85]">Vence {formatDateCO(sale.credit_due_date)}</p>
              )}
            </div>
          ) : (
            <div>
              <p className="text-[#64748B]">Cambio entregado</p>
              <p className="mt-0.5 text-base font-extrabold tabular-nums text-[#13795B]">{formatMoneyCOP(sale.change_total || "0")}</p>
            </div>
          )}
          <div>
            <p className="text-[#64748B]">Documento fiscal</p>
            <p className="mt-0.5 font-bold text-[#102F4B]">
              {sale.document_mode === "fev" ? "Factura electrónica" : "POS electrónico"} ·{" "}
              {sale.fiscal_number || "Pendiente"}
            </p>
          </div>
          <div>
            <p className="text-[#64748B]">Estado fiscal</p>
            {(() => {
              const fm = getPosFiscalStatusMeta(sale.fiscal_status);
              return (
                <span className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${fm.cls}`}>
                  {fm.label}
                </span>
              );
            })()}
          </div>
        </div>

        {emailBoxOpen && (
          <div className="flex items-center gap-2 rounded-xl border border-[#DCE6F0] bg-white p-3">
            <input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="correo@cliente.com"
              className="flex-1 rounded-lg border border-[#D4DFEA] px-3 py-1.5 text-xs text-[#102F4B]"
            />
            <button
              type="button"
              disabled={sendingEmail || !emailInput.trim()}
              onClick={handleSendEmail}
              className="rounded-lg bg-[#1D74C5] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {sendingEmail ? "Enviando..." : "Enviar"}
            </button>
          </div>
        )}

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
