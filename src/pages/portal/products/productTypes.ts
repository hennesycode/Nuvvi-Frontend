import type { LucideIcon } from "lucide-react";
import { Boxes, Package, PackageSearch, PowerOff } from "lucide-react";
import type { PriceMode } from "./productCalculations";

export type ProductType = "simple" | "variant";
export type TaxBehavior = "taxed" | "exempt" | "excluded";

export const MANAGE_ROLES = ["Titular", "Owner", "Admin", "Warehouse"];

export const PRODUCT_TYPE_OPTIONS = [
  { value: "simple", label: "Producto simple", sublabel: "Una sola presentación y precio", keywords: "simple" },
  { value: "variant", label: "Con variantes", sublabel: "Color, talla u otros atributos", keywords: "variantes atributos" },
];

export const TAX_BEHAVIOR_OPTIONS = [
  { value: "taxed", label: "Gravado", sublabel: "Aplica impuestos del catálogo", keywords: "iva gravado" },
  { value: "exempt", label: "Exento", sublabel: "Sin impuestos sobre el producto", keywords: "exento" },
  { value: "excluded", label: "Excluido", sublabel: "No pertenece al hecho gravado", keywords: "excluido" },
];

export const PRICE_MODE_OPTIONS = [
  { value: "direct", label: "Precio directo", sublabel: "Escribes el precio de venta", keywords: "precio fijo" },
  { value: "markup", label: "Recargo sobre costo", sublabel: "Porcentaje que se suma al costo", keywords: "markup recargo" },
  { value: "margin", label: "Margen deseado", sublabel: "Porcentaje de utilidad sobre la venta", keywords: "margen utilidad" },
];

export const STATUS_FILTER_OPTIONS = [
  { value: "", label: "Estado: todos", keywords: "todos" },
  { value: "true", label: "Activos", keywords: "activos" },
  { value: "false", label: "Inactivos", keywords: "inactivos" },
];

export const TYPE_FILTER_OPTIONS = [
  { value: "", label: "Tipo: todos", keywords: "todos" },
  { value: "simple", label: "Simples", keywords: "simple" },
  { value: "variant", label: "Con variantes", keywords: "variantes atributos" },
];

export const PAGE_SIZE = 20;

export const PRICE_MODE_LABELS: Record<PriceMode, string> = {
  direct: "Precio directo",
  markup: "Recargo sobre costo",
  margin: "Margen deseado",
};

export const TAX_BEHAVIOR_LABELS: Record<TaxBehavior, string> = {
  taxed: "Gravado",
  exempt: "Exento",
  excluded: "Excluido",
};

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  simple: "Simple",
  variant: "Con variantes",
};

export interface ProductStats {
  active: number;
  sku_count: number;
  variant_products: number;
  inactive: number;
}

export interface ProductListRow {
  id: number;
  name: string;
  sku: string | null;
  category_name?: string | null;
  brand_name?: string | null;
  unit_name?: string | null;
  product_type: ProductType | string;
  has_variants?: boolean;
  variant_count?: number;
  total_stock?: string | null;
  cost?: string | number | null;
  base_price?: string | number | null;
  final_price?: string | number | null;
  margin_percent?: string | number | null;
  is_active: boolean;
  primary_image_id?: number | null;
  primary_image_urls?: SignedImageUrls;
  updated_at?: string | null;
}

export interface ProductImageRecord {
  id: number;
  alt_text?: string | null;
  is_primary?: boolean;
  width?: number | null;
  height?: number | null;
  size?: number | null;
  variants?: Record<string, { width?: number | null; height?: number | null; size?: number | null }>;
  urls?: SignedImageUrls;
}

export interface SignedImageVariant {
  url: string;
  expires_at: number;
  variant?: string;
  width?: number | null;
  height?: number | null;
  size?: number | null;
}

export type SignedImageUrls = Record<string, SignedImageVariant>;

export interface ProductTaxRecord {
  id?: number;
  tax_id: string;
  code?: string | null;
  name: string;
  rate: string;
  fixed_amount: string;
}

export interface ProductVariantAttributeValue {
  id?: number;
  value?: number | string;
  value_id?: number;
  attribute?: number;
  attribute_id?: number;
  attribute_name?: string;
  value_name?: string;
  label?: string;
}

export interface ProductVariantRecord {
  id: number;
  sku?: string | null;
  barcode?: string | null;
  attribute_value_ids?: number[];
  attribute_values?: ProductVariantAttributeValue[] | number[];
  labels?: string[] | null;
  cost?: string | number | null;
  base_price?: string | number | null;
  final_price?: string | number | null;
  tax_amount?: string | number | null;
  price_mode?: string | null;
  markup_percent?: string | number | null;
  margin_percent?: string | number | null;
  price_includes_tax?: boolean;
  is_active?: boolean;
}

export interface ProductStockPolicyRecord {
  min_stock?: string | number | null;
  max_stock?: string | number | null;
  reorder_point?: string | number | null;
  preferred_warehouse?: number | null;
  preferred_warehouse_name?: string | null;
  preferred_location?: number | null;
  preferred_location_name?: string | null;
  control_lots?: boolean;
  control_serial_numbers?: boolean;
  control_expiry?: boolean;
}

export interface ProductAttributeUsageRecord {
  attribute?: number;
  attribute_id?: number;
  id?: number;
  attribute_name?: string;
  name?: string;
  values?: Array<number | string | { id?: number; value?: number | string; value_name?: string; label?: string; color_hex?: string }>;
  value_ids?: number[];
}

export interface ProductDetailRecord extends ProductListRow {
  description?: string | null;
  commercial_reference?: string | null;
  model_name?: string | null;
  category?: number | null;
  brand?: number | null;
  unit?: number | null;
  identification_standard_id?: string | null;
  identification_standard_name?: string | null;
  tax_behavior?: TaxBehavior | string | null;
  variants?: ProductVariantRecord[];
  taxes?: ProductTaxRecord[];
  images?: ProductImageRecord[];
  attributes?: ProductAttributeUsageRecord[];
  stock_policy?: ProductStockPolicyRecord | null;
}

export interface ProductAttributeValueRecord {
  id: number;
  value: string;
  color_hex?: string | null;
  sort_order?: number;
  is_active?: boolean;
}

export interface ProductAttributeRecord {
  id: number;
  name: string;
  code?: string | null;
  attribute_type?: string | null;
  values?: ProductAttributeValueRecord[];
  is_active?: boolean;
}

export interface ProductCategoryOption {
  id: number;
  name: string;
  path?: string;
  parent?: number | null;
  is_active: boolean;
}

export interface ProductBrandOption {
  id: number;
  name: string;
  is_active: boolean;
}

export interface ProductUnitOption {
  id: number;
  name: string;
  alias?: string | null;
  code?: string | null;
  is_active: boolean;
}

export interface ProductWarehouseOption {
  id: number;
  name: string;
  code: string;
  city_name?: string | null;
  address?: string | null;
  is_active: boolean;
}

export interface ProductLocationOption {
  id: number;
  name: string;
  code: string;
  warehouse?: number;
  warehouse_name?: string;
  path?: string;
  is_active: boolean;
}

export interface CatalogTaxItem {
  id?: string | number;
  code?: string | null;
  name?: string | null;
  name_taxe?: string | null;
  description?: string | null;
  label?: string | null;
  rate?: string | number | null;
  percentage?: string | number | null;
}

export interface CatalogIdentificationItem {
  id?: string | number;
  code?: string | null;
  name?: string | null;
  description?: string | null;
  label?: string | null;
}

export interface ProductRelatedData {
  categories: ProductCategoryOption[];
  brands: ProductBrandOption[];
  units: ProductUnitOption[];
  warehouses: ProductWarehouseOption[];
  locations: ProductLocationOption[];
  attributes: ProductAttributeRecord[];
  identificationStandards: CatalogIdentificationItem[];
  taxes: CatalogTaxItem[];
}

export interface PriceHistoryEntry {
  id?: number;
  sku?: string | null;
  variant_sku?: string | null;
  cost?: string | number | null;
  base_price?: string | number | null;
  final_price?: string | number | null;
  tax_amount?: string | number | null;
  margin_percent?: string | number | null;
  markup_percent?: string | number | null;
  price_mode?: string | null;
  reason?: string | null;
  changed_by_name?: string | null;
  created_by_name?: string | null;
  created_at?: string | null;
}

export interface AttributeSelection {
  attributeId: string;
  valueIds: number[];
}

export interface VariantDraft {
  id: number | null;
  key: string;
  labels: string[];
  attributeValueIds: number[];
  sku: string;
  barcode: string;
  cost: string;
  priceMode: PriceMode;
  priceValue: string;
  priceIncludesTax: boolean;
  isActive: boolean;
}

export interface TaxDraft {
  taxId: string;
  code: string;
  name: string;
  rate: string;
  fixedAmount: string;
}

export interface ImageDraft {
  localId: string;
  file?: File;
  existingId?: number;
  altText: string;
  isPrimary: boolean;
  previewUrl?: string;
  urls?: SignedImageUrls;
}

export interface StockDraft {
  initialStock: string;
  minStock: string;
  maxStock: string;
  reorderPoint: string;
  warehouse: string;
  location: string;
}

export interface ProductFormState {
  name: string;
  description: string;
  commercialReference: string;
  modelName: string;
  category: string;
  brand: string;
  unit: string;
  identificationStandardId: string;
  productType: ProductType;
  taxBehavior: TaxBehavior;
  sku: string;
  barcode: string;
  autoSku: boolean;
  attributes: AttributeSelection[];
  variants: VariantDraft[];
  taxes: TaxDraft[];
  stock: StockDraft;
  images: ImageDraft[];
  confirmed: boolean;
}

export type ProductFieldErrors = Record<string, string | null>;

export interface ProductFormValidation {
  general: ProductFieldErrors;
  variants: ProductFieldErrors;
  pricing: ProductFieldErrors;
  stock: ProductFieldErrors;
  review: ProductFieldErrors;
}

export interface ProductStatDefinition {
  key: keyof ProductStats;
  label: string;
  hint: string;
  icon: LucideIcon;
  tone: "blue" | "teal" | "amber" | "slate";
}

export const PRODUCT_STATS: ProductStatDefinition[] = [
  {
    key: "active",
    label: "Productos activos",
    hint: "Disponibles para vender",
    icon: Package,
    tone: "blue",
  },
  {
    key: "sku_count",
    label: "Referencias SKU",
    hint: "SKU únicos registrados",
    icon: PackageSearch,
    tone: "teal",
  },
  {
    key: "variant_products",
    label: "Con variantes",
    hint: "Productos con combinaciones",
    icon: Boxes,
    tone: "amber",
  },
  {
    key: "inactive",
    label: "Inactivos",
    hint: "Ocultos en operación",
    icon: PowerOff,
    tone: "slate",
  },
];

/** Todos los valores monetarios son opcionales: el rol puede no ver costos. */
export function hasVisibleCosts(rows: Array<{ cost?: string | number | null }>): boolean {
  return rows.some((row) => row.cost !== null && row.cost !== undefined && row.cost !== "" && Number.isFinite(Number(row.cost)));
}

export function isVariantProduct(product: { product_type?: string | null }): boolean {
  return product.product_type === "variant";
}
