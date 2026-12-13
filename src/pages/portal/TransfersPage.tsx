import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, ArrowRight, MapPin, Plus, SearchX, Trash2 } from "lucide-react";
import apiClient from "@/api/client";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { Modal } from "@/components/ui/Modal";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { cn } from "@/lib/utils";
import type { InventoryPage } from "./inventoryMeta";
import { loadInventoryPages } from "./inventoryPagination";
import { inventoryApiError } from "./inventoryValidation";
import { inventoryToast } from "./inventoryToast";
import { useDebouncedValue } from "./useInventoryAvailability";
import { stockKey, useLocationStock } from "./useLocationStock";
import type { ProductDetailRecord, ProductListRow, ProductLocationOption, ProductWarehouseOption } from "./products/productTypes";
import { activeStockLocations } from "./stockOptions";

type TransferLine = {
  id: number;
  variant: number;
  product_name?: string;
  variant_sku?: string;
  location: number;
  location_path?: string;
  direction: "in" | "out";
  quantity: string;
  balance_before: string | null;
  balance_after: string | null;
};

type Transfer = {
  id: number;
  sequence: number | null;
  status: "draft" | "confirmed" | "reversed";
  reason: string;
  reference: string;
  observations: string;
  source_location: number | null;
  source_location_path: string;
  destination_location: number | null;
  destination_location_path: string;
  reference_count: number;
  total_quantity: string;
  created_by_name: string;
  confirmed_at: string | null;
  created_at: string;
  reversal_of: number | null;
  reversal_of_sequence: number | null;
  lines: TransferLine[];
};

type Row = { key: number; variant: number; product_name: string; variant_sku: string; quantity: string };

const PAGE_SIZE = 20;
const MANAGE_ROLES = ["Titular", "Owner", "Admin", "Warehouse"];
const field = "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]";
const primary = "rounded-xl bg-[#246FC1] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50";
const secondary = "rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-xs font-bold text-[#246FC1] disabled:opacity-40";
const STATUS_LABEL: Record<string, string> = { draft: "Borrador", confirmed: "Confirmado", reversed: "Revertido" };
const STATUS_STYLE: Record<string, string> = {
  draft: "bg-[#FFF4E0] text-[#8A5A12]",
  confirmed: "bg-[#D8F5EB] text-[#178C68]",
  reversed: "bg-[#FDEBED] text-[#9B2C3F]",
};

function formatQty(value: string | number | null | undefined) {
  const number = Number(value ?? 0);
  return Number.isFinite(number)
    ? number.toLocaleString("es-CO", { minimumFractionDigits: 3, maximumFractionDigits: 3 })
    : "0.000";
}

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" }) : "—";
}

export function TransfersPage() {
  const { portal, isLoading: contextLoading } = useOutletContext<{ portal?: PortalContextData; isLoading: boolean }>();
  const company = portal?.active_company;
  const companyId = company?.id || "";
  const canManage = MANAGE_ROLES.includes(company?.role_label || "");
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput, 340);
  const [statusFilter, setStatusFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [destinationFilter, setDestinationFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [detail, setDetail] = useState<Transfer | null>(null);
  const [action, setAction] = useState<{ kind: "confirm" | "reverse"; row: Transfer } | null>(null);
  const [actionReason, setActionReason] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    setPage(1);
    setSearchInput("");
    setStatusFilter("");
    setSourceFilter("");
    setDestinationFilter("");
    setDateFrom("");
    setDateTo("");
    setModalOpen(false);
    setDetail(null);
    setAction(null);
    setMessage("");
  }, [companyId]);

  const options = useQuery({
    queryKey: ["transfer-options", companyId],
    enabled: Boolean(companyId),
    retry: false,
    staleTime: 60_000,
    queryFn: async () => {
      const getAll = <T,>(resource: string) =>
        loadInventoryPages<T>(async (pageNumber) =>
          (
            await apiClient.get<InventoryPage<T>>(`/inventory/${resource}/`, {
              params: { company_id: companyId, page: pageNumber, page_size: 100 },
            })
          ).data
        );
      const [products, locations, warehouses] = await Promise.all([
        getAll<ProductListRow>("products"),
        getAll<ProductLocationOption>("locations"),
        getAll<ProductWarehouseOption>("warehouses"),
      ]);
      return { products, locations, warehouses };
    },
  });

  const activeLocations = activeStockLocations(options.data?.locations || [], options.data?.warehouses || []);
  const locationOptions = (options.data?.locations || []).map((location) => ({
    value: String(location.id),
    label: location.path || location.name,
    sublabel: [location.warehouse_name, location.is_active ? "" : "Inactiva"].filter(Boolean).join(" · "),
  }));
  const activeLocationOptions = locationOptions.filter((option) => activeLocations.some((item) => String(item.id) === option.value));
  const productOptions = (options.data?.products || [])
    .filter((product) => product.is_active)
    .map((product) => ({
      value: String(product.id),
      label: product.name,
      sublabel: [product.sku, `${formatQty(product.total_stock)} disponibles`].filter(Boolean).join(" · "),
    }));

  const list = useQuery({
    queryKey: ["stock-transfers", companyId, search, statusFilter, sourceFilter, destinationFilter, dateFrom, dateTo, page],
    enabled: Boolean(companyId),
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const response = await apiClient.get<InventoryPage<Transfer>>("/inventory/stock-transfers/", {
        params: {
          company_id: companyId,
          page,
          page_size: PAGE_SIZE,
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(sourceFilter ? { source: sourceFilter } : {}),
          ...(destinationFilter ? { destination: destinationFilter } : {}),
          ...(dateFrom ? { date_from: dateFrom } : {}),
          ...(dateTo ? { date_to: dateTo } : {}),
        },
      });
      if (!response.data || !Array.isArray(response.data.results)) throw new Error("Respuesta de traslados inválida.");
      return response.data;
    },
  });

  const actionMutation = useMutation({
    retry: false,
    mutationFn: async () => {
      if (!action) return null;
      return (
        await apiClient.post<Transfer>(
          `/inventory/stock-transfers/${action.row.id}/${action.kind}/`,
          action.kind === "reverse" ? { reason: actionReason.trim() } : {},
          { params: { company_id: companyId } }
        )
      ).data;
    },
    onSuccess: async () => {
      const kind = action?.kind;
      setAction(null);
      setActionReason("");
      setMessage(kind === "confirm" ? "Traslado confirmado; la distribución fue actualizada." : "Traslado revertido mediante un movimiento compensatorio.");
      inventoryToast.success(kind === "confirm" ? "Traslado confirmado" : "Traslado revertido");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["stock-transfers", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-stock", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["stock-location-balances", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["products-list", companyId] }),
      ]);
    },
    onError: (error: any) => {
      setMessage(inventoryApiError(error?.response?.data) || "No se pudo completar la operación.");
      inventoryToast.error("No se pudo completar el traslado", inventoryApiError(error?.response?.data));
    },
  });

  const rows = list.data?.results || [];

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex gap-3.5">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#E8F0FE] text-[#246FC1]"><ArrowLeftRight size={23} /></span>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#102F4B]">Traslados</h1>
            <p className="mt-1 text-sm text-[#526E85]">Mueve existencias entre almacenes y ubicaciones sin cambiar el total de la empresa.</p>
            {company && <p className="mt-2 text-xs font-semibold text-[#39566F]">{company.legal_name} · {company.role_label}</p>}
          </div>
        </div>
        {canManage && <button type="button" className={primary} onClick={() => setModalOpen(true)}>Nuevo traslado</button>}
      </header>

      <nav aria-label="Inventario" className="flex flex-wrap gap-1 rounded-2xl border border-[#EAF3FB] bg-white p-1.5">
        {([["existencias", "Existencias"], ["movimientos", "Movimientos"], ["traslados", "Traslados"], ["kardex", "Kardex"], ["configuracion", "Configuración"]] as const).map(([route, label]) => (
          <Link key={route} to={`/app/inventario/${route}`} aria-current={route === "traslados" ? "page" : undefined} className={`rounded-xl px-3 py-2 text-xs font-bold ${route === "traslados" ? "bg-[#E8F0FE] text-[#246FC1]" : "text-[#526E85]"}`}>{label}</Link>
        ))}
      </nav>

      {!contextLoading && !companyId && <p role="alert" className="text-sm text-[#9B2C3F]">Selecciona una empresa para consultar sus traslados.</p>}
      {options.isError && <p role="alert" className="text-sm text-[#9B2C3F]">No se pudieron cargar los selectores. <button type="button" className="underline" onClick={() => options.refetch()}>Reintentar</button></p>}
      {message && <div role="status" className="rounded-xl border border-[#D9ECFA] bg-white p-3 text-sm text-[#39566F]">{message}</div>}

      <section aria-label="Filtros de traslados" className="grid gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-4 sm:grid-cols-2 xl:grid-cols-6">
        <div className="sm:col-span-2 xl:col-span-1">
          <span className="mb-1 block text-xs font-semibold text-[#39566F]">Buscar</span>
          <input className={field} value={searchInput} onChange={(event) => { setSearchInput(event.target.value); setPage(1); }} placeholder="Motivo, referencia o SKU" />
        </div>
        <div>
          <span className="mb-1 block text-xs font-semibold text-[#39566F]">Origen</span>
          <SearchableSelect ariaLabel="Filtrar por origen" options={locationOptions} value={sourceFilter} onChange={(value) => { setSourceFilter(value); setPage(1); }} clearable placeholder="Todos" />
        </div>
        <div>
          <span className="mb-1 block text-xs font-semibold text-[#39566F]">Destino</span>
          <SearchableSelect ariaLabel="Filtrar por destino" options={locationOptions} value={destinationFilter} onChange={(value) => { setDestinationFilter(value); setPage(1); }} clearable placeholder="Todos" />
        </div>
        <label className="space-y-1 text-xs font-semibold text-[#39566F]">Estado
          <select className={field} value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}>
            <option value="">Todos</option>
            <option value="draft">Borrador</option>
            <option value="confirmed">Confirmado</option>
            <option value="reversed">Revertido</option>
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2 xl:col-span-2">
          <label className="space-y-1 text-xs font-semibold text-[#39566F]">Desde
            <input type="date" className={field} value={dateFrom} max={dateTo || undefined} onChange={(event) => { setDateFrom(event.target.value); setPage(1); }} />
          </label>
          <label className="space-y-1 text-xs font-semibold text-[#39566F]">Hasta
            <input type="date" className={field} value={dateTo} min={dateFrom || undefined} onChange={(event) => { setDateTo(event.target.value); setPage(1); }} />
          </label>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white">
        {list.isLoading && companyId ? (
          <p role="status" className="p-6 text-sm text-[#526E85]">Cargando traslados…</p>
        ) : list.isError ? (
          <div role="alert" className="p-6 text-sm text-[#9B2C3F]">No se pudieron cargar los traslados. {inventoryApiError((list.error as any)?.response?.data)} <button type="button" className="font-bold underline" onClick={() => list.refetch()}>Reintentar</button></div>
        ) : !rows.length ? (
          <div className="p-10 text-center">
            <SearchX className="mx-auto text-[#8AA0B3]" size={28} />
            <h2 className="mt-3 text-lg font-bold text-[#102F4B]">Sin traslados para los filtros seleccionados</h2>
            <p className="mt-1 text-sm text-[#526E85]">Crea un traslado para mover existencias entre almacenes o ubicaciones.</p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[980px] text-left text-sm">
                <caption className="sr-only">Traslados de la empresa activa</caption>
                <thead className="bg-[#F8FCFF] text-[10px] uppercase tracking-wide text-[#6C8398]">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-bold">Consecutivo</th>
                    <th scope="col" className="px-4 py-3 font-bold">Fecha</th>
                    <th scope="col" className="px-4 py-3 font-bold">Origen</th>
                    <th scope="col" className="px-4 py-3 font-bold">Destino</th>
                    <th scope="col" className="px-4 py-3 text-right font-bold">Referencias</th>
                    <th scope="col" className="px-4 py-3 text-right font-bold">Cantidad</th>
                    <th scope="col" className="px-4 py-3 font-bold">Responsable</th>
                    <th scope="col" className="px-4 py-3 font-bold">Estado</th>
                    <th scope="col" className="px-4 py-3 text-right font-bold">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F8FF]">
                  {rows.map((row) => (
                    <tr key={row.id} className="transition-colors hover:bg-[#FBFDFF]">
                      <th scope="row" className="px-4 py-3 text-left">
                        <button type="button" className="font-bold text-[#246FC1] underline-offset-2 hover:underline" onClick={() => setDetail(row)}>
                          {row.sequence ? `#${row.sequence}` : `Borrador #${row.id}`}
                        </button>
                        <p className="mt-0.5 max-w-[220px] truncate text-[11px] text-[#6C8398]">{row.reason}</p>
                      </th>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-[#526E85]">{formatDate(row.confirmed_at || row.created_at)}</td>
                      <td className="px-4 py-3 text-xs text-[#39566F]">{row.source_location_path || "—"}</td>
                      <td className="px-4 py-3 text-xs text-[#39566F]">{row.destination_location_path || "—"}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-[#102F4B]">{row.reference_count}</td>
                      <td className="px-4 py-3 text-right text-xs font-bold tabular-nums text-[#102F4B]">{row.total_quantity}</td>
                      <td className="px-4 py-3 text-xs text-[#526E85]">{row.created_by_name || "—"}</td>
                      <td className="px-4 py-3"><span className={cn("inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold", STATUS_STYLE[row.status])}>{STATUS_LABEL[row.status]}</span></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" className={secondary} onClick={() => setDetail(row)}>Ver</button>
                          {canManage && row.status === "draft" && <button type="button" className={secondary} onClick={() => { setMessage(""); setAction({ kind: "confirm", row }); }}>Confirmar</button>}
                          {canManage && row.status === "confirmed" && <button type="button" className={secondary} onClick={() => { setMessage(""); setActionReason(""); setAction({ kind: "reverse", row }); }}>Revertir</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="divide-y divide-[#F1F8FF] md:hidden">
              {rows.map((row) => (
                <article key={row.id} className="space-y-2 p-4 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <button type="button" className="font-bold text-[#246FC1] underline-offset-2 hover:underline" onClick={() => setDetail(row)}>
                      {row.sequence ? `#${row.sequence}` : `Borrador #${row.id}`}
                    </button>
                    <span className={cn("inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold", STATUS_STYLE[row.status])}>{STATUS_LABEL[row.status]}</span>
                  </div>
                  <p className="text-xs text-[#39566F]"><MapPin size={12} className="mr-1 inline" />{row.source_location_path} <ArrowRight size={12} className="mx-1 inline" /> {row.destination_location_path}</p>
                  <p className="text-xs text-[#526E85]">{row.reference_count} referencias · {row.total_quantity} unidades · {formatDate(row.confirmed_at || row.created_at)}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button type="button" className={secondary} onClick={() => setDetail(row)}>Ver detalle</button>
                    {canManage && row.status === "draft" && <button type="button" className={secondary} onClick={() => { setMessage(""); setAction({ kind: "confirm", row }); }}>Confirmar</button>}
                    {canManage && row.status === "confirmed" && <button type="button" className={secondary} onClick={() => { setMessage(""); setActionReason(""); setAction({ kind: "reverse", row }); }}>Revertir</button>}
                  </div>
                </article>
              ))}
            </div>
            {list.data && list.data.count > PAGE_SIZE && (
              <div className="flex items-center justify-between border-t border-[#EEF6FC] p-4 text-xs text-[#526E85]">
                <span>Página {page} · {list.data.count} traslados</span>
                <div className="flex gap-3">
                  <button type="button" disabled={!list.data.previous || list.isFetching} onClick={() => setPage((current) => current - 1)} className="font-bold disabled:opacity-40">Anterior</button>
                  <button type="button" disabled={!list.data.next || list.isFetching} onClick={() => setPage((current) => current + 1)} className="font-bold disabled:opacity-40">Siguiente</button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <TransferFormModal
        open={modalOpen}
        companyId={companyId}
        products={productOptions}
        locations={activeLocationOptions}
        onClose={() => setModalOpen(false)}
        onDone={async (text) => {
          setModalOpen(false);
          setMessage(text);
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["stock-transfers", companyId] }),
            queryClient.invalidateQueries({ queryKey: ["inventory-stock", companyId] }),
            queryClient.invalidateQueries({ queryKey: ["stock-location-balances", companyId] }),
            queryClient.invalidateQueries({ queryKey: ["products-list", companyId] }),
          ]);
        }}
      />

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={detail?.sequence ? `Traslado #${detail.sequence}` : "Detalle del traslado"} description={detail?.reason} size="lg">
        {detail && (
          <div className="space-y-4 text-sm text-[#39566F]">
            <div className="grid gap-3 rounded-2xl bg-[#F8FCFF] p-4 sm:grid-cols-2">
              <p><span className="block text-[11px] font-bold uppercase text-[#6C8398]">Origen</span>{detail.source_location_path || "—"}</p>
              <p><span className="block text-[11px] font-bold uppercase text-[#6C8398]">Destino</span>{detail.destination_location_path || "—"}</p>
              <p><span className="block text-[11px] font-bold uppercase text-[#6C8398]">Estado</span>{STATUS_LABEL[detail.status]}</p>
              <p><span className="block text-[11px] font-bold uppercase text-[#6C8398]">Referencia</span>{detail.reference || "—"}</p>
              <p><span className="block text-[11px] font-bold uppercase text-[#6C8398]">Responsable</span>{detail.created_by_name || "—"}</p>
              <p><span className="block text-[11px] font-bold uppercase text-[#6C8398]">Fecha</span>{formatDate(detail.confirmed_at || detail.created_at)}</p>
              {detail.reversal_of_sequence && <p><span className="block text-[11px] font-bold uppercase text-[#6C8398]">Revierte</span>Traslado #{detail.reversal_of_sequence}</p>}
            </div>
            {detail.observations && <p className="rounded-xl border border-[#D9ECFA] p-3 text-xs">{detail.observations}</p>}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-xs">
                <thead className="bg-[#F8FCFF] text-[#6C8398]"><tr><th className="p-2">Producto</th><th className="p-2">Ubicación</th><th className="p-2">Movimiento</th><th className="p-2 text-right">Cantidad</th><th className="p-2 text-right">Saldo después</th></tr></thead>
                <tbody className="divide-y divide-[#F1F8FF]">
                  {detail.lines.map((line) => (
                    <tr key={line.id}>
                      <td className="p-2">{line.product_name} {line.variant_sku ? `· ${line.variant_sku}` : ""}</td>
                      <td className="p-2">{line.location_path || line.location}</td>
                      <td className="p-2">{line.direction === "out" ? "Salida" : "Entrada"}</td>
                      <td className="p-2 text-right tabular-nums">{line.quantity}</td>
                      <td className="p-2 text-right tabular-nums">{line.balance_after ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(action)}
        onClose={() => { if (!actionMutation.isPending) setAction(null); }}
        busy={actionMutation.isPending}
        title={action?.kind === "confirm" ? "Confirmar traslado" : "Revertir traslado"}
        size="sm"
      >
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); setMessage(""); actionMutation.mutate(); }}>
          <p className="text-sm text-[#39566F]">
            {action?.kind === "confirm"
              ? `Se descontarán ${action.row.total_quantity} unidades del origen y se sumarán al destino en una sola transacción.`
              : "Se creará un movimiento compensatorio. La reversión puede rechazarse si el destino ya no tiene existencias suficientes."}
          </p>
          {action?.kind === "reverse" && (
            <label className="block space-y-1 text-xs font-semibold text-[#39566F]">Motivo de reversión *
              <input className={field} required maxLength={255} value={actionReason} onChange={(event) => setActionReason(event.target.value)} />
            </label>
          )}
          {message && <p role="alert" className="text-xs text-[#9B2C3F]">{message}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className={secondary} disabled={actionMutation.isPending} onClick={() => setAction(null)}>Cancelar</button>
            <button type="submit" className={primary} disabled={actionMutation.isPending || (action?.kind === "reverse" && !actionReason.trim())}>
              {actionMutation.isPending ? "Procesando…" : action?.kind === "confirm" ? "Confirmar" : "Revertir"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function TransferFormModal({
  open,
  companyId,
  products,
  locations,
  onClose,
  onDone,
}: {
  open: boolean;
  companyId: string;
  products: Array<{ value: string; label: string; sublabel?: string }>;
  locations: Array<{ value: string; label: string; sublabel?: string }>;
  onClose: () => void;
  onDone: (message: string) => Promise<void>;
}) {
  const [source, setSource] = useState("");
  const [destination, setDestination] = useState("");
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [observations, setObservations] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [addProduct, setAddProduct] = useState("");
  const [addVariant, setAddVariant] = useState("");
  const [addQuantity, setAddQuantity] = useState("");
  const [draftKey, setDraftKey] = useState(() => crypto.randomUUID());
  const [message, setMessage] = useState("");
  const [discardOpen, setDiscardOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const availability = useLocationStock(companyId, [source, destination], open);
  const details = useQuery({
    queryKey: ["transfer-product", companyId, addProduct],
    enabled: open && Boolean(companyId && addProduct),
    retry: false,
    queryFn: async () => (await apiClient.get<ProductDetailRecord>(`/inventory/products/${addProduct}/`, { params: { company_id: companyId } })).data,
  });
  const variants = (details.data?.variants || []).filter((variant) => variant.is_active !== false);
  const variantOptions = variants.map((variant) => ({
    value: String(variant.id),
    label: [variant.sku, ...(variant.labels || [])].filter(Boolean).join(" · ") || `Variante ${variant.id}`,
  }));

  const reset = () => {
    setSource("");
    setDestination("");
    setReason("");
    setReference("");
    setObservations("");
    setRows([]);
    setAddProduct("");
    setAddVariant("");
    setAddQuantity("");
    setDraftKey(crypto.randomUUID());
    setMessage("");
    setDiscardOpen(false);
    setConfirmOpen(false);
  };

  useEffect(() => {
    if (!open) reset();
  }, [open]);

  const dirty = Boolean(source || destination || reason || reference || observations || rows.length);
  const requestClose = () => {
    if (dirty) setDiscardOpen(true);
    else onClose();
  };

  const availableAt = (variant: number, location: string) => availability.data?.get(stockKey(variant, location)) ?? 0;
  const duplicateVariant = (variant: number) => rows.some((row) => row.variant === variant);
  const addRow = () => {
    const variantId = Number(addVariant);
    const variant = variants.find((item) => item.id === variantId);
    if (!variant || !addProduct || duplicateVariant(variantId)) {
      setMessage("Selecciona un producto y una variante que no esté repetida.");
      return;
    }
    const quantity = Number(addQuantity);
    const stock = availableAt(variantId, source);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setMessage("La cantidad debe ser positiva.");
      return;
    }
    if (quantity > stock) {
      setMessage(`Solo hay ${formatQty(stock)} unidades disponibles en el origen.`);
      return;
    }
    setRows((current) => [...current, {
      key: Date.now(),
      variant: variantId,
      product_name: details.data?.name || "",
      variant_sku: variant.sku || "",
      quantity: addQuantity,
    }]);
    setAddProduct("");
    setAddVariant("");
    setAddQuantity("");
    setMessage("");
  };

  const rowErrors = rows.map((row) => {
    const quantity = Number(row.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) return "Cantidad inválida";
    const stock = availableAt(row.variant, source);
    if (!source) return "Selecciona el origen";
    if (stock <= 0) return "Sin existencias en el origen";
    if (quantity > stock) return `Disponible: ${formatQty(stock)}`;
    return "";
  });
  const invalid = !source || !destination || source === destination || !reason.trim() || rows.length === 0 || rowErrors.some(Boolean);

  const payload = () => ({
    idempotency_key: draftKey,
    source_location: Number(source),
    destination_location: Number(destination),
    reason: reason.trim(),
    reference: reference.trim(),
    observations: observations.trim(),
    lines: rows.map((row) => ({ variant: row.variant, quantity: row.quantity })),
  });

  const [saving, setSaving] = useState<"draft" | "confirm" | null>(null);
  const save = async (confirmAfter: boolean) => {
    if (invalid) {
      setMessage("Revisa origen, destino, motivo y cantidades antes de continuar.");
      return;
    }
    setSaving(confirmAfter ? "confirm" : "draft");
    setMessage("");
    try {
      const created = await apiClient.post<Transfer>("/inventory/stock-transfers/", payload(), { params: { company_id: companyId } });
      if (confirmAfter) {
        await apiClient.post(`/inventory/stock-transfers/${created.data.id}/confirm/`, {}, { params: { company_id: companyId } });
        inventoryToast.success("Traslado confirmado", `${rows.length} referencias movilizadas.`);
        await onDone(confirmAfter ? "Traslado confirmado; la distribución fue actualizada." : "Borrador guardado.");
      } else {
        inventoryToast.success("Borrador de traslado guardado", "Confírmalo para aplicar las existencias.");
        await onDone("Borrador de traslado guardado. Confírmalo para aplicar las existencias.");
      }
      reset();
    } catch (error: any) {
      const status = error?.response?.status;
      const detail = inventoryApiError(error?.response?.data) || "No se pudo guardar el traslado.";
      setMessage(confirmAfter && status !== 400 ? `El borrador pudo haberse creado. Consulta la lista antes de reintentar: ${detail}` : detail);
      inventoryToast.error("No se pudo completar el traslado", detail);
    } finally {
      setSaving(null);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={requestClose}
        title="Nuevo traslado"
        description="Una sola transacción descuenta del origen y suma en el destino. El total de la empresa no cambia."
        size="full"
        busy={Boolean(saving)}
        footer={
          <>
            <button type="button" className={secondary} disabled={Boolean(saving)} onClick={requestClose}>Cancelar</button>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className={secondary} disabled={Boolean(saving) || invalid} onClick={() => save(false)}>
                {saving === "draft" ? "Guardando…" : "Guardar borrador"}
              </button>
              <button type="button" className={primary} disabled={Boolean(saving) || invalid} onClick={() => setConfirmOpen(true)}>
                {saving === "confirm" ? "Procesando…" : "Guardar y confirmar"}
              </button>
            </div>
          </>
        }
      >
        <div className="space-y-6">
          <section aria-label="Origen y destino" className="grid gap-4 rounded-2xl border border-[#D9ECFA] bg-[#FBFDFF] p-4 sm:grid-cols-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#102F4B]">1. Origen y destino</h3>
              <p className="mt-1 text-xs text-[#526E85]">Ambas ubicaciones deben pertenecer a la misma empresa.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 sm:col-span-1">
              <div>
                <span className="mb-1 block text-xs font-semibold text-[#39566F]">Almacén/ubicación origen *</span>
                <SearchableSelect ariaLabel="Ubicación de origen" options={locations} value={source} onChange={(value) => { setSource(value); setMessage(""); }} placeholder="Selecciona el origen" />
              </div>
              <div>
                <span className="mb-1 block text-xs font-semibold text-[#39566F]">Almacén/ubicación destino *</span>
                <SearchableSelect ariaLabel="Ubicación de destino" options={locations} value={destination} onChange={(value) => { setDestination(value); setMessage(""); }} placeholder="Selecciona el destino" />
              </div>
            </div>
            {source && destination && source === destination && <p role="alert" className="text-xs font-semibold text-[#9B2C3F] sm:col-span-2">El destino debe ser distinto del origen.</p>}
          </section>

          <section aria-label="Agregar productos" className="space-y-3 rounded-2xl border border-[#D9ECFA] p-4">
            <div>
              <h3 className="text-sm font-extrabold text-[#102F4B]">2. Productos y variantes</h3>
              <p className="mt-1 text-xs text-[#526E85]">Busca el producto, elige la variante y la cantidad a mover.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div>
                <span className="mb-1 block text-xs font-semibold text-[#39566F]">Producto</span>
                <SearchableSelect ariaLabel="Producto a trasladar" options={products} value={addProduct} onChange={(value) => { setAddProduct(value); setAddVariant(""); }} placeholder="Selecciona un producto" disabled={!source} />
              </div>
              <div>
                <span className="mb-1 block text-xs font-semibold text-[#39566F]">Variante</span>
                <SearchableSelect ariaLabel="Variante a trasladar" options={variantOptions} value={addVariant} onChange={setAddVariant} placeholder={addProduct ? "Selecciona una variante" : "Selecciona un producto"} disabled={!addProduct} loading={details.isLoading} />
              </div>
              <label className="space-y-1 text-xs font-semibold text-[#39566F]">Cantidad
                <input className={field} type="number" min="0.001" step="0.001" value={addQuantity} onChange={(event) => setAddQuantity(event.target.value)} placeholder={addVariant ? `Disponible: ${formatQty(availableAt(Number(addVariant), source))}` : "0.000"} />
              </label>
              <div className="flex items-end">
                <button type="button" className={primary} onClick={addRow} disabled={!addProduct || !addVariant || !addQuantity || !source}>
                  <Plus size={14} className="mr-1 inline" /> Agregar
                </button>
              </div>
            </div>
            {!source && <p className="text-xs text-[#8A5A12]">Selecciona primero la ubicación de origen para consultar disponibilidad.</p>}
          </section>

          <section aria-label="Referencias del traslado" className="space-y-3 rounded-2xl border border-[#D9ECFA] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-[#102F4B]">3. Referencias y cantidades</h3>
                <p className="mt-1 text-xs text-[#526E85]">{rows.length} referencia(s) · {formatQty(rows.reduce((total, row) => total + Number(row.quantity || 0), 0))} unidades</p>
              </div>
            </div>
            {!rows.length ? (
              <p className="rounded-xl bg-[#F8FCFF] p-4 text-sm text-[#526E85]">Aún no hay referencias. Agrega al menos una para continuar.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="bg-[#F8FCFF] text-[#6C8398]">
                    <tr>
                      <th className="p-2">Producto</th>
                      <th className="p-2">SKU</th>
                      <th className="p-2">Cantidad</th>
                      <th className="p-2 text-right">Origen actual</th>
                      <th className="p-2 text-right">Origen resultante</th>
                      <th className="p-2 text-right">Destino actual</th>
                      <th className="p-2 text-right">Destino resultante</th>
                      <th className="p-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F8FF]">
                    {rows.map((row, index) => {
                      const sourceStock = availableAt(row.variant, source);
                      const destinationStock = availableAt(row.variant, destination);
                      const quantity = Number(row.quantity || 0);
                      const resultingSource = sourceStock - quantity;
                      const resultingDestination = destinationStock + quantity;
                      return (
                        <tr key={row.key}>
                          <td className="p-2 font-semibold text-[#102F4B]">{row.product_name}</td>
                          <td className="p-2 font-mono text-[11px] text-[#526E85]">{row.variant_sku || "—"}</td>
                          <td className="p-2">
                            <input
                              aria-label={`Cantidad de la referencia ${index + 1}`}
                              className={`${field} h-9 w-28`}
                              type="number"
                              min="0.001"
                              step="0.001"
                              value={row.quantity}
                              onChange={(event) => setRows((current) => current.map((item) => item.key === row.key ? { ...item, quantity: event.target.value } : item))}
                            />
                            {rowErrors[index] && <p className="mt-1 text-[10px] font-semibold text-[#9B2C3F]">{rowErrors[index]}</p>}
                          </td>
                          <td className="p-2 text-right tabular-nums">{formatQty(sourceStock)}</td>
                          <td className={cn("p-2 text-right tabular-nums font-semibold", resultingSource < 0 ? "text-[#9B2C3F]" : "text-[#178C68]")}>{formatQty(resultingSource)}</td>
                          <td className="p-2 text-right tabular-nums">{formatQty(destinationStock)}</td>
                          <td className="p-2 text-right tabular-nums font-semibold text-[#178C68]">{formatQty(resultingDestination)}</td>
                          <td className="p-2 text-right">
                            <button type="button" aria-label={`Quitar referencia ${index + 1}`} className="rounded-lg p-2 text-[#9B2C3F] hover:bg-[#FDEBED]" onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}>
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-label="Detalles del traslado" className="grid gap-3 rounded-2xl border border-[#D9ECFA] p-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <h3 className="text-sm font-extrabold text-[#102F4B]">4. Motivo y resumen</h3>
              <p className="mt-1 text-xs text-[#526E85]">El motivo queda en la auditoría y en el Kardex.</p>
            </div>
            <label className="space-y-1 text-xs font-semibold text-[#39566F]">Motivo *
              <input className={field} maxLength={255} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Ej. Reposición del punto de venta" />
            </label>
            <label className="space-y-1 text-xs font-semibold text-[#39566F]">Referencia
              <input className={field} maxLength={120} value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Opcional" />
            </label>
            <label className="space-y-1 text-xs font-semibold text-[#39566F] sm:col-span-2">Observaciones
              <textarea className={`${field} min-h-20 py-2`} maxLength={2000} value={observations} onChange={(event) => setObservations(event.target.value)} placeholder="Opcional" />
            </label>
            <div className="rounded-xl bg-[#F8FCFF] p-3 text-xs text-[#39566F] sm:col-span-2">
              <p className="font-bold text-[#102F4B]">Resumen</p>
              <p className="mt-1">{rows.length} referencias · {formatQty(rows.reduce((total, row) => total + Number(row.quantity || 0), 0))} unidades · {locations.find((item) => item.value === source)?.label || "Origen pendiente"} → {locations.find((item) => item.value === destination)?.label || "Destino pendiente"}</p>
              <p className="mt-1 text-[11px] text-[#6C8398]">El total de inventario de la empresa no cambia; solo su distribución.</p>
            </div>
          </section>

          {message && <div role="alert" className="rounded-xl border border-[#E3A6AE] bg-[#FFF6F7] p-3 text-sm text-[#9B2C3F]">{message}</div>}
        </div>
      </Modal>

      <Modal open={discardOpen} onClose={() => setDiscardOpen(false)} title="Descartar traslado" size="sm">
        <p className="text-sm text-[#39566F]">Hay datos sin guardar. ¿Deseas descartar este traslado?</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className={secondary} onClick={() => setDiscardOpen(false)}>Seguir editando</button>
          <button type="button" className={primary} onClick={() => { reset(); onClose(); }}>Descartar</button>
        </div>
      </Modal>

      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Confirmar traslado" size="sm" busy={saving === "confirm"}>
        <div className="space-y-3 text-sm text-[#39566F]">
          <p>Se moverán <b>{formatQty(rows.reduce((total, row) => total + Number(row.quantity || 0), 0))}</b> unidades en <b>{rows.length}</b> referencias.</p>
          <p>{locations.find((item) => item.value === source)?.label} <ArrowRight size={13} className="mx-1 inline" /> {locations.find((item) => item.value === destination)?.label}</p>
          <p className="text-xs text-[#6C8398]">La operación es atómica: si una línea falla, no se aplica ninguna.</p>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className={secondary} disabled={saving === "confirm"} onClick={() => setConfirmOpen(false)}>Revisar</button>
          <button type="button" className={primary} disabled={saving === "confirm"} onClick={async () => { setConfirmOpen(false); await save(true); }}>
            {saving === "confirm" ? "Procesando…" : "Confirmar traslado"}
          </button>
        </div>
      </Modal>
    </>
  );
}
