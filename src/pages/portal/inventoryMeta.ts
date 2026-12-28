import { MapPin, Palette, Ruler, SlidersHorizontal, Tag, Tags, Warehouse, type LucideIcon } from "lucide-react";

export type InventorySection =
  | "categories"
  | "brands"
  | "warehouses"
  | "locations"
  | "attributes"
  | "units"
  | "settings";

export interface SectionMeta {
  id: InventorySection;
  label: string;
  singular: string;
  plural: string;
  createLabel: string;
  description: string;
  emptyTitle: string;
  emptyDescription: string;
  icon: LucideIcon;
}

export const SECTION_META: Record<InventorySection, SectionMeta> = {
  categories: {
    id: "categories",
    label: "Categorías",
    singular: "categoría",
    plural: "categorías",
    createLabel: "Nueva categoría",
    description: "Jerarquía para clasificar productos, con hasta cinco niveles.",
    emptyTitle: "Aún no hay categorías",
    emptyDescription: "Crea la primera categoría para organizar el catálogo de productos.",
    icon: Tags,
  },
  brands: {
    id: "brands",
    label: "Marcas",
    singular: "marca",
    plural: "marcas",
    createLabel: "Nueva marca",
    description: "Fabricantes o marcas comerciales asociadas a los productos.",
    emptyTitle: "Aún no hay marcas",
    emptyDescription: "Registra las marcas que usarás en tus productos.",
    icon: Tag,
  },
  warehouses: {
    id: "warehouses",
    label: "Almacenes",
    singular: "almacén",
    plural: "almacenes",
    createLabel: "Nuevo almacén",
    description: "Bodegas, tiendas y centros de distribución de la empresa.",
    emptyTitle: "Aún no hay almacenes",
    emptyDescription: "Crea un almacén para empezar a controlar existencias.",
    icon: Warehouse,
  },
  locations: {
    id: "locations",
    label: "Ubicaciones",
    singular: "ubicación",
    plural: "ubicaciones",
    createLabel: "Nueva ubicación",
    description: "Zonas, pasillos y posiciones dentro de cada almacén.",
    emptyTitle: "Aún no hay ubicaciones",
    emptyDescription: "Crea ubicaciones para identificar exactamente dónde está cada producto.",
    icon: MapPin,
  },
  attributes: {
    id: "attributes",
    label: "Atributos",
    singular: "atributo",
    plural: "atributos",
    createLabel: "Nuevo atributo",
    description: "Características como color, talla o material y sus valores.",
    emptyTitle: "Aún no hay atributos",
    emptyDescription: "Crea atributos reutilizables para describir las variantes de tus productos.",
    icon: Palette,
  },
  units: {
    id: "units",
    label: "Unidades",
    singular: "unidad de medida",
    plural: "unidades de medida",
    createLabel: "Habilitar unidad",
    description: "Unidades del catálogo oficial DIAN habilitadas para la empresa.",
    emptyTitle: "Aún no hay unidades habilitadas",
    emptyDescription: "Habilita una unidad del catálogo oficial para medir tus productos.",
    icon: Ruler,
  },
  settings: {
    id: "settings",
    label: "Preferencias",
    singular: "preferencia",
    plural: "preferencias",
    createLabel: "Editar preferencias",
    description: "Reglas de operación y valores predeterminados del inventario.",
    emptyTitle: "Sin preferencias",
    emptyDescription: "Configura las reglas de operación del inventario.",
    icon: SlidersHorizontal,
  },
};

export const SECTION_ORDER: InventorySection[] = [
  "categories",
  "brands",
  "warehouses",
  "locations",
  "attributes",
  "units",
  "settings",
];

export interface AttributeValue {
  id?: number;
  value: string;
  color_hex?: string;
  sort_order?: number;
  is_active?: boolean;
}

export interface InventoryRecord {
  id: number;
  name: string;
  code?: string;
  path?: string;
  description?: string;
  is_active: boolean;
  is_default?: boolean;
  parent?: number | null;
  parent_name?: string;
  warehouse?: number;
  warehouse_name?: string;
  warehouse_code?: string;
  warehouse_type?: string;
  warehouse_type_label?: string;
  location_type?: string;
  location_type_label?: string;
  is_sellable?: boolean;
  address?: string;
  city_name?: string;
  phone?: string;
  manager_name?: string;
  sort_order?: number;
  attribute_type?: string;
  attribute_type_label?: string;
  values?: AttributeValue[];
  alias?: string;
  matias_unit_id?: string;
  children_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface InventorySettingsRecord {
  costing_method: string;
  allow_negative_stock: boolean;
  auto_generate_sku: boolean;
  sku_prefix: string;
  sku_next_number: number;
  default_low_stock_threshold: string;
  default_warehouse: number | null;
  default_warehouse_name?: string;
  default_unit: number | null;
  default_unit_name?: string;
  default_identification_standard_id: string;
  default_identification_standard_name?: string;
  initialized_at: string | null;
  updated_at?: string;
}

export interface InventoryPage<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface CatalogItem {
  id?: string | number;
  value?: string | number;
  name?: string;
  description?: string;
  label?: string;
  code?: string;
  abbreviation?: string;
}

export interface InventoryCatalogs {
  quantity_units?: CatalogItem[];
  type_item_identifications?: CatalogItem[];
}

export const WAREHOUSE_TYPES: Array<{ value: string; label: string }> = [
  { value: "warehouse", label: "Bodega" },
  { value: "store", label: "Tienda" },
  { value: "distribution", label: "Centro de distribución" },
];

export const LOCATION_TYPES: Array<{ value: string; label: string }> = [
  { value: "zone", label: "Zona" },
  { value: "aisle", label: "Pasillo" },
  { value: "shelf", label: "Estantería" },
  { value: "position", label: "Posición" },
  { value: "display", label: "Exhibición" },
  { value: "storage", label: "Almacenamiento" },
  { value: "other", label: "Otra" },
];

export const ATTRIBUTE_TYPES: Array<{ value: string; label: string }> = [
  { value: "select", label: "Lista de opciones" },
  { value: "color", label: "Color" },
  { value: "size", label: "Talla o tamaño" },
  { value: "text", label: "Texto libre" },
];

export const STATUS_FILTER_OPTIONS = [
  { value: "", label: "Todos", sublabel: "Activos e inactivos", keywords: "todos" },
  { value: "true", label: "Solo activos", keywords: "activos" },
  { value: "false", label: "Solo inactivos", keywords: "inactivos" },
];
