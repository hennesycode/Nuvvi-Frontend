import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Receipt, RefreshCw, Search } from "lucide-react";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { PosCreateReturnModal } from "@/components/pos/PosCreateReturnModal";
import { PosSaleDetailModal } from "@/components/pos/PosSaleDetailModal";
import { formatMoneyCOP } from "@/pages/portal/billing/money";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { posApi, type PosSale } from "@/services/posApi";

const FISCAL_STATUS_PILL: Record<string, { label: string; cls: string }> = {
  accepted: { label: "Aceptada", cls: "bg-[#F2FBF8] text-[#13795B] border-[#BCE2D5]" },
  processing: { label: "Procesando", cls: "bg-[#EFF6FC] text-[#1D74C5] border-[#BFDBFE]" },
  uncertain: { label: "Incierta", cls: "bg-[#FFFBEB] text-[#9A6700] border-[#F2D091]" },
  rejected: { label: "Rechazada", cls: "bg-[#FFF5F6] text-[#C8374B] border-[#F5C6CD]" },
  pending: { label: "Pendiente", cls: "bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]" },
};

export default function PosSalesHistoryPage() {
  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const companyId = portal?.active_company?.id || "";
  const queryClient = useQueryClient();

  const [q, setQ] = useState("");
  const [fiscalStatus, setFiscalStatus] = useState("");
  const [registerId, setRegisterId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [selectedSale, setSelectedSale] = useState<PosSale | null>(null);
  const [returnTargetSale, setReturnTargetSale] = useState<PosSale | null>(null);
  const [recovering, setRecovering] = useState(false);

  const paymentMethodsQuery = useQuery({
    queryKey: ["pos-payment-methods", companyId],
    enabled: Boolean(companyId),
    queryFn: () => posApi.listPaymentMethods(companyId),
  });

  const registersQuery = useQuery({
    queryKey: ["pos-registers", companyId],
    enabled: Boolean(companyId),
    queryFn: () => posApi.listRegisters(companyId),
  });

  const historyQuery = useQuery({
    queryKey: ["pos-sales-history", companyId, q, fiscalStatus, registerId, dateFrom, dateTo, page],
    enabled: Boolean(companyId),
    queryFn: () =>
      posApi.listSalesHistory(companyId, {
        q: q || undefined,
        fiscal_status: fiscalStatus || undefined,
        register_id: registerId || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
        page_size: 20,
      }),
  });

  const handleRecover = async (sale: PosSale) => {
    setRecovering(true);
    try {
      const res = await posApi.recoverSaleFiscal(companyId, sale.id);
      setSelectedSale(res.sale);
      await queryClient.invalidateQueries({ queryKey: ["pos-sales-history", companyId] });
      if (res.sale.fiscal_status === "accepted") {
        inventoryToast.success(`Documento fiscal aceptado (${res.sale.fiscal_number || res.sale.sale_number}).`);
      } else if (res.sale.fiscal_status === "rejected") {
        inventoryToast.error(res.sale.last_fiscal_error || "El documento fue rechazado.");
      } else {
        inventoryToast.info(`Estado fiscal actualizado: ${res.sale.fiscal_status}`);
      }
    } catch {
      inventoryToast.error("No se pudo conciliar o reintentar el documento.");
    } finally {
      setRecovering(false);
    }
  };

  const data = historyQuery.data;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-extrabold text-[#102F4B]">
            <Receipt size={22} className="text-[#1D74C5]" /> Ventas POS
          </h1>
          <p className="text-xs text-[#64748B]">Historial de ventas confirmadas, cobros registrados y estado fiscal electrónico.</p>
        </div>
        <button
          type="button"
          onClick={() => historyQuery.refetch()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE6F0] bg-white px-3 py-2 text-xs font-bold text-[#102F4B] hover:bg-[#F8FBFE]"
        >
          <RefreshCw size={14} className={historyQuery.isFetching ? "animate-spin" : ""} /> Actualizar
        </button>
      </div>

      {/* Filtros */}
      <div className="grid grid-cols-1 gap-2 rounded-2xl border border-[#DCE6F0] bg-white p-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search size={15} className="absolute left-3 top-2.5 text-[#64748B]" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar venta, factura, cliente o CUDE..."
            className="w-full rounded-xl border border-[#D4DFEA] py-2 pl-9 pr-3 text-xs text-[#102F4B]"
          />
        </div>
        <select
          value={fiscalStatus}
          onChange={(e) => {
            setFiscalStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-[#D4DFEA] bg-white px-3 py-2 text-xs text-[#102F4B]"
        >
          <option value="">Todos los estados fiscales</option>
          <option value="accepted">Aceptada</option>
          <option value="processing">Procesando</option>
          <option value="uncertain">Incierta</option>
          <option value="rejected">Rechazada</option>
        </select>
        <select
          value={registerId}
          onChange={(e) => {
            setRegisterId(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-[#D4DFEA] bg-white px-3 py-2 text-xs text-[#102F4B]"
        >
          <option value="">Todas las cajas</option>
          {(registersQuery.data || []).map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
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
            aria-label="Fecha desde"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-[#D4DFEA] px-2 py-2 text-xs text-[#102F4B]"
            aria-label="Fecha hasta"
          />
        </div>
      </div>

      {/* Tabla */}
      <div className="overflow-hidden rounded-2xl border border-[#DCE6F0] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FBFE] text-[11px] font-bold uppercase text-[#64748B]">
              <tr>
                <th className="px-3 py-2.5">Fecha</th>
                <th className="px-3 py-2.5">Referencia</th>
                <th className="px-3 py-2.5">Doc. Fiscal</th>
                <th className="px-3 py-2.5">Cliente</th>
                <th className="px-3 py-2.5">Caja / Cajero</th>
                <th className="px-3 py-2.5">Medios de pago</th>
                <th className="px-3 py-2.5 text-right">Total</th>
                <th className="px-3 py-2.5">Pago</th>
                <th className="px-3 py-2.5">Fiscal</th>
                <th className="px-3 py-2.5 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3F8]">
              {(data?.results || []).length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-[#64748B]">
                    {historyQuery.isLoading ? "Cargando ventas POS..." : "No hay ventas POS registradas con los filtros actuales."}
                  </td>
                </tr>
              ) : (
                (data?.results || []).map((sale) => {
                  const pill = FISCAL_STATUS_PILL[sale.fiscal_status] || FISCAL_STATUS_PILL.pending;
                  const paySummary =
                    sale.payments && sale.payments.length > 0
                      ? sale.payments.map((p) => p.payment_method_name).join(" + ")
                      : "—";
                  return (
                    <tr key={sale.id} className="hover:bg-[#F8FBFE]">
                      <td className="whitespace-nowrap px-3 py-2.5 text-[#4E647B]">
                        {sale.confirmed_at ? new Date(sale.confirmed_at).toLocaleString("es-CO") : "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-bold text-[#102F4B]">
                        {sale.sale_number || sale.id.slice(0, 8)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span className="font-semibold text-[#102F4B]">{sale.fiscal_number || "Pendiente"}</span>
                        <span className="ml-1 text-[10px] text-[#64748B]">
                          ({sale.document_mode === "fev" ? "FEV" : "POS"})
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-[#102F4B]">{sale.customer_name}</p>
                        <p className="text-[10px] text-[#64748B]">{sale.customer_dni}</p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-[#102F4B]">{sale.register_name || "Caja"}</p>
                        <p className="text-[10px] text-[#64748B]">{sale.establishment_name || ""}</p>
                      </td>
                      <td className="px-3 py-2.5 text-[#4E647B]">{paySummary}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-extrabold text-[#102F4B]">
                        {formatMoneyCOP(sale.total)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span className="rounded-full border border-[#BCE2D5] bg-[#F2FBF8] px-2 py-0.5 text-[11px] font-bold text-[#13795B]">
                          {sale.payment_status === "paid" ? "Registrado" : sale.payment_status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${pill.cls}`}>{pill.label}</span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedSale(sale)}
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

        {data && data.total_pages > 1 && (
          <div className="flex items-center justify-between border-t border-[#EEF3F8] px-4 py-2.5 text-xs text-[#64748B]">
            <span>
              Página {data.page} de {data.total_pages} ({data.count} ventas)
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-[#DCE6F0] px-2.5 py-1 font-bold disabled:opacity-40"
              >
                Anterior
              </button>
              <button
                type="button"
                disabled={page >= data.total_pages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-[#DCE6F0] px-2.5 py-1 font-bold disabled:opacity-40"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>

      <PosSaleDetailModal
        isOpen={Boolean(selectedSale)}
        companyId={companyId}
        sale={selectedSale}
        onClose={() => setSelectedSale(null)}
        onRecoverFiscal={handleRecover}
        onCreateReturn={(sale) => {
          setSelectedSale(null);
          setReturnTargetSale(sale);
        }}
        isRecovering={recovering}
      />

      <PosCreateReturnModal
        isOpen={Boolean(returnTargetSale)}
        onClose={() => setReturnTargetSale(null)}
        companyId={companyId}
        sale={returnTargetSale}
        registerId={returnTargetSale?.register_id || ""}
        paymentMethods={paymentMethodsQuery.data || []}
        onCreated={async () => {
          await queryClient.invalidateQueries({ queryKey: ["pos-sales-history", companyId] });
        }}
      />
    </div>
  );
}
