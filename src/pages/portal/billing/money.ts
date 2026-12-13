/**
 * Motor monetario del frontend.
 *
 * Réplica exacta del backend (`apps/invoicing/money.py`): aritmética entera en
 * centavos y redondeo HALF_UP. El backend sigue siendo la fuente de verdad; el
 * frontend solo anticipa el resultado para la experiencia de edición.
 */

export type MoneyTax = {
  tax_id: string;
  code?: string;
  name: string;
  rate: string | number;
  fixed_amount?: string | number;
  kind?: "percent" | "fixed";
};

export type MoneyLineInput = {
  quantity: string | number;
  unit_price: string | number;
  price_includes_tax?: boolean;
  taxes?: MoneyTax[];
  discount_type?: "" | "percent" | "amount";
  discount_value?: string | number;
  tax_behavior?: string;
};

export type MoneyGlobalDiscount = {
  type: "" | "percent" | "amount";
  value: string | number;
};

export type MoneyLineTaxResult = {
  tax_id: string;
  code: string;
  name: string;
  rate: number;
  kind: "percent" | "fixed";
  taxable_base: number;
  amount: number;
  per_unit_amount: number;
};

export type MoneyLineResult = {
  quantity: number;
  unit_price: number;
  net_unit_price: number;
  gross_amount: number;
  discount_amount: number;
  global_discount_amount: number;
  net_amount: number;
  tax_amount: number;
  total: number;
  taxes: MoneyLineTaxResult[];
  has_taxes: boolean;
};

export type MoneyTaxGroup = {
  tax_id: string;
  code: string;
  name: string;
  rate: number;
  kind: "percent" | "fixed";
  taxable_base: number;
  amount: number;
};

export type MoneyResult = {
  lines: MoneyLineResult[];
  subtotal_gross: number;
  line_discount_total: number;
  global_discount_total: number;
  subtotal_net: number;
  tax_total: number;
  total: number;
  tax_exclusive_amount: number;
  tax_inclusive_amount: number;
  payable_amount: number;
  tax_groups: MoneyTaxGroup[];
  global_discount_input: { type: string; value: number };
};

export class MoneyError extends Error {}

export function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const normalized = String(value).trim().replace(/\s/g, "");
  const colombian = normalized.includes(",") && !normalized.includes(".");
  const plain = colombian ? normalized.replace(/\./g, "").replace(",", ".") : normalized.replace(/,/g, "");
  const parsed = Number(plain);
  return Number.isFinite(parsed) ? parsed : 0;
}

function scaled(value: string | number | undefined, scale: number): number {
  return Math.round(toNumber(value) * scale);
}

function divHalfUp(numerator: number, denominator: number): number {
  if (denominator <= 0) throw new MoneyError("Divisor inválido en el cálculo monetario.");
  if (numerator < 0) throw new MoneyError("Los importes no pueden ser negativos.");
  return Math.floor((numerator + Math.floor(denominator / 2)) / denominator);
}

function money(cents: number): number {
  return Math.round(cents) / 100;
}

function rateBp(rate: string | number | undefined): number {
  return scaled(rate, 100);
}

function percentBp(value: string | number | undefined): number {
  const bp = scaled(value, 100);
  if (bp < 0 || bp > 10000) throw new MoneyError("El porcentaje debe estar entre 0 y 100.");
  return bp;
}

export function computeMoney(
  rawLines: MoneyLineInput[],
  globalDiscount?: MoneyGlobalDiscount
): MoneyResult {
  if (!rawLines.length) throw new MoneyError("Agrega al menos un producto a la factura.");
  if (rawLines.length > 200) throw new MoneyError("La factura admite máximo 200 líneas.");

  const prepared = rawLines.map((raw, index) => {
    const quantity = toNumber(raw.quantity);
    if (quantity <= 0) throw new MoneyError("La cantidad debe ser mayor que cero.");
    const qtyMilli = scaled(quantity, 1000);
    if (qtyMilli <= 0) throw new MoneyError("La cantidad debe ser al menos 0.001.");
    const unitPrice = toNumber(raw.unit_price);
    if (unitPrice < 0) throw new MoneyError("El precio unitario no puede ser negativo.");
    const priceMicro = scaled(unitPrice, 10000);
    const taxes = (raw.taxes || []).map((tax) => {
      const rate = toNumber(tax.rate);
      const fixed = toNumber(tax.fixed_amount);
      if (rate < 0 || fixed < 0) throw new MoneyError("Los impuestos no pueden ser negativos.");
      return {
        tax_id: String(tax.tax_id || ""),
        code: String(tax.code || ""),
        name: tax.name || "Impuesto",
        rate,
        fixed_amount: fixed,
        kind: (fixed > 0 ? "fixed" : "percent") as "fixed" | "percent",
      };
    });
    const percentBasis = taxes.filter((tax) => tax.kind === "percent").reduce((sum, tax) => sum + rateBp(tax.rate), 0);
    const fixedMicro = taxes
      .filter((tax) => tax.kind === "fixed")
      .reduce((sum, tax) => sum + scaled(tax.fixed_amount, 10000), 0);
    let netMicro = priceMicro;
    if (raw.price_includes_tax && taxes.length) {
      const baseMicro = Math.max(priceMicro - fixedMicro, 0);
      netMicro = divHalfUp(baseMicro * 10000, 10000 + percentBasis);
    }
    const grossCents = divHalfUp(netMicro * qtyMilli, 100000);

    const discountType = raw.discount_type || "";
    const discountValue = toNumber(raw.discount_value);
    let discountCents = 0;
    if (discountType === "percent") discountCents = divHalfUp(grossCents * percentBp(discountValue), 10000);
    else if (discountType === "amount") discountCents = scaled(discountValue, 100);
    else if (discountType) throw new MoneyError("El tipo de descuento debe ser porcentaje o valor.");
    if (discountCents < 0) throw new MoneyError("El descuento no puede ser negativo.");
    if (discountCents > grossCents) throw new MoneyError("El descuento no puede superar el valor de la línea.");

    return {
      index,
      qtyMilli,
      unitPrice,
      netMicro,
      grossCents,
      discountCents,
      discountType,
      discountValue,
      priceIncludesTax: Boolean(raw.price_includes_tax),
      taxBehavior: raw.tax_behavior || "taxed",
      taxes,
    };
  });

  const netBeforeGlobal = prepared.map((line) => line.grossCents - line.discountCents);
  const eligible = netBeforeGlobal.map((value, index) => (value > 0 ? index : -1)).filter((index) => index >= 0);
  const totalBefore = eligible.reduce((sum, index) => sum + netBeforeGlobal[index], 0);

  const globalType = globalDiscount?.type || "";
  const globalValue = toNumber(globalDiscount?.value);
  let globalCents = 0;
  if (globalType === "percent") globalCents = divHalfUp(totalBefore * percentBp(globalValue), 10000);
  else if (globalType === "amount") globalCents = scaled(globalValue, 100);
  else if (globalType) throw new MoneyError("El descuento general debe ser porcentaje o valor.");
  if (globalCents < 0) throw new MoneyError("El descuento general no puede ser negativo.");
  if (globalCents > totalBefore) throw new MoneyError("El descuento general no puede superar el subtotal neto.");

  const shares = new Array(prepared.length).fill(0);
  if (globalCents > 0) {
    let assigned = 0;
    const remainders: Array<{ remainder: number; weight: number; index: number }> = [];
    eligible.forEach((index) => {
      const weight = netBeforeGlobal[index];
      const exact = globalCents * weight;
      const base = Math.floor(exact / totalBefore);
      shares[index] = base;
      assigned += base;
      remainders.push({ remainder: exact % totalBefore, weight, index });
    });
    let leftover = globalCents - assigned;
    remainders.sort((a, b) => b.remainder - a.remainder || b.weight - a.weight || a.index - b.index);
    let cursor = 0;
    while (leftover > 0) {
      shares[remainders[cursor % remainders.length].index] += 1;
      leftover -= 1;
      cursor += 1;
    }
  }

  const groups = new Map<
    string,
    { tax_id: string; code: string; name: string; rate: number; kind: "percent" | "fixed"; taxableBase: number; amount: number }
  >();
  const lines: MoneyLineResult[] = [];
  let subtotalGross = 0;
  let lineDiscountTotal = 0;
  let globalTotal = 0;
  let subtotalNet = 0;
  let taxExclusive = 0;
  let taxTotal = 0;
  let total = 0;

  prepared.forEach((line) => {
    const globalShare = shares[line.index];
    const netCents = line.grossCents - line.discountCents - globalShare;
    if (netCents < 0) throw new MoneyError("El descuento supera el valor neto de la línea.");
    let lineTaxTotal = 0;
    const lineTaxes: MoneyLineTaxResult[] = [];
    line.taxes.forEach((tax) => {
      let amountCents: number;
      let taxableCents: number;
      if (tax.kind === "fixed") {
        amountCents = divHalfUp(scaled(tax.fixed_amount, 10000) * line.qtyMilli, 100000);
        taxableCents = 0;
      } else {
        amountCents = divHalfUp(netCents * rateBp(tax.rate), 10000);
        taxableCents = netCents;
      }
      lineTaxes.push({
        tax_id: tax.tax_id,
        code: tax.code,
        name: tax.name,
        rate: tax.rate,
        kind: tax.kind,
        taxable_base: money(taxableCents),
        amount: money(amountCents),
        per_unit_amount: tax.kind === "fixed" ? tax.fixed_amount : 0,
      });
      lineTaxTotal += amountCents;
      const key = `${tax.tax_id}|${tax.rate}|${tax.kind}`;
      const existing = groups.get(key) || {
        tax_id: tax.tax_id,
        code: tax.code,
        name: tax.name,
        rate: tax.rate,
        kind: tax.kind,
        taxableBase: 0,
        amount: 0,
      };
      existing.taxableBase += taxableCents;
      existing.amount += amountCents;
      groups.set(key, existing);
    });
    if (lineTaxes.length) taxExclusive += netCents;
    subtotalGross += line.grossCents;
    lineDiscountTotal += line.discountCents;
    globalTotal += globalShare;
    subtotalNet += netCents;
    taxTotal += lineTaxTotal;
    total += netCents + lineTaxTotal;
    lines.push({
      quantity: line.qtyMilli / 1000,
      unit_price: line.unitPrice,
      net_unit_price: line.netMicro / 10000,
      gross_amount: money(line.grossCents),
      discount_amount: money(line.discountCents),
      global_discount_amount: money(globalShare),
      net_amount: money(netCents),
      tax_amount: money(lineTaxTotal),
      total: money(netCents + lineTaxTotal),
      taxes: lineTaxes,
      has_taxes: lineTaxes.length > 0,
    });
  });

  return {
    lines,
    subtotal_gross: money(subtotalGross),
    line_discount_total: money(lineDiscountTotal),
    global_discount_total: money(globalTotal),
    subtotal_net: money(subtotalNet),
    tax_total: money(taxTotal),
    total: money(total),
    tax_exclusive_amount: money(taxExclusive),
    tax_inclusive_amount: money(subtotalNet + taxTotal),
    payable_amount: money(total),
    tax_groups: Array.from(groups.values()).map((group) => ({
      tax_id: group.tax_id,
      code: group.code,
      name: group.name,
      rate: group.rate,
      kind: group.kind,
      taxable_base: money(group.taxableBase),
      amount: money(group.amount),
    })),
    global_discount_input: { type: globalType, value: globalValue },
  };
}

export function formatMoneyCOP(value: number | string | null | undefined): string {
  const amount = toNumber(value);
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}
