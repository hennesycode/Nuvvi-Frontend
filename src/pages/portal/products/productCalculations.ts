/**
 * Cálculos puros de precios, márgenes y combinaciones para inventario de productos.
 *
 * Se usan SOLO para la vista previa en el navegador. El backend es la autoridad
 * de todos los valores persistidos. La aritmética imita `Decimal` de Django:
 * escala de 4 decimales y redondeo HALF_UP (comercial, alejado de cero).
 */

export type PriceMode = "direct" | "markup" | "margin";

export interface PreviewTax {
  rate?: string | number | null;
  fixedAmount?: string | number | null;
}

export interface PricingInput {
  cost?: string | number | null;
  priceMode?: PriceMode | string | null;
  priceValue?: string | number | null;
  priceIncludesTax?: boolean;
  taxes?: PreviewTax[];
}

export interface PricingPreview {
  valid: boolean;
  error: string | null;
  mode: PriceMode;
  cost: string;
  basePrice: string;
  taxAmount: string;
  finalPrice: string;
  profit: string;
  marginPercent: string;
  markupPercent: string | null;
  totalTaxRate: string;
  totalFixedAmount: string;
}

export interface TaxAmountPreview {
  rate: string;
  fixedAmount: string;
  amount: string;
}

const SCALE = BigInt(10000);

function roundDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator === BigInt(0)) return BigInt(0);
  const negative = (numerator < BigInt(0)) !== (denominator < BigInt(0));
  const absNumerator = numerator < BigInt(0) ? -numerator : numerator;
  const absDenominator = denominator < BigInt(0) ? -denominator : denominator;
  const quotient = (absNumerator * BigInt(2) + absDenominator) / (absDenominator * BigInt(2));
  return negative ? -quotient : quotient;
}

/** Normaliza un decimal escrito por el usuario (coma o punto) a texto con punto. */
export function normalizeDecimalText(value: string | number | null | undefined): string | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    return String(value);
  }
  if (typeof value !== "string") return null;
  let text = value.trim();
  if (!text) return null;
  const negative = text.startsWith("-");
  text = text.replace(/[^\d.,]/g, "");
  if (!text) return null;
  const hasDot = text.includes(".");
  const hasComma = text.includes(",");
  if (hasDot && hasComma) {
    text =
      text.lastIndexOf(",") > text.lastIndexOf(".")
        ? text.replace(/\./g, "").replace(",", ".")
        : text.replace(/,/g, "");
  } else if (hasComma) {
    text = text.replace(/,/g, ".");
  } else if (hasDot) {
    const parts = text.split(".");
    if (parts.length > 2) text = parts.join("");
  }
  if (text === "." || text === "") return null;
  if (!/^\d*(\.\d*)?$/.test(text)) return null;
  return `${negative ? "-" : ""}${text}`;
}

/** Convierte un decimal (máximo 4 posiciones) a unidades enteras de 4 decimales. */
function toUnits(value: string | number | null | undefined): bigint | null {
  const text = normalizeDecimalText(value);
  if (text === null) return null;
  const negative = text.startsWith("-");
  const body = negative ? text.slice(1) : text;
  const [integerPart = "0", decimalPart = ""] = body.split(".");
  const digits = decimalPart.replace(/\D/g, "");
  const kept = digits.slice(0, 4).padEnd(4, "0");
  let units = BigInt(integerPart || "0") * SCALE + BigInt(kept || "0");
  const rest = digits.slice(4);
  if (rest && Number(rest[0]) >= 5) units += BigInt(1);
  return negative ? -units : units;
}

/** Representa unidades de 4 decimales como texto sin ceros finales. */
export function unitsToText(units: bigint): string {
  const negative = units < BigInt(0);
  const absolute = negative ? -units : units;
  const integer = absolute / SCALE;
  const fraction = (absolute % SCALE).toString().padStart(4, "0").replace(/0+$/, "");
  const body = fraction ? `${integer.toString()}.${fraction}` : integer.toString();
  return negative ? `-${body}` : body;
}

/** Redondeo HALF_UP a `decimals` posiciones (solo presentación). */
export function roundHalfUp(value: string | number | null | undefined, decimals = 4): string | null {
  const units = toUnits(value);
  if (units === null) return null;
  if (decimals >= 4) return unitsToText(units);
  const factor = BigInt(10) ** BigInt(4 - decimals);
  return unitsToText(roundDiv(units, factor) * factor);
}

/** Formato COP para tablas y tarjetas. Valores ausentes no se inventan. */
export function formatCOP(value: string | number | null | undefined): string {
  const text = normalizeDecimalText(value);
  if (text === null) return "—";
  const numeric = Number(text);
  if (!Number.isFinite(numeric)) return "—";
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 2,
  }).format(numeric);
}

/** Formato de porcentaje es-CO con un decimal. */
export function formatPercent(value: string | number | null | undefined, digits = 1): string {
  const text = normalizeDecimalText(value);
  if (text === null) return "—";
  const numeric = Number(text);
  if (!Number.isFinite(numeric)) return "—";
  return new Intl.NumberFormat("es-CO", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(numeric);
}

/** Margen bruto sobre el precio base: (base − costo) / base × 100. */
export function computeMarginPercent(
  cost: string | number | null | undefined,
  basePrice: string | number | null | undefined
): string | null {
  const costUnits = toUnits(cost) ?? BigInt(0);
  const baseUnits = toUnits(basePrice);
  if (baseUnits === null || baseUnits === BigInt(0)) return null;
  return unitsToText(roundDiv((baseUnits - costUnits) * BigInt(1000000), baseUnits));
}

/** Recargo sobre el costo: (base − costo) / costo × 100. */
export function computeMarkupPercent(
  cost: string | number | null | undefined,
  basePrice: string | number | null | undefined
): string | null {
  const costUnits = toUnits(cost);
  const baseUnits = toUnits(basePrice);
  if (costUnits === null || costUnits === BigInt(0) || baseUnits === null) return null;
  return unitsToText(roundDiv((baseUnits - costUnits) * BigInt(1000000), costUnits));
}

function parseTaxRows(taxes: PreviewTax[] | undefined) {
  let rateSum = BigInt(0);
  let fixedSum = BigInt(0);
  let invalid = false;
  const parsed: Array<{ rate: bigint; fixed: bigint }> = [];
  for (const tax of taxes || []) {
    const rawRate = normalizeDecimalText(tax.rate ?? 0);
    const rawFixed = normalizeDecimalText(tax.fixedAmount ?? 0);
    if (rawRate === null || rawFixed === null) {
      invalid = true;
      continue;
    }
    const rate = toUnits(rawRate) ?? BigInt(0);
    const fixed = toUnits(rawFixed) ?? BigInt(0);
    if (rate < BigInt(0) || fixed < BigInt(0)) invalid = true;
    parsed.push({ rate: rate < BigInt(0) ? BigInt(0) : rate, fixed: fixed < BigInt(0) ? BigInt(0) : fixed });
  }
  for (const item of parsed) {
    rateSum += item.rate;
    fixedSum += item.fixed;
  }
  return { rateSum, fixedSum, invalid, parsed };
}

/**
 * Vista previa de precios a partir de costo, modalidad y valor ingresado.
 * `priceValue` es un precio (directo), un porcentaje de recargo o de margen.
 */
export function computePricing(input: PricingInput): PricingPreview {
  const taxes = parseTaxRows(input.taxes);
  const cost = toUnits(input.cost ?? 0) ?? BigInt(0);
  const mode: PriceMode =
    input.priceMode === "markup" || input.priceMode === "margin" ? input.priceMode : "direct";
  const rawValue = toUnits(input.priceValue ?? 0);
  const value = rawValue ?? BigInt(0);
  let error: string | null = null;

  if (rawValue === null) error = "Ingresa un valor numérico válido.";
  else if (value < BigInt(0)) error = "El valor no puede ser negativo.";
  else if (mode === "margin" && value >= BigInt(100) * SCALE) error = "El margen debe ser menor que 100 %.";
  if (taxes.invalid && !error) error = "Revisa las tasas o valores fijos de los impuestos.";

  let price = value;
  if (mode === "markup") {
    price = cost + roundDiv(cost * value, BigInt(1000000));
  } else if (mode === "margin") {
    price =
      value >= BigInt(100) * SCALE
        ? BigInt(0)
        : roundDiv(cost * BigInt(1000000), BigInt(1000000) - value);
  }

  const { rateSum, fixedSum } = taxes;
  let basePrice = price;
  if (mode === "direct" && input.priceIncludesTax) {
    const denominator = BigInt(1000000) + rateSum;
    basePrice = denominator === BigInt(0) ? BigInt(0) : roundDiv((price - fixedSum) * BigInt(1000000), denominator);
  }
  if (basePrice < BigInt(0)) {
    basePrice = BigInt(0);
    if (!error) error = "El precio no cubre los impuestos configurados.";
  }

  const taxAmount = roundDiv(basePrice * rateSum, BigInt(1000000)) + fixedSum;
  const finalPrice = basePrice + taxAmount;
  const profit = basePrice - cost;
  const marginPercent =
    basePrice === BigInt(0) ? BigInt(0) : roundDiv(profit * BigInt(1000000), basePrice);
  const markupPercent =
    cost === BigInt(0) ? null : roundDiv((basePrice - cost) * BigInt(1000000), cost);

  return {
    valid: !error,
    error,
    mode,
    cost: unitsToText(cost),
    basePrice: unitsToText(basePrice),
    taxAmount: unitsToText(taxAmount),
    finalPrice: unitsToText(finalPrice),
    profit: unitsToText(profit),
    marginPercent: unitsToText(marginPercent),
    markupPercent: markupPercent === null ? null : unitsToText(markupPercent),
    totalTaxRate: unitsToText(rateSum),
    totalFixedAmount: unitsToText(fixedSum),
  };
}

/** Desglose del impuesto calculado para cada tasa, con redondeo HALF_UP. */
export function computeTaxAmounts(
  basePrice: string | number | null | undefined,
  taxes: PreviewTax[] | undefined
): TaxAmountPreview[] {
  const baseUnits = toUnits(basePrice) ?? BigInt(0);
  return (taxes || []).map((tax) => {
    const rateUnits = toUnits(tax.rate ?? 0) ?? BigInt(0);
    const fixedUnits = toUnits(tax.fixedAmount ?? 0) ?? BigInt(0);
    return {
      rate: unitsToText(rateUnits),
      fixedAmount: unitsToText(fixedUnits),
      amount: unitsToText(roundDiv(baseUnits * rateUnits, BigInt(1000000)) + fixedUnits),
    };
  });
}

export interface CombinationSelection {
  attributeId: number | string;
  valueIds: Array<number | string>;
  valueLabels?: string[];
}

export interface GeneratedCombination {
  attributeValueIds: number[];
  labels: string[];
}

/** Firma estable de una combinación de valores, independiente del orden. */
export function combinationSignature(ids: Array<number | string>): string {
  return [...ids]
    .map((id) => Number(id))
    .sort((a, b) => a - b)
    .join("-");
}

/** Cantidad esperada de combinaciones (vista previa antes de llamar al backend). */
export function expectedCombinationCount(selections: CombinationSelection[]): number {
  const usable = selections.filter((selection) => selection.valueIds.length > 0);
  if (!usable.length || usable.length !== selections.length) return 0;
  return usable.reduce((total, selection) => total * selection.valueIds.length, 1);
}

/** Producto cartesiano local de solo lectura, usado para previsualizar etiquetas. */
export function combinationsFromSelections(selections: CombinationSelection[]): GeneratedCombination[] {
  const usable = selections.filter((selection) => selection.valueIds.length > 0);
  if (!usable.length || usable.length !== selections.length) return [];
  return usable.reduce<GeneratedCombination[]>(
    (accumulator, selection) => {
      const next: GeneratedCombination[] = [];
      for (const current of accumulator) {
        selection.valueIds.forEach((valueId, index) => {
          next.push({
            attributeValueIds: [...current.attributeValueIds, Number(valueId)],
            labels: [...current.labels, selection.valueLabels?.[index] ?? String(valueId)],
          });
        });
      }
      return next;
    },
    [{ attributeValueIds: [], labels: [] }]
  );
}

/** Sugerencia de SKU para una variante a partir del prefijo del producto y sus etiquetas. */
export function variantSkuFromLabels(prefix: string, labels: string[], maxLength = 60): string {
  const slug = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toUpperCase();
  const base = slug(prefix || "");
  const parts = labels.map(slug).filter(Boolean);
  return [base, ...parts].filter(Boolean).join("-").slice(0, maxLength);
}
