import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useOutletContext } from "react-router-dom";
import apiClient from "@/api/client";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { InventoryForm, type InventoryRecord, type Settings as FormSettings } from "./InventoryForm";
import { inventoryNeedsInitialization } from "./inventoryValidation";
import type { InventoryPage } from "./inventoryPagination";

type Section = "categories" | "brands" | "warehouses" | "locations" | "attributes" | "units" | "settings";
type Row = {
  id: number;
  name: string;
  code?: string;
  path?: string;
  description?: string;
  warehouse_name?: string;
  warehouse_type_label?: string;
  location_type_label?: string;
  attribute_type_label?: string;
  alias?: string;
  is_active: boolean;
  is_default?: boolean;
  values?: { id: number; value: string; is_active: boolean }[];
};
type Page = InventoryPage<Row>;
type Settings = {
  costing_method: string;
  allow_negative_stock: boolean;
  auto_generate_sku: boolean;
  sku_prefix: string;
  sku_next_number: number;
  default_low_stock_threshold: string;
  default_warehouse_name: string;
  default_unit_name: string;
  default_identification_standard_name: string;
  initialized_at: string | null;
} & FormSettings;

const sections: { id: Section; label: string }[] = [
  { id: "categories", label: "Categorías" },
  { id: "brands", label: "Marcas" },
  { id: "warehouses", label: "Almacenes" },
  { id: "locations", label: "Ubicaciones" },
  { id: "attributes", label: "Atributos" },
  { id: "units", label: "Unidades" },
  { id: "settings", label: "Preferencias" },
];

const control = "min-h-10 rounded-xl border border-[#B9D3E5] bg-white px-3 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]";

// El código identifica almacenes, ubicaciones y atributos; los rótulos de tipo no deben ocultarlo.
function detailText(row: Row): string {
  const values = row.values?.map((value) => `${value.value}${value.is_active ? "" : " (inactivo)"}`).join(", ");
  const type = row.warehouse_type_label || row.location_type_label || row.attribute_type_label;
  return [values, row.code, type].filter(Boolean).join(" · ") || row.description || "—";
}

export function InventorySettingsPage() {
  const { portal, isLoading: contextLoading } = useOutletContext<{ portal?: PortalContextData; isLoading: boolean }>();
  const companyId = portal?.active_company?.id;
  const [section, setSection] = useState<Section>("categories");
  const [search, setSearch] = useState("");
  const [active, setActive] = useState("");
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState("");
  const [initializationMessage, setInitializationMessage] = useState("");
  const [form, setForm] = useState<{ section: Section; record: InventoryRecord | FormSettings | null; companyId: string } | null>(null);
  const queryClient = useQueryClient();
  const canManage = ["Titular", "Owner", "Admin", "Warehouse"].includes(portal?.active_company?.role_label || "");
  useEffect(() => { setPage(1); setSearch(""); setActive(""); setForm(null); setActionError(""); }, [section, companyId]);
  useEffect(() => { setInitializationMessage(""); }, [companyId]);

  const query = useQuery({
    queryKey: ["inventory-configuration", companyId, section, active, search, page],
    enabled: !!companyId,
    retry: false,
    queryFn: async () => (await apiClient.get<Page | Settings>(`/inventory/${section}/`, {
      params: { company_id: companyId, ...(section !== "settings" ? { page, page_size: 20, ...(active ? { is_active: active } : {}), ...(search.trim() ? { search: search.trim() } : {}) } : {}) },
    })).data,
  });
  const initializationQuery = useQuery({
    queryKey: ["inventory-initialization", companyId],
    enabled: !!companyId,
    retry: false,
    queryFn: async () => (await apiClient.get<Settings>("/inventory/settings/", { params: { company_id: companyId } })).data,
  });
  const initialize = useMutation({
    mutationFn: async (id: string) => (await apiClient.post<{ settings: Settings }>("/inventory/settings/initialize/", {}, { params: { company_id: id } })).data,
    onMutate: () => { setInitializationMessage(""); setActionError(""); },
    onSuccess: async (data, id) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["inventory-initialization", id] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-configuration", id] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-form-related", id] }),
      ]);
      if (id === companyId) setInitializationMessage(inventoryNeedsInitialization(data.settings)
        ? "La inicialización terminó, pero aún falta un almacén o unidad predeterminada. Revisa los catálogos y completa la configuración."
        : "La configuración inicial está lista.");
    },
    onError: (error: any) => setActionError(error?.response?.data?.detail || "No se pudo inicializar el inventario. Intenta de nuevo."),
  });
  const result = query.data;
  const listing = result && "results" in result ? result as Page : null;
  const rows = listing?.results || [];
  const totalPages = Math.max(1, Math.ceil((listing?.count || 0) / 20));
  const settings: Settings | null = section === "settings" && result && !Array.isArray(result) && "costing_method" in result ? result as Settings : null;
  const action = useMutation({
    mutationFn: async ({ row, verb }: { row: Row; verb: string }) => apiClient.post(`/inventory/${section}/${row.id}/${verb}/`, {}, { params: { company_id: companyId } }),
    onSuccess: () => { setActionError(""); queryClient.invalidateQueries({ queryKey: ["inventory-configuration", companyId] }); queryClient.invalidateQueries({ queryKey: ["inventory-initialization", companyId] }); },
    onError: (error: any) => setActionError(error?.response?.data?.detail || "No se pudo actualizar el registro. Intenta de nuevo."),
  });

  return (
    <div className="mx-auto max-w-[1360px] space-y-5">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#102F4B]">Configuración de inventario</h1>
        <p className="mt-1 text-sm text-[#526E85]">Administra la organización y las preferencias de la empresa activa.</p>
      </header>
      <nav aria-label="Secciones de configuración de inventario" className="flex gap-1 overflow-x-auto border-b border-[#D9ECFA]">
        {sections.map((item) => <button key={item.id} type="button" onClick={() => setSection(item.id)}
          aria-current={section === item.id ? "page" : undefined}
          className={`shrink-0 border-b-2 px-4 py-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1] ${section === item.id ? "border-[#246FC1] text-[#246FC1]" : "border-transparent text-[#526E85] hover:text-[#102F4B]"}`}>
          {item.label}
        </button>)}
      </nav>
      {!contextLoading && !companyId && <p role="alert" className="rounded-xl border border-[#EBC6C6] bg-white p-4 text-sm text-[#9D3343]">Selecciona una empresa para consultar su inventario.</p>}
      {companyId && initializationQuery.isError && <p role="alert" className="text-sm text-[#9D3343]">No se pudo comprobar la configuración inicial. <button type="button" className="underline" onClick={() => initializationQuery.refetch()}>Reintentar</button></p>}
      {companyId && initializationQuery.data && inventoryNeedsInitialization(initializationQuery.data) && <section className="rounded-xl border border-[#B9D3E5] bg-white p-4 text-sm text-[#39566F]">
        <h2 className="font-bold text-[#102F4B]">Configuración inicial incompleta</h2>
        <p className="mt-1">La inicialización prepara un almacén y una ubicación principal e intenta habilitar unidades disponibles. No elimina registros existentes.</p>
        {canManage ? <button type="button" disabled={initialize.isPending} onClick={() => initialize.mutate(companyId)} className="mt-3 rounded-xl bg-[#246FC1] px-4 py-2 font-bold text-white disabled:opacity-50">{initialize.isPending ? "Inicializando…" : "Inicializar inventario"}</button> : <p className="mt-2">Solicita a un administrador o responsable de almacén que complete la configuración.</p>}
      </section>}
      {initializationMessage && <p role="status" className="text-sm text-[#39566F]">{initializationMessage}</p>}
      {section !== "settings" && companyId && (
        <div className="flex flex-wrap gap-3">
          <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-sm font-semibold text-[#39566F]">Buscar
            <input type="search" name="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className={control} placeholder="Buscar por nombre" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-[#39566F]">Estado
            <select name="active" value={active} onChange={(e) => { setActive(e.target.value); setPage(1); }} className={control}>
              <option value="">Todos</option><option value="true">Activos</option><option value="false">Inactivos</option>
            </select>
          </label>
        </div>
      )}
      {(query.isLoading || contextLoading) && companyId && <p role="status" className="p-5 text-sm text-[#526E85]">Cargando configuración…</p>}
      {query.isError && <div role="alert" className="rounded-xl border border-[#EBC6C6] bg-white p-5 text-sm text-[#9D3343]">No fue posible cargar esta sección. Verifica tu acceso o intenta de nuevo. <button type="button" onClick={() => query.refetch()} className="ml-2 font-bold underline">Reintentar</button>{page > 1 && <button type="button" onClick={() => setPage((p) => p - 1)} className="ml-2 font-bold underline">Volver a la página anterior</button>}</div>}
      {actionError && <p role="alert" className="text-sm text-[#9D3343]">{actionError}</p>}
      {form && form.companyId === companyId && form.section === section && canManage && <InventoryForm key={`${form.companyId}-${form.section}-${form.record && "id" in form.record ? form.record.id : "new"}`} companyId={form.companyId} section={form.section} record={form.record} onClose={() => setForm(null)} />}
      {settings && <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5">
        <div className="mb-4 flex items-center justify-between gap-3"><h2 className="font-bold text-[#102F4B]">Preferencias actuales</h2>{canManage && companyId && <button type="button" className="text-sm font-semibold text-[#246FC1] underline" onClick={() => setForm({ companyId, section, record: settings })}>Editar preferencias</button>}</div>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["Método de costeo", settings.costing_method === "weighted_average" ? "Promedio ponderado móvil" : settings.costing_method],
            ["Inventario negativo", settings.allow_negative_stock ? "Permitido" : "No permitido"],
            ["Generación automática de SKU", settings.auto_generate_sku ? "Activada" : "Desactivada"],
            ["Prefijo SKU", settings.sku_prefix], ["Próximo número", String(settings.sku_next_number)],
            ["Umbral de inventario bajo", settings.default_low_stock_threshold],
            ["Almacén predeterminado", settings.default_warehouse_name || "Sin configurar"],
            ["Unidad predeterminada", settings.default_unit_name || "Sin configurar"],
            ["Estándar de identificación", settings.default_identification_standard_name || "Sin configurar"],
          ].map(([label, value]) => <div key={label}><dt className="text-xs text-[#526E85]">{label}</dt><dd className="mt-1 text-sm font-semibold text-[#102F4B]">{value}</dd></div>)}
        </dl>
      </section>}
      {section !== "settings" && query.isSuccess && <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-[#D9ECFA] px-5 py-4 font-bold text-[#102F4B]"><span>{sections.find((s) => s.id === section)?.label} ({listing?.count ?? 0})</span>{canManage && companyId && <button type="button" onClick={() => setForm({ companyId, section, record: null })} className="rounded-xl bg-[#246FC1] px-4 py-2 text-sm text-white">Crear registro</button>}</div>
        <div role="region" aria-label="Listado de configuración" tabIndex={0} className="overflow-x-auto">
          <table className="w-full min-w-[580px] text-left text-sm">
            <thead className="bg-[#F8FCFF] text-[#526E85]"><tr><th scope="col" className="px-5 py-3">Nombre</th><th scope="col" className="px-5 py-3">Detalle</th><th scope="col" className="px-5 py-3">Estado</th>{canManage && <th scope="col" className="px-5 py-3">Acciones</th>}</tr></thead>
            <tbody className="divide-y divide-[#EEF6FC]">{rows.map((row) => <tr key={row.id}>
              <th scope="row" className="px-5 py-3 font-semibold text-[#102F4B]">{row.path || row.alias || row.name}{row.is_default && <span className="ml-2 text-xs text-[#246FC1]">Predeterminado</span>}</th>
              <td className="px-5 py-3 text-[#39566F]">{detailText(row)}</td>
              <td className="px-5 py-3 text-[#39566F]">{row.is_active ? "Activo" : "Inactivo"}</td>
              {canManage && <td className="space-x-3 px-5 py-3">{companyId && <button type="button" onClick={() => setForm({ companyId, section, record: row as InventoryRecord })} className="font-semibold text-[#246FC1] underline">Editar</button>}<button type="button" disabled={action.isPending} onClick={() => action.mutate({ row, verb: "toggle-active" })} className="font-semibold text-[#246FC1] underline">{row.is_active ? "Desactivar" : "Activar"}</button>{["warehouses", "locations", "units"].includes(section) && row.is_active && !row.is_default && <button type="button" disabled={action.isPending} onClick={() => action.mutate({ row, verb: "set-default" })} className="font-semibold text-[#246FC1] underline">Predeterminar</button>}</td>}
            </tr>)}</tbody>
          </table>
          {!rows.length && <p className="p-8 text-center text-sm text-[#526E85]">No se encontraron registros.</p>}
        </div>
        <div className="flex items-center justify-end gap-3 border-t border-[#D9ECFA] px-5 py-3 text-sm text-[#39566F]">
          <button type="button" disabled={!listing?.previous} onClick={() => setPage((p) => p - 1)} className="disabled:opacity-40">Anterior</button>
          <span>Página {page} de {totalPages}</span>
          <button type="button" disabled={!listing?.next} onClick={() => setPage((p) => p + 1)} className="disabled:opacity-40">Siguiente</button>
        </div>
      </section>}
    </div>
  );
}
