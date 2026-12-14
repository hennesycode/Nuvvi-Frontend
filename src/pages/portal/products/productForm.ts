import { combinationSignature, computePricing, normalizeDecimalText } from "./productCalculations";
import {
  barcodeError,
  decimalError,
  duplicateValueError,
  hasErrors,
  imagesError,
  integerStockError,
  percentError,
  productNameError,
  skuError,
  taxFixedError,
  taxRateError,
} from "./productValidation";
import type {
  AttributeSelection,
  ImageDraft,
  PriceHistoryEntry,
  ProductDetailRecord,
  ProductFormState,
  ProductFormValidation,
  ProductRelatedData,
  ProductVariantAttributeValue,
  ProductVariantRecord,
  StockDraft,
  TaxDraft,
  VariantDraft,
} from "./productTypes";

export interface AvailabilitySnapshot {
  status: "idle" | "checking" | "available" | "taken" | "error";
  message?: string;
}

/** Quita ceros decimales de un valor de la API para usarlo como texto de entrada. */
export function decimalText(value: string | number | null | undefined): string {
  const text = normalizeDecimalText(value);
  if (text === null) return "";
  return text.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}

export function emptyVariantDraft(): VariantDraft {
  return {
    id: null,
    key: "simple",
    labels: [],
    attributeValueIds: [],
    sku: "",
    barcode: "",
    cost: "",
    priceMode: "direct",
    priceValue: "",
    priceIncludesTax: false,
    isActive: true,
  };
}

export function emptyFormState(): ProductFormState {
  return {
    name: "",
    description: "",
    commercialReference: "",
    modelName: "",
    category: "",
    brand: "",
    unit: "",
    identificationStandardId: "",
    productType: "simple",
    taxBehavior: "taxed",
    sku: "",
    barcode: "",
    autoSku: true,
    attributes: [],
    variants: [emptyVariantDraft()],
    taxes: [],
    stock: { initialStock: "0", minStock: "0", maxStock: "", reorderPoint: "", warehouse: "", location: "" },
    images: [],
    confirmed: false,
  };
}

function variantValueIds(variant: ProductVariantRecord): number[] {
  if (Array.isArray(variant.attribute_value_ids) && variant.attribute_value_ids.length) {
    return variant.attribute_value_ids.map(Number).filter((value) => Number.isFinite(value));
  }
  const raw = Array.isArray(variant.attribute_values) ? variant.attribute_values : [];
  return raw
    .map((item) => {
      if (typeof item === "number") return Number(item);
      const record = item as ProductVariantAttributeValue;
      return Number(record.value_id ?? record.id ?? record.value);
    })
    .filter((value) => Number.isFinite(value));
}

function variantLabels(variant: ProductVariantRecord): string[] {
  if (Array.isArray(variant.labels) && variant.labels.length) return variant.labels.map(String);
  const raw = Array.isArray(variant.attribute_values) ? variant.attribute_values : [];
  return raw
    .map((item) => {
      if (typeof item === "number") return String(item);
      const record = item as ProductVariantAttributeValue;
      return String(record.value_name || record.label || record.attribute_name || record.id || record.value || "");
    })
    .filter(Boolean);
}

function variantPriceValue(variant: ProductVariantRecord): string {
  const mode = variant.price_mode || "direct";
  if (mode === "markup") return decimalText(variant.markup_percent);
  if (mode === "margin") return decimalText(variant.margin_percent);
  return decimalText(variant.price_includes_tax ? variant.final_price : variant.base_price ?? variant.final_price);
}

function selectionsFromDetail(detail: ProductDetailRecord, related: ProductRelatedData | undefined): AttributeSelection[] {
  const knownAttributes = new Map((related?.attributes || []).map((attribute) => [attribute.id, attribute]));
  const valueToAttribute = new Map<number, number>();
  (related?.attributes || []).forEach((attribute) => {
    (attribute.values || []).forEach((value) => valueToAttribute.set(value.id, attribute.id));
  });

  const groupings = new Map<string, Set<number>>();
  const push = (attributeId: string, valueIds: number[]) => {
    if (!attributeId) return;
    const current = groupings.get(attributeId) || new Set<number>();
    valueIds.forEach((valueId) => {
      if (Number.isFinite(valueId)) current.add(Number(valueId));
    });
    if (current.size) groupings.set(attributeId, current);
  };

  (detail.attributes || []).forEach((usage) => {
    const attributeId = usage.attribute ?? usage.attribute_id ?? usage.id;
    const rawValues = usage.values || usage.value_ids || [];
    const valueIds = rawValues
      .map((value) => {
        if (typeof value === "number" || typeof value === "string") return Number(value);
        return Number(value.id ?? value.value);
      })
      .filter((value) => Number.isFinite(value));
    push(attributeId !== undefined && attributeId !== null ? String(attributeId) : "", valueIds);
  });

  (detail.variants || []).forEach((variant) => {
    const raw = Array.isArray(variant.attribute_values) ? variant.attribute_values : [];
    raw.forEach((item) => {
      if (typeof item === "number") return;
      const record = item as ProductVariantAttributeValue;
      const valueId = Number(record.value_id ?? record.id ?? record.value);
      const attributeId = record.attribute_id ?? record.attribute;
      if (Number.isFinite(valueId)) {
        push(
          attributeId !== undefined && attributeId !== null
            ? String(attributeId)
            : valueToAttribute.has(valueId)
            ? String(valueToAttribute.get(valueId))
            : "",
          [valueId]
        );
      }
    });
    if (Array.isArray(variant.attribute_value_ids)) {
      variant.attribute_value_ids.forEach((valueId) => {
        const mapped = valueToAttribute.get(Number(valueId));
        if (mapped) push(String(mapped), [Number(valueId)]);
      });
    }
  });

  return [...groupings.entries()]
    .filter(([attributeId]) => !related?.attributes?.length || knownAttributes.has(Number(attributeId)))
    .map(([attributeId, values]) => ({ attributeId, valueIds: [...values].sort((a, b) => a - b) }));
}

export function formStateFromDetail(
  detail: ProductDetailRecord | null,
  related?: ProductRelatedData
): ProductFormState {
  if (!detail) return emptyFormState();
  const variants = (detail.variants || []).map<VariantDraft>((variant, index) => {
    const ids = variantValueIds(variant);
    const mode = variant.price_mode === "markup" || variant.price_mode === "margin" ? variant.price_mode : "direct";
    return {
      id: variant.id ?? null,
      key: ids.length ? combinationSignature(ids) : `variant-${variant.id ?? index}`,
      labels: variantLabels(variant),
      attributeValueIds: ids,
      sku: variant.sku || "",
      barcode: variant.barcode || "",
      cost: decimalText(variant.cost),
      priceMode: mode,
      priceValue: variantPriceValue(variant),
      priceIncludesTax: Boolean(variant.price_includes_tax),
      isActive: variant.is_active !== false,
    };
  });
  const mappedVariants =
    variants.length > 0 ? variants : [{ ...emptyVariantDraft(), sku: detail.sku || "" }];
  const firstVariant = mappedVariants[0];
  const stock = detail.stock_policy;
  const taxes: TaxDraft[] = (detail.taxes || []).map((tax) => ({
    taxId: String(tax.tax_id ?? ""),
    code: tax.code || "",
    name: tax.name || "",
    rate: decimalText(tax.rate),
    fixedAmount: decimalText(tax.fixed_amount),
  }));
  const images: ImageDraft[] = (detail.images || []).map((image) => ({
    localId: `existing-${image.id}`,
    existingId: image.id,
    altText: image.alt_text || "",
    isPrimary: Boolean(image.is_primary),
    urls: image.urls,
  }));
  const productType = detail.product_type === "variant" ? "variant" : "simple";
  const currentTotalStock = detail.total_stock ? String(Math.trunc(Number(detail.total_stock) || 0)) : "0";
  return {
    name: (detail.name || "").toUpperCase(),
    description: (detail.description || "").toUpperCase(),
    commercialReference: (detail.commercial_reference || "").toUpperCase(),
    modelName: (detail.model_name || "").toUpperCase(),
    category: detail.category ? String(detail.category) : "",
    brand: detail.brand ? String(detail.brand) : "",
    unit: detail.unit ? String(detail.unit) : "",
    identificationStandardId: detail.identification_standard_id || "",
    productType,
    taxBehavior:
      detail.tax_behavior === "exempt" || detail.tax_behavior === "excluded" ? detail.tax_behavior : "taxed",
    sku: productType === "variant" ? detail.sku || "" : detail.sku || firstVariant?.sku || "",
    barcode: productType === "simple" ? firstVariant?.barcode || "" : "",
    autoSku: !(detail.sku || "").trim() && productType === "simple",
    attributes: productType === "variant" ? selectionsFromDetail(detail, related) : [],
    variants: mappedVariants,
    taxes,
    stock: {
      initialStock: currentTotalStock,
      minStock: decimalText(stock?.min_stock) || "0",
      maxStock: decimalText(stock?.max_stock),
      reorderPoint: stock?.reorder_point ? String(Math.trunc(Number(stock.reorder_point) || 0)) : "",
      warehouse: stock?.preferred_warehouse ? String(stock.preferred_warehouse) : "",
      location: stock?.preferred_location ? String(stock.preferred_location) : "",
    },
    images,
    confirmed: false,
  };
}

export function buildProductPayload(state: ProductFormState, editing = false): Record<string, unknown> {
  const isVariant = state.productType === "variant";
  const variants = isVariant
    ? state.variants
    : [
        {
          ...(state.variants[0] || emptyVariantDraft()),
          sku: state.autoSku ? "" : state.sku,
          barcode: state.barcode,
          attributeValueIds: [],
        },
      ];
  const stock: StockDraft = state.stock;
  const initialStockNum = Number(stock.initialStock || 0);
  return {
    name: state.name.trim().toUpperCase(),
    description: state.description.trim().toUpperCase(),
    commercial_reference: state.commercialReference.trim().toUpperCase(),
    model_name: state.modelName.trim().toUpperCase(),
    category: state.category ? Number(state.category) : null,
    brand: state.brand ? Number(state.brand) : null,
    unit: state.unit ? Number(state.unit) : null,
    identification_standard_id: state.identificationStandardId || "",
    product_type: state.productType,
    tax_behavior: state.taxBehavior,
    attributes: isVariant
      ? state.attributes
          .filter((selection) => selection.attributeId && selection.valueIds.length)
          .map((selection) => ({ attribute: Number(selection.attributeId), values: selection.valueIds }))
      : [],
    taxes:
      state.taxBehavior === "taxed"
        ? state.taxes.map((tax) => ({
            tax_id: String(tax.taxId),
            rate: normalizeDecimalText(tax.rate) ?? "0",
            fixed_amount: normalizeDecimalText(tax.fixedAmount) ?? "0",
          }))
        : [],
    variants: variants.map((variant) => {
      const cost = normalizeDecimalText(variant.cost);
      return {
        id: variant.id ?? null,
        sku: String(variant.sku || "").trim(),
        barcode: String(variant.barcode || "").trim(),
        attribute_value_ids: isVariant ? variant.attributeValueIds : [],
        // Si el rol no ve costos el campo llega vacío: omitirlo conserva el valor existente.
        ...(cost !== null ? { cost } : {}),
        price_mode: variant.priceMode,
        price_value: normalizeDecimalText(variant.priceValue) ?? "0",
        price_includes_tax: variant.priceIncludesTax,
        is_active: variant.isActive,
      };
    }),
    stock_policy: {
      min_stock: "0",
      max_stock: null,
      reorder_point: stock.reorderPoint ? String(Math.trunc(Number(stock.reorderPoint))) : null,
      preferred_warehouse: stock.warehouse ? Number(stock.warehouse) : null,
      preferred_location: stock.location ? Number(stock.location) : null,
    },
    ...(!editing ? { initial_stock: Number.isFinite(initialStockNum) && initialStockNum > 0 ? Math.trunc(initialStockNum) : 0 } : {}),
  };
}

function pricingRowError(variant: VariantDraft): string | null {
  const costError = decimalError(variant.cost, { label: "El costo" });
  if (costError) return costError;
  if (variant.priceMode === "direct") {
    return decimalError(variant.priceValue, { label: "El precio de venta", required: true });
  }
  return percentError(variant.priceValue, {
    label: variant.priceMode === "margin" ? "El margen" : "El recargo",
    required: true,
    max: variant.priceMode === "margin" ? 100 : 99999,
    strictMax: variant.priceMode === "margin",
  });
}

export function validateProductForm(
  state: ProductFormState,
  options: {
    skuAvailability?: AvailabilitySnapshot;
    barcodeAvailability?: AvailabilitySnapshot;
    attributesDirty?: boolean;
    editing?: boolean;
  } = {}
): ProductFormValidation {
  const { skuAvailability, barcodeAvailability, attributesDirty = false, editing = false } = options;
  const isVariant = state.productType === "variant";
  const general: Record<string, string | null> = {};
  const variants: Record<string, string | null> = {};
  const pricing: Record<string, string | null> = {};
  const stock: Record<string, string | null> = {};
  const review: Record<string, string | null> = {};

  general.name = productNameError(state.name);
  general.unit = state.unit ? null : "Selecciona la unidad de medida.";
  general.product_type = isVariant ? null : state.variants.length === 1 ? null : "El producto simple requiere una sola presentación.";
  general.images = imagesError(state.images);

  if (!isVariant && !state.autoSku) {
    general.sku = skuError(state.sku);
    if (!general.sku && skuAvailability) {
      if (skuAvailability.status === "checking") general.sku = "Verificando disponibilidad del SKU…";
      if (skuAvailability.status === "taken") general.sku = skuAvailability.message || "Este SKU ya está en uso.";
    }
  } else {
    general.sku = null;
  }
  if (!isVariant) {
    general.barcode = barcodeError(state.barcode);
    if (!general.barcode && state.barcode.trim() && barcodeAvailability) {
      if (barcodeAvailability.status === "checking") general.barcode = "Verificando disponibilidad del código de barras…";
      if (barcodeAvailability.status === "taken") {
        general.barcode = barcodeAvailability.message || "Este código de barras ya está en uso.";
      }
    }
  }

  if (isVariant) {
    const usableAttributes = state.attributes.filter(
      (selection) => selection.attributeId && selection.valueIds.length > 0
    );
    variants.attributes = usableAttributes.length ? null : "Selecciona al menos un atributo con valores.";
    if (attributesDirty) {
      variants.generated = "Genera las combinaciones para aplicar los cambios de atributos.";
    }
    variants.count = state.variants.length ? null : "Genera al menos una variante.";
    const skus: string[] = [];
    const barcodes: string[] = [];
    state.variants.forEach((variant, index) => {
      variants[`variant-${index}-sku`] = skuError(variant.sku);
      variants[`variant-${index}-barcode`] = barcodeError(variant.barcode);
      if (variant.sku.trim()) skus.push(variant.sku);
      if (variant.barcode.trim()) barcodes.push(variant.barcode);
    });
    const duplicateSku = duplicateValueError(skus, "SKU");
    const duplicateBarcode = duplicateValueError(barcodes, "código de barras");
    if (duplicateSku) variants.duplicates = duplicateSku;
    else if (duplicateBarcode) variants.duplicates = duplicateBarcode;
    const keys = state.variants.map((variant) => variant.key);
    if (new Set(keys).size !== keys.length) variants.keys = "Hay combinaciones repetidas en la matriz.";
  }

  if (state.taxBehavior !== "taxed" && state.taxes.length > 0) {
    pricing.tax_behavior = "Un producto exento o excluido no puede tener impuestos configurados.";
  }
  state.taxes.forEach((tax, index) => {
    pricing[`tax-${index}-rate`] = taxRateError(tax.rate);
    pricing[`tax-${index}-fixed`] = taxFixedError(tax.fixedAmount);
  });
  state.variants.forEach((variant, index) => {
    pricing[`variant-${index}-pricing`] = pricingRowError(variant);
  });
  if (!state.variants.length) pricing.variants = "Agrega al menos una presentación con precio.";

  if (!editing) {
    stock.initialStock = integerStockError(state.stock.initialStock, "El stock actual");
  }
  stock.reorderPoint = integerStockError(state.stock.reorderPoint, "El punto de reposición");
  const initialQty = !editing && !stock.initialStock ? Number(state.stock.initialStock || 0) : 0;
  if (initialQty > 0 && !state.stock.warehouse) {
    stock.warehouse = "Selecciona un almacén para registrar el stock inicial.";
  }
  if (state.stock.location && !state.stock.warehouse) {
    stock.location = "Selecciona un almacén antes de la ubicación.";
  } else if (initialQty > 0 && !state.stock.location) {
    stock.location = "Selecciona una ubicación preferida para registrar el stock inicial.";
  }

  review.confirmed = state.confirmed ? null : "Confirma que revisaste la información antes de guardar.";

  return { general, variants, pricing, stock, review };
}

export function validationHasErrors(validation: ProductFormValidation): boolean {
  return (
    hasErrors(validation.general) ||
    hasErrors(validation.variants) ||
    hasErrors(validation.pricing) ||
    hasErrors(validation.stock) ||
    hasErrors(validation.review)
  );
}

/** Advertencias no bloqueantes que se muestran en el paso de revisión. */
export function buildProductWarnings(
  state: ProductFormState,
  related?: ProductRelatedData
): string[] {
  const warnings: string[] = [];
  if (!state.images.length) warnings.push("El producto no tiene imágenes; se mostrará un ícono genérico.");
  if (!state.category) warnings.push("No seleccionaste categoría; el producto quedará sin clasificar.");
  if (state.taxBehavior === "taxed" && state.taxes.length === 0) {
    warnings.push("El producto es gravado pero no tiene impuestos configurados.");
  }
  if (state.taxes.some((tax) => Number(normalizeDecimalText(tax.rate) ?? 0) === 0)) {
    warnings.push("Hay impuestos con tasa 0 %.");
  }
  if (state.productType === "variant" && state.variants.length === 0) {
    warnings.push("El producto con variantes aún no tiene combinaciones.");
  }
  const anyCost = state.variants.some((variant) => Number(normalizeDecimalText(variant.cost) ?? 0) > 0);
  if (!anyCost) warnings.push("No definiste costos; el margen y la utilidad no se podrán calcular.");
  const negativeMargin = state.variants.some((variant) => {
    const preview = computePricing({
      cost: variant.cost,
      priceMode: variant.priceMode,
      priceValue: variant.priceValue,
      priceIncludesTax: variant.priceIncludesTax,
      taxes: state.taxes.map((tax) => ({ rate: tax.rate, fixedAmount: tax.fixedAmount })),
    });
    return preview.valid && Number(preview.profit) < 0;
  });
  if (negativeMargin) warnings.push("Hay variantes con precio por debajo del costo.");
  if (state.productType === "simple" && state.autoSku) {
    warnings.push("El SKU se generará automáticamente según la configuración de inventario.");
  }
  if (!state.identificationStandardId && related?.identificationStandards?.length) {
    warnings.push("No seleccionaste estándar de identificación.");
  }
  if (related && !related.units.length) warnings.push("La empresa no tiene unidades habilitadas en inventario.");
  return warnings;
}

/** Bloqueos mostrados en la revisión: coinciden con la validación de cada paso. */
export function buildProductBlockers(
  state: ProductFormState,
  options: {
    skuAvailability?: AvailabilitySnapshot;
    barcodeAvailability?: AvailabilitySnapshot;
    attributesDirty?: boolean;
    editing?: boolean;
  } = {}
): string[] {
  const validation = validateProductForm(state, options);
  const blockers: string[] = [];
  for (const group of [validation.general, validation.variants, validation.pricing, validation.stock, validation.review]) {
    for (const message of Object.values(group)) {
      if (message && !blockers.includes(message)) blockers.push(message);
    }
  }
  return blockers;
}

export function priceHistoryRows(data: unknown): PriceHistoryEntry[] {
  if (Array.isArray(data)) return data as PriceHistoryEntry[];
  if (data && typeof data === "object" && Array.isArray((data as { results?: unknown }).results)) {
    return (data as { results: PriceHistoryEntry[] }).results;
  }
  return [];
}
