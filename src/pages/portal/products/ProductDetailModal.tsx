import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  BadgeCheck,
  Boxes,
  CalendarClock,
  Copy,
  History,
  Loader2,
  Package,
  Pencil,
  Power,
  PowerOff,
  ReceiptText,
  Warehouse,
} from "lucide-react";
import apiClient from "@/api/client";
import { Modal } from "@/components/ui/Modal";
import { cn } from "@/lib/utils";
import { formatCOP, formatPercent } from "./productCalculations";
import { priceHistoryRows } from "./productForm";
import {
  PRICE_MODE_LABELS,
  PRODUCT_TYPE_LABELS,
  TAX_BEHAVIOR_LABELS,
  hasVisibleCosts,
  type ProductVariantAttributeValue,
  type ProductDetailRecord,
  type ProductListRow,
  type ProductVariantRecord,
  type SignedImageUrls,
} from "./productTypes";
import { ProductStatusPill, ProductThumb } from "./productsUi";

const TABS = [
  { id: "general", label: "General", icon: Package },
  { id: "variants", label: "Variantes", icon: Boxes },
  { id: "prices", label: "Precios", icon: ReceiptText },
  { id: "inventory", label: "Inventario", icon: Warehouse },
  { id: "history", label: "Historial", icon: History },
] as const;

type TabId = (typeof TABS)[number]["id"];

function Definition({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[#EAF3FB] bg-[#FBFDFF] px-3 py-2">
      <dt className="text-[10px] font-bold uppercase tracking-wide text-[#6C8398]">{label}</dt>
      <dd className="mt-0.5 break-words text-xs font-semibold text-[#102F4B]">{value || "—"}</dd>
    </div>
  );
}

function BigImage({ companyId, productId, imageId, alt, urls }: { companyId: string; productId: number; imageId: number; alt: string; urls?: SignedImageUrls }) {
  return (
    <div className="grid h-40 w-40 shrink-0 place-items-center overflow-hidden rounded-2xl border border-[#EAF3FB] bg-[#F4F9FD] sm:h-44 sm:w-44">
      <ProductThumb companyId={companyId} productId={productId} imageId={imageId} name={alt} size="lg" urls={urls} className="h-full w-full rounded-none border-0" />
    </div>
  );
}

/** Etiqueta legible de la variante: `labels` o los nombres de sus valores de atributo. */
function variantLabel(variant: ProductVariantRecord, fallback: string): string {
  if (variant.labels?.length) return variant.labels.join(" · ");
  const raw = Array.isArray(variant.attribute_values) ? variant.attribute_values : [];
  const names = raw
    .map((item) =>
      typeof item === "number"
        ? ""
        : String((item as ProductVariantAttributeValue).label || (item as ProductVariantAttributeValue).value_name || "")
    )
    .filter(Boolean);
  return names.length ? names.join(" · ") : fallback;
}

export function ProductDetailModal({
  companyId,
  productId,
  canManage,
  onClose,
  onEdit,
  onDuplicate,
  onToggle,
}: {
  companyId: string;
  productId: number;
  canManage: boolean;
  onClose: () => void;
  onEdit: (productId: number) => void;
  onDuplicate: (product: ProductListRow) => void;
  onToggle: (product: ProductListRow) => void;
}) {
  const [tab, setTab] = useState<TabId>("general");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const detailQuery = useQuery({
    queryKey: ["product-detail", companyId, productId],
    retry: false,
    queryFn: async () =>
      (
        await apiClient.get<ProductDetailRecord>(`/inventory/products/${productId}/`, {
          params: { company_id: companyId },
        })
      ).data,
  });

  const historyQuery = useQuery({
    queryKey: ["product-price-history", companyId, productId],
    enabled: tab === "history",
    retry: false,
    queryFn: async () =>
      (
        await apiClient.get(`/inventory/products/${productId}/price-history/`, {
          params: { company_id: companyId },
        })
      ).data,
  });

  const detail = detailQuery.data;
  const variants = detail?.variants || [];
  const taxes = detail?.taxes || [];
  const images = detail?.images || [];
  const primary = images.find((image) => image.is_primary) || images[0];
  const showCosts = hasVisibleCosts(variants.length ? variants : detail ? [detail] : []);
  const history = priceHistoryRows(historyQuery.data);
  const showHistoryCosts = history.some((entry) => entry.cost !== null && entry.cost !== undefined && entry.cost !== "");

  const attributes = useMemo(() => {
    const list = detail?.attributes || [];
    return list
      .map((usage) => {
        const name = usage.attribute_name || usage.name || `Atributo ${usage.attribute ?? usage.attribute_id ?? usage.id ?? ""}`;
        const values = (usage.values || usage.value_ids || []).map((value) =>
          typeof value === "number" || typeof value === "string"
            ? String(value)
            : String(value.label || value.value_name || value.value || value.id || "")
        );
        return { name, values: values.filter(Boolean) };
      })
      .filter((item) => item.name);
  }, [detail]);

  const footer = (
    <>
      <p className="text-[11px] text-[#6C8398]">
        {detail?.sku ? `SKU ${detail.sku}` : "Sin SKU principal"} · {detail ? PRODUCT_TYPE_LABELS[detail.product_type as "simple" | "variant"] || detail.product_type : ""}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onClose}
          className="h-9 rounded-xl border border-[#D9ECFA] bg-white px-3 text-xs font-semibold text-[#39566F] hover:bg-[#F1F8FF]"
        >
          Cerrar
        </button>
        {canManage && detail && (
          <>
            <button
              type="button"
              onClick={() => {
                onClose();
                onDuplicate(detail);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 text-xs font-bold text-[#246FC1] hover:bg-[#F1F8FF]"
            >
              <Copy size={14} /> Duplicar
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onToggle(detail);
              }}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold",
                detail.is_active
                  ? "border-[#F2C9D0] bg-[#FFF6F7] text-[#9B2C3F] hover:bg-[#FDE8E8]"
                  : "border-[#B9E6D6] bg-[#ECFAF4] text-[#178C68] hover:bg-[#DFF7EC]"
              )}
            >
              {detail.is_active ? <PowerOff size={14} /> : <Power size={14} />}
              {detail.is_active ? "Desactivar" : "Activar"}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(productId);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#246FC1] px-3 text-xs font-bold text-white hover:bg-[#1F5FA8]"
            >
              <Pencil size={14} /> Editar
            </button>
          </>
        )}
      </div>
    </>
  );

  return (
    <Modal
      open
      onClose={onClose}
      title={detail?.name || "Detalle del producto"}
      description={
        detail
          ? `${PRODUCT_TYPE_LABELS[detail.product_type as "simple" | "variant"] || detail.product_type}${
              detail.has_variants ? ` · ${detail.variant_count ?? variants.length} variantes` : ""
            }`
          : "Información completa del producto."
      }
      icon={<Package size={20} />}
      size="lg"
      footer={footer}
      bodyClassName="bg-[#F8FCFF]"
    >
      {detailQuery.isLoading ? (
        <div className="space-y-3" role="status" aria-label="Cargando detalle del producto">
          <div className="h-36 animate-pulse rounded-2xl bg-[#EEF6FC]" />
          <div className="h-10 animate-pulse rounded-xl bg-white" />
          <div className="h-40 animate-pulse rounded-xl bg-white" />
        </div>
      ) : detailQuery.isError || !detail ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F2C9D0] bg-[#FFF6F7] p-4 text-sm text-[#9B2C3F]">
          <span className="flex items-center gap-2">
            <AlertTriangle size={16} /> No se pudo cargar el detalle del producto.
          </span>
          <button type="button" onClick={() => detailQuery.refetch()} className="font-bold underline">
            Reintentar
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <ProductStatusPill active={detail.is_active} />
            <span className="inline-flex items-center gap-1 rounded-full border border-[#CFE3F7] bg-[#EEF6FF] px-2 py-0.5 text-[11px] font-bold text-[#246FC1]">
              <BadgeCheck size={12} /> {detail.product_type === "variant" ? "Con variantes" : "Simple"}
            </span>
            {detail.has_variants && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#E3EBF2] bg-white px-2 py-0.5 text-[11px] font-bold text-[#526E85]">
                <Boxes size={12} /> {detail.variant_count ?? variants.length} combinaciones
              </span>
            )}
            {detail.category_name && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#E3EBF2] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#526E85]">
                {detail.category_name}
              </span>
            )}
            {detail.brand_name && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#E3EBF2] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#526E85]">
                {detail.brand_name}
              </span>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Secciones del detalle del producto"
            className="flex gap-1 overflow-x-auto rounded-2xl border border-[#EAF3FB] bg-white p-1.5 [scrollbar-width:thin]"
            onKeyDown={(event) => {
              if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
              event.preventDefault();
              const current = TABS.findIndex((item) => item.id === tab);
              const delta = event.key === "ArrowRight" ? 1 : -1;
              const next = (current + delta + TABS.length) % TABS.length;
              setTab(TABS[next].id);
              tabRefs.current[next]?.focus();
            }}
          >
            {TABS.map((item, index) => {
              const Icon = item.icon;
              const current = item.id === tab;
              return (
                <button
                  key={item.id}
                  ref={(element) => {
                    tabRefs.current[index] = element;
                  }}
                  type="button"
                  role="tab"
                  id={`product-tab-${item.id}`}
                  aria-selected={current}
                  aria-controls={`product-panel-${item.id}`}
                  tabIndex={current ? 0 : -1}
                  onClick={() => setTab(item.id)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]",
                    current ? "bg-[#E8F0FE] text-[#246FC1]" : "text-[#526E85] hover:bg-[#F8FCFF] hover:text-[#102F4B]"
                  )}
                >
                  <Icon size={14} /> {item.label}
                </button>
              );
            })}
          </div>

          <div role="tabpanel" id={`product-panel-${tab}`} aria-labelledby={`product-tab-${tab}`}>
            {tab === "general" && (
              <div className="space-y-3">
                <div className="flex flex-col gap-4 sm:flex-row">
                  {primary ? (
                    <BigImage companyId={companyId} productId={detail.id} imageId={primary.id} alt={detail.name} urls={primary.urls} />
                  ) : (
                    <div className="grid h-40 w-40 shrink-0 place-items-center rounded-2xl border border-dashed border-[#D9ECFA] bg-[#F4F9FD] text-[#8AA0B3] sm:h-44 sm:w-44">
                      <Package size={30} />
                    </div>
                  )}
                  <dl className="grid flex-1 gap-2 sm:grid-cols-2">
                    <Definition label="SKU" value={detail.sku || "Automático"} />
                    <Definition
                      label="Código de barras"
                      value={detail.product_type === "variant" ? "Por variante" : variants[0]?.barcode || "—"}
                    />
                    <Definition label="Categoría" value={detail.category_name || "Sin categoría"} />
                    <Definition label="Marca" value={detail.brand_name || "Sin marca"} />
                    <Definition label="Unidad" value={detail.unit_name || "Sin unidad"} />
                    <Definition label="Estándar de identificación" value={detail.identification_standard_name || detail.identification_standard_id || "Sin configurar"} />
                    <Definition label="Referencia" value={detail.commercial_reference || "—"} />
                    <Definition label="Modelo" value={detail.model_name || "—"} />
                    <Definition
                      label="Actualizado"
                      value={detail.updated_at ? new Date(detail.updated_at).toLocaleString("es-CO") : "—"}
                    />
                    <Definition label="Impuestos" value={TAX_BEHAVIOR_LABELS[(detail.tax_behavior as "taxed") || "taxed"] || "—"} />
                  </dl>
                </div>
                {detail.description && (
                  <div className="rounded-xl border border-[#EAF3FB] bg-white p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-[#6C8398]">Descripción</p>
                    <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#39566F]">{detail.description}</p>
                  </div>
                )}
                {images.length > 1 && (
                  <div>
                    <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-[#6C8398]">Galería</p>
                    <ul className="flex flex-wrap gap-2">
                      {images.map((image) => (
                        <li key={image.id}>
                          <ProductThumb companyId={companyId} productId={detail.id} imageId={image.id} name={detail.name} size="sm" urls={image.urls} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {attributes.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-[#6C8398]">Atributos</p>
                    <ul className="flex flex-wrap gap-1.5">
                      {attributes.map((attribute) => (
                        <li
                          key={attribute.name}
                          className="inline-flex items-center gap-1 rounded-full border border-[#CFE3F7] bg-[#EEF6FF] px-2 py-1 text-[11px] font-semibold text-[#246FC1]"
                        >
                          {attribute.name}
                          {attribute.values.length > 0 && <span className="text-[#526E85]">· {attribute.values.join(", ")}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {tab === "variants" && (
              <div className="overflow-x-auto rounded-2xl border border-[#EAF3FB] bg-white">
                {variants.length === 0 ? (
                  <p className="p-6 text-center text-xs text-[#6C8398]">Este producto no tiene variantes registradas.</p>
                ) : (
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <caption className="sr-only">Variantes del producto</caption>
                    <thead className="bg-[#F8FCFF] text-[10px] uppercase tracking-wide text-[#6C8398]">
                      <tr>
                        <th scope="col" className="px-3 py-2 font-bold">Variante</th>
                        <th scope="col" className="px-3 py-2 font-bold">SKU</th>
                        <th scope="col" className="px-3 py-2 font-bold">Código de barras</th>
                        {showCosts && <th scope="col" className="px-3 py-2 font-bold">Costo</th>}
                        <th scope="col" className="px-3 py-2 font-bold">Precio final</th>
                        {showCosts && <th scope="col" className="px-3 py-2 font-bold">Margen</th>}
                        <th scope="col" className="px-3 py-2 font-bold">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F8FF]">
                      {variants.map((variant) => (
                        <tr key={variant.id}>
                          <th scope="row" className="px-3 py-2 text-left font-semibold text-[#102F4B]">
                            {variantLabel(variant, detail.name)}
                          </th>
                          <td className="px-3 py-2 font-mono text-[11px] text-[#526E85]">{variant.sku || "—"}</td>
                          <td className="px-3 py-2 text-[#526E85]">{variant.barcode || "—"}</td>
                          {showCosts && <td className="px-3 py-2 text-[#526E85]">{formatCOP(variant.cost)}</td>}
                          <td className="px-3 py-2 font-bold text-[#102F4B]">{formatCOP(variant.final_price)}</td>
                          {showCosts && (
                            <td className="px-3 py-2 text-[#526E85]">
                              {variant.margin_percent === null || variant.margin_percent === undefined
                                ? "—"
                                : `${formatPercent(variant.margin_percent)} %`}
                            </td>
                          )}
                          <td className="px-3 py-2">
                            <ProductStatusPill active={variant.is_active !== false} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {tab === "prices" && (
              <div className="space-y-3">
                <div className="rounded-2xl border border-[#EAF3FB] bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold text-[#102F4B]">Comportamiento fiscal</h3>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#CFE3F7] bg-[#EEF6FF] px-2 py-0.5 text-[11px] font-bold text-[#246FC1]">
                      <ReceiptText size={12} />
                      {TAX_BEHAVIOR_LABELS[(detail.tax_behavior as "taxed") || "taxed"] || detail.tax_behavior || "—"}
                    </span>
                  </div>
                  {taxes.length === 0 ? (
                    <p className="mt-2 text-[11px] text-[#6C8398]">Sin impuestos configurados.</p>
                  ) : (
                    <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                      {taxes.map((tax) => (
                        <li
                          key={tax.id ?? tax.tax_id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#EAF3FB] bg-[#FBFDFF] px-3 py-2 text-[11px]"
                        >
                          <span className="font-semibold text-[#102F4B]">{tax.name}</span>
                          <span className="text-[#526E85]">
                            {formatPercent(tax.rate)} % · {formatCOP(tax.fixed_amount)} fijo
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="overflow-x-auto rounded-2xl border border-[#EAF3FB] bg-white">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <caption className="sr-only">Precios calculados por variante</caption>
                    <thead className="bg-[#F8FCFF] text-[10px] uppercase tracking-wide text-[#6C8398]">
                      <tr>
                        <th scope="col" className="px-3 py-2 font-bold">Variante</th>
                        <th scope="col" className="px-3 py-2 font-bold">Modalidad</th>
                        {showCosts && <th scope="col" className="px-3 py-2 font-bold">Costo</th>}
                        <th scope="col" className="px-3 py-2 font-bold">Base</th>
                        <th scope="col" className="px-3 py-2 font-bold">Impuestos</th>
                        <th scope="col" className="px-3 py-2 font-bold">Final</th>
                        {showCosts && <th scope="col" className="px-3 py-2 font-bold">Margen</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F8FF]">
                      {variants.map((variant) => (
                        <tr key={variant.id}>
                          <th scope="row" className="px-3 py-2 text-left font-semibold text-[#102F4B]">
                            {variantLabel(variant, variant.sku || detail.name)}
                          </th>
                          <td className="px-3 py-2 text-[#526E85]">
                            {PRICE_MODE_LABELS[(variant.price_mode as "direct") || "direct"] || variant.price_mode || "—"}
                          </td>
                          {showCosts && <td className="px-3 py-2 text-[#526E85]">{formatCOP(variant.cost)}</td>}
                          <td className="px-3 py-2 text-[#526E85]">{formatCOP(variant.base_price)}</td>
                          <td className="px-3 py-2 text-[#526E85]">{formatCOP(variant.tax_amount)}</td>
                          <td className="px-3 py-2 font-bold text-[#102F4B]">{formatCOP(variant.final_price)}</td>
                          {showCosts && (
                            <td className="px-3 py-2 text-[#526E85]">
                              {variant.margin_percent === null || variant.margin_percent === undefined
                                ? "—"
                                : `${formatPercent(variant.margin_percent)} %`}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-[10px] text-[#8AA0B3]">
                  Los precios mostrados provienen del backend, que es la autoridad de cálculo y redondeo.
                </p>
              </div>
            )}

            {tab === "inventory" && (
              <div className="space-y-3">
                <dl className="grid gap-2 sm:grid-cols-2">
                  <Definition label="Stock mínimo" value={String(detail.stock_policy?.min_stock ?? "0")} />
                  <Definition label="Stock máximo" value={detail.stock_policy?.max_stock ? String(detail.stock_policy.max_stock) : "Sin límite"} />
                  <Definition label="Punto de reposición" value={detail.stock_policy?.reorder_point ? String(detail.stock_policy.reorder_point) : "Sin configurar"} />
                  <Definition
                    label="Almacén preferido"
                    value={
                      detail.stock_policy?.preferred_warehouse_name ||
                      (detail.stock_policy?.preferred_warehouse
                        ? `Almacén ${detail.stock_policy.preferred_warehouse}`
                        : "Sin preferencia")
                    }
                  />
                  <Definition
                    label="Ubicación preferida"
                    value={
                      detail.stock_policy?.preferred_location_name ||
                      (detail.stock_policy?.preferred_location
                        ? `Ubicación ${detail.stock_policy.preferred_location}`
                        : "Sin preferencia")
                    }
                  />
                </dl>
                <div className="grid gap-2 sm:grid-cols-3">
                  {[
                    ["Lotes", Boolean(detail.stock_policy?.control_lots)],
                    ["Series", Boolean(detail.stock_policy?.control_serial_numbers)],
                    ["Vencimiento", Boolean(detail.stock_policy?.control_expiry)],
                  ].map(([label, active]) => (
                    <div key={String(label)} className="flex items-center justify-between gap-2 rounded-xl border border-[#EAF3FB] bg-white px-3 py-2">
                      <span className="text-[11px] font-bold text-[#39566F]">{label}</span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold",
                          active
                            ? "border-[#B9E6D6] bg-[#ECFAF4] text-[#178C68]"
                            : "border-[#E3EBF2] bg-[#F4F7FA] text-[#6C8398]"
                        )}
                      >
                        {active ? "Activo" : "Inactivo"}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex items-start gap-2 rounded-xl border border-[#CFE3F7] bg-[#EEF6FF] p-3 text-[11px] text-[#1D4F86]">
                  <CalendarClock size={14} className="mt-0.5 shrink-0" />
                  Las existencias y los movimientos se gestionan en una fase posterior. Esta configuración define solo la
                  política del producto.
                </div>
              </div>
            )}

            {tab === "history" && (
              <div className="space-y-2">
                {historyQuery.isLoading ? (
                  <div className="space-y-2" role="status" aria-label="Cargando historial de precios">
                    {Array.from({ length: 4 }).map((_, index) => (
                      <div key={index} className="h-10 animate-pulse rounded-xl bg-white" />
                    ))}
                  </div>
                ) : historyQuery.isError ? (
                  <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F2C9D0] bg-[#FFF6F7] p-3 text-xs text-[#9B2C3F]">
                    <span className="flex items-center gap-1.5">
                      <AlertTriangle size={14} /> No se pudo cargar el historial de precios.
                    </span>
                    <button type="button" onClick={() => historyQuery.refetch()} className="font-bold underline">
                      Reintentar
                    </button>
                  </div>
                ) : history.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#D9ECFA] bg-white px-4 py-8 text-center">
                    <History size={22} className="mx-auto text-[#8AA0B3]" />
                    <p className="mt-2 text-xs font-bold text-[#102F4B]">Sin cambios de precio registrados</p>
                    <p className="mt-1 text-[11px] text-[#6C8398]">El historial aparecerá cuando se modifiquen precios o costos.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-2xl border border-[#EAF3FB] bg-white">
                    <table className="w-full min-w-[720px] text-left text-xs">
                      <caption className="sr-only">Historial de precios del producto</caption>
                      <thead className="bg-[#F8FCFF] text-[10px] uppercase tracking-wide text-[#6C8398]">
                        <tr>
                          <th scope="col" className="px-3 py-2 font-bold">Fecha</th>
                          <th scope="col" className="px-3 py-2 font-bold">Variante</th>
                          <th scope="col" className="px-3 py-2 font-bold">Modalidad</th>
                          {showHistoryCosts && <th scope="col" className="px-3 py-2 font-bold">Costo</th>}
                          <th scope="col" className="px-3 py-2 font-bold">Base</th>
                          <th scope="col" className="px-3 py-2 font-bold">Final</th>
                          {showHistoryCosts && <th scope="col" className="px-3 py-2 font-bold">Margen</th>}
                          <th scope="col" className="px-3 py-2 font-bold">Motivo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F8FF]">
                        {history.map((entry, index) => (
                          <tr key={entry.id ?? index}>
                            <td className="px-3 py-2 text-[#526E85]">
                              {entry.created_at ? new Date(entry.created_at).toLocaleString("es-CO") : "—"}
                            </td>
                            <td className="px-3 py-2 font-semibold text-[#102F4B]">{entry.variant_sku || entry.sku || "—"}</td>
                            <td className="px-3 py-2 text-[#526E85]">
                              {PRICE_MODE_LABELS[(entry.price_mode as "direct") || "direct"] || entry.price_mode || "—"}
                            </td>
                            {showHistoryCosts && <td className="px-3 py-2 text-[#526E85]">{formatCOP(entry.cost)}</td>}
                            <td className="px-3 py-2 text-[#526E85]">{formatCOP(entry.base_price)}</td>
                            <td className="px-3 py-2 font-bold text-[#102F4B]">{formatCOP(entry.final_price)}</td>
                            {showHistoryCosts && (
                              <td className="px-3 py-2 text-[#526E85]">
                                {entry.margin_percent === null || entry.margin_percent === undefined
                                  ? "—"
                                  : `${formatPercent(entry.margin_percent)} %`}
                              </td>
                            )}
                            <td className="max-w-[180px] px-3 py-2 text-[#526E85]">
                              <span className="line-clamp-2">{entry.reason || entry.changed_by_name || entry.created_by_name || "—"}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {historyQuery.isFetching && !historyQuery.isLoading && (
                  <p className="flex items-center gap-1.5 text-[11px] text-[#526E85]" role="status">
                    <Loader2 size={12} className="animate-spin" /> Actualizando historial…
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
