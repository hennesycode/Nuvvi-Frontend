import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  Loader2,
  Package,
  Pencil,
  Plus,
  Power,
  PowerOff,
  RefreshCw,
  Search,
  SearchX,
  X,
} from "lucide-react";
import apiClient from "@/api/client";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { Modal } from "@/components/ui/Modal";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/SearchableSelect";
import { cn } from "@/lib/utils";
import { loadInventoryPages } from "../inventoryPagination";
import type { InventoryPage } from "../inventoryMeta";
import { inventoryApiError } from "../inventoryValidation";
import { inventoryToast } from "../inventoryToast";
import { useDebouncedValue } from "../useInventoryAvailability";
import { formatCOP, formatPercent } from "./productCalculations";
import {
  MANAGE_ROLES,
  PAGE_SIZE,
  PRODUCT_STATS,
  PRODUCT_TYPE_LABELS,
  STATUS_FILTER_OPTIONS,
  TYPE_FILTER_OPTIONS,
  hasVisibleCosts,
  type ProductBrandOption,
  type ProductCategoryOption,
  type ProductListRow,
  type ProductStats,
} from "./productTypes";
import { CompanyChips, IconAction, ProductStatTile, ProductStatusPill, ProductThumb, StockBadge } from "./productsUi";
import { ProductWizard } from "./ProductWizard";
import { ProductDetailModal } from "./ProductDetailModal";

type ConfirmState = { type: "toggle" | "duplicate"; row: ProductListRow };

export function ProductsPage() {
  const { portal, isLoading: contextLoading } = useOutletContext<{
    portal?: PortalContextData;
    isLoading: boolean;
  }>();
  const company = portal?.active_company || null;
  const companyId = company?.id || "";
  const roleLabel = company?.role_label || "";
  const canManage = MANAGE_ROLES.includes(roleLabel);
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput, 340);
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [productType, setProductType] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [page, setPage] = useState(1);
  const [wizard, setWizard] = useState<{ productId?: number } | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    setPage(1);
    setSearchInput("");
    setCategory("");
    setBrand("");
    setProductType("");
    setActiveFilter("");
    setWizard(null);
    setDetailId(null);
    setConfirm(null);
    setActionError("");
  }, [companyId]);

  useEffect(() => {
    setPage(1);
  }, [search, category, brand, productType, activeFilter]);

  const statsQuery = useQuery({
    queryKey: ["products-stats", companyId],
    enabled: Boolean(companyId),
    retry: false,
    queryFn: async () =>
      (await apiClient.get<ProductStats>("/inventory/products/stats/", { params: { company_id: companyId } })).data,
  });

  const listQuery = useQuery({
    queryKey: ["products-list", companyId, search, category, brand, productType, activeFilter, page],
    enabled: Boolean(companyId),
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await apiClient.get<InventoryPage<ProductListRow>>("/inventory/products/", {
          params: {
            company_id: companyId,
            page,
            page_size: PAGE_SIZE,
            ...(search.trim() ? { search: search.trim() } : {}),
            ...(category ? { category } : {}),
            ...(brand ? { brand } : {}),
            ...(productType ? { product_type: productType } : {}),
            ...(activeFilter ? { is_active: activeFilter } : {}),
          },
        })
      ).data,
  });

  const filterOptionsQuery = useQuery({
    queryKey: ["products-filter-options", companyId],
    enabled: Boolean(companyId),
    retry: false,
    staleTime: 60_000,
    queryFn: async () => {
      const fetchAll = <T,>(resource: string) =>
        loadInventoryPages<T>(async (pageNumber) =>
          (
            await apiClient.get<InventoryPage<T>>(`/inventory/${resource}/`, {
              params: { company_id: companyId, page: pageNumber, page_size: 100 },
            })
          ).data
        );
      const [categories, brands] = await Promise.all([
        fetchAll<ProductCategoryOption>("categories"),
        fetchAll<ProductBrandOption>("brands"),
      ]);
      return { categories, brands };
    },
  });

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["products-list", companyId] }),
      queryClient.invalidateQueries({ queryKey: ["products-stats", companyId] }),
    ]);
  };

  const toggleMutation = useMutation({
    mutationFn: async (row: ProductListRow) =>
      (await apiClient.post(`/inventory/products/${row.id}/toggle-active/`, {}, { params: { company_id: companyId } }))
        .data,
    onSuccess: async (_data, row) => {
      await invalidate();
      inventoryToast.success(
        row.is_active ? "Producto desactivado" : "Producto activado",
        `${row.name} ${row.is_active ? "dejó de estar disponible" : "ya está disponible"} para la empresa activa.`
      );
      setConfirm(null);
      setActionError("");
    },
    onError: (error: any) => {
      const message =
        inventoryApiError(error?.response?.data) || "No se pudo cambiar el estado del producto.";
      setActionError(message);
      inventoryToast.error("No se pudo cambiar el estado", message);
      setConfirm(null);
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: async (row: ProductListRow) =>
      (
        await apiClient.post<{ id?: number; name?: string }>(
          `/inventory/products/${row.id}/duplicate/`,
          {},
          { params: { company_id: companyId } }
        )
      ).data,
    onSuccess: async (data, row) => {
      await invalidate();
      inventoryToast.success(
        "Producto duplicado",
        `${data?.name || `Copia de ${row.name}`} quedó registrado en el catálogo. Revísalo antes de usarlo.`
      );
      setConfirm(null);
      setActionError("");
    },
    onError: (error: any) => {
      const message = inventoryApiError(error?.response?.data) || "No se pudo duplicar el producto.";
      setActionError(message);
      inventoryToast.error("No se pudo duplicar", message);
      setConfirm(null);
    },
  });

  const rows = listQuery.data?.results || [];
  const total = listQuery.data?.count || 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const filtered = Boolean(search.trim() || category || brand || productType || activeFilter);
  const fetching = listQuery.isFetching || statsQuery.isFetching;
  const showCosts = hasVisibleCosts(rows);
  const waiting = contextLoading || (Boolean(companyId) && listQuery.isLoading);

  const categoryOptions = useMemo<SearchableSelectOption[]>(() => {
    const items = (filterOptionsQuery.data?.categories || []).filter((item) => item.is_active);
    return [
      { value: "", label: "Categoría: todas", keywords: "todas" },
      ...items.map((item) => ({
        value: String(item.id),
        label: item.path || item.name,
        keywords: item.name,
        group: "Categorías",
      })),
    ];
  }, [filterOptionsQuery.data]);

  const brandOptions = useMemo<SearchableSelectOption[]>(() => {
    const items = (filterOptionsQuery.data?.brands || []).filter((item) => item.is_active);
    return [
      { value: "", label: "Marca: todas", keywords: "todas" },
      ...items.map((item) => ({
        value: String(item.id),
        label: item.name,
        group: "Marcas",
      })),
    ];
  }, [filterOptionsQuery.data]);

  const clearFilters = () => {
    setSearchInput("");
    setCategory("");
    setBrand("");
    setProductType("");
    setActiveFilter("");
    setPage(1);
  };

  const refresh = () => {
    statsQuery.refetch();
    listQuery.refetch();
  };

  const requestToggle = (row: ProductListRow) => {
    if (row.is_active) {
      setConfirm({ type: "toggle", row });
    } else {
      toggleMutation.mutate(row);
    }
  };

  const actionBusy = toggleMutation.isPending || duplicateMutation.isPending;

  if (!contextLoading && !companyId) {
    return (
      <div className="mx-auto max-w-[1400px] space-y-4">
        <p role="alert" className="rounded-2xl border border-[#F2C9D0] bg-[#FFF6F7] p-4 text-sm text-[#9B2C3F]">
          Selecciona una empresa para consultar su catálogo de productos.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3.5">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#E8F0FE] to-[#D9ECFA] text-[#246FC1] ring-1 ring-[#D9ECFA]">
            <Package size={23} />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#102F4B] sm:text-[26px]">Productos</h1>
            <p className="mt-1 max-w-2xl text-sm leading-snug text-[#526E85]">
              Gestiona el catálogo, las variantes y los precios de la empresa activa.
            </p>
            <div className="mt-2.5">
              <CompanyChips company={company} roleLabel={roleLabel} canManage={canManage} />
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refresh}
            disabled={fetching}
            aria-label="Actualizar información"
            title="Actualizar información"
            className="grid h-10 w-10 place-items-center rounded-xl border border-[#D9ECFA] bg-white text-[#526E85] transition-colors hover:bg-[#F1F8FF] hover:text-[#246FC1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1] disabled:opacity-50"
          >
            <RefreshCw size={16} className={cn(fetching && "animate-spin")} />
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => setWizard({})}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#246FC1] px-4 text-sm font-bold text-white shadow-[0_8px_20px_rgba(36,111,193,0.22)] transition-all hover:bg-[#1F5FA8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1]"
            >
              <Plus size={16} /> Nuevo producto
            </button>
          )}
        </div>
      </header>

      <section aria-label="Indicadores del catálogo" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {PRODUCT_STATS.map((stat) => (
          <ProductStatTile
            key={stat.key}
            label={stat.label}
            hint={stat.hint}
            value={statsQuery.data?.[stat.key]}
            icon={stat.icon}
            tone={stat.tone}
            loading={statsQuery.isLoading && Boolean(companyId)}
          />
        ))}
      </section>

      {statsQuery.isError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F0D9A8] bg-[#FFF8E8] px-3 py-2 text-xs font-medium text-[#8A5A12]">
          <span className="flex items-center gap-1.5">
            <AlertTriangle size={14} /> No se pudieron cargar los indicadores.
          </span>
          <button type="button" onClick={() => statsQuery.refetch()} className="font-bold underline">
            Reintentar
          </button>
        </div>
      )}

      {actionError && (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-[#F2C9D0] bg-[#FFF6F7] p-3 text-xs font-medium text-[#9B2C3F]">
          <AlertCircle size={14} className="mt-0.5 shrink-0" /> {actionError}
        </p>
      )}

      {filterOptionsQuery.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F0D9A8] bg-[#FFF8E8] px-3 py-2 text-xs font-medium text-[#8A5A12]"
        >
          <span className="flex items-center gap-1.5">
            <AlertTriangle size={14} /> No se pudieron cargar las categorías y marcas para filtrar.
          </span>
          <button type="button" onClick={() => filterOptionsQuery.refetch()} className="font-bold underline">
            Reintentar
          </button>
        </div>
      )}

      <section className="space-y-3 rounded-2xl border border-[#D9ECFA] bg-white p-3.5 shadow-[0_1px_3px_rgba(16,47,75,0.04)]">
        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_repeat(4,minmax(0,190px))]">
          <div className="relative min-w-0">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Buscar por nombre o SKU…"
              aria-label="Buscar productos"
              className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-white pl-9 pr-9 text-sm text-[#102F4B] outline-none transition-all placeholder:text-[#8AA0B3] focus:border-[#246FC1] focus:ring-2 focus:ring-[#4F9FF0]/25"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#6C8398] hover:bg-[#EEF6FC] hover:text-[#102F4B]"
              >
                <X size={13} />
              </button>
            )}
          </div>
          <SearchableSelect
            options={categoryOptions}
            value={category}
            onChange={setCategory}
            placeholder="Categoría"
            searchPlaceholder="Buscar categoría…"
            ariaLabel="Filtrar por categoría"
            clearable={Boolean(category)}
            loading={filterOptionsQuery.isLoading}
          />
          <SearchableSelect
            options={brandOptions}
            value={brand}
            onChange={setBrand}
            placeholder="Marca"
            searchPlaceholder="Buscar marca…"
            ariaLabel="Filtrar por marca"
            clearable={Boolean(brand)}
            loading={filterOptionsQuery.isLoading}
          />
          <SearchableSelect
            options={TYPE_FILTER_OPTIONS}
            value={productType}
            onChange={setProductType}
            placeholder="Tipo"
            searchPlaceholder="Filtrar por tipo…"
            ariaLabel="Filtrar por tipo de producto"
            clearable={Boolean(productType)}
          />
          <SearchableSelect
            options={STATUS_FILTER_OPTIONS}
            value={activeFilter}
            onChange={setActiveFilter}
            placeholder="Estado"
            searchPlaceholder="Filtrar por estado…"
            ariaLabel="Filtrar por estado"
            clearable={Boolean(activeFilter)}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-[#6C8398]" role="status">
            {fetching ? (
              <span className="inline-flex items-center gap-1.5">
                <Loader2 size={13} className="animate-spin" /> Actualizando…
              </span>
            ) : (
              `${total} ${total === 1 ? "producto" : "productos"}${filtered ? " con los filtros actuales" : ""}`
            )}
          </p>
          {filtered && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#D9ECFA] bg-white px-2.5 text-[11px] font-bold text-[#246FC1] hover:bg-[#F1F8FF]"
            >
              <X size={13} /> Limpiar filtros
            </button>
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white shadow-[0_1px_3px_rgba(16,47,75,0.04)]">
        {waiting ? (
          <TableSkeleton />
        ) : listQuery.isError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-6 text-sm text-[#9B2C3F]">
            <span className="flex items-center gap-2">
              <AlertTriangle size={17} /> No fue posible cargar los productos.
            </span>
            <button type="button" onClick={() => listQuery.refetch()} className="font-bold underline">
              Reintentar
            </button>
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            filtered={filtered}
            canManage={canManage}
            onClear={clearFilters}
            onCreate={() => setWizard({})}
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[1040px] text-left text-sm">
                <caption className="sr-only">Catálogo de productos de la empresa activa</caption>
                <thead className="bg-[#F8FCFF] text-[10px] uppercase tracking-wide text-[#6C8398]">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-bold">Producto</th>
                    <th scope="col" className="px-4 py-3 font-bold">SKU</th>
                    <th scope="col" className="px-4 py-3 font-bold">Existencias</th>
                    <th scope="col" className="px-4 py-3 font-bold">Categoría</th>
                    {showCosts && <th scope="col" className="px-4 py-3 text-right font-bold">Costo</th>}
                    <th scope="col" className="px-4 py-3 text-right font-bold">Precio venta</th>
                    {showCosts && <th scope="col" className="px-4 py-3 text-right font-bold">Margen</th>}
                    <th scope="col" className="px-4 py-3 font-bold">Estado</th>
                    <th scope="col" className="px-4 py-3 text-right font-bold">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F8FF]">
                  {rows.map((row) => (
                    <tr key={row.id} className="transition-colors hover:bg-[#FBFDFF]">
                      <th scope="row" className="px-4 py-3 text-left font-normal">
                        <div className="flex items-center gap-3">
                          <ProductThumb companyId={companyId} productId={row.id} imageId={row.primary_image_id} name={row.name} urls={row.primary_image_urls} />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[#102F4B]">{row.name}</p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                              <span className="rounded-md bg-[#F4F9FD] px-1.5 py-0.5 font-bold text-[#526E85]">
                                {PRODUCT_TYPE_LABELS[(row.product_type as "simple" | "variant") || "simple"] || row.product_type}
                              </span>
                              {row.has_variants && (
                                <span className="rounded-md bg-[#EEF6FF] px-1.5 py-0.5 font-bold text-[#246FC1]">
                                  {row.variant_count ?? 0} variantes
                                </span>
                              )}
                              {row.brand_name && <span className="text-[#8AA0B3]">{row.brand_name}</span>}
                            </div>
                          </div>
                        </div>
                      </th>
                      <td className="px-4 py-3 font-mono text-[11px] font-semibold text-[#526E85]">
                        {row.sku || <span className="font-sans text-[#8AA0B3]">Automático</span>}
                      </td>
                      <td className="px-4 py-3"><StockBadge value={row.total_stock} /></td>
                      <td className="max-w-[180px] px-4 py-3 text-xs text-[#526E85]">
                        <span className="line-clamp-2">{row.category_name || "Sin categoría"}</span>
                      </td>
                      {showCosts && (
                        <td className="px-4 py-3 text-right text-xs font-semibold text-[#39566F]">{formatCOP(row.cost)}</td>
                      )}
                      <td className="px-4 py-3 text-right text-sm font-extrabold text-[#102F4B]">
                        {formatCOP(row.final_price ?? row.base_price)}
                      </td>
                      {showCosts && (
                        <td className="px-4 py-3 text-right text-xs font-semibold text-[#39566F]">
                          {row.margin_percent === null || row.margin_percent === undefined
                            ? "—"
                            : `${formatPercent(row.margin_percent)} %`}
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <ProductStatusPill active={row.is_active} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <IconAction label="Ver detalle" icon={<Eye size={15} />} onClick={() => setDetailId(row.id)} />
                          {canManage ? (
                            <>
                              <IconAction
                                label="Editar producto"
                                icon={<Pencil size={15} />}
                                onClick={() => setWizard({ productId: row.id })}
                              />
                              <IconAction
                                label="Duplicar producto"
                                icon={<Copy size={15} />}
                                tone="amber"
                                onClick={() => setConfirm({ type: "duplicate", row })}
                                disabled={actionBusy}
                              />
                              <IconAction
                                label={row.is_active ? "Desactivar producto" : "Activar producto"}
                                icon={row.is_active ? <PowerOff size={15} /> : <Power size={15} />}
                                tone={row.is_active ? "red" : "amber"}
                                onClick={() => requestToggle(row)}
                                disabled={actionBusy}
                              />
                            </>
                          ) : (
                            <span className="text-[10px] font-semibold text-[#8AA0B3]">Solo lectura</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-[#F1F8FF] md:hidden">
              {rows.map((row) => (
                <article key={row.id} className="p-4">
                  <div className="flex items-start gap-3">
                    <ProductThumb companyId={companyId} productId={row.id} imageId={row.primary_image_id} name={row.name} urls={row.primary_image_urls} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#102F4B]">{row.name}</p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#526E85]">{row.sku || "SKU automático"}</p>
                          <p className="mt-0.5 text-[11px] text-[#6C8398]">{row.category_name || "Sin categoría"}</p>
                        </div>
                        <ProductStatusPill active={row.is_active} />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                        <span className="font-extrabold text-[#102F4B]">{formatCOP(row.final_price ?? row.base_price)}</span>
                        {showCosts && (
                          <span className="text-[#526E85]">
                            Costo {formatCOP(row.cost)}
                            {row.margin_percent !== null && row.margin_percent !== undefined
                              ? ` · Margen ${formatPercent(row.margin_percent)} %`
                              : ""}
                          </span>
                        )}
                        {row.has_variants && (
                          <span className="rounded-md bg-[#EEF6FF] px-1.5 py-0.5 font-bold text-[#246FC1]">
                            {row.variant_count ?? 0} variantes
                          </span>
                        )}
                        <StockBadge value={row.total_stock} />
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#F1F8FF] pt-3">
                    <button
                      type="button"
                      onClick={() => setDetailId(row.id)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#D9ECFA] bg-white px-2.5 text-[11px] font-bold text-[#246FC1]"
                    >
                      <Eye size={13} /> Ver
                    </button>
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => setWizard({ productId: row.id })}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#D9ECFA] bg-white px-2.5 text-[11px] font-bold text-[#246FC1]"
                        >
                          <Pencil size={13} /> Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirm({ type: "duplicate", row })}
                          disabled={actionBusy}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#F0D9A8] bg-[#FFF8E8] px-2.5 text-[11px] font-bold text-[#8A5A12] disabled:opacity-50"
                        >
                          <Copy size={13} /> Duplicar
                        </button>
                        <button
                          type="button"
                          onClick={() => requestToggle(row)}
                          disabled={actionBusy}
                          className={cn(
                            "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold disabled:opacity-50",
                            row.is_active
                              ? "border-[#F2C9D0] bg-[#FFF6F7] text-[#9B2C3F]"
                              : "border-[#B9E6D6] bg-[#ECFAF4] text-[#178C68]"
                          )}
                        >
                          {row.is_active ? <PowerOff size={13} /> : <Power size={13} />}
                          {row.is_active ? "Desactivar" : "Activar"}
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>

            {total > PAGE_SIZE && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF6FC] px-4 py-3">
                <p className="text-xs text-[#6C8398]">
                  Mostrando {from}–{to} de {total}
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    disabled={!listQuery.data?.previous || listQuery.isFetching}
                    aria-label="Página anterior"
                    className="grid h-8 w-8 place-items-center rounded-lg border border-[#D9ECFA] bg-white text-[#526E85] disabled:opacity-40"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <span className="px-2 text-xs font-semibold text-[#39566F]">
                    Página {page} de {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                    disabled={!listQuery.data?.next || listQuery.isFetching}
                    aria-label="Página siguiente"
                    className="grid h-8 w-8 place-items-center rounded-lg border border-[#D9ECFA] bg-white text-[#526E85] disabled:opacity-40"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {wizard && (
        <ProductWizard
          key={wizard.productId ?? "new"}
          companyId={companyId}
          productId={wizard.productId}
          onClose={() => setWizard(null)}
          onSaved={() => {
            invalidate();
            statsQuery.refetch();
          }}
        />
      )}

      {detailId && (
        <ProductDetailModal
          companyId={companyId}
          productId={detailId}
          canManage={canManage}
          onClose={() => setDetailId(null)}
          onEdit={(id) => setWizard({ productId: id })}
          onDuplicate={(row) => setConfirm({ type: "duplicate", row })}
          onToggle={(row) => requestToggle(row)}
        />
      )}

      <Modal
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        size="sm"
        busy={actionBusy}
        title={confirm?.type === "duplicate" ? "Duplicar producto" : "Desactivar producto"}
        description={
          confirm?.type === "duplicate"
            ? "Se creará una copia del producto con sus variantes, precios e impuestos."
            : "El producto dejará de estar disponible, pero se conservará su historial."
        }
        icon={
          confirm?.type === "duplicate" ? (
            <Copy size={19} className="text-[#8A5A12]" />
          ) : (
            <PowerOff size={19} className="text-[#B23A48]" />
          )
        }
        footer={
          <>
            <p className="min-w-0 truncate text-[11px] text-[#6C8398]">{confirm?.row.name}</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirm(null)}
                disabled={actionBusy}
                className="h-9 rounded-xl border border-[#D9ECFA] bg-white px-3 text-xs font-semibold text-[#39566F] hover:bg-[#F1F8FF] disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!confirm) return;
                  if (confirm.type === "duplicate") duplicateMutation.mutate(confirm.row);
                  else toggleMutation.mutate(confirm.row);
                }}
                disabled={actionBusy}
                className={cn(
                  "inline-flex h-9 items-center gap-2 rounded-xl px-3 text-xs font-bold text-white disabled:opacity-50",
                  confirm?.type === "duplicate" ? "bg-[#8A5A12] hover:bg-[#744A0E]" : "bg-[#B23A48] hover:bg-[#9B2C3F]"
                )}
              >
                {actionBusy && <Loader2 size={13} className="animate-spin" />}
                {confirm?.type === "duplicate" ? "Duplicar producto" : "Sí, desactivar"}
              </button>
            </div>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-[#39566F]">
          {confirm?.type === "duplicate"
            ? `Se creará una copia de «${confirm?.row.name}». Podrás editar nombre, SKU y precios después de duplicarlo.`
            : `«${confirm?.row.name}» dejará de mostrarse para nuevas operaciones. Podrás reactivarlo más adelante.`}
        </p>
      </Modal>
    </div>
  );
}

function TableSkeleton() {
  return (
    <div className="space-y-3 p-5" role="status" aria-label="Cargando productos">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="flex items-center gap-3">
          <div className="h-12 w-12 animate-pulse rounded-xl bg-[#EEF6FC]" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-1/3 animate-pulse rounded bg-[#EEF6FC]" />
            <div className="h-2.5 w-1/2 animate-pulse rounded bg-[#F4F9FD]" />
          </div>
          <div className="h-6 w-20 animate-pulse rounded-full bg-[#F4F9FD]" />
          <div className="hidden h-8 w-28 animate-pulse rounded-lg bg-[#F4F9FD] sm:block" />
        </div>
      ))}
    </div>
  );
}

function EmptyState({
  filtered,
  canManage,
  onClear,
  onCreate,
}: {
  filtered: boolean;
  canManage: boolean;
  onClear: () => void;
  onCreate: () => void;
}) {
  return (
    <div className="px-6 py-12 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#F1F8FF] text-[#246FC1]">
        {filtered ? <SearchX size={24} /> : <Package size={24} />}
      </span>
      <h3 className="mt-3 text-sm font-extrabold text-[#102F4B]">
        {filtered ? "No encontramos productos" : "Aún no hay productos"}
      </h3>
      <p className="mx-auto mt-1 max-w-md text-xs leading-snug text-[#6C8398]">
        {filtered
          ? "Prueba con otro término de búsqueda o cambia los filtros de categoría, marca, tipo o estado."
          : "Crea el primer producto para organizar el catálogo, las variantes y los precios de la empresa."}
      </p>
      {filtered ? (
        <button
          type="button"
          onClick={onClear}
          className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 text-xs font-bold text-[#246FC1] hover:bg-[#F1F8FF]"
        >
          <X size={14} /> Limpiar filtros
        </button>
      ) : canManage ? (
        <button
          type="button"
          onClick={onCreate}
          className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#246FC1] px-3 text-xs font-bold text-white hover:bg-[#1F5FA8]"
        >
          <Plus size={14} /> Nuevo producto
        </button>
      ) : null}
    </div>
  );
}
