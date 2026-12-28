import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Lock,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import apiClient from "@/api/client";
import { Modal } from "@/components/ui/Modal";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/SearchableSelect";
import { cn } from "@/lib/utils";
import { loadInventoryPages } from "./inventoryPagination";
import {
  ATTRIBUTE_TYPES,
  LOCATION_TYPES,
  SECTION_META,
  WAREHOUSE_TYPES,
  type AttributeValue,
  type InventoryCatalogs,
  type InventoryPage,
  type InventoryRecord,
  type InventorySection,
  type InventorySettingsRecord,
} from "./inventoryMeta";
import { inventoryToast } from "./inventoryToast";
import { useInventoryAvailability, type AvailabilityState } from "./useInventoryAvailability";
import {
  attributeCodeError,
  attributeCodeFromName,
  attributeValuesError,
  codeError,
  inventoryApiError,
  isHexColor,
  lowStockThresholdError,
  nameError,
  normalizeInventoryCode,
  prepareAttributeValues,
  skuPrefixError,
} from "./inventoryValidation";

type RecordType = InventoryRecord | InventorySettingsRecord;

interface InventoryFormProps {
  companyId: string;
  section: InventorySection;
  record: RecordType | null;
  onClose: () => void;
  onSaved?: () => void;
}

const INPUT =
  "h-10 w-full rounded-xl border bg-white px-3 text-sm text-[#102F4B] outline-none transition-all placeholder:text-[#8AA0B3] focus:border-[#246FC1] focus:ring-2 focus:ring-[#4F9FF0]/25";
const INPUT_OK = "border-[#D9ECFA] hover:border-[#B6D8F4]";
const INPUT_ERROR = "border-[#E3A6AE] ring-2 ring-[#C94455]/15";

function FormSection({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-[#EAF3FB] bg-white p-4 shadow-[0_1px_2px_rgba(16,47,75,0.03)] sm:p-5">
      <div className="mb-4 flex items-start gap-2.5">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#EEF6FF] text-[#246FC1]">
          {icon}
        </span>
        <div>
          <h3 className="text-sm font-extrabold text-[#102F4B]">{title}</h3>
          {description && <p className="mt-0.5 text-xs leading-snug text-[#6C8398]">{description}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  htmlFor,
  required = false,
  hint,
  error,
  counter,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  counter?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="text-xs font-bold text-[#39566F]">
          {label}
          {required && <span className="ml-0.5 text-[#C94455]">*</span>}
        </label>
        {counter && <span className="text-[10px] font-medium text-[#8AA0B3]">{counter}</span>}
      </div>
      {children}
      {error ? (
        <p id={htmlFor ? `${htmlFor}-error` : undefined} role="alert" className="flex items-start gap-1 text-xs font-medium text-[#B23A48]">
          <AlertCircle size={13} className="mt-0.5 shrink-0" />
          {error}
        </p>
      ) : hint ? (
        <p className="text-[11px] leading-snug text-[#6C8398]">{hint}</p>
      ) : null}
    </div>
  );
}

function AvailabilityHint({ state }: { state: AvailabilityState }) {
  if (state.status === "idle") return null;
  if (state.status === "checking") {
    return (
      <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#526E85]" role="status">
        <Loader2 size={12} className="animate-spin" /> Verificando disponibilidad…
      </p>
    );
  }
  if (state.status === "available") {
    return (
      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#178C68]" role="status">
        <CheckCircle2 size={12} /> Disponible
      </p>
    );
  }
  if (state.status === "taken") {
    return (
      <p className="flex items-start gap-1.5 text-[11px] font-semibold text-[#B23A48]" role="alert">
        <AlertCircle size={12} className="mt-0.5 shrink-0" /> {state.message || "Este valor ya está en uso."}
      </p>
    );
  }
  return (
    <p className="flex items-start gap-1.5 text-[11px] font-medium text-[#8A5A12]" role="status">
      <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {state.message || "No se pudo verificar; se validará al guardar."}
    </p>
  );
}

function TextInput({
  id,
  value,
  onChange,
  onBlur,
  placeholder,
  maxLength,
  type = "text",
  inputMode,
  invalid = false,
  disabled = false,
  availability,
  autoFocus = false,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  maxLength?: number;
  type?: string;
  inputMode?: "text" | "numeric" | "decimal";
  invalid?: boolean;
  disabled?: boolean;
  availability?: AvailabilityState;
  autoFocus?: boolean;
  describedBy?: string;
}) {
  const status = availability?.status;
  const showIcon = status === "checking" || status === "available" || status === "taken";
  return (
    <div className="relative">
      <input
        id={id}
        name={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        maxLength={maxLength}
        inputMode={inputMode}
        disabled={disabled}
        autoFocus={autoFocus}
        aria-invalid={invalid || status === "taken" || undefined}
        aria-describedby={describedBy}
        className={cn(
          INPUT,
          invalid || status === "taken" ? INPUT_ERROR : INPUT_OK,
          showIcon && "pr-9",
          disabled && "cursor-not-allowed bg-[#F8FCFF] text-[#8AA0B3]"
        )}
      />
      {showIcon && (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
          {status === "checking" && <Loader2 size={15} className="animate-spin text-[#6C8398]" />}
          {status === "available" && <CheckCircle2 size={15} className="text-[#178C68]" />}
          {status === "taken" && <AlertCircle size={15} className="text-[#B23A48]" />}
        </span>
      )}
    </div>
  );
}

function Switch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  compact = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        title={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-2 h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1] disabled:opacity-50",
          checked ? "bg-[#246FC1]" : "bg-[#CBDDEB]"
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform",
            checked ? "translate-x-[22px]" : "translate-x-0.5"
          )}
        />
      </button>
    );
  }
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-[#EAF3FB] bg-[#FBFDFF] px-3.5 py-3">
      <div className="min-w-0">
        <p className="text-xs font-bold text-[#102F4B]">{label}</p>
        {description && <p className="mt-0.5 text-[11px] leading-snug text-[#6C8398]">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1] disabled:opacity-50",
          checked ? "bg-[#246FC1]" : "bg-[#CBDDEB]"
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform",
            checked ? "translate-x-[22px]" : "translate-x-0.5"
          )}
        />
      </button>
    </div>
  );
}

export function InventoryForm({ companyId, section, record, onClose, onSaved }: InventoryFormProps) {
  const meta = SECTION_META[section];
  const settingsRecord = section === "settings" ? (record as InventorySettingsRecord | null) : null;
  const row = section === "settings" ? null : (record as InventoryRecord | null);
  const editing = Boolean(record);
  const queryClient = useQueryClient();

  const [name, setName] = useState(row?.name || "");
  const [code, setCode] = useState(row?.code || "");
  const [description, setDescription] = useState(row?.description || "");
  const [parentId, setParentId] = useState(String(row?.parent ?? ""));
  const [sortOrder, setSortOrder] = useState(String(row?.sort_order ?? 0));
  const [warehouseType, setWarehouseType] = useState(row?.warehouse_type || "warehouse");
  const [address, setAddress] = useState(row?.address || "");
  const [cityName, setCityName] = useState(row?.city_name || "");
  const [phone, setPhone] = useState(row?.phone || "");
  const [managerName, setManagerName] = useState(row?.manager_name || "");
  const [warehouseId, setWarehouseId] = useState(String(row?.warehouse || ""));
  const [locationType, setLocationType] = useState(row?.location_type || "storage");
  const [isSellable, setIsSellable] = useState(row?.is_sellable ?? true);
  const [attributeType, setAttributeType] = useState(row?.attribute_type || "select");
  const [values, setValues] = useState<AttributeValue[]>(
    row?.values?.length ? row.values.map((value) => ({ ...value })) : [{ value: "", color_hex: "", is_active: true }]
  );
  const [matiasUnitId, setMatiasUnitId] = useState(row?.matias_unit_id || "");
  const [alias, setAlias] = useState(row?.alias || "");

  const [allowNegativeStock, setAllowNegativeStock] = useState(settingsRecord?.allow_negative_stock ?? false);
  const [autoGenerateSku, setAutoGenerateSku] = useState(settingsRecord?.auto_generate_sku ?? true);
  const [skuPrefix, setSkuPrefix] = useState(settingsRecord?.sku_prefix || "PRD");
  const [lowStockThreshold, setLowStockThreshold] = useState(settingsRecord?.default_low_stock_threshold || "5.000");
  const [defaultWarehouse, setDefaultWarehouse] = useState(
    settingsRecord?.default_warehouse ? String(settingsRecord.default_warehouse) : ""
  );
  const [defaultUnit, setDefaultUnit] = useState(
    settingsRecord?.default_unit ? String(settingsRecord.default_unit) : ""
  );
  const [identificationStandard, setIdentificationStandard] = useState(
    settingsRecord?.default_identification_standard_id || ""
  );

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [serverError, setServerError] = useState("");

  const relationResources = useMemo(() => {
    if (section === "categories") return ["categories"];
    if (section === "locations") return ["warehouses", "locations"];
    if (section === "settings") return ["warehouses", "units"];
    if (section === "units" && !editing) return ["units"];
    return [];
  }, [section, editing]);

  const related = useQuery({
    queryKey: ["inventory-form-related", companyId, section],
    enabled: relationResources.length > 0,
    queryFn: async (): Promise<Record<string, InventoryRecord[]>> => {
      const entries = await Promise.all(
        relationResources.map(async (resource) => [
          resource,
          await loadInventoryPages(async (page) =>
            (
              await apiClient.get<InventoryPage<InventoryRecord>>(`/inventory/${resource}/`, {
                params: { company_id: companyId, page, page_size: 100 },
              })
            ).data
          ),
        ])
      );
      return Object.fromEntries(entries);
    },
    retry: false,
  });

  const catalogs = useQuery({
    queryKey: ["inventory-catalogs", companyId],
    enabled: section === "units" || section === "settings",
    queryFn: async () =>
      (await apiClient.get<InventoryCatalogs>("/inventory/catalogs/", { params: { company_id: companyId } })).data,
    retry: false,
  });

  const effectiveAttributeCode = code.trim().length
    ? attributeCodeFromName(code)
    : attributeCodeFromName(name);

  const availabilityValue =
    section === "categories" || section === "brands" ? name : section === "attributes" ? effectiveAttributeCode : code;

  const availabilityEnabled =
    section === "categories" || section === "brands"
      ? nameError(name) === null
      : section === "warehouses"
      ? Boolean(normalizeInventoryCode(code, "warehouse")) && codeError(code, "warehouse") === null
      : section === "locations"
      ? Boolean(warehouseId) && Boolean(normalizeInventoryCode(code, "location")) && codeError(code, "location", true) === null
      : section === "attributes"
      ? Boolean(effectiveAttributeCode) && attributeCodeError(effectiveAttributeCode) === null
      : false;

  const availability = useInventoryAvailability({
    companyId,
    resource:
      section === "units" || section === "settings"
        ? null
        : section,
    field: section === "categories" || section === "brands" ? "name" : "code",
    value: availabilityValue,
    enabled: availabilityEnabled,
    exclude: row?.id,
    parent: section === "categories" ? parentId : undefined,
    warehouse: section === "locations" ? warehouseId : undefined,
  });

  const clientErrors = useMemo<Record<string, string | null>>(() => {
    const errors: Record<string, string | null> = {};
    if (section === "categories") {
      errors.name = nameError(name);
      if (sortOrder === "" || !Number.isInteger(Number(sortOrder)) || Number(sortOrder) < 0) {
        errors.sort_order = "Ingresa un número entero mayor o igual a 0.";
      }
    } else if (section === "brands") {
      errors.name = nameError(name);
    } else if (section === "warehouses") {
      errors.name = nameError(name);
      errors.code = codeError(code, "warehouse");
    } else if (section === "locations") {
      errors.name = nameError(name);
      errors.code = codeError(code, "location", true);
      errors.warehouse = warehouseId ? null : "Selecciona el almacén de la ubicación.";
    } else if (section === "attributes") {
      errors.name = nameError(name, 80);
      errors.code = attributeCodeError(code);
      errors.values = attributeType === "text" ? null : attributeValuesError(values);
    } else if (section === "units") {
      if (!editing && !matiasUnitId) errors.matias_unit_id = "Selecciona una unidad del catálogo.";
    } else if (section === "settings") {
      errors.sku_prefix = skuPrefixError(skuPrefix);
      errors.default_low_stock_threshold = lowStockThresholdError(lowStockThreshold);
    }
    return errors;
  }, [section, name, code, sortOrder, warehouseId, values, matiasUnitId, editing, skuPrefix, lowStockThreshold, attributeType]);

  const availabilityBlocks = availabilityEnabled && (availability.status === "checking" || availability.status === "taken");
  const hasClientErrors = Object.values(clientErrors).some(Boolean);
  const canSubmit = !hasClientErrors && !availabilityBlocks && !related.isLoading;

  const showError = (field: string) => (touched[field] || submitAttempted ? clientErrors[field] : null);
  const markTouched = (field: string) => setTouched((previous) => ({ ...previous, [field]: true }));

  const categoryDescendants = useMemo(() => {
    const result = new Set<number>();
    if (section !== "categories" || !row?.id) return result;
    const items = related.data?.categories || [];
    result.add(row.id);
    let changed = true;
    while (changed) {
      changed = false;
      for (const item of items) {
        if (item.parent && result.has(item.parent) && !result.has(item.id)) {
          result.add(item.id);
          changed = true;
        }
      }
    }
    return result;
  }, [related.data, row?.id, section]);

  const empty = (label: string, sublabel?: string): SearchableSelectOption => ({ value: "", label, sublabel });

  const categoryOptions = useMemo<SearchableSelectOption[]>(() => {
    if (section !== "categories") return [];
    return [
      empty("Sin categoría padre", "Nivel raíz"),
      ...(related.data?.categories || [])
        .filter((item) => !categoryDescendants.has(item.id))
        .map((item) => ({
          value: String(item.id),
          label: item.path || item.name,
          sublabel: item.code ? `Código ${item.code}` : undefined,
          keywords: `${item.name} ${item.code || ""}`,
        })),
    ];
  }, [related.data, section, categoryDescendants]);

  const warehouseOptions = useMemo<SearchableSelectOption[]>(() => {
    return (related.data?.warehouses || [])
      .filter((item) => item.is_active)
      .map((item) => ({
        value: String(item.id),
        label: `${item.code} · ${item.name}`,
        sublabel: [item.city_name, item.address].filter(Boolean).join(" · ") || undefined,
        keywords: `${item.code} ${item.name} ${item.city_name || ""}`,
        group: "Almacenes activos",
      }));
  }, [related.data]);

  const locationParentOptions = useMemo<SearchableSelectOption[]>(() => {
    if (section !== "locations") return [];
    const filtered = (related.data?.locations || [])
      .filter((item) => item.is_active && String(item.warehouse) === warehouseId && item.id !== row?.id)
      .map((item) => ({
        value: String(item.id),
        label: item.path || `${item.warehouse_code || ""}/${item.code}`,
        sublabel: item.code ? `Código ${item.code}` : undefined,
        keywords: `${item.code} ${item.name}`,
        group: "Ubicaciones del almacén",
      }));
    return [empty("Sin ubicación padre", "Nivel raíz del almacén"), ...filtered];
  }, [related.data, section, warehouseId, row?.id]);

  const unitOptions = useMemo<SearchableSelectOption[]>(() => {
    if (section !== "settings") return [];
    return [
      empty("Sin predeterminar"),
      ...(related.data?.units || [])
        .filter((item) => item.is_active)
        .map((item) => ({
          value: String(item.id),
          label: item.alias || item.name,
          sublabel: item.code ? `Código ${item.code}` : undefined,
          keywords: `${item.name} ${item.alias || ""} ${item.code || ""}`,
        })),
    ].filter((option): option is SearchableSelectOption => Boolean(option));
  }, [related.data, section]);

  const defaultWarehouseOptions = useMemo<SearchableSelectOption[]>(() => {
    if (section !== "settings") return [];
    return [empty("Sin predeterminar"), ...warehouseOptions];
  }, [section, warehouseOptions]);

  const catalogUnitOptions = useMemo<SearchableSelectOption[]>(() => {
    if (section !== "units") return [];
    const used = new Set(
      (related.data?.units || []).map((item) => String(item.matias_unit_id || "")).filter(Boolean)
    );
    return (catalogs.data?.quantity_units || [])
      .map((item) => {
        const value = String(item.id ?? item.value ?? "");
        const unitName = String(item.name || item.description || item.label || item.code || value);
        const unitCode = String(item.code || item.abbreviation || "");
        return {
          value,
          label: unitName,
          sublabel: unitCode ? `Código ${unitCode}` : undefined,
          keywords: `${unitName} ${unitCode}`,
          group: "Catálogo oficial DIAN",
          disabled: !value || used.has(value),
        };
      })
      .filter((option) => !option.disabled);
  }, [catalogs.data, related.data, section]);

  const identificationOptions = useMemo<SearchableSelectOption[]>(() => {
    if (section !== "settings") return [];
    return [
      empty("Sin configurar"),
      ...(catalogs.data?.type_item_identifications || []).map((item) => {
        const value = String(item.id ?? item.value ?? "");
        const label = String(item.name || item.description || item.label || item.code || value);
        return { value, label, sublabel: item.code ? `Código ${item.code}` : undefined, keywords: label };
      }),
    ];
  }, [catalogs.data, section]);

  const availableCatalogUnits = catalogUnitOptions.length;

  const save = useMutation({
    mutationFn: async (payload: object) => {
      const endpoint =
        section === "settings"
          ? "/inventory/settings/"
          : `/inventory/${section}/${editing && row?.id ? `${row.id}/` : ""}`;
      const request = editing
        ? apiClient.patch(endpoint, payload, { params: { company_id: companyId } })
        : apiClient.post(endpoint, payload, { params: { company_id: companyId } });
      return (await request).data;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["inventory-configuration", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-form-related", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-initialization", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-catalogs", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-locations-pos", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["note-locations", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-stock", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["stock-location-balances", companyId] }),
      ]);
      const display = section === "settings" ? "Preferencias de inventario" : name.trim() || alias.trim() || meta.label;
      inventoryToast.success(editing ? "Cambios guardados" : "Registro creado", `${meta.label} · ${display}`);
      onSaved?.();
      onClose();
    },
    onError: (error: any) => {
      const message = inventoryApiError(error?.response?.data) || "No se pudieron guardar los cambios. Intenta de nuevo.";
      setServerError(message);
      inventoryToast.error("No se pudo guardar", message);
    },
  });

  useEffect(() => {
    setServerError("");
  }, [name, code, skuPrefix, lowStockThreshold]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitAttempted(true);
    const firstError = Object.values(clientErrors).find(Boolean);
    if (firstError) {
      inventoryToast.warning("Revisa los campos", firstError);
      return;
    }
    if (availabilityBlocks) {
      inventoryToast.warning(
        "Verificación en curso",
        availability.status === "taken"
          ? availability.message || "El valor ya está en uso."
          : "Espera un momento mientras verificamos la disponibilidad."
      );
      return;
    }
    let payload: Record<string, unknown> = {};
    if (section === "categories") {
      payload = {
        name: name.trim(),
        code: code.trim(),
        description: description.trim(),
        parent: parentId ? Number(parentId) : null,
        sort_order: Number(sortOrder || 0),
      };
    } else if (section === "brands") {
      payload = { name: name.trim(), description: description.trim() };
    } else if (section === "warehouses") {
      payload = {
        code: normalizeInventoryCode(code, "warehouse"),
        name: name.trim(),
        warehouse_type: warehouseType,
        address: address.trim(),
        city_name: cityName.trim(),
        phone: phone.trim(),
        manager_name: managerName.trim(),
      };
    } else if (section === "locations") {
      payload = {
        warehouse: Number(warehouseId),
        parent: parentId ? Number(parentId) : null,
        code: normalizeInventoryCode(code, "location"),
        name: name.trim(),
        location_type: locationType,
        is_sellable: isSellable,
      };
    } else if (section === "attributes") {
      payload = {
        name: name.trim(),
        code: effectiveAttributeCode,
        attribute_type: attributeType,
        values:
          attributeType === "text"
            ? []
            : prepareAttributeValues(values).map((value) =>
                attributeType === "color" ? value : { ...value, color_hex: "" }
              ),
      };
    } else if (section === "units") {
      payload = editing ? { alias: alias.trim() } : { matias_unit_id: matiasUnitId, alias: alias.trim() };
    } else {
      payload = {
        allow_negative_stock: allowNegativeStock,
        auto_generate_sku: autoGenerateSku,
        sku_prefix: skuPrefix.trim().toUpperCase(),
        default_low_stock_threshold: lowStockThreshold,
        default_warehouse: defaultWarehouse ? Number(defaultWarehouse) : null,
        default_unit: defaultUnit ? Number(defaultUnit) : null,
        default_identification_standard_id: identificationStandard,
      };
    }
    save.mutate(payload);
  };

  const title =
    section === "settings"
      ? "Preferencias de inventario"
      : editing
      ? `Editar ${meta.singular}`
      : meta.createLabel;
  const modalDescription =
    section === "settings"
      ? "Define cómo opera el inventario y qué valores se usan por defecto."
      : editing
      ? `Actualiza la información de ${meta.singular} en la empresa activa.`
      : `Completa la información de ${meta.singular} para la empresa activa.`;

  const footer = (
    <>
      <p className="text-[11px] text-[#6C8398]">
        <span className="text-[#C94455]">*</span> Campos obligatorios · Los cambios se aplican a la empresa activa.
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={save.isPending}
          className="h-10 rounded-xl border border-[#D9ECFA] bg-white px-4 text-sm font-semibold text-[#39566F] transition-colors hover:bg-[#F1F8FF] disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="submit"
          form="inventory-form"
          disabled={!canSubmit || save.isPending}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#246FC1] px-4 text-sm font-bold text-white shadow-[0_6px_16px_rgba(36,111,193,0.22)] transition-all hover:bg-[#1F5FA8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {save.isPending && <Loader2 size={15} className="animate-spin" />}
          {save.isPending ? "Guardando…" : editing ? "Guardar cambios" : "Crear registro"}
        </button>
      </div>
    </>
  );

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      description={modalDescription}
      icon={<meta.icon size={20} />}
      footer={footer}
      size={section === "settings" || section === "locations" || section === "attributes" ? "lg" : "md"}
      busy={save.isPending}
      bodyClassName="bg-[#F8FCFF]"
    >
      <form id="inventory-form" onSubmit={submit} className="space-y-4" noValidate>
        {related.isError && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-[#F2C9D0] bg-[#FFF6F7] p-3 text-xs text-[#9B2C3F]" role="alert">
            <span className="flex items-start gap-2">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" /> No se pudieron cargar las opciones relacionadas.
            </span>
            <button type="button" onClick={() => related.refetch()} className="font-bold underline">
              Reintentar
            </button>
          </div>
        )}

        {section === "categories" && (
          <FormSection icon={<meta.icon size={16} />} title="Identificación" description="El nombre debe ser único dentro del mismo nivel.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nombre" htmlFor="name" required error={showError("name")} counter={`${name.length}/120`}>
                <TextInput
                  id="name"
                  value={name}
                  onChange={setName}
                  onBlur={() => markTouched("name")}
                  placeholder="Ej. Aseo y limpieza"
                  maxLength={120}
                  invalid={Boolean(showError("name"))}
                  availability={availability}
                  describedBy="name-availability"
                />
                <div id="name-availability" className="mt-1 min-h-[16px]">
                  <AvailabilityHint state={availability} />
                </div>
              </Field>
              <Field label="Código" htmlFor="code" hint="Opcional. Se usa para identificar la categoría internamente." counter={`${code.length}/40`}>
                <TextInput id="code" value={code} onChange={setCode} placeholder="Ej. ASEO" maxLength={40} />
              </Field>
              <Field label="Categoría padre" htmlFor="parent" hint="Déjala vacía para crear una categoría raíz.">
                <SearchableSelect
                  id="parent"
                  options={categoryOptions}
                  value={parentId}
                  onChange={setParentId}
                  placeholder="Sin categoría padre"
                  searchPlaceholder="Buscar categoría…"
                  emptyText="No hay categorías coincidentes"
                  loading={related.isLoading}
                  clearable={Boolean(parentId)}
                />
              </Field>
              <Field label="Orden" htmlFor="sort_order" required error={showError("sort_order")} hint="Menor número aparece primero.">
                <TextInput
                  id="sort_order"
                  type="number"
                  inputMode="numeric"
                  value={sortOrder}
                  onChange={setSortOrder}
                  onBlur={() => markTouched("sort_order")}
                  invalid={Boolean(showError("sort_order"))}
                />
              </Field>
            </div>
            <div className="mt-4">
              <Field label="Descripción" htmlFor="description" hint="Opcional." counter={`${description.length}/255`}>
                <textarea
                  id="description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={255}
                  rows={2}
                  placeholder="Describe brevemente esta categoría"
                  className={cn(INPUT, INPUT_OK, "h-auto min-h-[72px] resize-y py-2")}
                />
              </Field>
            </div>
          </FormSection>
        )}

        {section === "brands" && (
          <FormSection icon={<meta.icon size={16} />} title="Datos de la marca" description="El nombre debe ser único en la empresa.">
            <div className="space-y-4">
              <Field label="Nombre" htmlFor="name" required error={showError("name")} counter={`${name.length}/120`}>
                <TextInput
                  id="name"
                  value={name}
                  onChange={setName}
                  onBlur={() => markTouched("name")}
                  placeholder="Ej. Marca Premium"
                  maxLength={120}
                  invalid={Boolean(showError("name"))}
                  availability={availability}
                  describedBy="brand-name-availability"
                />
                <div id="brand-name-availability" className="mt-1 min-h-[16px]">
                  <AvailabilityHint state={availability} />
                </div>
              </Field>
              <Field label="Descripción" htmlFor="description" hint="Opcional." counter={`${description.length}/255`}>
                <textarea
                  id="description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={255}
                  rows={3}
                  placeholder="Información adicional de la marca"
                  className={cn(INPUT, INPUT_OK, "h-auto min-h-[84px] resize-y py-2")}
                />
              </Field>
            </div>
          </FormSection>
        )}

        {section === "warehouses" && (
          <>
            <FormSection icon={<meta.icon size={16} />} title="Identificación del almacén">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Código"
                  htmlFor="code"
                  hint="Opcional: si lo dejas vacío se genera automáticamente."
                  error={showError("code")}
                  counter={`${code.length}/30`}
                >
                  <TextInput
                    id="code"
                    value={code}
                    onChange={setCode}
                    onBlur={() => {
                      setCode(normalizeInventoryCode(code, "warehouse"));
                      markTouched("code");
                    }}
                    placeholder="Ej. BOD-01"
                    maxLength={30}
                    invalid={Boolean(showError("code")) || availability.status === "taken"}
                    availability={availability}
                    describedBy="warehouse-code-availability"
                  />
                  <div id="warehouse-code-availability" className="mt-1 min-h-[16px]">
                    <AvailabilityHint state={availability} />
                  </div>
                </Field>
                <Field label="Nombre" htmlFor="name" required error={showError("name")} counter={`${name.length}/120`}>
                  <TextInput
                    id="name"
                    value={name}
                    onChange={setName}
                    onBlur={() => markTouched("name")}
                    placeholder="Ej. Bodega principal"
                    maxLength={120}
                    invalid={Boolean(showError("name"))}
                  />
                </Field>
                <Field label="Tipo de almacén" htmlFor="warehouse_type">
                  <SearchableSelect
                    id="warehouse_type"
                    options={WAREHOUSE_TYPES.map((item) => ({ value: item.value, label: item.label }))}
                    value={warehouseType}
                    onChange={setWarehouseType}
                    placeholder="Selecciona el tipo"
                    searchPlaceholder="Buscar tipo…"
                  />
                </Field>
                <Field label="Responsable" htmlFor="manager_name" hint="Opcional.">
                  <TextInput id="manager_name" value={managerName} onChange={setManagerName} placeholder="Nombre del responsable" maxLength={120} />
                </Field>
              </div>
            </FormSection>
            <FormSection icon={<meta.icon size={16} />} title="Ubicación física" description="Datos de contacto y dirección del almacén.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Dirección" htmlFor="address" hint="Opcional.">
                  <TextInput id="address" value={address} onChange={setAddress} placeholder="Calle 123 #45-67" maxLength={255} />
                </Field>
                <Field label="Ciudad" htmlFor="city_name" hint="Opcional.">
                  <TextInput id="city_name" value={cityName} onChange={setCityName} placeholder="Ej. Bogotá" maxLength={120} />
                </Field>
                <Field label="Teléfono" htmlFor="phone" hint="Opcional.">
                  <TextInput id="phone" value={phone} onChange={setPhone} placeholder="Ej. 601 123 4567" maxLength={50} inputMode="text" />
                </Field>
              </div>
            </FormSection>
          </>
        )}

        {section === "locations" && (
          <>
            <FormSection icon={<meta.icon size={16} />} title="Ubicación dentro del almacén">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Almacén" htmlFor="warehouse" required error={showError("warehouse")} hint={editing ? "El almacén no se puede cambiar al editar." : undefined}>
                  <SearchableSelect
                    id="warehouse"
                    options={warehouseOptions}
                    value={warehouseId}
                    onChange={(value) => {
                      setWarehouseId(value);
                      setParentId("");
                    }}
                    placeholder="Selecciona un almacén"
                    searchPlaceholder="Buscar almacén…"
                    emptyText="No hay almacenes activos"
                    loading={related.isLoading}
                    disabled={editing}
                    invalid={Boolean(showError("warehouse"))}
                  />
                </Field>
                <Field label="Ubicación padre" htmlFor="parent" hint="Opcional. Debe pertenecer al mismo almacén.">
                  <SearchableSelect
                    id="parent"
                    options={locationParentOptions}
                    value={parentId}
                    onChange={setParentId}
                    placeholder="Sin ubicación padre"
                    searchPlaceholder="Buscar ubicación…"
                    emptyText="No hay ubicaciones en este almacén"
                    loading={related.isLoading}
                    disabled={!warehouseId}
                    clearable={Boolean(parentId)}
                  />
                </Field>
                <Field label="Código" htmlFor="code" required error={showError("code")} counter={`${code.length}/40`}>
                  <TextInput
                    id="code"
                    value={code}
                    onChange={setCode}
                    onBlur={() => {
                      setCode(normalizeInventoryCode(code, "location"));
                      markTouched("code");
                    }}
                    placeholder="Ej. PAS-01-A"
                    maxLength={40}
                    invalid={Boolean(showError("code")) || availability.status === "taken"}
                    availability={availability}
                    describedBy="location-code-availability"
                  />
                  <div id="location-code-availability" className="mt-1 min-h-[16px]">
                    <AvailabilityHint state={availability} />
                  </div>
                </Field>
                <Field label="Nombre" htmlFor="name" required error={showError("name")} counter={`${name.length}/120`}>
                  <TextInput
                    id="name"
                    value={name}
                    onChange={setName}
                    onBlur={() => markTouched("name")}
                    placeholder="Ej. Pasillo 1 · Estante A"
                    maxLength={120}
                    invalid={Boolean(showError("name"))}
                  />
                </Field>
              </div>
            </FormSection>
            <FormSection icon={<meta.icon size={16} />} title="Operación">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Tipo de ubicación" htmlFor="location_type">
                  <SearchableSelect
                    id="location_type"
                    options={LOCATION_TYPES.map((item) => ({ value: item.value, label: item.label }))}
                    value={locationType}
                    onChange={setLocationType}
                    placeholder="Selecciona el tipo"
                    searchPlaceholder="Buscar tipo…"
                  />
                </Field>
                <Switch
                  checked={isSellable}
                  onChange={setIsSellable}
                  label="Disponible para venta"
                  description="Permite vender productos ubicados en esta posición."
                />
              </div>
            </FormSection>
          </>
        )}

        {section === "attributes" && (
          <>
            <FormSection icon={<meta.icon size={16} />} title="Definición del atributo" description="El código se usa para identificar el atributo en la API.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nombre" htmlFor="name" required error={showError("name")} counter={`${name.length}/80`}>
                  <TextInput
                    id="name"
                    value={name}
                    onChange={setName}
                    onBlur={() => markTouched("name")}
                    placeholder="Ej. Color"
                    maxLength={80}
                    invalid={Boolean(showError("name"))}
                  />
                </Field>
                <Field
                  label="Código"
                  htmlFor="code"
                  error={showError("code")}
                  hint={code.trim() ? undefined : `Se generará como «${attributeCodeFromName(name) || "…"}».`}
                  counter={`${code.length}/60`}
                >
                  <TextInput
                    id="code"
                    value={code}
                    onChange={setCode}
                    onBlur={() => {
                      setCode(attributeCodeFromName(code));
                      markTouched("code");
                    }}
                    placeholder="Ej. color"
                    maxLength={60}
                    invalid={Boolean(showError("code")) || availability.status === "taken"}
                    availability={availability}
                    describedBy="attribute-code-availability"
                  />
                  <div id="attribute-code-availability" className="mt-1 min-h-[16px]">
                    <AvailabilityHint state={availability} />
                  </div>
                </Field>
                <Field label="Tipo de atributo" htmlFor="attribute_type">
                  <SearchableSelect
                    id="attribute_type"
                    options={ATTRIBUTE_TYPES.map((item) => ({ value: item.value, label: item.label }))}
                    value={attributeType}
                    onChange={setAttributeType}
                    placeholder="Selecciona el tipo"
                    searchPlaceholder="Buscar tipo…"
                  />
                </Field>
              </div>
            </FormSection>

            {attributeType === "text" ? (
              <FormSection icon={<Sparkles size={16} />} title="Valores del atributo">
                <div className="flex items-start gap-2 rounded-xl border border-[#EAF3FB] bg-[#FBFDFF] p-3 text-xs text-[#526E85]">
                  <AlertCircle size={14} className="mt-0.5 shrink-0 text-[#6C8398]" />
                  Los atributos de texto libre no usan valores predefinidos: el usuario escribe el valor al crear el producto.
                </div>
              </FormSection>
            ) : (
            <FormSection
              icon={<Sparkles size={16} />}
              title="Valores del atributo"
              description={
                attributeType === "color"
                  ? "Cada valor puede incluir su color hexadecimal."
                  : "Los valores guardados se desactivan, no se eliminan."
              }
            >
              <div className="space-y-2.5">
                {values.map((value, index) => {
                  const rowInvalid = !String(value.value || "").trim();
                  const colorInvalid = Boolean(value.color_hex) && !isHexColor(value.color_hex || "");
                  const duplicate =
                    String(value.value || "").trim().length > 0 &&
                    values.some(
                      (other, otherIndex) =>
                        otherIndex < index &&
                        String(other.value || "").trim().toLowerCase() === String(value.value || "").trim().toLowerCase()
                    );
                  const invalid = rowInvalid || colorInvalid || duplicate;
                  return (
                    <div
                      key={value.id ?? `new-${index}`}
                      className={cn(
                        "rounded-xl border p-2.5 transition-colors",
                        invalid ? "border-[#E3A6AE] bg-[#FFF9FA]" : "border-[#EAF3FB] bg-[#FBFDFF]"
                      )}
                    >
                      <div className="flex flex-wrap items-start gap-2">
                        <div className="min-w-[160px] flex-1">
                          <input
                            value={value.value}
                            onChange={(event) =>
                              setValues((current) =>
                                current.map((item, itemIndex) =>
                                  itemIndex === index ? { ...item, value: event.target.value } : item
                                )
                              )
                            }
                            maxLength={80}
                            placeholder="Ej. Rojo"
                            aria-label={`Valor ${index + 1}`}
                            className={cn(INPUT, invalid ? INPUT_ERROR : INPUT_OK)}
                          />
                        </div>
                        {attributeType === "color" && (
                          <div className="flex min-w-[190px] flex-1 items-center gap-2">
                            <input
                              type="color"
                              value={isHexColor(value.color_hex || "") ? (value.color_hex as string) : "#1D5FA8"}
                              onChange={(event) =>
                                setValues((current) =>
                                  current.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, color_hex: event.target.value.toUpperCase() } : item
                                  )
                                )
                              }
                              aria-label={`Color del valor ${index + 1}`}
                              className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-[#D9ECFA] bg-white p-1"
                            />
                            <input
                              value={value.color_hex || ""}
                              onChange={(event) =>
                                setValues((current) =>
                                  current.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, color_hex: event.target.value } : item
                                  )
                                )
                              }
                              maxLength={7}
                              placeholder="#1D5FA8"
                              aria-label={`Código de color del valor ${index + 1}`}
                              className={cn(INPUT, colorInvalid ? INPUT_ERROR : INPUT_OK, "font-mono uppercase")}
                            />
                          </div>
                        )}
                        {attributeType === "color" && !value.color_hex && (
                          <p className="w-full text-[11px] text-[#8AA0B3]">El color es opcional.</p>
                        )}
                        <div className="flex items-center gap-1.5 pt-1">
                          <Switch
                            compact
                            checked={value.is_active !== false}
                            onChange={(next) =>
                              setValues((current) =>
                                current.map((item, itemIndex) =>
                                  itemIndex === index ? { ...item, is_active: next } : item
                                )
                              )
                            }
                            label={`Valor ${index + 1} activo`}
                          />
                          {!value.id && (
                            <button
                              type="button"
                              onClick={() => setValues((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                              aria-label="Eliminar valor"
                              title="Eliminar valor"
                              className="grid h-8 w-8 place-items-center rounded-lg text-[#8A5A12] transition-colors hover:bg-[#FFF3E0] hover:text-[#9B2C3F]"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                      {attributeType === "color" && colorInvalid && (
                        <p className="mt-1.5 text-[11px] font-medium text-[#B23A48]">
                          Usa un hexadecimal de 3 o 6 dígitos, por ejemplo #1D5FA8.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setValues((current) => [...current, { value: "", color_hex: "", is_active: true }])
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-dashed border-[#B6D8F4] bg-[#F8FCFF] px-3 text-xs font-bold text-[#246FC1] transition-colors hover:bg-[#EEF6FF]"
                >
                  <Plus size={14} /> Añadir valor
                </button>
                <span className="text-[11px] text-[#6C8398]">{values.length} valor(es)</span>
              </div>
              {showError("values") && (
                <p role="alert" className="mt-2 flex items-start gap-1.5 text-xs font-medium text-[#B23A48]">
                  <AlertCircle size={13} className="mt-0.5 shrink-0" /> {showError("values")}
                </p>
              )}
            </FormSection>
            )}
          </>
        )}

        {section === "units" && (
          <FormSection icon={<meta.icon size={16} />} title={editing ? "Unidad habilitada" : "Unidad del catálogo"} description="El código y el nombre provienen del catálogo oficial DIAN.">
            {editing ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#EAF3FB] bg-[#FBFDFF] p-3.5">
                  <p className="text-xs font-bold text-[#102B4B]">{row?.name}</p>
                  <p className="mt-0.5 text-[11px] text-[#6C8398]">
                    Código {row?.code || "—"} · MATIAS {row?.matias_unit_id || "—"}
                  </p>
                </div>
                <Field label="Alias" htmlFor="alias" hint="Opcional. Se muestra en lugar del nombre del catálogo.">
                  <TextInput id="alias" value={alias} onChange={setAlias} placeholder="Ej. Kilogramo" maxLength={80} />
                </Field>
              </div>
            ) : (
              <div className="space-y-4">
                <Field
                  label="Unidad de medida"
                  htmlFor="matias_unit_id"
                  required
                  error={showError("matias_unit_id")}
                  hint="Solo se muestran las unidades disponibles que aún no están habilitadas."
                >
                  <SearchableSelect
                    id="matias_unit_id"
                    options={catalogUnitOptions}
                    value={matiasUnitId}
                    onChange={setMatiasUnitId}
                    placeholder={catalogs.isLoading ? "Cargando catálogo…" : "Selecciona una unidad"}
                    searchPlaceholder="Buscar unidad…"
                    emptyText={
                      availableCatalogUnits === 0
                        ? "Todas las unidades del catálogo ya están habilitadas"
                        : "No hay unidades coincidentes"
                    }
                    loading={catalogs.isLoading}
                    invalid={Boolean(showError("matias_unit_id"))}
                  />
                </Field>
                <Field label="Alias" htmlFor="alias" hint="Opcional. Nombre corto para usar en la empresa.">
                  <TextInput id="alias" value={alias} onChange={setAlias} placeholder="Ej. Caja" maxLength={80} />
                </Field>
                {availableCatalogUnits === 0 && !catalogs.isLoading && (
                  <div className="flex items-start gap-2 rounded-xl border border-[#F0D9A8] bg-[#FFF8E8] p-3 text-xs text-[#8A5A12]">
                    <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                    Todas las unidades del catálogo oficial DIAN ya están habilitadas para esta empresa.
                  </div>
                )}
                {catalogs.isError && (
                  <div className="flex items-start justify-between gap-2 rounded-xl border border-[#F2C9D0] bg-[#FFF6F7] p-3 text-xs text-[#9B2C3F]" role="alert">
                    <span className="flex items-start gap-2">
                      <AlertTriangle size={15} className="mt-0.5 shrink-0" /> No se pudo cargar el catálogo de unidades.
                    </span>
                    <button type="button" onClick={() => catalogs.refetch()} className="font-bold underline">
                      Reintentar
                    </button>
                  </div>
                )}
              </div>
            )}
          </FormSection>
        )}

        {section === "settings" && (
          <>
            <FormSection icon={<meta.icon size={16} />} title="Reglas de operación" description="Definen cómo se comporta el inventario al vender y generar productos.">
              <div className="grid gap-3 sm:grid-cols-2">
                <Switch
                  checked={allowNegativeStock}
                  onChange={setAllowNegativeStock}
                  label="Permitir inventario negativo"
                  description="Permite vender sin existencias disponibles."
                />
                <Switch
                  checked={autoGenerateSku}
                  onChange={setAutoGenerateSku}
                  label="Generar SKU automáticamente"
                  description="Crea el código del producto con el prefijo configurado."
                />
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field
                  label="Prefijo SKU"
                  htmlFor="sku_prefix"
                  required
                  error={showError("sku_prefix")}
                  hint="De 2 a 10 letras o números."
                  counter={`${skuPrefix.length}/10`}
                >
                  <TextInput
                    id="sku_prefix"
                    value={skuPrefix}
                    onChange={(value) => setSkuPrefix(value.toUpperCase())}
                    onBlur={() => markTouched("sku_prefix")}
                    placeholder="PRD"
                    maxLength={10}
                    invalid={Boolean(showError("sku_prefix"))}
                  />
                </Field>
                <Field
                  label="Umbral de inventario bajo"
                  htmlFor="default_low_stock_threshold"
                  required
                  error={showError("default_low_stock_threshold")}
                  hint="Se usa para generar alertas de existencias."
                >
                  <TextInput
                    id="default_low_stock_threshold"
                    value={lowStockThreshold}
                    onChange={setLowStockThreshold}
                    onBlur={() => markTouched("default_low_stock_threshold")}
                    inputMode="decimal"
                    placeholder="5.000"
                    invalid={Boolean(showError("default_low_stock_threshold"))}
                  />
                </Field>
              </div>
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#EAF3FB] bg-[#FBFDFF] p-3 text-xs text-[#526E85]">
                <Lock size={14} className="mt-0.5 shrink-0 text-[#6C8398]" />
                Método de costeo: <strong className="font-bold text-[#102F4B]">Promedio ponderado móvil</strong>
                <span className="text-[#8AA0B3]">· definido por la arquitectura del inventario</span>
              </div>
            </FormSection>

            <FormSection icon={<meta.icon size={16} />} title="Valores predeterminados" description="Se aplican cuando un producto o movimiento no especifica otro valor.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Almacén predeterminado" htmlFor="default_warehouse" hint="Solo almacenes activos de la empresa.">
                  <SearchableSelect
                    id="default_warehouse"
                    options={defaultWarehouseOptions}
                    value={defaultWarehouse}
                    onChange={setDefaultWarehouse}
                    placeholder="Sin predeterminar"
                    searchPlaceholder="Buscar almacén…"
                    emptyText="No hay almacenes activos"
                    loading={related.isLoading}
                    clearable={Boolean(defaultWarehouse)}
                  />
                </Field>
                <Field label="Unidad predeterminada" htmlFor="default_unit" hint="Solo unidades activas de la empresa.">
                  <SearchableSelect
                    id="default_unit"
                    options={unitOptions}
                    value={defaultUnit}
                    onChange={setDefaultUnit}
                    placeholder="Sin predeterminar"
                    searchPlaceholder="Buscar unidad…"
                    emptyText="No hay unidades habilitadas"
                    loading={related.isLoading}
                    clearable={Boolean(defaultUnit)}
                  />
                </Field>
                <Field label="Estándar de identificación" htmlFor="default_identification_standard" hint="Se usa para identificar los ítems en facturación electrónica.">
                  <SearchableSelect
                    id="default_identification_standard"
                    options={identificationOptions}
                    value={identificationStandard}
                    onChange={setIdentificationStandard}
                    placeholder="Sin configurar"
                    searchPlaceholder="Buscar estándar…"
                    emptyText="No hay estándares en el catálogo"
                    loading={catalogs.isLoading}
                    clearable={Boolean(identificationStandard)}
                  />
                </Field>
                <div className="rounded-xl border border-[#EAF3FB] bg-[#FBFDFF] p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">Estado de la configuración</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-[#102F4B]">
                    {settingsRecord?.initialized_at ? (
                      <>
                        <CheckCircle2 size={14} className="text-[#178C68]" /> Inicialización completada
                      </>
                    ) : (
                      <>
                        <AlertTriangle size={14} className="text-[#8A5A12]" /> Inicialización incompleta
                      </>
                    )}
                  </p>
                  <p className="mt-1 text-[11px] text-[#6C8398]">
                    {settingsRecord?.initialized_at
                      ? `Última inicialización: ${new Date(settingsRecord.initialized_at).toLocaleString("es-CO")}`
                      : "Completa la inicialización para generar almacén y unidad predeterminados."}
                  </p>
                </div>
              </div>
            </FormSection>
          </>
        )}

        {serverError && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-[#F2C9D0] bg-[#FFF6F7] p-3 text-xs font-medium text-[#9B2C3F]">
            <AlertCircle size={15} className="mt-0.5 shrink-0" /> {serverError}
          </div>
        )}

        {related.isLoading && (
          <p role="status" className="flex items-center gap-2 text-xs text-[#526E85]">
            <Loader2 size={14} className="animate-spin" /> Cargando opciones relacionadas…
          </p>
        )}
      </form>
    </Modal>
  );
}
