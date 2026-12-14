import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useOutletContext } from "react-router-dom";
import { Boxes, Plus, Trash2 } from "lucide-react";
import apiClient from "@/api/client";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { Modal } from "@/components/ui/Modal";
import type { InventoryPage } from "./inventoryMeta";
import { inventoryApiError } from "./inventoryValidation";
import { loadInventoryPages } from "./inventoryPagination";
import type { ProductDetailRecord, ProductListRow, ProductLocationOption, ProductWarehouseOption } from "./products/productTypes";
import { validateStockDraft } from "./stockValidation";
import { readStockMarker, writeStockMarker, clearStockMarker, stockMarkerKey, type StockMarker } from "./stockUncertain";
import { activeStockLocations } from "./stockOptions";
import { stockKey, useLocationStock } from "./useLocationStock";

type StockBalance = { id: number; variant: number; product_name?: string; variant_sku?: string; location: number; quantity: string; updated_at: string };
type MovementLine = { id: number; variant: number; product_name?: string; variant_sku?: string; location: number; direction: "in" | "out"; quantity: string; balance_after: string | null };
type Movement = { id: number; sequence: number | null; movement_type: string; status: string; reason: string; reversal_of: number | null; reversal_of_sequence: number | null; source_location?: number | null; destination_location?: number | null; created_at: string; confirmed_at: string | null; lines: MovementLine[] };
type Section = "existencias" | "movimientos" | "kardex";
type Line = { key: number; product: string; variant: string; location: string; quantity: string };
const size = 20;
const field = "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]";
const primary = "rounded-xl bg-[#246FC1] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50";
const secondary = "rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-xs font-bold text-[#246FC1] disabled:opacity-40";

function formatQty(value: string | number | null | undefined) {
  const number = Number(value ?? 0);
  return Number.isFinite(number)
    ? number.toLocaleString("es-CO", { minimumFractionDigits: 0, maximumFractionDigits: 3 })
    : "0";
}

function VariantSelect({ companyId, product, value, onChange, label, activeOnly = false }: { companyId: string; product: string; value: string; onChange: (value: string) => void; label: string; activeOnly?: boolean }) {
  const query = useQuery({
    queryKey: ["stock-product", companyId, product],
    enabled: Boolean(companyId && product),
    retry: false,
    queryFn: async () => (await apiClient.get<ProductDetailRecord>(`/inventory/products/${product}/`, { params: { company_id: companyId } })).data,
  });
  const options = (query.data?.variants || []).filter((v) => !activeOnly || v.is_active !== false).map((v) => ({
    value: String(v.id), label: [v.sku, ...(v.labels || [])].filter(Boolean).join(" · ") || `Variante ${v.id}`, sublabel: v.is_active === false ? "Inactiva" : undefined,
  }));
  return <div><span className="mb-1 block text-xs font-semibold text-[#39566F]">{label}</span>
    <SearchableSelect value={value} onChange={onChange} options={options} disabled={!product || query.isError} loading={query.isLoading && Boolean(product)} ariaLabel={label} placeholder={product ? "Selecciona una variante" : "Selecciona un producto primero"} />
    {query.isError && <p role="alert" className="mt-1 text-xs text-[#9B2C3F]">No se pudieron cargar las variantes. <button type="button" className="underline" onClick={() => query.refetch()}>Reintentar</button></p>}
  </div>;
}

export function StockPage({ section }: { section: Section }) {
  const { portal, isLoading } = useOutletContext<{ portal?: PortalContextData; isLoading: boolean }>();
  const company = portal?.active_company;
  const companyId = company?.id || "";
  const canManage = ["Titular", "Owner", "Admin", "Warehouse"].includes(company?.role_label || "");
  const [page, setPage] = useState(1);
  const [product, setProduct] = useState("");
  const [variant, setVariant] = useState("");
  const [location, setLocation] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([{ key: 0, product: "", variant: "", location: "", quantity: "" }]);
  const [reason, setReason] = useState("");
  const [movementType, setMovementType] = useState<"initial" | "in" | "out">("in");
  const [draftKey, setDraftKey] = useState<string>(() => crypto.randomUUID());
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [action, setAction] = useState<{ kind: "confirm" | "reverse"; row: Movement } | null>(null);
  const [reverseReason, setReverseReason] = useState("");
  const [message, setMessage] = useState("");
  const [marker, setMarker] = useState<StockMarker | null>(null);
  const [storageError, setStorageError] = useState(false);
  const [review, setReview] = useState<InventoryPage<Movement> | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const queryClient = useQueryClient();
  const uncertain = Boolean(marker) || storageError;

  useEffect(() => {
    setPage(1); setProduct(""); setVariant(""); setLocation(""); setDateFrom(""); setDateTo("");
    setFormOpen(false); setLines([{ key: 0, product: "", variant: "", location: "", quantity: "" }]);
    setReason(""); setMovementType("in"); setDraftKey(crypto.randomUUID()); setStatusFilter(""); setTypeFilter(""); setAction(null); setReverseReason(""); setMessage(""); setReview(null);
  }, [companyId, section]);
  useEffect(() => {
    const sync = () => {
      try {
        const pending = companyId ? readStockMarker(localStorage, companyId) : null;
        setMarker(pending);
        if (pending?.kind === "draft" && pending.idempotencyKey) setDraftKey(pending.idempotencyKey);
        setStorageError(false);
      }
      catch { setMarker(null); setStorageError(true); }
    };
    sync();
    const onStorage = (event: StorageEvent) => { if (!event.key || event.key === stockMarkerKey(companyId)) { sync(); setReview(null); } };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [companyId]);

  const options = useQuery({
    queryKey: ["stock-options", companyId], enabled: Boolean(companyId), retry: false, staleTime: 60_000,
    queryFn: async () => {
      const getAll = <T,>(resource: string) => loadInventoryPages<T>(async (pageNumber) =>
        (await apiClient.get<InventoryPage<T>>(`/inventory/${resource}/`, { params: { company_id: companyId, page: pageNumber, page_size: 100 } })).data);
      const [products, locations, warehouses] = await Promise.all([getAll<ProductListRow>("products"), getAll<ProductLocationOption>("locations"), getAll<ProductWarehouseOption>("warehouses")]);
      return { products, locations, warehouses };
    },
  });
  const productOptions = (options.data?.products || []).map((p) => ({ value: String(p.id), label: p.name, sublabel: [p.sku, !p.is_active ? "Inactivo" : ""].filter(Boolean).join(" · ") }));
  const locationOptions = (options.data?.locations || []).map((l) => ({ value: String(l.id), label: l.path || l.name, sublabel: [l.warehouse_name, !l.is_active ? "Inactiva" : ""].filter(Boolean).join(" · ") }));
  const activeProductOptions = productOptions.filter((p) => options.data?.products.some((item) => String(item.id) === p.value && item.is_active));
  const activeLocations = activeStockLocations(options.data?.locations || [], options.data?.warehouses || []);
  const activeLocationOptions = locationOptions.filter((l) => activeLocations.some((item) => String(item.id) === l.value));
  const resource = section === "existencias" ? "stock-balances" : "stock-movements";
  const availability = useLocationStock(
    companyId,
    lines.map((line) => line.location).filter(Boolean),
    formOpen
  );
  const availableFor = (line: Line) => availability.data?.get(stockKey(line.variant, line.location)) ?? 0;
  const draftDirty = Boolean(reason.trim()) || lines.some((line) => line.product || line.variant || line.location || line.quantity);
  const closeForm = () => {
    if (draftDirty) setDiscardOpen(true);
    else setFormOpen(false);
  };
  const resetForm = () => {
    setFormOpen(false);
    setDiscardOpen(false);
    setLines([{ key: 0, product: "", variant: "", location: "", quantity: "" }]);
    setReason("");
    setDraftKey(crypto.randomUUID());
    setMessage("");
  };
  const list = useQuery({
    queryKey: ["inventory-stock", companyId, resource, variant, location, dateFrom, dateTo, statusFilter, typeFilter, page],
    enabled: Boolean(companyId) && (section !== "kardex" || Boolean(variant)),
    retry: false,
    queryFn: async () => {
      const response = await apiClient.get<InventoryPage<StockBalance | Movement>>(`/inventory/${resource}/`, {
        params: { company_id: companyId, page, page_size: size, ...(variant ? { variant } : {}), ...(location ? { location } : {}), ...(section !== "existencias" && dateFrom ? { date_from: dateFrom } : {}), ...(section !== "existencias" && dateTo ? { date_to: dateTo } : {}), ...(section === "movimientos" && statusFilter ? { status: statusFilter } : {}), ...(section === "movimientos" && typeFilter ? { movement_type: typeFilter } : {}) },
      });
      if (!response.data || !Array.isArray(response.data.results) || !Number.isInteger(response.data.count)) throw new Error("Respuesta paginada de inventario inválida.");
      return response.data;
    },
  });
  const begin = (pending: StockMarker) => {
    try { writeStockMarker(localStorage, companyId, pending); setMarker(pending); setReview(null); }
    catch { setStorageError(true); throw new Error("No se puede garantizar el bloqueo local. Revisa operaciones pendientes y el almacenamiento del navegador."); }
  };
  const finish = () => {
    try { clearStockMarker(localStorage, companyId); setMarker(null); setStorageError(false); }
    catch { setStorageError(true); setMessage("No se pudo retirar el bloqueo local. Revisa el almacenamiento del navegador."); }
  };
  const save = useMutation({
    retry: false,
    mutationFn: async () => { begin({ kind: "draft", idempotencyKey: draftKey }); return (await apiClient.post<Movement>("/inventory/stock-movements/", {
      idempotency_key: draftKey, movement_type: movementType, reason: reason.trim(), lines: lines.map((line) => ({ variant: Number(line.variant), location: Number(line.location), quantity: line.quantity })),
    }, { params: { company_id: companyId } })).data; },
    onSuccess: async () => {
      finish();
      setFormOpen(false); setLines([{ key: 0, product: "", variant: "", location: "", quantity: "" }]); setReason(""); setDraftKey(crypto.randomUUID());
      setMessage("Borrador guardado. Confírmalo para aplicar las existencias.");
      await queryClient.invalidateQueries({ queryKey: ["inventory-stock", companyId] });
    },
    onError: (error: any) => {
      const status = error?.response?.status;
      if (!status || status >= 500) { setMessage("No se pudo confirmar si se guardó el borrador. Consulta los movimientos antes de intentar nuevamente."); }
      else { finish(); setDraftKey(crypto.randomUUID()); setMessage(inventoryApiError(error?.response?.data) || "No se pudo guardar el borrador."); }
    },
  });
  const change = useMutation({
    retry: false,
    mutationFn: async (request: { kind: "confirm" | "reverse"; row: Movement; reason: string }) => {
      begin({ kind: request.kind, id: request.row.id });
      return (await apiClient.post<Movement>(`/inventory/stock-movements/${request.row.id}/${request.kind}/`, request.kind === "reverse" ? { reason: request.reason.trim() } : {}, { params: { company_id: companyId } })).data;
    },
    onSuccess: async (_data, request) => {
      finish();
      setAction(null); setReverseReason(""); setMessage(request.kind === "confirm" ? "Movimiento confirmado; las existencias fueron actualizadas." : "Movimiento revertido mediante un movimiento compensatorio.");
      await queryClient.invalidateQueries({ queryKey: ["inventory-stock", companyId] });
    },
    onError: (error: any) => {
      const status = error?.response?.status;
      if (!status || status >= 500) { setAction(null); setMessage("El resultado de la operación es incierto. Consulta el estado antes de volver a intentarlo."); }
      else { finish(); setMessage(inventoryApiError(error?.response?.data) || "No se pudo completar la operación."); }
    },
  });
  const title = section === "existencias" ? "Existencias" : section === "movimientos" ? "Movimientos" : "Kardex";
  const updateLine = (key: number, update: Partial<Line>) => setLines((current) => current.map((line) => line.key === key ? { ...line, ...update } : line));
  const variantName = (id: number) => {
    const detail = queryClient.getQueryData<ProductDetailRecord>(["stock-product", companyId, product]);
    const item = detail?.variants?.find((v) => v.id === id);
    return item ? [detail?.name, item.sku, ...(item.labels || []), item.is_active === false ? "Inactiva" : ""].filter(Boolean).join(" · ") : `Variante #${id}`;
  };

  return <div className="mx-auto max-w-[1400px] space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex gap-3.5"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#E8F0FE] text-[#246FC1]"><Boxes size={23} /></span><div><h1 className="text-2xl font-extrabold tracking-tight text-[#102F4B]">{title}</h1><p className="mt-1 text-sm text-[#526E85]">{section === "existencias" ? "Consulta los saldos por variante y ubicación." : section === "movimientos" ? "Consulta las entradas, salidas y reversiones." : "Consulta la trazabilidad de una variante."}</p>{company && <p className="mt-2 text-xs font-semibold text-[#39566F]">{company.legal_name} · {company.role_label}</p>}</div></div>
      {section === "movimientos" && canManage && <button type="button" className={primary} onClick={() => setFormOpen((open) => !open)} aria-expanded={formOpen} aria-controls="stock-form">Nuevo movimiento</button>}
    </header>
    <nav aria-label="Inventario" className="flex flex-wrap gap-1 rounded-2xl border border-[#EAF3FB] bg-white p-1.5">{([["existencias", "Existencias"], ["movimientos", "Movimientos"], ["traslados", "Traslados"], ["kardex", "Kardex"], ["configuracion", "Configuración"]] as const).map(([item, label]) => <Link key={item} to={`/app/inventario/${item}`} aria-current={String(section) === item ? "page" : undefined} className={`rounded-xl px-3 py-2 text-xs font-bold ${String(section) === item ? "bg-[#E8F0FE] text-[#246FC1]" : "text-[#526E85]"}`}>{label}</Link>)}</nav>
    {!isLoading && !companyId && <p role="alert" className="text-sm text-[#9B2C3F]">Selecciona una empresa para consultar su inventario.</p>}
    {options.isError && <p role="alert" className="text-sm text-[#9B2C3F]">No se pudieron cargar los selectores. <button type="button" className="underline" onClick={() => options.refetch()}>Reintentar</button></p>}
    {message && <div role="status" className="rounded-xl border border-[#D9ECFA] bg-white p-3 text-sm text-[#39566F]">{message}</div>}
    {uncertain && <section role="alert" className="space-y-3 rounded-xl border border-[#F0D9A8] bg-[#FFF8E8] p-4 text-sm text-[#8A5A12]">
      <p>{storageError ? "No se puede acceder al bloqueo local. Las escrituras permanecen deshabilitadas; habilita el almacenamiento del navegador y recarga." : `Hay una operación de inventario pendiente de revisión (${marker?.kind === "draft" ? "borrador" : marker?.kind === "confirm" ? "confirmación" : "reversión"}${marker?.id ? ` #${marker.id}` : ""}). Consulta el resultado antes de reintentar.`}</p>
      {!storageError && <button type="button" className={secondary} disabled={reviewLoading || save.isPending || change.isPending} onClick={async () => {
        setReviewLoading(true); setReview(null);
        try {
          const result = await apiClient.get<InventoryPage<Movement>>("/inventory/stock-movements/", { params: { company_id: companyId, page: 1, page_size: 20 } });
          if (!Array.isArray(result.data?.results) || !Number.isInteger(result.data.count)) throw new Error("Respuesta inválida");
          setReview(result.data); setMessage("");
        } catch { setMessage("No se pudo consultar movimientos; el bloqueo continúa activo."); }
        finally { setReviewLoading(false); }
      }}>{reviewLoading ? "Consultando…" : "Consultar movimientos recientes"}</button>}
      {review && <div className="space-y-2"><p>Consulta completada: {review.count} movimientos. Revisa el listado completo y confirma manualmente el resultado antes de desbloquear.</p><ul className="max-h-48 overflow-auto">{review.results.map((row) => <li key={row.id}>#{row.id} · {row.status} · {row.movement_type} · {row.reason}</li>)}</ul><Link className="block font-bold underline" to="/app/inventario/movimientos">Abrir movimientos y consultar otras páginas</Link><button type="button" className={secondary} onClick={() => { finish(); setReview(null); }}>He revisado el resultado; desbloquear</button></div>}
    </section>}
    <Modal
      open={formOpen}
      onClose={closeForm}
      title="Nuevo movimiento"
      description="El borrador no modifica saldos; la fecha se asigna al confirmar. Para mover existencias entre ubicaciones usa Traslados."
      size="xl"
      busy={save.isPending}
      footer={
        <>
          <button type="button" className={secondary} disabled={save.isPending} onClick={closeForm}>Cancelar</button>
          <button
            type="submit"
            form="stock-form"
            disabled={save.isPending || uncertain || options.isError || (movementType === "out" && availability.isLoading)}
            className={primary}
          >
            {save.isPending ? "Guardando…" : "Guardar borrador"}
          </button>
        </>
      }
    >
      <form
        id="stock-form"
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const error = validateStockDraft(reason, lines, { movementType, available: availability.data });
          const inactive = lines.some((line) => !activeProductOptions.some((p) => p.value === line.product) || !activeLocationOptions.some((l) => l.value === line.location));
          if (movementType === "out" && availability.isLoading) setMessage("Consultando existencias disponibles…");
          else if (error || inactive) setMessage(error || "Selecciona productos y ubicaciones activas.");
          else { setMessage(""); save.mutate(); }
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-semibold text-[#39566F]">Tipo *
            <select className={field} value={movementType} onChange={(e) => setMovementType(e.target.value as "initial" | "in" | "out")}>
              <option value="initial">Saldo inicial</option>
              <option value="in">Entrada</option>
              <option value="out">Salida</option>
            </select>
          </label>
          <label className="space-y-1 text-xs font-semibold text-[#39566F]">Motivo *
            <input name="reason" className={field} maxLength={255} required value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
        </div>
        {lines.map((line, index) => {
          const stock = availableFor(line);
          const quantity = Number(line.quantity || 0);
          const exceeding = movementType === "out" && quantity > stock;
          return (
            <fieldset key={line.key} className="grid gap-3 border-t border-[#EEF6FC] pt-4 sm:grid-cols-2 xl:grid-cols-4">
              <legend className="px-1 text-xs font-bold text-[#102F4B]">Línea {index + 1}</legend>
              <div><span className="mb-1 block text-xs font-semibold text-[#39566F]">Producto *</span><SearchableSelect ariaLabel={`Producto línea ${index + 1}`} options={activeProductOptions} value={line.product} onChange={(value) => updateLine(line.key, { product: value, variant: "" })} loading={options.isLoading} placeholder="Selecciona un producto" /></div>
              <VariantSelect companyId={companyId} product={line.product} value={line.variant} onChange={(value) => updateLine(line.key, { variant: value })} label={`Variante línea ${index + 1} *`} activeOnly />
              <div><span className="mb-1 block text-xs font-semibold text-[#39566F]">Ubicación *</span><SearchableSelect ariaLabel={`Ubicación línea ${index + 1}`} options={activeLocationOptions} value={line.location} onChange={(value) => updateLine(line.key, { location: value })} loading={options.isLoading} placeholder="Selecciona una ubicación" /></div>
              <div>
                <label className="space-y-1 text-xs font-semibold text-[#39566F]">Cantidad positiva *
                  <input className={field} type="number" min="0.001" step="0.001" required value={line.quantity} onChange={(e) => updateLine(line.key, { quantity: e.target.value })} />
                </label>
                {line.variant && line.location && (
                  <p className={`mt-1 text-[11px] font-semibold ${exceeding ? "text-[#9B2C3F]" : "text-[#526E85]"}`}>
                    {availability.isLoading ? "Consultando existencias…" : `Disponible: ${formatQty(stock)}`}
                    {movementType === "out" && !availability.isLoading && quantity > 0 && !exceeding
                      ? ` · Quedarían ${formatQty(stock - quantity)}`
                      : ""}
                    {exceeding ? " · supera el disponible" : ""}
                  </p>
                )}
              </div>
              {lines.length > 1 && <button type="button" className={`${secondary} w-fit`} onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}><Trash2 size={14} className="inline" /> Quitar línea</button>}
            </fieldset>
          );
        })}
        <button type="button" className={secondary} onClick={() => setLines((current) => [...current, { key: Math.max(...current.map((item) => item.key)) + 1, product: "", variant: "", location: "", quantity: "" }])}><Plus size={14} className="inline" /> Agregar línea</button>
      </form>
    </Modal>
    <Modal open={discardOpen} onClose={() => setDiscardOpen(false)} title="Descartar borrador" size="sm">
      <p className="text-sm text-[#39566F]">Hay datos sin guardar en este movimiento. ¿Deseas descartarlos?</p>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className={secondary} onClick={() => setDiscardOpen(false)}>Seguir editando</button>
        <button type="button" className={primary} onClick={resetForm}>Descartar</button>
      </div>
    </Modal>
    <section aria-label="Filtros" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <div><span className="mb-1 block text-xs font-semibold text-[#39566F]">Producto</span><SearchableSelect ariaLabel="Filtrar por producto" options={productOptions} value={product} onChange={(value) => { setProduct(value); setVariant(""); setPage(1); }} clearable placeholder="Todos los productos" /></div>
      <VariantSelect companyId={companyId} product={product} value={variant} onChange={(value) => { setVariant(value); setPage(1); }} label={section === "kardex" ? "Variante requerida" : "Variante"} />
      <div><span className="mb-1 block text-xs font-semibold text-[#39566F]">Ubicación</span><SearchableSelect ariaLabel="Filtrar por ubicación" options={locationOptions} value={location} onChange={(value) => { setLocation(value); setPage(1); }} clearable placeholder="Todas las ubicaciones" /></div>
      {section !== "existencias" && <><label className="space-y-1 text-xs font-semibold text-[#39566F]">Desde<input type="date" className={field} value={dateFrom} max={dateTo || undefined} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} /></label><label className="space-y-1 text-xs font-semibold text-[#39566F]">Hasta<input type="date" className={field} value={dateTo} min={dateFrom || undefined} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} /></label></>}
      {section === "movimientos" && <><label className="space-y-1 text-xs font-semibold text-[#39566F]">Estado<select className={field} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}><option value="">Todos</option><option value="draft">Borrador</option><option value="confirmed">Confirmado</option><option value="reversed">Revertido</option></select></label><label className="space-y-1 text-xs font-semibold text-[#39566F]">Tipo<select className={field} value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}><option value="">Todos</option><option value="initial">Saldo inicial</option><option value="in">Entrada</option><option value="out">Salida</option><option value="transfer">Traslado</option><option value="reversal">Reversión</option></select></label></>}
    </section>
    {section === "existencias" && product && !variant && <p className="text-xs text-[#526E85]">Selecciona una variante para aplicar el filtro de producto.</p>}
    <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white">
      {section === "kardex" && !variant ? <p className="p-5 text-sm text-[#526E85]">Selecciona un producto y una variante para consultar el kardex.</p> : list.isLoading && companyId ? <p role="status" className="p-5 text-sm text-[#526E85]">Cargando…</p> : list.isError ? <div role="alert" className="p-5 text-sm text-[#9B2C3F]">No se pudo cargar la información. {inventoryApiError((list.error as any)?.response?.data)} <button type="button" className="font-bold underline" onClick={() => list.refetch()}>Reintentar</button></div> : !list.data?.results.length ? <p className="p-5 text-sm text-[#526E85]">No hay registros para los filtros seleccionados.</p> : section === "existencias" ? <div className="overflow-x-auto"><table className="w-full min-w-[500px] text-left text-sm"><thead className="bg-[#F8FCFF] text-xs text-[#526E85]"><tr><th className="p-3">Variante</th><th className="p-3">Ubicación</th><th className="p-3">Cantidad</th></tr></thead><tbody className="divide-y divide-[#F1F8FF]">{(list.data.results as StockBalance[]).map((row) => <tr key={row.id} className="text-[#39566F]"><td className="p-3">{[row.product_name, row.variant_sku].filter(Boolean).join(" · ") || variantName(row.variant)}</td><td className="p-3">{locationOptions.find((l) => l.value === String(row.location))?.label || row.location}</td><td className="p-3 tabular-nums">{formatQty(row.quantity)}</td></tr>)}</tbody></table></div> : <div className="divide-y divide-[#EEF6FC]">{(list.data.results as Movement[]).map((row) => <article key={row.id} className="space-y-3 p-4 text-sm text-[#39566F]">
        <div className="flex flex-wrap justify-between gap-3"><div><p className="font-bold text-[#102F4B]">{({ initial: "Saldo inicial", in: "Entrada", out: "Salida", transfer: "Traslado", reversal: "Reversión" } as Record<string, string>)[row.movement_type] || row.movement_type} · {row.sequence ? `#${row.sequence}` : `Borrador #${row.id}`}{row.movement_type === "transfer" && row.source_location && row.destination_location ? ` · ${locationOptions.find((l) => l.value === String(row.source_location))?.label || row.source_location} → ${locationOptions.find((l) => l.value === String(row.destination_location))?.label || row.destination_location}` : ""}</p><p className="mt-1 text-xs">{({ draft: "Borrador", confirmed: "Confirmado", reversed: "Revertido" } as Record<string, string>)[row.status] || row.status} · {row.confirmed_at ? new Date(row.confirmed_at).toLocaleString("es-CO") : "Sin confirmar"}{row.reversal_of ? ` · Reversión del movimiento #${row.reversal_of_sequence ?? row.reversal_of}` : ""}</p><p className="mt-1 text-xs">{row.reason}</p></div>
          {section === "movimientos" && canManage && <div className="flex gap-2">{row.status === "draft" && <button type="button" disabled={uncertain || change.isPending} className={secondary} onClick={() => { setMessage(""); setAction({ kind: "confirm", row }); }}>Confirmar</button>}{row.status === "confirmed" && row.movement_type !== "reversal" && <button type="button" disabled={uncertain || change.isPending} className={secondary} onClick={() => { setMessage(""); setReverseReason(""); setAction({ kind: "reverse", row }); }}>Revertir</button>}</div>}
        </div>
         <div className="overflow-x-auto"><table className="w-full min-w-[500px] text-left text-xs"><thead><tr><th className="p-2">Variante</th><th className="p-2">Ubicación</th><th className="p-2">Cantidad</th><th className="p-2">Saldo posterior</th></tr></thead><tbody>{row.lines.filter((line) => section !== "kardex" || (String(line.variant) === variant && (!location || String(line.location) === location))).map((line) => <tr key={line.id}><td className="p-2">{[line.product_name, line.variant_sku].filter(Boolean).join(" · ") || variantName(line.variant)}</td><td className="p-2">{locationOptions.find((l) => l.value === String(line.location))?.label || line.location}</td><td className="p-2 tabular-nums">{`${line.direction === "out" ? "−" : "+"}${formatQty(line.quantity)}`}</td><td className="p-2 tabular-nums">{line.balance_after !== null && line.balance_after !== undefined ? formatQty(line.balance_after) : "—"}</td></tr>)}</tbody></table></div>
      </article>)}</div>}
      {list.data && list.data.count > size && <div className="flex items-center justify-between border-t border-[#EEF6FC] p-4 text-xs text-[#526E85]"><span>Página {page} · {list.data.count} registros</span><div className="flex gap-3"><button type="button" disabled={!list.data.previous || list.isFetching} onClick={() => setPage((p) => p - 1)} className="font-bold disabled:opacity-40">Anterior</button><button type="button" disabled={!list.data.next || list.isFetching} onClick={() => setPage((p) => p + 1)} className="font-bold disabled:opacity-40">Siguiente</button></div></div>}
    </section>
    {section === "kardex" && <p className="text-xs text-[#526E85]">Esta consulta muestra movimientos, incluidos borradores identificados como tales. No calcula saldo de apertura ni valoración.</p>}
    <Modal open={Boolean(action)} onClose={() => { if (!change.isPending) setAction(null); }} busy={change.isPending} title={action?.kind === "confirm" ? "Confirmar movimiento" : "Revertir movimiento"} size="sm">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (action) { setMessage(""); change.mutate({ ...action, reason: reverseReason }); } }}>
        <p className="text-sm text-[#39566F]">{action?.kind === "confirm" ? "Se aplicarán todas las líneas y se actualizarán las existencias." : "Se creará un movimiento compensatorio. La reversión puede rechazarse si no hay saldo suficiente."}</p>
        {action?.kind === "reverse" && <label className="block space-y-1 text-xs font-semibold text-[#39566F]">Motivo de reversión *<input className={field} required maxLength={255} value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} /></label>}
        {message && <p role="alert" className="text-xs text-[#9B2C3F]">{message}</p>}
        <div className="flex justify-end gap-2"><button type="button" className={secondary} disabled={change.isPending} onClick={() => setAction(null)}>Cancelar</button><button type="submit" className={primary} disabled={change.isPending || (action?.kind === "reverse" && !reverseReason.trim())}>{change.isPending ? "Procesando…" : action?.kind === "confirm" ? "Confirmar" : "Revertir"}</button></div>
      </form>
    </Modal>
  </div>;
}
