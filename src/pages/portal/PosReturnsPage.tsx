import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Eye, Plus, Printer, RefreshCw, RotateCcw, Search } from "lucide-react";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { PosCreateReturnModal } from "@/components/pos/PosCreateReturnModal";
import { Modal } from "@/components/ui/Modal";
import { formatMoneyCOP } from "@/pages/portal/billing/money";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { classifyFiscalRequestError, resolveFiscalFeedback } from "@/utils/fiscalFeedback";
import {
  getPosFiscalStatusMeta,
  getPosInventoryStatusMeta,
  getPosRefundStatusMeta,
} from "@/utils/posLabels";
import { invalidatePosAndReceivables } from "@/utils/queryInvalidation";
import { posApi, type PosReturn, type PosSale } from "@/services/posApi";

export default function PosReturnsPage() {
  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const companyId = portal?.active_company?.id || "";
  const queryClient = useQueryClient();

  const [q, setQ] = useState("");
  const [operationKind, setOperationKind] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const [pickSaleOpen, setPickSaleOpen] = useState(false);
  const [saleSearch, setSaleSearch] = useState("");
  const [returnTargetSale, setReturnTargetSale] = useState<PosSale | null>(null);
  const [detailReturn, setDetailReturn] = useState<PosReturn | null>(null);
  const [recovering, setRecovering] = useState(false);

  const ctxQuery = useQuery({
    queryKey: ["pos-terminal-context", companyId],
    enabled: Boolean(companyId),
    queryFn: () => posApi.getTerminalContext(companyId),
  });

  const returnsQuery = useQuery({
    queryKey: ["pos-returns", companyId, q, operationKind, dateFrom, dateTo, page],
    enabled: Boolean(companyId),
    queryFn: () =>
      posApi.listReturns(companyId, {
        q: q || undefined,
        operation_kind: operationKind || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
        page_size: 20,
      }),
  });

  const eligibleSalesQuery = useQuery({
    queryKey: ["pos-eligible-sales-for-return", companyId, saleSearch],
    enabled: Boolean(companyId && pickSaleOpen),
    queryFn: () => posApi.listSalesHistory(companyId, { q: saleSearch || undefined, fiscal_status: "accepted", page_size: 15 }),
  });

  const handlePrintReturn = async (ret: PosReturn) => {
    try {
      const html = await posApi.fetchReturnReceiptHtml(companyId, ret.id);
      const w = window.open("", "_blank", "width=420,height=640");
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

  const handleDownloadPdf = async (ret: PosReturn) => {
    try {
      const blob = await posApi.fetchReturnReceiptPdfBlob(companyId, ret.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${ret.fiscal_number || ret.return_number}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      inventoryToast.error("No se pudo descargar el PDF de la devolución.");
    }
  };

  const handleRecover = async (ret: PosReturn) => {
    setRecovering(true);
    try {
      const res = await posApi.recoverReturnFiscal(companyId, ret.id);
      setDetailReturn(res.pos_return);
      await invalidatePosAndReceivables(queryClient, companyId);
      const feedback = resolveFiscalFeedback(res.pos_return, {
        label: "Nota POS",
        operation: "reconcile",
      });
      inventoryToast[feedback.toastType](feedback.title, feedback.description);
    } catch (err: unknown) {
      const info = classifyFiscalRequestError(err, "No se pudo conciliar la nota.");
      inventoryToast[info.isNetworkError ? "warning" : "error"](
        info.isNetworkError ? info.title : info.message,
        info.isNetworkError ? info.message : undefined
      );
    } finally {
      setRecovering(false);
    }
  };

  const data = returnsQuery.data;
  const activeReg = ctxQuery.data?.registers?.[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-extrabold text-[#102F4B]">
            <RotateCcw size={22} className="text-[#1D74C5]" /> Devoluciones y notas POS
          </h1>
          <p className="text-xs text-[#64748B]">
            Gestiona devoluciones totales, parciales, anulaciones, reintegros de dinero y notas de ajuste electrónicas.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPickSaleOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white hover:bg-[#165FA5]"
        >
          <Plus size={14} /> Crear devolución
        </button>
      </div>

      {/* Filtros */}
      <div className="grid grid-cols-1 gap-2 rounded-2xl border border-[#DCE6F0] bg-white p-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search size={15} className="absolute left-3 top-2.5 text-[#64748B]" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar devolución, venta original, consecutivo o cliente..."
            className="w-full rounded-xl border border-[#D4DFEA] py-2 pl-9 pr-3 text-xs text-[#102F4B]"
          />
        </div>
        <select
          value={operationKind}
          onChange={(e) => {
            setOperationKind(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-[#D4DFEA] bg-white px-3 py-2 text-xs text-[#102F4B]"
        >
          <option value="">Todas las operaciones</option>
          <option value="partial_return">Devolución parcial</option>
          <option value="full_return">Devolución total</option>
          <option value="void">Anulación</option>
          <option value="discount">Descuento posterior</option>
          <option value="debit_increase">Ajuste por aumento</option>
        </select>
        <div className="grid grid-cols-2 gap-1.5 lg:col-span-2">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-[#D4DFEA] px-2 py-2 text-xs text-[#102F4B]"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-[#D4DFEA] px-2 py-2 text-xs text-[#102F4B]"
          />
        </div>
      </div>

      {/* Tabla */}
      <div className="overflow-hidden rounded-2xl border border-[#DCE6F0] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FBFE] text-[11px] font-bold uppercase text-[#64748B]">
              <tr>
                <th className="px-3 py-2.5">Devolución</th>
                <th className="px-3 py-2.5">Venta original</th>
                <th className="px-3 py-2.5">Operación / Nota</th>
                <th className="px-3 py-2.5">Cliente</th>
                <th className="px-3 py-2.5 text-right">Valor</th>
                <th className="px-3 py-2.5">Fiscal</th>
                <th className="px-3 py-2.5">Reintegro</th>
                <th className="px-3 py-2.5">Inventario</th>
                <th className="px-3 py-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3F8]">
              {(data?.results || []).length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-[#64748B]">
                    {returnsQuery.isLoading ? "Cargando devoluciones..." : "No hay devoluciones registradas."}
                  </td>
                </tr>
              ) : (
                (data?.results || []).map((ret) => {
                  const pill = getPosFiscalStatusMeta(ret.fiscal_status);
                  const refundMeta = getPosRefundStatusMeta(ret.refund_status);
                  const invMeta = getPosInventoryStatusMeta(ret.inventory_status);
                  return (
                    <tr key={ret.id} className="hover:bg-[#F8FBFE]">
                      <td className="whitespace-nowrap px-3 py-2.5 font-bold text-[#102F4B]">
                        {ret.return_number}
                        <p className="text-[10px] font-normal text-[#64748B]">
                          {new Date(ret.created_at).toLocaleString("es-CO")}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span className="font-semibold text-[#102F4B]">{ret.original_sale_number}</span>
                        <p className="text-[10px] text-[#64748B]">{ret.original_fiscal_number}</p>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="font-semibold text-[#102F4B]">{ret.operation_label}</span>
                        <p className="text-[10px] text-[#64748B]">{ret.fiscal_number || "Nota pendiente"}</p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-[#102F4B]">{ret.customer_name}</p>
                        <p className="text-[10px] text-[#64748B]">{ret.customer_dni}</p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-extrabold text-[#102F4B]">
                        {formatMoneyCOP(ret.total)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${pill.cls}`}>{pill.label}</span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${refundMeta.cls}`}>{refundMeta.label}</span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${invMeta.cls}`}>{invMeta.label}</span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setDetailReturn(ret)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#D4DFEA] px-2.5 py-1 text-xs font-bold text-[#102F4B] hover:bg-[#EFF6FC]"
                        >
                          <Eye size={13} /> Ver
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Seleccionar venta elegible */}
      <Modal
        open={pickSaleOpen}
        onClose={() => setPickSaleOpen(false)}
        title="Seleccionar venta para devolución"
        description="Solo las ventas confirmadas y aceptadas fiscalmente pueden recibir notas de ajuste."
        size="md"
      >
        <div className="space-y-3 text-xs">
          <input
            type="text"
            value={saleSearch}
            onChange={(e) => setSaleSearch(e.target.value)}
            placeholder="Buscar venta por número, factura o cliente..."
            className="w-full rounded-xl border border-[#D4DFEA] px-3 py-2 text-[#102F4B]"
          />
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {(eligibleSalesQuery.data?.results || []).map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-xl border border-[#DCE6F0] p-2.5">
                <div>
                  <p className="font-bold text-[#102F4B]">
                    {s.sale_number} · {s.fiscal_number}
                  </p>
                  <p className="text-[#64748B]">
                    {s.customer_name} · {formatMoneyCOP(s.total)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPickSaleOpen(false);
                    setReturnTargetSale(s);
                  }}
                  className="rounded-lg bg-[#1D74C5] px-3 py-1.5 font-bold text-white"
                >
                  Seleccionar
                </button>
              </div>
            ))}
            {(eligibleSalesQuery.data?.results || []).length === 0 && (
              <p className="py-6 text-center text-[#64748B]">No hay ventas aceptadas disponibles.</p>
            )}
          </div>
        </div>
      </Modal>

      <PosCreateReturnModal
        isOpen={Boolean(returnTargetSale)}
        onClose={() => setReturnTargetSale(null)}
        companyId={companyId}
        sale={returnTargetSale}
        registerId={activeReg?.id || returnTargetSale?.register_id || ""}
        paymentMethods={ctxQuery.data?.payment_methods || []}
        onCreated={async (ret) => {
          await invalidatePosAndReceivables(queryClient, companyId);
          setDetailReturn(ret);
        }}
      />

      {/* Detalle devolución */}
      {detailReturn && (
        <Modal
          open={Boolean(detailReturn)}
          onClose={() => setDetailReturn(null)}
          title={`Devolución ${detailReturn.return_number}`}
          description={`Venta original: ${detailReturn.original_sale_number} (${detailReturn.original_fiscal_number})`}
          size="md"
          footer={
            <div className="flex w-full flex-wrap items-center justify-end gap-2">
              {detailReturn.fiscal_status !== "accepted" && (
                <button
                  type="button"
                  disabled={recovering}
                  onClick={() => handleRecover(detailReturn)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2D091] bg-[#FFFBEB] px-3 py-2 text-xs font-bold text-[#9A6700]"
                >
                  <RefreshCw size={14} className={recovering ? "animate-spin" : ""} /> Conciliar / Reintentar
                </button>
              )}
              <button
                type="button"
                onClick={() => handlePrintReturn(detailReturn)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFEA] px-3 py-2 text-xs font-bold text-[#102F4B]"
              >
                <Printer size={14} /> Imprimir
              </button>
              <button
                type="button"
                onClick={() => handleDownloadPdf(detailReturn)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DFEA] px-3 py-2 text-xs font-bold text-[#102F4B]"
              >
                <Download size={14} /> PDF
              </button>
              <button
                type="button"
                onClick={() => setDetailReturn(null)}
                className="rounded-xl bg-[#102F4B] px-4 py-2 text-xs font-bold text-white"
              >
                Cerrar
              </button>
            </div>
          }
        >
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#DCE6F0] bg-[#F8FBFE] p-3 sm:grid-cols-3">
              <div>
                <p className="text-[#64748B]">Estado fiscal</p>
                <span className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${getPosFiscalStatusMeta(detailReturn.fiscal_status).cls}`}>
                  {getPosFiscalStatusMeta(detailReturn.fiscal_status).label}
                </span>
              </div>
              <div>
                <p className="text-[#64748B]">Reintegro</p>
                <span className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${getPosRefundStatusMeta(detailReturn.refund_status).cls}`}>
                  {getPosRefundStatusMeta(detailReturn.refund_status).label}
                </span>
              </div>
              <div>
                <p className="text-[#64748B]">Inventario</p>
                <span className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${getPosInventoryStatusMeta(detailReturn.inventory_status).cls}`}>
                  {getPosInventoryStatusMeta(detailReturn.inventory_status).label}
                </span>
              </div>
            </div>
            {detailReturn.cude && (
              <div className="rounded-xl border border-[#DCE6F0] p-2.5 text-[11px]">
                <p className="font-bold text-[#64748B]">CUDE</p>
                <p className="break-all font-mono text-[#102F4B]">{detailReturn.cude}</p>
              </div>
            )}
            {detailReturn.last_fiscal_error && (
              <p className="font-semibold text-[#C8374B]">{detailReturn.last_fiscal_error}</p>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
