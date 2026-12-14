import { useMemo } from "react";
import {
  Calculator,
  Coins,
  Info,
  Percent,
  Plus,
  ReceiptText,
  ShieldCheck,
  Trash2,
  Wand2,
} from "lucide-react";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/SearchableSelect";
import { cn } from "@/lib/utils";
import { computePricing, formatCOP, formatPercent, normalizeDecimalText } from "../productCalculations";
import { PRICE_MODE_OPTIONS } from "../productTypes";
import type { StepPricingProps } from "../stepTypes";
import type { VariantDraft } from "../productTypes";
import { Field, FieldInfo, FormSection, InlineAlert, MoneyInput, Switch, TextInput } from "../wizardFields";

const BEHAVIOR_OPTIONS = [
  { value: "taxed", label: "Gravado", description: "Aplica los impuestos seleccionados.", icon: ReceiptText },
  { value: "exempt", label: "Exento", description: "Sin impuestos sobre este producto.", icon: ShieldCheck },
  { value: "excluded", label: "Excluido", description: "No pertenece al hecho gravado.", icon: Info },
] as const;

export function StepPricing({
  state,
  errors,
  showErrors,
  related,
  relatedLoading,
  selectedKey,
  onSelectVariant,
  patchVariant,
  onTaxBehaviorChange,
  onAddTax,
  onRemoveTax,
  patchTax,
  onApplyToAll,
}: StepPricingProps) {
  const variantIndex = Math.max(
    0,
    state.variants.findIndex((variant, index) => (variant.key || `variant-${index}`) === selectedKey)
  );
  const selected = state.variants[variantIndex];
  const selectedId = selected ? selected.key || `variant-${variantIndex}` : "";

  const variantOptions = useMemo<SearchableSelectOption[]>(
    () =>
      state.variants.map((variant, index) => ({
        value: variant.key || `variant-${index}`,
        label: variant.labels.length ? variant.labels.join(" · ") : variant.sku || `Variante ${index + 1}`,
        sublabel: variant.sku ? `SKU ${variant.sku}` : "SKU automático",
        group: "Variantes",
      })),
    [state.variants]
  );

  const taxCatalogOptions = useMemo<SearchableSelectOption[]>(() => {
    const used = new Set(state.taxes.map((tax) => String(tax.taxId)));
    return (related?.taxes || [])
      .map((item) => {
        const value = String(item.id ?? "");
        const label = String(item.name_taxe || item.name || item.description || item.label || item.code || value);
        const code = String(item.code || "");
        return {
          value,
          label,
          sublabel: code ? `Código ${code}` : undefined,
          keywords: `${label} ${code}`,
          group: "Impuestos del catálogo",
          disabled: !value || used.has(value),
        };
      })
      .filter((option) => !option.disabled);
  }, [related, state.taxes]);

  const preview = computePricing({
    cost: selected?.cost,
    priceMode: selected?.priceMode,
    priceValue: selected?.priceValue,
    priceIncludesTax: selected?.priceIncludesTax,
    taxes: state.taxes.map((tax) => ({ rate: tax.rate, fixedAmount: tax.fixedAmount })),
  });
  const taxTotals = computePricing({
    cost: "0",
    priceMode: "direct",
    priceValue: "0",
    priceIncludesTax: false,
    taxes: state.taxes.map((tax) => ({ rate: tax.rate, fixedAmount: tax.fixedAmount })),
  });
  const showError = (key: string) => (showErrors ? errors[key] : null);
  const taxed = state.taxBehavior === "taxed";

  return (
    <div className="space-y-4">
      <FormSection icon={<ShieldCheck size={16} />} title="Comportamiento frente a impuestos" description="Define si el producto está gravado y qué impuestos aplica.">
        <div role="radiogroup" aria-label="Comportamiento de impuestos" className="grid gap-2 sm:grid-cols-3">
          {BEHAVIOR_OPTIONS.map((option) => {
            const selectedOption = state.taxBehavior === option.value;
            const Icon = option.icon;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selectedOption}
                onClick={() => onTaxBehaviorChange(option.value)}
                className={cn(
                  "flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]",
                  selectedOption ? "border-[#246FC1] bg-[#F1F8FF]" : "border-[#EAF3FB] bg-white hover:border-[#B6D8F4]"
                )}
              >
                <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg", selectedOption ? "bg-[#246FC1] text-white" : "bg-[#EEF6FF] text-[#246FC1]")}>
                  <Icon size={15} />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-extrabold text-[#102F4B]">{option.label}</span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-[#6C8398]">{option.description}</span>
                </span>
              </button>
            );
          })}
        </div>
        {showError("tax_behavior") && (
          <p role="alert" className="mt-2 text-xs font-medium text-[#B23A48]">
            {showError("tax_behavior")}
          </p>
        )}

        <div className="mt-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-bold text-[#39566F]">Impuestos del producto</p>
              <FieldInfo text="Impuestos aplicables al vender este producto (ej. IVA 19%, Impoconsumo 8%). Si es exento o excluido, no selecciones ninguno." />
            </div>
            <span className="text-[11px] font-semibold text-[#526E85]">
              {taxTotals.totalTaxRate !== "0" ? `${formatPercent(taxTotals.totalTaxRate)} %` : "Sin tasa"} ·{" "}
              {formatCOP(taxTotals.totalFixedAmount)} fijo
            </span>
          </div>

          {!taxed ? (
            <InlineAlert tone="info">
              Un producto {state.taxBehavior === "exempt" ? "exento" : "excluido"} no aplica impuestos. Si cambias a
              gravado podrás seleccionar impuestos del catálogo.
            </InlineAlert>
          ) : (
            <div className="space-y-2">
              <div className="max-w-md">
                <SearchableSelect
                  options={taxCatalogOptions}
                  value=""
                  onChange={(value) => {
                    const item = (related?.taxes || []).find((tax) => String(tax.id ?? "") === value);
                    if (item && value) onAddTax(item);
                  }}
                  placeholder={
                    relatedLoading
                      ? "Cargando catálogo…"
                      : taxCatalogOptions.length === 0
                      ? "No hay impuestos disponibles en el catálogo"
                      : "Añadir impuesto del catálogo"
                  }
                  searchPlaceholder="Buscar impuesto…"
                  emptyText="No hay impuestos coincidentes"
                  loading={relatedLoading}
                  disabled={!taxCatalogOptions.length}
                  ariaLabel="Añadir impuesto del catálogo"
                />
              </div>
              {state.taxes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#D9ECFA] bg-[#FBFDFF] px-3 py-4 text-center text-[11px] text-[#6C8398]">
                  Este producto no tiene impuestos configurados. Puedes agregar IVA u otros impuestos del catálogo.
                </div>
              ) : (
                <ul className="space-y-2">
                  {state.taxes.map((tax, index) => (
                    <li key={`${tax.taxId}-${index}`} className="rounded-xl border border-[#EAF3FB] bg-[#FBFDFF] p-2.5">
                      <div className="flex flex-wrap items-start gap-2">
                        <div className="min-w-[150px] flex-1">
                          <p className="text-xs font-bold text-[#102F4B]">{tax.name || tax.code || `Impuesto ${index + 1}`}</p>
                          <p className="text-[10px] text-[#8AA0B3]">{tax.code ? `Código ${tax.code}` : `ID ${tax.taxId}`}</p>
                        </div>
                        <div className="w-[110px]">
                          <Field label="Tasa" htmlFor={`tax-${index}-rate`} error={showError(`tax-${index}-rate`)}>
                            <TextInput
                              id={`tax-${index}-rate`}
                              value={tax.rate}
                              onChange={(value) => patchTax(index, { rate: value })}
                              inputMode="decimal"
                              suffix="%"
                              invalid={Boolean(showError(`tax-${index}-rate`))}
                              ariaLabel={`Tasa del impuesto ${index + 1}`}
                            />
                          </Field>
                        </div>
                        <div className="w-[130px]">
                          <Field label="Valor fijo" htmlFor={`tax-${index}-fixed`} error={showError(`tax-${index}-fixed`)}>
                            <MoneyInput
                              id={`tax-${index}-fixed`}
                              value={tax.fixedAmount}
                              onChange={(value) => patchTax(index, { fixedAmount: value })}
                              invalid={Boolean(showError(`tax-${index}-fixed`))}
                              ariaLabel={`Valor fijo del impuesto ${index + 1}`}
                            />
                          </Field>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveTax(index)}
                          aria-label={`Quitar el impuesto ${tax.name || index + 1}`}
                          title="Quitar impuesto"
                          className="mt-6 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#526E85] transition-colors hover:bg-[#FFF1F3] hover:text-[#B23A48]"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="flex items-start gap-1.5 text-[11px] text-[#6C8398]">
                <Info size={12} className="mt-0.5 shrink-0" /> Puedes combinar varios impuestos. El backend recalcula los
                valores al guardar.
              </p>
            </div>
          )}
        </div>
      </FormSection>

      <FormSection
        icon={<Calculator size={16} />}
        title="Costo y precio de venta"
        description="Ajusta la modalidad de precio y observa el cálculo en vivo."
        actions={
          state.variants.length > 1 ? (
            <button
              type="button"
              onClick={onApplyToAll}
              disabled={!selected}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#D9ECFA] bg-white px-2.5 text-[11px] font-bold text-[#246FC1] transition-colors hover:bg-[#F1F8FF] disabled:opacity-50"
            >
              <Wand2 size={13} /> Aplicar a todas
            </button>
          ) : null
        }
      >
        {state.variants.length === 0 ? (
          <InlineAlert tone="warning">Regresa al paso de variantes para generar al menos una presentación.</InlineAlert>
        ) : (
          <div className="space-y-4">
            {state.variants.length > 1 && (
              <Field label="Presentación a editar" htmlFor="pricing-variant" hint="El precio se guarda por variante.">
                <SearchableSelect
                  id="pricing-variant"
                  options={variantOptions}
                  value={selectedId}
                  onChange={onSelectVariant}
                  placeholder="Selecciona una variante"
                  searchPlaceholder="Buscar variante…"
                  searchable={false}
                />
              </Field>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Costo"
                htmlFor="pricing-cost"
                tooltip="Cuánto te cuesta comprar o producir 1 unidad (sin IVA si eres responsable). Ej: 20.000. Sirve para calcular tu utilidad y margen real."
                hint="Costo unitario de esta presentación. Es opcional si tu rol no gestiona costos."
              >
                <MoneyInput
                  id="pricing-cost"
                  value={selected?.cost || ""}
                  onChange={(value) => patchVariant(variantIndex, { cost: value })}
                  placeholder="0"
                  ariaLabel="Costo de la presentación"
                />
              </Field>
              <Field
                label="Modalidad de precio"
                htmlFor="pricing-mode"
                tooltip="Elige cómo calcular el precio: «Precio directo» (escribes el valor), «Recargo sobre costo» (sumas un % al costo) o «Margen deseado» (% de ganancia sobre la base)."
              >
                <SearchableSelect
                  id="pricing-mode"
                  options={PRICE_MODE_OPTIONS}
                  value={selected?.priceMode || "direct"}
                  onChange={(value) => patchVariant(variantIndex, { priceMode: value as VariantDraft["priceMode"] })}
                  placeholder="Selecciona la modalidad"
                  searchPlaceholder="Buscar modalidad…"
                  searchable={false}
                />
              </Field>
              <Field
                label={
                  selected?.priceMode === "markup"
                    ? "Recargo sobre el costo (%)"
                    : selected?.priceMode === "margin"
                    ? "Margen deseado (%)"
                    : "Precio de venta"
                }
                htmlFor="pricing-value"
                error={showError(`variant-${variantIndex}-pricing`)}
                tooltip={
                  selected?.priceMode === "markup"
                    ? "Porcentaje que le sumas al costo para fijar el precio base. Ej: si el costo es $ 20.000 y pones 50%, la base será $ 30.000 (y luego se suman impuestos)."
                    : selected?.priceMode === "margin"
                    ? "Porcentaje de utilidad que quieres ganar sobre el precio base (antes de IVA). Ej: si el costo es $ 20.000 y pones 50%, la base será $ 40.000 (equivale a 100% de recargo)."
                    : "Valor de venta de la presentación. Ej: 28.560. Activa «El precio incluye impuestos» si ese valor ya incluye IVA."
                }
                hint={
                  selected?.priceMode === "markup"
                    ? "Se suma al costo para obtener el precio de venta."
                    : selected?.priceMode === "margin"
                    ? "Porcentaje de utilidad sobre el precio de venta."
                    : "Precio que verá el cliente."
                }
              >
                {selected?.priceMode === "direct" ? (
                  <MoneyInput
                    id="pricing-value"
                    value={selected?.priceValue || ""}
                    onChange={(value) => patchVariant(variantIndex, { priceValue: value })}
                    placeholder="0"
                    invalid={Boolean(showError(`variant-${variantIndex}-pricing`))}
                    ariaLabel="Precio de venta"
                  />
                ) : (
                  <TextInput
                    id="pricing-value"
                    value={selected?.priceValue || ""}
                    onChange={(value) => patchVariant(variantIndex, { priceValue: value })}
                    inputMode="decimal"
                    suffix="%"
                    placeholder="0"
                    invalid={Boolean(showError(`variant-${variantIndex}-pricing`))}
                    ariaLabel="Porcentaje de recargo o margen"
                  />
                )}
              </Field>
              <div className="flex items-end">
                <div className="w-full">
                  {selected?.priceMode === "direct" ? (
                    <Switch
                      checked={Boolean(selected?.priceIncludesTax)}
                      onChange={(next) => patchVariant(variantIndex, { priceIncludesTax: next })}
                      label="El precio incluye impuestos"
                      description="Si está activo, el precio ingresado es el valor final con impuestos."
                    />
                  ) : (
                    <div className="flex items-start gap-2 rounded-xl border border-[#EAF3FB] bg-[#F8FCFF] px-3.5 py-2.5 text-[11px] leading-snug text-[#526E85]">
                      <Info size={14} className="mt-0.5 shrink-0 text-[#246FC1]" />
                      <span>
                        En{" "}
                        <strong>
                          {selected?.priceMode === "margin" ? "Margen deseado" : "Recargo sobre costo"}
                        </strong>
                        , el porcentaje se calcula sobre la <strong>base gravable</strong> (utilidad real) y los
                        impuestos se suman automáticamente para obtener el precio final.
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#D9ECFA] bg-gradient-to-br from-[#F8FCFF] to-white p-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-[#102F4B]">
                  <Coins size={14} className="text-[#246FC1]" /> Vista previa del cálculo
                </h4>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-[#8AA0B3]">Solo referencia</span>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  ["Costo", formatCOP(preview.cost)],
                  ["Base gravable", formatCOP(preview.basePrice)],
                  ["Impuestos", formatCOP(preview.taxAmount)],
                  ["Precio final", formatCOP(preview.finalPrice)],
                  ["Utilidad", formatCOP(preview.profit)],
                  ["Margen", `${formatPercent(preview.marginPercent)} %`],
                  ["Recargo", preview.markupPercent === null ? "—" : `${formatPercent(preview.markupPercent)} %`],
                  ["Tasa total", `${formatPercent(preview.totalTaxRate)} %`],
                  ["Valor fijo", formatCOP(preview.totalFixedAmount)],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-[#EAF3FB] bg-white px-2.5 py-2">
                    <dt className="text-[10px] font-bold uppercase tracking-wide text-[#6C8398]">{label}</dt>
                    <dd className="mt-0.5 truncate text-sm font-extrabold text-[#102F4B]">{value}</dd>
                  </div>
                ))}
              </dl>
              {!preview.valid && preview.error && (
                <p role="alert" className="mt-2 flex items-start gap-1.5 text-[11px] font-semibold text-[#B23A48]">
                  <Percent size={12} className="mt-0.5 shrink-0" /> {preview.error}
                </p>
              )}
              <p className="mt-2 text-[10px] leading-snug text-[#8AA0B3]">
                Cálculo aproximado con redondeo HALF_UP a 4 decimales. El backend es la autoridad y recalcula al guardar.
              </p>
            </div>
          </div>
        )}
      </FormSection>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#EAF3FB] bg-[#FBFDFF] px-3 py-2 text-[11px] text-[#526E85]">
        <Plus size={12} className="text-[#246FC1]" />
        {normalizeDecimalText(state.taxes[0]?.rate ?? "") ? "Impuesto principal configurado." : "Sin impuesto principal."}
        <span className="text-[#8AA0B3]">·</span>
        El comportamiento fiscal se valida nuevamente al emitir documentos.
      </div>
    </div>
  );
}
