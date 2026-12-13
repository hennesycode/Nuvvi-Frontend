import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useOutletContext } from "react-router-dom";
import { Boxes } from "lucide-react";
import apiClient from "@/api/client";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import type { InventoryPage } from "./inventoryMeta";
import { loadInventoryPages } from "./inventoryPagination";
import { inventoryApiError } from "./inventoryValidation";
import { useDebouncedValue } from "./useInventoryAvailability";
import { validKardexResponse } from "./kardexContract";
import type { ProductDetailRecord, ProductListRow, ProductLocationOption, ProductWarehouseOption } from "./products/productTypes";

type KardexLine = {
  id: number;
  location: number;
  direction?: "in" | "out";
  signed_quantity: string;
  balance_before: string;
  balance_after: string;
  movement: { sequence: number; movement_type: string; status: string; reason: string; reference?: string; confirmed_at: string; reversal_of: number | null; source_location?: number | null; destination_location?: number | null };
};
type KardexResponse = InventoryPage<KardexLine> & { opening_balance: string; total_entries: string; total_exits: string; closing_balance: string; current_balance: string };
const field = "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]";
const labels: Record<string, string> = { initial: "Saldo inicial", in: "Entrada", out: "Salida", transfer: "Traslado", reversal: "Reversión" };

export function KardexPage() {
  const { portal, isLoading } = useOutletContext<{ portal?: PortalContextData; isLoading: boolean }>();
  const company = portal?.active_company;
  const companyId = company?.id || "";
  const [product, setProduct] = useState("");
  const [variant, setVariant] = useState("");
  const [warehouse, setWarehouse] = useState("");
  const [location, setLocation] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [type, setType] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput, 320);
  const [ordering, setOrdering] = useState("sequence");
  const [page, setPage] = useState(1);

  useEffect(() => {
    setProduct(""); setVariant(""); setWarehouse(""); setLocation(""); setDateFrom(""); setDateTo("");
    setType(""); setSearchInput(""); setOrdering("sequence"); setPage(1);
  }, [companyId]);
  useEffect(() => { setPage(1); }, [search]);

  const options = useQuery({
    queryKey: ["kardex-options", companyId], enabled: Boolean(companyId), retry: false,
    queryFn: async () => {
      const all = <T,>(resource: string) => loadInventoryPages<T>(async (p) =>
        (await apiClient.get<InventoryPage<T>>(`/inventory/${resource}/`, { params: { company_id: companyId, page: p, page_size: 100 } })).data);
      const [products, warehouses, locations] = await Promise.all([all<ProductListRow>("products"), all<ProductWarehouseOption>("warehouses"), all<ProductLocationOption>("locations")]);
      return { products, warehouses, locations };
    },
  });
  const productDetails = useQuery({
    queryKey: ["stock-product", companyId, product], enabled: Boolean(companyId && product), retry: false,
    queryFn: async () => (await apiClient.get<ProductDetailRecord>(`/inventory/products/${product}/`, { params: { company_id: companyId } })).data,
  });
  const productOptions = (options.data?.products || []).map((p) => ({ value: String(p.id), label: p.name, sublabel: `${p.sku || ""}${p.is_active ? "" : " · Inactivo"}` }));
  const variants = (productDetails.data?.variants || []).map((v) => ({ value: String(v.id), label: [v.sku, ...(v.labels || [])].filter(Boolean).join(" · ") || `Variante ${v.id}`, sublabel: v.is_active === false ? "Inactiva" : undefined }));
  const warehouses = (options.data?.warehouses || []).map((w) => ({ value: String(w.id), label: w.name, sublabel: w.is_active ? undefined : "Inactivo" }));
  const allLocations = options.data?.locations || [];
  const locations = allLocations.filter((l) => !warehouse || String(l.warehouse) === warehouse).map((l) => ({ value: String(l.id), label: l.path || l.name, sublabel: [l.warehouse_name, l.is_active ? "" : "Inactiva"].filter(Boolean).join(" · ") }));

  const list = useQuery({
    queryKey: ["inventory-stock", companyId, "kardex", variant, warehouse, location, dateFrom, dateTo, type, search, ordering, page],
    enabled: Boolean(companyId && variant) && !(dateFrom && dateTo && dateFrom > dateTo),
    retry: false,
    queryFn: async () => {
      const { data } = await apiClient.get<KardexResponse>("/inventory/stock-kardex/", { params: {
        company_id: companyId, variant, page, page_size: 20, ordering,
        ...(warehouse && { warehouse }), ...(location && { location }), ...(dateFrom && { date_from: dateFrom }),
        ...(dateTo && { date_to: dateTo }), ...(type && { movement_type: type }), ...(search.trim() && { search: search.trim() }),
      } });
      if (!validKardexResponse(data)) throw new Error("Respuesta de kardex inválida.");
      return data;
    },
  });

  return <div className="mx-auto max-w-[1400px] space-y-5">
    <header className="flex gap-3.5"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#E8F0FE] text-[#246FC1]"><Boxes size={23} /></span><div><h1 className="text-2xl font-extrabold tracking-tight text-[#102F4B]">Kardex</h1><p className="mt-1 text-sm text-[#526E85]">Consulta la trazabilidad de existencias de una variante.</p>{company && <p className="mt-2 text-xs font-semibold text-[#39566F]">{company.legal_name} · {company.role_label}</p>}</div></header>
    <nav aria-label="Inventario" className="flex flex-wrap gap-1 rounded-2xl border border-[#EAF3FB] bg-white p-1.5">{[["existencias", "Existencias"], ["movimientos", "Movimientos"], ["traslados", "Traslados"], ["kardex", "Kardex"], ["configuracion", "Configuración"]].map(([route, label]) => <Link key={route} to={`/app/inventario/${route}`} aria-current={route === "kardex" ? "page" : undefined} className={`rounded-xl px-3 py-2 text-xs font-bold ${route === "kardex" ? "bg-[#E8F0FE] text-[#246FC1]" : "text-[#526E85]"}`}>{label}</Link>)}</nav>
    {!isLoading && !companyId && <p role="alert" className="text-sm text-[#9B2C3F]">Selecciona una empresa para consultar su kardex.</p>}
    {options.isError && <p role="alert" className="text-sm text-[#9B2C3F]">No se pudieron cargar los selectores. <button type="button" className="underline" onClick={() => options.refetch()}>Reintentar</button></p>}
    <section aria-label="Filtros del kardex" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div><span className="mb-1 block text-xs font-semibold text-[#39566F]">Producto</span><SearchableSelect ariaLabel="Producto" options={productOptions} value={product} onChange={(v) => { setProduct(v); setVariant(""); setPage(1); }} clearable placeholder="Selecciona un producto" /></div>
      <div><span className="mb-1 block text-xs font-semibold text-[#39566F]">Variante requerida</span><SearchableSelect ariaLabel="Variante requerida" options={variants} value={variant} onChange={(v) => { setVariant(v); setPage(1); }} disabled={!product || productDetails.isError} loading={Boolean(product) && productDetails.isLoading} placeholder="Selecciona una variante" />{productDetails.isError && <p role="alert" className="mt-1 text-xs text-[#9B2C3F]">No se pudieron cargar las variantes. <button type="button" className="underline" onClick={() => productDetails.refetch()}>Reintentar</button></p>}</div>
      <div><span className="mb-1 block text-xs font-semibold text-[#39566F]">Almacén</span><SearchableSelect ariaLabel="Almacén" options={warehouses} value={warehouse} onChange={(v) => { setWarehouse(v); setLocation(""); setPage(1); }} clearable placeholder="Todos los almacenes" /></div>
      <div><span className="mb-1 block text-xs font-semibold text-[#39566F]">Ubicación</span><SearchableSelect ariaLabel="Ubicación" options={locations} value={location} onChange={(v) => { setLocation(v); setPage(1); }} clearable placeholder="Todas las ubicaciones" /></div>
      <label className="space-y-1 text-xs font-semibold text-[#39566F]">Desde<input type="date" className={field} value={dateFrom} max={dateTo || undefined} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} /></label>
      <label className="space-y-1 text-xs font-semibold text-[#39566F]">Hasta<input type="date" className={field} value={dateTo} min={dateFrom || undefined} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} /></label>
      <label className="space-y-1 text-xs font-semibold text-[#39566F]">Tipo<select className={field} value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}><option value="">Todos</option>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="space-y-1 text-xs font-semibold text-[#39566F]">Buscar por motivo, referencia u observaciones<input type="search" className={field} value={searchInput} onChange={(e) => { setSearchInput(e.target.value); setPage(1); }} /></label>
      <label className="space-y-1 text-xs font-semibold text-[#39566F]">Orden<select className={field} value={ordering} onChange={(e) => { setOrdering(e.target.value); setPage(1); }}><option value="sequence">Más antiguos primero</option><option value="-sequence">Más recientes primero</option></select></label>
    </section>
    {dateFrom && dateTo && dateFrom > dateTo && <p role="alert" className="text-sm text-[#9B2C3F]">La fecha final debe ser posterior o igual a la inicial.</p>}
    {list.data && <section aria-label="Resumen del kardex" className="rounded-2xl border border-[#D9ECFA] bg-white p-4"><dl className="flex flex-wrap gap-x-10 gap-y-3">{[
      [dateFrom ? `Apertura antes de ${dateFrom}` : "Apertura (sin fecha inicial)", list.data.opening_balance],
      ["Entradas del período", list.data.total_entries],
      ["Salidas del período", list.data.total_exits],
      [dateTo ? `Cierre hasta ${dateTo}` : "Cierre hasta el presente", list.data.closing_balance],
      ["Saldo actual", list.data.current_balance],
      ["Líneas filtradas", String(list.data.count)],
    ].map(([label, amount]) => <div key={label}><dt className="text-xs text-[#526E85]">{label}</dt><dd className="mt-1 text-lg font-bold tabular-nums text-[#102F4B]">{amount}</dd></div>)}</dl><p className="mt-3 text-xs text-[#526E85]">Los saldos y totales respetan el almacén y la ubicación. Las fechas delimitan el período, pero no el saldo actual. Tipo y búsqueda filtran solo las líneas, no los totales; cada saldo por línea corresponde a su ubicación.</p></section>}
    <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white">
      {!variant ? <p className="p-5 text-sm text-[#526E85]">Selecciona un producto y una variante.</p> : list.isLoading ? <p role="status" className="p-5 text-sm text-[#526E85]">Cargando kardex…</p> : list.isError ? <p role="alert" className="p-5 text-sm text-[#9B2C3F]">No se pudo cargar el kardex. {inventoryApiError((list.error as any)?.response?.data)} <button type="button" className="underline" onClick={() => list.refetch()}>Reintentar</button></p> : list.data && !list.data.results.length ? <p className="p-5 text-sm text-[#526E85]">No hay líneas para los filtros seleccionados.</p> : list.data && <div role="region" aria-label="Líneas del kardex" tabIndex={0} className="max-h-[65vh] overflow-auto"><table className="w-full min-w-[780px] text-left text-sm"><thead className="sticky top-0 z-10 bg-[#F8FCFF] text-xs text-[#526E85]"><tr>{["Secuencia", "Fecha", "Tipo", "Ubicación", "Saldo anterior", "Cantidad", "Saldo posterior", "Motivo"].map((h) => <th key={h} scope="col" className="p-3">{h}</th>)}</tr></thead><tbody className="divide-y divide-[#F1F8FF]">{list.data.results.map((row) => <tr key={row.id} className="text-[#39566F]"><th scope="row" className="sticky left-0 bg-white p-3 text-left">#{row.movement.sequence}</th><td className="p-3 whitespace-nowrap">{new Date(row.movement.confirmed_at).toLocaleString("es-CO")}</td><td className="p-3">{labels[row.movement.movement_type] || row.movement.movement_type}{row.movement.movement_type === "transfer" ? (row.direction === "out" ? " · origen" : " · destino") : ""}{row.movement.status === "reversed" && " · Revertido"}</td><td className="p-3">{allLocations.find((l) => l.id === row.location)?.path || allLocations.find((l) => l.id === row.location)?.name || row.location}</td><td className="p-3 tabular-nums">{row.balance_before}</td><td className="p-3 tabular-nums">{row.signed_quantity}</td><td className="p-3 tabular-nums">{row.balance_after}</td><td className="p-3">{row.movement.reason}{row.movement.reference && <span className="block text-xs">Ref. {row.movement.reference}</span>}</td></tr>)}</tbody></table></div>}
      {list.data && list.data.count > 20 && <div className="flex items-center justify-between border-t border-[#EEF6FC] p-4 text-xs text-[#526E85]"><span>Página {page} · {list.data.count} líneas</span><div className="flex gap-3"><button type="button" disabled={!list.data.previous || list.isFetching} onClick={() => setPage((p) => p - 1)} className="font-bold disabled:opacity-40">Anterior</button><button type="button" disabled={!list.data.next || list.isFetching} onClick={() => setPage((p) => p + 1)} className="font-bold disabled:opacity-40">Siguiente</button></div></div>}
    </section>
    <p className="text-xs text-[#526E85]">Esta consulta no incluye valoración de inventario.</p>
  </div>;
}
