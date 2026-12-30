import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpDown, Eye, RotateCcw, Search, Wallet } from "lucide-react";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { formatMoneyCOP } from "@/pages/portal/billing/money";
import { ReceivableDetailModal } from "@/components/receivables/ReceivableDetailModal";
import { RegisterPaymentModal } from "@/components/receivables/RegisterPaymentModal";
import {
  formatDateCO,
  getReceivableStatusMeta,
  receivablesApi,
  type ReceivableAccount,
} from "@/services/receivablesApi";

export default function CarteraPage() {
  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const companyId = portal?.active_company?.id || "";

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [locationId, setLocationId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState("due_date");
  const [page, setPage] = useState(1);

  const [payAccount, setPayAccount] = useState<ReceivableAccount | null>(null);
  const [detailAccountId, setDetailAccountId] = useState<string | null>(null);

  const summaryQuery = useQuery({
    queryKey: ["receivables-summary", companyId],
    enabled: Boolean(companyId),
    queryFn: () => receivablesApi.getSummary(companyId),
  });

  const filtersQuery = useQuery({
    queryKey: ["receivables-filters", companyId],
    enabled: Boolean(companyId),
    queryFn: () => receivablesApi.getFilters(companyId),
  });

  const accountsQuery = useQuery({
    queryKey: ["receivables-accounts", companyId, query, statusFilter, customerId, locationId, dateFrom, dateTo, sort, page],
    enabled: Boolean(companyId),
    queryFn: () =>
      receivablesApi.listAccounts(companyId, {
        query: query || undefined,
        status: statusFilter || undefined,
        customer_id: customerId || undefined,
        location_id: locationId || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        sort,
        page,
        page_size: 15,
      }),
  });

  const summary = summaryQuery.data;
  const rows = accountsQuery.data?.results || [];
  const totalCount = accountsQuery.data?.count || 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / 15));

  const toggleSort = (field: string) => {
    setSort((prev) => (prev === field ? `-${field}` : field));
    setPage(1);
  };

  const hasFilters = Boolean(query || statusFilter || customerId || locationId || dateFrom || dateTo);
  const clearFilters = () => {
    setQuery("");
    setStatusFilter("");
    setCustomerId("");
    setLocationId("");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF4FE] text-[#1D74C5]">
            <Wallet size={22} />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-[#102F4B]">Cartera y pagos</h1>
            <p className="text-xs text-[#526E85]">Control de cuentas por cobrar, abonos parciales, saldos y recaudo.</p>
          </div>
        </div>
      </header>

      {summaryQuery.isError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F5C6CD] bg-[#FFF5F6] px-4 py-3 text-xs text-[#9B2C3F]">
          <p className="font-semibold">No se pudo actualizar el resumen de indicadores de cartera.</p>
          <button
            type="button"
            onClick={() => void summaryQuery.refetch()}
            className="rounded-lg border border-[#F5C6CD] bg-white px-3 py-1 font-bold text-[#9B2C3F]"
          >
            Reintentar
          </button>
        </div>
      )}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#526E85]">Saldo total por cobrar</p>
          <p className="mt-1 whitespace-nowrap text-2xl font-extrabold text-[#102F4B]">
            {formatMoneyCOP(summary?.total_balance || 0)}
          </p>
          <p className="mt-1 text-[11px] text-[#6C8398]">{summary?.open_count ?? 0} factura(s) con saldo</p>
        </div>
        <div className="rounded-2xl border border-[#F5C6CD] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#9B2C3F]">Cartera vencida</p>
          <p className="mt-1 whitespace-nowrap text-2xl font-extrabold text-[#9B2C3F]">
            {formatMoneyCOP(summary?.overdue_balance || 0)}
          </p>
          <p className="mt-1 text-[11px] text-[#9B2C3F]">{summary?.overdue_count ?? 0} vencida(s)</p>
        </div>
        <div className="rounded-2xl border border-[#F5D487] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#946200]">Por vencer (7 días)</p>
          <p className="mt-1 whitespace-nowrap text-2xl font-extrabold text-[#946200]">
            {formatMoneyCOP(summary?.due_soon_balance || 0)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#B7EBDC] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#178C68]">Recaudo del periodo</p>
          <p className="mt-1 whitespace-nowrap text-2xl font-extrabold text-[#178C68]">
            {formatMoneyCOP(summary?.collected_period || 0)}
          </p>
          {Number(summary?.credit_balance_total || 0) > 0 && (
            <p className="mt-1 text-[11px] font-semibold text-[#1D74C5]">
              Saldo a favor: {formatMoneyCOP(summary?.credit_balance_total || 0)}
            </p>
          )}
        </div>
      </section>

      {summary && (
        <section className="grid gap-2 rounded-2xl border border-[#D9ECFA] bg-white p-3 text-xs sm:grid-cols-5">
          {[
            { label: "Por vencer", val: summary.aging.current, cls: "text-[#178C68]" },
            { label: "1–30 días", val: summary.aging["1_30"], cls: "text-[#946200]" },
            { label: "31–60 días", val: summary.aging["31_60"], cls: "text-[#B45309]" },
            { label: "61–90 días", val: summary.aging["61_90"], cls: "text-[#9B2C3F]" },
            { label: "+90 días", val: summary.aging["90_plus"], cls: "text-[#7D2232]" },
          ].map((b) => (
            <div key={b.label} className="rounded-xl bg-[#F8FCFF] px-3 py-2">
              <p className="text-[10px] font-bold uppercase text-[#6C8398]">{b.label}</p>
              <p className={`mt-0.5 font-extrabold ${b.cls}`}>{formatMoneyCOP(b.val)}</p>
            </div>
          ))}
        </section>
      )}

      <section className="rounded-2xl border border-[#D9ECFA] bg-white p-3.5 text-xs">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative sm:col-span-2 lg:col-span-4">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar factura, cliente o documento..."
              className="h-10 w-full min-w-0 rounded-xl border border-[#CFE4F5] pl-9 pr-3 text-xs text-[#102F4B] focus:border-[#1D74C5] focus:outline-none"
            />
          </div>
          <select
            aria-label="Filtrar por estado"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 w-full min-w-0 rounded-xl border border-[#CFE4F5] bg-white px-3 text-xs text-[#102F4B] focus:border-[#1D74C5] focus:outline-none lg:col-span-2"
          >
            <option value="">Todos los estados</option>
            <option value="pending">Pendiente</option>
            <option value="partial">Abonado parcialmente</option>
            <option value="overdue">Vencido</option>
            <option value="paid">Pagado</option>
          </select>
          <select
            aria-label="Filtrar por cliente"
            value={customerId}
            onChange={(e) => {
              setCustomerId(e.target.value);
              setPage(1);
            }}
            className="h-10 w-full min-w-0 rounded-xl border border-[#CFE4F5] bg-white px-3 text-xs text-[#102F4B] focus:border-[#1D74C5] focus:outline-none lg:col-span-3"
          >
            <option value="">Todos los clientes</option>
            {(filtersQuery.data?.customers || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filtrar por sede"
            value={locationId}
            onChange={(e) => {
              setLocationId(e.target.value);
              setPage(1);
            }}
            className="h-10 w-full min-w-0 rounded-xl border border-[#CFE4F5] bg-white px-3 text-xs text-[#102F4B] focus:border-[#1D74C5] focus:outline-none lg:col-span-3"
          >
            <option value="">Todas las sedes</option>
            {(filtersQuery.data?.locations || []).map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <div className="sm:col-span-1 lg:col-span-3">
            <label htmlFor="rcv-filter-from" className="mb-1 block text-[10px] font-bold uppercase text-[#6C8398]">
              Vencimiento desde
            </label>
            <input
              id="rcv-filter-from"
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full min-w-0 rounded-xl border border-[#CFE4F5] bg-white px-3 text-xs text-[#102F4B] focus:border-[#1D74C5] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-1 lg:col-span-3">
            <label htmlFor="rcv-filter-to" className="mb-1 block text-[10px] font-bold uppercase text-[#6C8398]">
              Vencimiento hasta
            </label>
            <input
              id="rcv-filter-to"
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full min-w-0 rounded-xl border border-[#CFE4F5] bg-white px-3 text-xs text-[#102F4B] focus:border-[#1D74C5] focus:outline-none"
            />
          </div>
          {hasFilters && (
            <div className="flex items-end sm:col-span-2 lg:col-span-6 lg:justify-end">
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#CFE4F5] bg-[#F8FCFF] px-3 text-xs font-bold text-[#1D74C5] hover:bg-[#EAF4FE] sm:w-auto"
              >
                <RotateCcw size={13} /> Limpiar filtros
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-[#D9ECFA] bg-white">
        {accountsQuery.isLoading ? (
          <div className="space-y-2.5 p-4">
            <div className="h-10 animate-pulse rounded-xl bg-[#F4F9FD]" />
            <div className="h-12 animate-pulse rounded-xl bg-[#F8FCFF]" />
            <div className="h-12 animate-pulse rounded-xl bg-[#F8FCFF]" />
          </div>
        ) : accountsQuery.isError ? (
          <div role="alert" className="py-12 text-center text-xs">
            <p className="font-semibold text-[#9B2C3F]">
              {String(
                (accountsQuery.error as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
                  "No se pudo cargar la cartera. Intenta nuevamente."
              )}
            </p>
            <button
              type="button"
              onClick={() => void accountsQuery.refetch()}
              className="mt-3 rounded-xl border border-[#CFE4F5] bg-white px-4 py-2 font-bold text-[#102F4B] hover:bg-[#F8FCFF]"
            >
              Reintentar
            </button>
          </div>
        ) : rows.length === 0 ? (
          <p className="py-12 text-center text-xs text-[#526E85]">
            No hay facturas a crédito registradas con los filtros seleccionados.
          </p>
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E4F0FA] bg-[#F8FCFF] text-[11px] font-bold uppercase text-[#526E85]">
                  <tr>
                    <th className="px-4 py-3">
                      <button type="button" onClick={() => toggleSort("customer_name")} className="inline-flex items-center gap-1">
                        Cliente <ArrowUpDown size={11} />
                      </button>
                    </th>
                    <th className="px-4 py-3">Factura</th>
                    <th className="px-4 py-3 text-right">
                      <button type="button" onClick={() => toggleSort("original_amount")} className="inline-flex items-center gap-1">
                        Total <ArrowUpDown size={11} />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">Abonado</th>
                    <th className="px-4 py-3 text-right">
                      <button type="button" onClick={() => toggleSort("balance_due")} className="inline-flex items-center gap-1">
                        Saldo <ArrowUpDown size={11} />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button type="button" onClick={() => toggleSort("due_date")} className="inline-flex items-center gap-1">
                        Vencimiento <ArrowUpDown size={11} />
                      </button>
                    </th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFF6FC]">
                  {rows.map((r) => {
                    const meta = getReceivableStatusMeta(r.status);
                    return (
                      <tr key={r.id} className="hover:bg-[#F8FCFF]">
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#102F4B]">{r.customer_name}</p>
                          <p className="text-[11px] text-[#6C8398]">{r.location_name}</p>
                        </td>
                        <td className="px-4 py-3 font-bold text-[#102F4B]">{r.source_number}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-[#526E85]">
                          <p>{formatMoneyCOP(r.original_amount)}</p>
                          {Number(r.initial_cash_paid || 0) > 0 && (
                            <p className="text-[10px] text-[#6C8398]">
                              Fact. {formatMoneyCOP(r.original_invoice_total || r.original_amount)}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-[#178C68]">
                          {formatMoneyCOP(r.paid_total)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                          <p className="font-extrabold text-[#102F4B]">{formatMoneyCOP(r.balance_due)}</p>
                          {Number(r.credit_balance) > 0 && (
                            <p className="text-[10px] font-bold text-[#1D74C5]">
                              A favor: {formatMoneyCOP(r.credit_balance)}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <p className="text-[#102F4B]">{formatDateCO(r.due_date)}</p>
                          {r.aging.days_overdue > 0 && (
                            <p className="text-[10px] font-bold text-[#9B2C3F]">{r.aging.days_overdue} días</p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.cls}`}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {Number(r.balance_due) > 0 && (
                              <button
                                type="button"
                                onClick={() => setPayAccount(r)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#1D74C5] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#155FA3]"
                              >
                                <Wallet size={12} /> Registrar abono
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDetailAccountId(r.id)}
                              title="Ver detalle y línea de tiempo"
                              className="rounded-lg border border-[#CFE4F5] bg-white p-1.5 text-[#102F4B]"
                            >
                              <Eye size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="grid gap-3 p-3 lg:hidden">
              {rows.map((r) => {
                const meta = getReceivableStatusMeta(r.status);
                return (
                  <div key={r.id} className="space-y-2 rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-[#102F4B]">{r.source_number}</p>
                        <p className="text-[11px] font-semibold text-[#526E85]">{r.customer_name}</p>
                      </div>
                      <p className="whitespace-nowrap text-sm font-extrabold text-[#102F4B]">
                        {formatMoneyCOP(r.balance_due)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.cls}`}>
                        {meta.label}
                      </span>
                      <span className="text-[#526E85]">Vence {formatDateCO(r.due_date)}</span>
                    </div>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {Number(r.balance_due) > 0 && (
                        <button
                          type="button"
                          onClick={() => setPayAccount(r)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#1D74C5] px-2.5 py-1.5 text-[11px] font-bold text-white"
                        >
                          <Wallet size={12} /> Registrar abono
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDetailAccountId(r.id)}
                        className="rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#102F4B]"
                      >
                        Detalle
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-[#E4F0FA] px-4 py-3 text-xs">
                <span className="text-[#526E85]">
                  Página {page} de {totalPages} · {totalCount} cuenta(s)
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-[#CFE4F5] px-3 py-1 font-bold text-[#102F4B] disabled:opacity-40"
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-lg border border-[#CFE4F5] px-3 py-1 font-bold text-[#102F4B] disabled:opacity-40"
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <RegisterPaymentModal
        open={Boolean(payAccount)}
        companyId={companyId}
        account={payAccount}
        onClose={() => setPayAccount(null)}
      />

      <ReceivableDetailModal
        open={Boolean(detailAccountId)}
        companyId={companyId}
        accountId={detailAccountId}
        onClose={() => setDetailAccountId(null)}
      />
    </div>
  );
}
