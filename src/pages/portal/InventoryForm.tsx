import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import apiClient from "@/api/client";
import { availableChoices, prepareAttributeValues, validAttributeValues, type AttributeValue } from "./inventoryValidation";
import { loadInventoryPages, type InventoryPage } from "./inventoryPagination";

export type Section = "categories" | "brands" | "warehouses" | "locations" | "attributes" | "units" | "settings";
type Value = AttributeValue;
export type InventoryRecord = {
  id: number; name: string; code?: string; path?: string; description?: string; is_active: boolean; is_default?: boolean;
  parent?: number | null; warehouse?: number; warehouse_type?: string; location_type?: string; is_sellable?: boolean;
  address?: string; city_name?: string; phone?: string; manager_name?: string; sort_order?: number;
  attribute_type?: string; values?: Value[]; alias?: string; matias_unit_id?: string;
};
export type Settings = {
  allow_negative_stock: boolean; auto_generate_sku: boolean; sku_prefix: string;
  default_low_stock_threshold: string; default_warehouse: number | null; default_unit: number | null;
  default_identification_standard_id: string;
};
type CatalogItem = { id?: string | number; value?: string | number; name?: string; description?: string; label?: string; code?: string; abbreviation?: string };
type Catalogs = { quantity_units?: CatalogItem[]; type_item_identifications?: CatalogItem[] };
type Draft = Record<string, string | boolean | Value[]>;
const input = "min-h-10 w-full rounded-xl border border-[#B9D3E5] bg-white px-3 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]";
const label = "flex flex-col gap-1 text-sm font-semibold text-[#39566F]";
const button = "rounded-xl bg-[#246FC1] px-4 py-2 text-sm font-bold text-white disabled:opacity-50";

function message(data: unknown): string {
  if (typeof data === "string") return data;
  if (Array.isArray(data)) return data.map(message).filter(Boolean).join(" ");
  if (data && typeof data === "object") return Object.entries(data).map(([key, value]) => `${key === "detail" || key === "non_field_errors" ? "" : `${key}: `}${message(value)}`).join(" ");
  return "";
}

const id = (item: CatalogItem) => String(item.id ?? item.value ?? "");
const name = (item: CatalogItem) => item.name || item.description || item.label || item.code || item.abbreviation || id(item);

export function InventoryForm({ companyId, section, record, onClose }: {
  companyId: string; section: Section; record: InventoryRecord | Settings | null; onClose: () => void;
}) {
  const editing = !!record;
  const titleRef = useRef<HTMLHeadingElement>(null);
  const row = record as InventoryRecord | null;
  const settings = record as Settings | null;
  const [draft, setDraft] = useState<Draft>(() => ({
    name: row?.name || "", code: row?.code || "", description: row?.description || "",
    parent: String(row?.parent || ""), warehouse: String(row?.warehouse || ""), sort_order: String(row?.sort_order ?? 0),
    warehouse_type: row?.warehouse_type || "warehouse", location_type: row?.location_type || "storage",
    is_sellable: row?.is_sellable ?? true, address: row?.address || "", city_name: row?.city_name || "",
    phone: row?.phone || "", manager_name: row?.manager_name || "", attribute_type: row?.attribute_type || "select",
    values: row?.values?.map((v) => ({ ...v })) || [], alias: row?.alias || "", matias_unit_id: row?.matias_unit_id || "",
    allow_negative_stock: settings?.allow_negative_stock ?? false, auto_generate_sku: settings?.auto_generate_sku ?? true,
    sku_prefix: settings?.sku_prefix || "PRD", default_low_stock_threshold: settings?.default_low_stock_threshold ?? "0",
    default_warehouse: String(settings?.default_warehouse || ""), default_unit: String(settings?.default_unit || ""),
    default_identification_standard_id: settings?.default_identification_standard_id || "",
  }));
  const [error, setError] = useState("");
  const client = useQueryClient();
  useEffect(() => {
    // Al abrir el formulario, el foco pasa al título: el teclado continúa en el
    // primer campo en lugar de recorrer toda la tabla y la paginación.
    titleRef.current?.focus({ preventScroll: true });
    titleRef.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const needs = section === "settings" ? ["warehouses", "units"] : section === "locations" ? ["warehouses", "locations"] : section === "categories" ? ["categories"] : section === "units" && !editing ? ["units"] : [];
  const related = useQuery({
    queryKey: ["inventory-form-related", companyId, section],
    enabled: needs.length > 0,
    queryFn: async (): Promise<Record<string, InventoryRecord[]>> => Object.fromEntries(await Promise.all(needs.map(async (resource) => [
      resource,
      await loadInventoryPages(async (page) => (await apiClient.get<InventoryPage<InventoryRecord>>(`/inventory/${resource}/`, { params: { company_id: companyId, page, page_size: 100 } })).data),
    ]))),
    retry: false,
  });
  const catalogs = useQuery({
    queryKey: ["inventory-catalogs", companyId], enabled: section === "settings" || (section === "units" && !editing),
    queryFn: async () => (await apiClient.get<Catalogs>("/inventory/catalogs/", { params: { company_id: companyId } })).data,
    retry: false,
  });
  const update = (key: string, value: string | boolean | Value[]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const val = (key: string) => String(draft[key] ?? "");
  const save = useMutation({
    mutationFn: async (payload: object) => {
      const url = `/inventory/${section}/${section !== "settings" && row?.id ? `${row.id}/` : ""}`;
      return editing ? apiClient.patch(url, payload, { params: { company_id: companyId } }) : apiClient.post(url, payload, { params: { company_id: companyId } });
    },
    onSuccess: async () => {
      await Promise.all([client.invalidateQueries({ queryKey: ["inventory-configuration", companyId] }), client.invalidateQueries({ queryKey: ["inventory-form-related", companyId] }), client.invalidateQueries({ queryKey: ["inventory-initialization", companyId] })]);
      onClose();
    },
    onError: (err: any) => setError(message(err?.response?.data) || "No se pudieron guardar los cambios. Intenta de nuevo."),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const numeric = (key: string) => val(key) ? Number(val(key)) : null;
    let payload: Record<string, unknown>;
    if (section === "settings") {
      payload = { allow_negative_stock: draft.allow_negative_stock, auto_generate_sku: draft.auto_generate_sku, sku_prefix: val("sku_prefix").trim().toUpperCase(), default_low_stock_threshold: val("default_low_stock_threshold"), default_warehouse: numeric("default_warehouse"), default_unit: numeric("default_unit") };
      if (val("default_identification_standard_id") !== (settings?.default_identification_standard_id || "")) payload.default_identification_standard_id = val("default_identification_standard_id");
    } else if (section === "units") {
      payload = editing ? { alias: val("alias").trim() } : { matias_unit_id: val("matias_unit_id"), alias: val("alias").trim() };
    } else {
      if (val("name").trim().length < 2) { setError("El nombre debe tener al menos 2 caracteres."); return; }
      payload = { name: val("name").trim() };
      if (section === "brands" || section === "categories") payload.description = val("description").trim();
      if (section === "categories") Object.assign(payload, { code: val("code").trim(), parent: numeric("parent"), sort_order: Number(val("sort_order")) });
      if (section === "warehouses") Object.assign(payload, { code: val("code").trim(), warehouse_type: val("warehouse_type"), address: val("address").trim(), city_name: val("city_name").trim(), phone: val("phone").trim(), manager_name: val("manager_name").trim() });
      if (section === "locations") Object.assign(payload, { code: val("code").trim(), warehouse: numeric("warehouse"), parent: numeric("parent"), location_type: val("location_type"), is_sellable: draft.is_sellable });
      if (section === "attributes") {
        const values = draft.values as Value[];
        if (!validAttributeValues(values)) {
          setError("Revisa los valores: no pueden estar vacíos ni repetidos y los colores deben ser hexadecimales."); return;
        }
        Object.assign(payload, { code: val("code").trim(), attribute_type: val("attribute_type"), values: prepareAttributeValues(values) });
      }
    }
    save.mutate(payload);
  };
  const field = (key: string, title: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => <label className={label}>{title}<input className={input} name={key} value={val(key)} onChange={(e) => update(key, e.target.value)} {...props} /></label>;
  const select = (key: string, title: string, entries: [string, string][], required = false, disabled = false) => <label className={label}>{title}<select name={key} className={input} value={val(key)} required={required} disabled={disabled} onChange={(e) => { update(key, e.target.value); if (key === "warehouse") update("parent", ""); }}>{entries.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>;
  const check = (key: string, title: string) => <label className="flex items-center gap-2 text-sm font-semibold text-[#39566F]"><input type="checkbox" name={key} checked={!!draft[key]} onChange={(e) => update(key, e.target.checked)} />{title}</label>;
  const choices = (items: InventoryRecord[] = [], excludeSelf = false): [string, string][] => availableChoices(items, excludeSelf ? row?.id : undefined).map((item) => [String(item.id), item.path || item.alias || item.name]);
  const catChoices = (items: CatalogItem[] = []): [string, string][] => items.filter((item) => id(item)).map((item) => [id(item), `${name(item)}${item.code ? ` (${item.code})` : ""}`]);
  const values = draft.values as Value[];
  // Una unidad del catálogo ya habilitada no puede volver a crearse: no se ofrece como opción.
  const enabledUnitIds = new Set((related.data?.units || []).map((item) => item.matias_unit_id).filter(Boolean));
  const availableUnits = (catalogs.data?.quantity_units || []).filter((item) => !enabledUnitIds.has(id(item)));
  const noUnitsLeft = section === "units" && !editing && !catalogs.isLoading && !catalogs.isError && !!catalogs.data && availableUnits.length === 0;
  return <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5">
    <h2 ref={titleRef} tabIndex={-1} id="inventory-form-title" className="mb-4 font-bold text-[#102F4B] focus:outline-none">{section === "settings" ? "Editar preferencias" : editing ? "Editar registro" : "Nuevo registro"}</h2>
    {(related.isLoading && needs.length > 0) && <p role="status">Cargando opciones…</p>}
    {related.isError && <p role="alert">No se pudieron cargar las opciones. <button type="button" className="underline" onClick={() => related.refetch()}>Reintentar</button></p>}
    {catalogs.isError && <p role="alert" className="text-sm text-[#9D3343]">No se pudo cargar el catálogo. <button type="button" className="underline" onClick={() => catalogs.refetch()}>Reintentar</button></p>}
    <form aria-labelledby="inventory-form-title" onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {!["units", "settings"].includes(section) && field("name", "Nombre", { required: true, maxLength: section === "attributes" ? 80 : 120 })}
        {["categories", "warehouses", "locations", "attributes"].includes(section) && field("code", "Código", { required: section === "locations", maxLength: section === "warehouses" ? 30 : section === "attributes" ? 60 : 40 })}
        {["categories", "brands"].includes(section) && field("description", "Descripción", { maxLength: 255 })}
        {section === "categories" && <>{select("parent", "Categoría padre", [["", "Sin categoría padre"], ...choices(related.data?.categories, true)])}{field("sort_order", "Orden", { type: "number", min: 0, step: 1, required: true })}</>}
        {section === "warehouses" && <>{select("warehouse_type", "Tipo de almacén", [["warehouse", "Bodega"], ["store", "Tienda"], ["distribution", "Centro de distribución"]])}{field("address", "Dirección", { maxLength: 255 })}{field("city_name", "Ciudad", { maxLength: 120 })}{field("phone", "Teléfono", { maxLength: 50 })}{field("manager_name", "Responsable", { maxLength: 120 })}</>}
        {section === "locations" && <>{select("warehouse", "Almacén", [["", "Selecciona un almacén"], ...choices(related.data?.warehouses)], true, editing)}{select("parent", "Ubicación padre", [["", "Sin ubicación padre"], ...choices((related.data?.locations || []).filter((item) => String(item.warehouse) === val("warehouse")), true)] )}{select("location_type", "Tipo de ubicación", [["zone", "Zona"], ["aisle", "Pasillo"], ["shelf", "Estantería"], ["position", "Posición"], ["display", "Exhibición"], ["storage", "Almacenamiento"], ["other", "Otra"]])}{check("is_sellable", "Disponible para venta")}</>}
        {section === "attributes" && select("attribute_type", "Tipo de atributo", [["select", "Lista de opciones"], ["color", "Color"], ["size", "Talla o tamaño"], ["text", "Texto libre"]])}
        {section === "units" && <>{!editing && select("matias_unit_id", "Unidad del catálogo", [["", catalogs.isLoading ? "Cargando catálogo…" : "Selecciona una unidad"], ...catChoices(availableUnits)], true, catalogs.isLoading || catalogs.isError || noUnitsLeft)}{!editing && noUnitsLeft && <p role="status" className="text-sm text-[#526E85]">Todas las unidades del catálogo ya están habilitadas.</p>}{editing && <p className="text-sm text-[#39566F]">Unidad: {row?.name}</p>}{field("alias", "Alias", { maxLength: 80 })}</>}
        {section === "settings" && <>{check("allow_negative_stock", "Permitir inventario negativo")}{check("auto_generate_sku", "Generar SKU automáticamente")}{field("sku_prefix", "Prefijo SKU (2–10 letras o números)", { required: true, minLength: 2, maxLength: 10, pattern: "[A-Za-z0-9]{2,10}" })}{field("default_low_stock_threshold", "Umbral de inventario bajo", { required: true, type: "number", min: 0, step: "0.001" })}{select("default_warehouse", "Almacén predeterminado", [["", "Sin predeterminar"], ...choices(related.data?.warehouses)])}{select("default_unit", "Unidad predeterminada", [["", "Sin predeterminar"], ...choices(related.data?.units)])}{select("default_identification_standard_id", "Estándar de identificación", [["", "Sin configurar"], ...catChoices(catalogs.data?.type_item_identifications)], false, catalogs.isLoading || catalogs.isError)}</>}
      </div>
      {section === "attributes" && <fieldset className="space-y-3"><legend className="text-sm font-bold text-[#102F4B]">Valores del atributo</legend>{values.map((v, index) => <div key={v.id || `new-${index}`} className="flex flex-wrap items-end gap-2">
        <label className={label}>Valor<input className={input} value={v.value} maxLength={80} required onChange={(e) => update("values", values.map((item, i) => i === index ? { ...item, value: e.target.value } : item))} /></label>
        {val("attribute_type") === "color" && <label className={label}>Color hexadecimal<input className={input} placeholder="#1D5FA8" value={v.color_hex || ""} onChange={(e) => update("values", values.map((item, i) => i === index ? { ...item, color_hex: e.target.value } : item))} /></label>}
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={v.is_active !== false} onChange={(e) => update("values", values.map((item, i) => i === index ? { ...item, is_active: e.target.checked } : item))} />Activo</label>
        {!v.id && <button type="button" className="text-sm text-[#9D3343] underline" onClick={() => update("values", values.filter((_, i) => i !== index))}>Quitar</button>}
      </div>)}<button type="button" className="text-sm font-semibold text-[#246FC1] underline" onClick={() => update("values", [...values, { value: "", color_hex: "", is_active: true }])}>Añadir valor</button><p className="text-xs text-[#526E85]">Los valores guardados se desactivan; no se eliminan.</p></fieldset>}
      {error && <p role="alert" className="text-sm text-[#9D3343]">{error}</p>}
      <div className="flex gap-3"><button type="submit" disabled={save.isPending || related.isError || (needs.length > 0 && related.isLoading) || noUnitsLeft} className={button}>{save.isPending ? "Guardando…" : "Guardar cambios"}</button><button type="button" disabled={save.isPending} onClick={onClose} className="px-3 text-sm font-semibold text-[#39566F]">Cancelar</button></div>
    </form>
  </section>;
}
