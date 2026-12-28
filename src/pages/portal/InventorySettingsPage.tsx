import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Loader2,
  Pencil,
  Plus,
  Power,
  PowerOff,
  RefreshCw,
  Search,
  SearchX,
  ShieldCheck,
  Sparkles,
  Star,
  Warehouse,
  X,
} from "lucide-react";
import apiClient from "@/api/client";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { Modal } from "@/components/ui/Modal";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { cn } from "@/lib/utils";
import { InventoryForm } from "./InventoryForm";
import {
  SECTION_META,
  SECTION_ORDER,
  STATUS_FILTER_OPTIONS,
  type InventoryPage,
  type InventoryRecord,
  type InventorySection,
  type InventorySettingsRecord,
} from "./inventoryMeta";
import { inventoryToast } from "./inventoryToast";
import { inventoryApiError, inventoryNeedsInitialization } from "./inventoryValidation";
import { useDebouncedValue } from "./useInventoryAvailability";

const PAGE_SIZE = 20;
const MANAGE_ROLES = ["Titular", "Owner", "Admin", "Warehouse"];

type RecordOrSettings = InventoryRecord | InventorySettingsRecord;
type ConfirmState = { row: InventoryRecord; action: "toggle" | "default" };

function rowName(row: InventoryRecord) {
  return row.path || row.alias || row.name;
}

function rowDetail(row: InventoryRecord) {
  if (row.values?.length) {
    const values = row.values.map((value) => `${value.value}${value.is_active ? "" : " (inactivo)"}`).join(", ");
    return `${values}${row.attribute_type_label ? ` · ${row.attribute_type_label}` : ""}`;
  }
  if (row.warehouse_type_label) {
    return [row.warehouse_type_label, row.city_name || row.address].filter(Boolean).join(" · ");
  }
  if (row.location_type_label) {
    return `${row.location_type_label}${row.is_sellable === false ? " · No vendible" : " · Vendible"}`;
  }
  if (row.code) return row.code;
  return row.description || "—";
}

function StatusPill({ active }: { active: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-bold",
        active
          ? "border-[#B9E6D6] bg-[#ECFAF4] text-[#178C68]"
          : "border-[#E3EBF2] bg-[#F4F7FA] text-[#6C8398]"
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", active ? "bg-[#178C68]" : "bg-[#8AA0B3]")} />
      {active ? "Activo" : "Inactivo"}
    </span>
  );
}

function IconAction({
  label,
  icon,
  onClick,
  disabled = false,
  tone = "blue",
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: "blue" | "amber" | "red";
}) {
  const tones = {
    blue: "text-[#526E85] hover:bg-[#EEF6FF] hover:text-[#246FC1]",
    amber: "text-[#526E85] hover:bg-[#FFF8E8] hover:text-[#8A5A12]",
    red: "text-[#526E85] hover:bg-[#FFF1F3] hover:text-[#B23A48]",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn(
        "grid h-8 w-8 place-items-center rounded-lg transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1] disabled:cursor-not-allowed disabled:opacity-40",
        tones[tone]
      )}
    >
      {icon}
    </button>
  );
}

export function InventorySettingsPage() {
  const { portal, isLoading: contextLoading } = useOutletContext<{
    portal?: PortalContextData;
    isLoading: boolean;
  }>();
  const companyId = portal?.active_company?.id;
  const company = portal?.active_company || null;
  const roleLabel = company?.role_label || "";
  const canManage = MANAGE_ROLES.includes(roleLabel);

  const [section, setSection] = useState<InventorySection>("categories");
  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput, 320);
  const [activeFilter, setActiveFilter] = useState("");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<{ section: InventorySection; record: RecordOrSettings | null } | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [actionError, setActionError] = useState("");
  const queryClient = useQueryClient();

  const meta = SECTION_META[section];
  const isSettings = section === "settings";

  useEffect(() => {
    setPage(1);
    setSearchInput("");
    setActiveFilter("");
    setForm(null);
    setConfirm(null);
    setActionError("");
  }, [section, companyId]);

  const settingsQuery = useQuery({
    queryKey: ["inventory-initialization", companyId],
    enabled: Boolean(companyId),
    retry: false,
    queryFn: async () =>
      (await apiClient.get<InventorySettingsRecord>("/inventory/settings/", { params: { company_id: companyId } }))
        .data,
  });

  const listQuery = useQuery({
    queryKey: ["inventory-configuration", companyId, section, activeFilter, search, page],
    enabled: Boolean(companyId) && !isSettings,
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await apiClient.get<InventoryPage<InventoryRecord>>(`/inventory/${section}/`, {
          params: {
            company_id: companyId,
            page,
            page_size: PAGE_SIZE,
            ...(activeFilter ? { is_active: activeFilter } : {}),
            ...(search.trim() ? { search: search.trim() } : {}),
          },
        })
      ).data,
  });

  const initialize = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post<{ created: { warnings: string[] }; settings: InventorySettingsRecord }>(
          "/inventory/settings/initialize/",
          {},
          { params: { company_id: companyId } }
        )
      ).data,
    onSuccess: async (data) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["inventory-initialization", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-configuration", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-form-related", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-catalogs", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-locations-pos", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["note-locations", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-stock", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["stock-location-balances", companyId] }),
      ]);
      const warnings = data.created?.warnings || [];
      if (warnings.length) {
        inventoryToast.warning("Inventario inicializado con avisos", warnings.join(" "));
      } else {
        inventoryToast.success(
          "Inventario inicializado",
          "Se crearon las preferencias, el almacén y la ubicación principal de la empresa."
        );
      }
    },
    onError: (error: any) => {
      const message =
        inventoryApiError(error?.response?.data) || "No se pudo inicializar el inventario. Intenta de nuevo.";
      setActionError(message);
      inventoryToast.error("No se pudo inicializar", message);
    },
  });

  const action = useMutation({
    mutationFn: async ({ row, verb }: { row: InventoryRecord; verb: "toggle-active" | "set-default" }) =>
      (
        await apiClient.post(`/inventory/${section}/${row.id}/${verb}/`, {}, { params: { company_id: companyId } })
      ).data,
    onSuccess: async (_data, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["inventory-configuration", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-initialization", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-form-related", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-catalogs", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-locations-pos", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["note-locations", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-stock", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["stock-location-balances", companyId] }),
      ]);
      const name = rowName(variables.row);
      if (variables.verb === "set-default") {
        inventoryToast.success("Predeterminado actualizado", `${meta.label} · ${name}`);
      } else if (variables.row.is_active) {
        inventoryToast.success("Registro desactivado", `${meta.label} · ${name}`);
      } else {
        inventoryToast.success("Registro activado", `${meta.label} · ${name}`);
      }
      setConfirm(null);
      setActionError("");
    },
    onError: (error: any) => {
      const message =
        inventoryApiError(error?.response?.data) || "No se pudo completar la acción. Intenta de nuevo.";
      setActionError(message);
      inventoryToast.error("No se pudo completar la acción", message);
      setConfirm(null);
    },
  });

  const listing = !isSettings ? (listQuery.data as InventoryPage<InventoryRecord> | undefined) : undefined;
  const rows = listing?.results || [];
  const total = listing?.count || 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const settings = settingsQuery.data;
  const needsInitialization = settings ? inventoryNeedsInitialization(settings) : false;
  const filtered = Boolean(search.trim() || activeFilter);
  const fetching = listQuery.isFetching || (isSettings && settingsQuery.isFetching);

  const refresh = () => {
    if (isSettings) {
      settingsQuery.refetch();
    } else {
      listQuery.refetch();
    }
  };

  const openCreate = () => setForm({ section, record: null });
  const openEdit = (record: InventoryRecord) => setForm({ section, record });
  const openSettings = () => {
    if (settings) setForm({ section: "settings", record: settings });
  };

  const requestToggle = (row: InventoryRecord) => {
    if (row.is_active) {
      setConfirm({ row, action: "toggle" });
    } else {
      action.mutate({ row, verb: "toggle-active" });
    }
  };

  const companyChips = company ? (
    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D9ECFA] bg-white px-2.5 py-1 text-[#39566F]">
        <Building2 size={12} className="text-[#246FC1]" /> {company.legal_name}
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D9ECFA] bg-white px-2.5 py-1 text-[#39566F]">
        <Cloud size={12} className="text-[#246FC1]" /> {company.environment === "production" ? "Producción" : "Sandbox"}
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D9ECFA] bg-white px-2.5 py-1 text-[#39566F]">
        <ShieldCheck size={12} className="text-[#246FC1]" /> {roleLabel}
      </span>
      {!canManage && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F0D9A8] bg-[#FFF8E8] px-2.5 py-1 text-[#8A5A12]">
          Solo lectura
        </span>
      )}
    </div>
  ) : null;

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3.5">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#E8F0FE] to-[#D9ECFA] text-[#246FC1] ring-1 ring-[#D9ECFA]">
              <Warehouse size={23} />
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold tracking-tight text-[#102F4B] sm:text-[26px]">
                Configuración de inventario
              </h1>
              <p className="mt-1 max-w-2xl text-sm leading-snug text-[#526E85]">
                Organiza catálogos, almacenes y reglas de operación de la empresa activa en un solo lugar.
              </p>
              <div className="mt-2.5">{companyChips}</div>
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
            {canManage && !isSettings && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#246FC1] px-4 text-sm font-bold text-white shadow-[0_8px_20px_rgba(36,111,193,0.22)] transition-all hover:bg-[#1F5FA8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1]"
              >
                <Plus size={16} /> {meta.createLabel}
              </button>
            )}
            {canManage && isSettings && settings && (
              <button
                type="button"
                onClick={openSettings}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#246FC1] px-4 text-sm font-bold text-white shadow-[0_8px_20px_rgba(36,111,193,0.22)] transition-all hover:bg-[#1F5FA8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1]"
              >
                <Pencil size={15} /> Editar preferencias
              </button>
            )}
          </div>
        </div>

        <nav
          aria-label="Secciones de configuración de inventario"
          className="flex gap-1 overflow-x-auto rounded-2xl border border-[#EAF3FB] bg-white p-1.5 [scrollbar-width:thin]"
        >
          {SECTION_ORDER.map((id) => {
            const item = SECTION_META[id];
            const Icon = item.icon;
            const current = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]",
                  current
                    ? "bg-[#E8F0FE] text-[#246FC1] shadow-sm"
                    : "text-[#526E85] hover:bg-[#F8FCFF] hover:text-[#102F4B]"
                )}
              >
                <Icon size={14} /> {item.label}
                {current && id !== "settings" && listing && (
                  <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-extrabold text-[#246FC1]">
                    {total}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {!contextLoading && !companyId && (
        <p role="alert" className="rounded-2xl border border-[#F2C9D0] bg-[#FFF6F7] p-4 text-sm text-[#9B2C3F]">
          Selecciona una empresa para consultar su inventario.
        </p>
      )}

      {settingsQuery.isError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F2C9D0] bg-[#FFF6F7] p-4 text-sm text-[#9B2C3F]">
          <span className="flex items-center gap-2">
            <AlertCircle size={16} /> No se pudo comprobar la configuración inicial.
          </span>
          <button type="button" onClick={() => settingsQuery.refetch()} className="font-bold underline">
            Reintentar
          </button>
        </div>
      )}

      {settings && needsInitialization && (
        <section className="overflow-hidden rounded-2xl border border-[#F0D9A8] bg-gradient-to-r from-[#FFF8E8] to-[#FFFDF8] p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-[#8A5A12] ring-1 ring-[#F0D9A8]">
                <Sparkles size={18} />
              </span>
              <div>
                <h2 className="text-sm font-extrabold text-[#102F4B]">Configuración inicial incompleta</h2>
                <p className="mt-1 max-w-2xl text-xs leading-snug text-[#526E85]">
                  La inicialización crea las preferencias, un almacén y una ubicación principal, e intenta habilitar
                  unidades del catálogo oficial DIAN. No elimina registros existentes.
                </p>
              </div>
            </div>
            {canManage ? (
              <button
                type="button"
                onClick={() => initialize.mutate()}
                disabled={initialize.isPending}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#8A5A12] px-4 text-sm font-bold text-white shadow-[0_6px_16px_rgba(138,90,18,0.25)] transition-colors hover:bg-[#744A0E] disabled:opacity-50"
              >
                {initialize.isPending ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                {initialize.isPending ? "Inicializando…" : "Inicializar inventario"}
              </button>
            ) : (
              <p className="text-xs font-medium text-[#8A5A12]">
                Solicita a un administrador o responsable de almacén que complete la configuración.
              </p>
            )}
          </div>
        </section>
      )}

      {actionError && (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-[#F2C9D0] bg-[#FFF6F7] p-3 text-xs font-medium text-[#9B2C3F]">
          <AlertCircle size={14} className="mt-0.5 shrink-0" /> {actionError}
        </p>
      )}

      {!isSettings && (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative w-full sm:max-w-sm">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(event) => {
                    setSearchInput(event.target.value);
                    setPage(1);
                  }}
                  placeholder={`Buscar ${meta.plural} por nombre…`}
                  aria-label={`Buscar ${meta.plural}`}
                  className="h-10 w-full rounded-xl border border-[#D9ECFA] bg-white pl-9 pr-9 text-sm text-[#102F4B] outline-none transition-all placeholder:text-[#8AA0B3] focus:border-[#246FC1] focus:ring-2 focus:ring-[#4F9FF0]/25"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput("");
                      setPage(1);
                    }}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#6C8398] hover:bg-[#EEF6FC] hover:text-[#102F4B]"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              <div className="w-full sm:w-[190px]">
                <SearchableSelect
                  options={STATUS_FILTER_OPTIONS}
                  value={activeFilter}
                  onChange={(value) => {
                    setActiveFilter(value);
                    setPage(1);
                  }}
                  placeholder="Todos los estados"
                  searchPlaceholder="Filtrar por estado…"
                  ariaLabel="Filtrar por estado"
                />
              </div>
            </div>
            <p className="text-xs font-medium text-[#6C8398]" role="status">
              {fetching ? (
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 size={13} className="animate-spin" /> Actualizando…
                </span>
              ) : (
                `${total} ${total === 1 ? "registro" : "registros"}${filtered ? " con los filtros actuales" : ""}`
              )}
            </p>
          </div>

          <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white shadow-[0_1px_3px_rgba(16,47,75,0.04)]">
            <div className="flex items-center justify-between gap-3 border-b border-[#EEF6FC] px-5 py-4">
              <div>
                <h2 className="text-sm font-extrabold text-[#102F4B]">{meta.label}</h2>
                <p className="mt-0.5 text-xs text-[#6C8398]">{meta.description}</p>
              </div>
            </div>

            {listQuery.isLoading ? (
              <div className="space-y-3 p-5" role="status" aria-label="Cargando registros">
                {Array.from({ length: 5 }).map((_, index) => (
                  <div key={index} className="flex items-center gap-3">
                    <div className="h-9 w-9 animate-pulse rounded-xl bg-[#EEF6FC]" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-1/3 animate-pulse rounded bg-[#EEF6FC]" />
                      <div className="h-2.5 w-1/2 animate-pulse rounded bg-[#F4F9FD]" />
                    </div>
                    <div className="h-6 w-16 animate-pulse rounded-full bg-[#F4F9FD]" />
                  </div>
                ))}
              </div>
            ) : listQuery.isError ? (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-6 text-sm text-[#9B2C3F]">
                <span className="flex items-center gap-2">
                  <AlertTriangle size={17} /> No fue posible cargar esta sección.
                </span>
                <button type="button" onClick={() => listQuery.refetch()} className="font-bold underline">
                  Reintentar
                </button>
              </div>
            ) : rows.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#F1F8FF] text-[#246FC1]">
                  {filtered ? <SearchX size={24} /> : <meta.icon size={24} />}
                </span>
                <h3 className="mt-3 text-sm font-extrabold text-[#102F4B]">
                  {filtered ? "No encontramos resultados" : meta.emptyTitle}
                </h3>
                <p className="mx-auto mt-1 max-w-md text-xs leading-snug text-[#6C8398]">
                  {filtered
                    ? "Prueba con otro término de búsqueda o cambia el filtro de estado."
                    : meta.emptyDescription}
                </p>
                {filtered ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput("");
                      setActiveFilter("");
                      setPage(1);
                    }}
                    className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 text-xs font-bold text-[#246FC1] hover:bg-[#F1F8FF]"
                  >
                    <X size={14} /> Limpiar filtros
                  </button>
                ) : canManage ? (
                  <button
                    type="button"
                    onClick={openCreate}
                    className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#246FC1] px-3 text-xs font-bold text-white hover:bg-[#1F5FA8]"
                  >
                    <Plus size={14} /> {meta.createLabel}
                  </button>
                ) : null}
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className="bg-[#F8FCFF] text-[11px] uppercase tracking-wide text-[#6C8398]">
                      <tr>
                        <th scope="col" className="px-5 py-3 font-bold">
                          {section === "units" ? "Unidad" : "Nombre"}
                        </th>
                        <th scope="col" className="px-5 py-3 font-bold">
                          Detalle
                        </th>
                        <th scope="col" className="px-5 py-3 font-bold">
                          Estado
                        </th>
                        <th scope="col" className="px-5 py-3 text-right font-bold">
                          Acciones
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F8FF]">
                      {rows.map((row) => {
                          const Icon = meta.icon;
                          return (
                            <tr key={row.id} className="transition-colors hover:bg-[#FBFDFF]">
                              <th scope="row" className="px-5 py-3.5 text-left font-normal">
                                <div className="flex items-center gap-3">
                                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F1F8FF] text-[#246FC1]">
                                    <Icon size={16} />
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="truncate text-sm font-bold text-[#102F4B]">{rowName(row)}</span>
                                      {row.is_default && (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-[#CFE3F7] bg-[#EEF6FF] px-2 py-0.5 text-[10px] font-extrabold text-[#246FC1]">
                                          <Star size={10} /> Predeterminado
                                        </span>
                                      )}
                                    </div>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#6C8398]">
                                      {row.code && (
                                        <span className="rounded-md bg-[#F4F9FD] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#526E85]">
                                          {row.code}
                                        </span>
                                      )}
                                      {row.warehouse_name && <span>{row.warehouse_name}</span>}
                                      {section === "categories" && row.children_count ? (
                                        <span>
                                          {row.children_count} subcategoría{row.children_count === 1 ? "" : "s"}
                                        </span>
                                      ) : null}
                                    </div>
                                  </div>
                                </div>
                              </th>
                              <td className="max-w-[360px] px-5 py-3.5 text-xs text-[#526E85]">
                                <span className="line-clamp-2">{rowDetail(row)}</span>
                              </td>
                              <td className="px-5 py-3.5">
                                <StatusPill active={row.is_active} />
                              </td>
                              <td className="px-5 py-3.5">
                                <div className="flex items-center justify-end gap-1">
                                  {canManage ? (
                                    <>
                                      <IconAction label="Editar" icon={<Pencil size={15} />} onClick={() => openEdit(row)} />
                                      {section === "warehouses" || section === "locations" || section === "units" ? (
                                        row.is_active && !row.is_default ? (
                                          <IconAction
                                            label="Marcar como predeterminado"
                                            icon={<Star size={15} />}
                                            tone="amber"
                                            onClick={() => setConfirm({ row, action: "default" })}
                                          />
                                        ) : null
                                      ) : null}
                                      <IconAction
                                        label={row.is_active ? "Desactivar" : "Activar"}
                                        icon={row.is_active ? <PowerOff size={15} /> : <Power size={15} />}
                                        tone={row.is_active ? "red" : "amber"}
                                        onClick={() => requestToggle(row)}
                                        disabled={action.isPending}
                                      />
                                    </>
                                  ) : (
                                    <span className="text-[11px] text-[#8AA0B3]">Solo lectura</span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>

                <div className="divide-y divide-[#F1F8FF] md:hidden">
                  {rows.map((row) => {
                    const Icon = meta.icon;
                    return (
                      <article key={row.id} className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-start gap-2.5">
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F1F8FF] text-[#246FC1]">
                              <Icon size={16} />
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="truncate text-sm font-bold text-[#102F4B]">{rowName(row)}</p>
                                {row.is_default && (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-[#CFE3F7] bg-[#EEF6FF] px-1.5 py-0.5 text-[10px] font-extrabold text-[#246FC1]">
                                    <Star size={9} /> Predeterminado
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 line-clamp-2 text-[11px] text-[#6C8398]">{rowDetail(row)}</p>
                            </div>
                          </div>
                          <StatusPill active={row.is_active} />
                        </div>
                        {canManage && (
                          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#F1F8FF] pt-3">
                            <button
                              type="button"
                              onClick={() => openEdit(row)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#D9ECFA] bg-white px-2.5 text-[11px] font-bold text-[#246FC1]"
                            >
                              <Pencil size={13} /> Editar
                            </button>
                            {(section === "warehouses" || section === "locations" || section === "units") &&
                              row.is_active &&
                              !row.is_default && (
                                <button
                                  type="button"
                                  onClick={() => setConfirm({ row, action: "default" })}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#F0D9A8] bg-[#FFF8E8] px-2.5 text-[11px] font-bold text-[#8A5A12]"
                                >
                                  <Star size={13} /> Predeterminar
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={() => requestToggle(row)}
                              disabled={action.isPending}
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
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>

                {total > PAGE_SIZE && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF6FC] px-5 py-3">
                    <p className="text-xs text-[#6C8398]">
                      Mostrando {from}–{to} de {total}
                    </p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPage((current) => Math.max(1, current - 1))}
                        disabled={!listing?.previous || listQuery.isFetching}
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
                        disabled={!listing?.next || listQuery.isFetching}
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
        </>
      )}

      {isSettings && (
        <section className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF6FC] px-5 py-4">
            <div>
              <h2 className="text-sm font-extrabold text-[#102F4B]">Preferencias actuales</h2>
              <p className="mt-0.5 text-xs text-[#6C8398]">{meta.description}</p>
            </div>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold",
                settings?.initialized_at
                  ? "border-[#B9E6D6] bg-[#ECFAF4] text-[#178C68]"
                  : "border-[#F0D9A8] bg-[#FFF8E8] text-[#8A5A12]"
              )}
            >
              {settings?.initialized_at ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
              {settings?.initialized_at ? "Configuración completa" : "Inicialización pendiente"}
            </span>
          </div>

          {settingsQuery.isLoading ? (
            <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Cargando preferencias">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="space-y-2">
                  <div className="h-2.5 w-24 animate-pulse rounded bg-[#EEF6FC]" />
                  <div className="h-4 w-36 animate-pulse rounded bg-[#F4F9FD]" />
                </div>
              ))}
            </div>
          ) : settings ? (
            <div className="space-y-5 p-5">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ["Método de costeo", "Promedio ponderado móvil"],
                  ["Inventario negativo", settings.allow_negative_stock ? "Permitido" : "No permitido"],
                  ["Generación automática de SKU", settings.auto_generate_sku ? "Activada" : "Desactivada"],
                  ["Prefijo SKU", settings.sku_prefix || "—"],
                  ["Próximo número", String(settings.sku_next_number ?? "—")],
                  ["Umbral de inventario bajo", settings.default_low_stock_threshold || "—"],
                  ["Almacén predeterminado", settings.default_warehouse_name || "Sin configurar"],
                  ["Unidad predeterminada", settings.default_unit_name || "Sin configurar"],
                  ["Estándar de identificación", settings.default_identification_standard_name || "Sin configurar"],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-[#EAF3FB] bg-[#FBFDFF] p-3.5">
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#6C8398]">{label}</dt>
                    <dd className="mt-1 text-sm font-bold text-[#102F4B]">{value}</dd>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#EAF3FB] bg-[#FBFDFF] p-3 text-xs text-[#526E85]">
                <ShieldCheck size={15} className="text-[#246FC1]" />
                Las preferencias pertenecen únicamente a <strong className="font-bold text-[#102F4B]">{company?.legal_name}</strong>.
                {settings.updated_at && (
                  <span className="text-[#8AA0B3]">
                    · Actualizadas el {new Date(settings.updated_at).toLocaleString("es-CO")}
                  </span>
                )}
              </div>
            </div>
          ) : null}
        </section>
      )}

      {form && form.section === section && (
        <InventoryForm
          key={`${form.section}-${"id" in (form.record || {}) ? (form.record as any).id ?? "settings" : "new"}`}
          companyId={companyId as string}
          section={form.section}
          record={form.record}
          onClose={() => setForm(null)}
          onSaved={() => {
            if (form.section === "settings") {
              settingsQuery.refetch();
            } else {
              setPage(1);
              listQuery.refetch();
            }
          }}
        />
      )}

      <Modal
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        size="sm"
        busy={action.isPending}
        title={confirm?.action === "default" ? "Cambiar predeterminado" : "Desactivar registro"}
        description={
          confirm
            ? confirm.action === "default"
              ? `Se usará como predeterminado para la empresa activa.`
              : "El registro dejará de estar disponible, pero no se eliminará."
            : undefined
        }
        icon={
          confirm?.action === "default" ? (
            <Star size={19} className="text-[#8A5A12]" />
          ) : (
            <PowerOff size={19} className="text-[#B23A48]" />
          )
        }
        footer={
          <>
            <p className="text-[11px] text-[#6C8398]">
              {confirm ? rowName(confirm.row) : ""}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirm(null)}
                disabled={action.isPending}
                className="h-9 rounded-xl border border-[#D9ECFA] bg-white px-3 text-xs font-semibold text-[#39566F] hover:bg-[#F1F8FF] disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!confirm) return;
                  action.mutate({
                    row: confirm.row,
                    verb: confirm.action === "default" ? "set-default" : "toggle-active",
                  });
                }}
                disabled={action.isPending}
                className={cn(
                  "inline-flex h-9 items-center gap-2 rounded-xl px-3 text-xs font-bold text-white disabled:opacity-50",
                  confirm?.action === "default" ? "bg-[#8A5A12] hover:bg-[#744A0E]" : "bg-[#B23A48] hover:bg-[#9B2C3F]"
                )}
              >
                {action.isPending && <Loader2 size={13} className="animate-spin" />}
                {confirm?.action === "default" ? "Marcar predeterminado" : "Sí, desactivar"}
              </button>
            </div>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-[#39566F]">
          {confirm?.action === "default"
            ? `El registro «${confirm ? rowName(confirm.row) : ""}» pasará a ser el predeterminado de esta empresa. El predeterminado anterior se conservará como secundario.`
            : `El registro «${confirm ? rowName(confirm.row) : ""}» dejará de estar disponible para nuevas operaciones. Podrás reactivarlo más adelante.`}
        </p>
      </Modal>
    </div>
  );
}
