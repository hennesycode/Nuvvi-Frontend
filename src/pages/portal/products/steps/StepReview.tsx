import { AlertTriangle, CheckCircle2, ClipboardCheck, Coins, Image as ImageIcon, Package, ShieldCheck, Warehouse } from "lucide-react";
import {
  computePricing,
  formatCOP,
  formatPercent,
} from "../productCalculations";
import { PRICE_MODE_LABELS, PRODUCT_TYPE_LABELS, TAX_BEHAVIOR_LABELS, hasVisibleCosts } from "../productTypes";
import type { StepReviewProps } from "../stepTypes";
import { Field, FormSection, InlineAlert, Switch } from "../wizardFields";

export function StepReview({
  state,
  errors,
  showErrors,
  related,
  patch,
  editing = false,
  warnings,
  blockers,
}: StepReviewProps) {
  const isVariant = state.productType === "variant";
  const showCosts = hasVisibleCosts(state.variants);
  const category = (related?.categories || []).find((item) => String(item.id) === state.category);
  const brand = (related?.brands || []).find((item) => String(item.id) === state.brand);
  const unit = (related?.units || []).find((item) => String(item.id) === state.unit);
  const warehouse = (related?.warehouses || []).find((item) => String(item.id) === state.stock.warehouse);
  const location = (related?.locations || []).find((item) => String(item.id) === state.stock.location);
  const primaryImage = state.images.find((image) => image.isPrimary) || state.images[0];
  const taxes = state.taxes.map((tax) => ({ rate: tax.rate, fixedAmount: tax.fixedAmount }));

  const generalRows: Array<[string, string]> = [
    ["Nombre", state.name || "—"],
    ["Tipo", PRODUCT_TYPE_LABELS[state.productType]],
    ["SKU", isVariant ? state.sku ? `Prefijo ${state.sku}` : "Automático por variante" : state.autoSku ? "Automático" : state.sku || "—"],
    ["Código de barras", isVariant ? "Por variante" : state.barcode || "—"],
    ["Categoría", category ? category.path || category.name : "Sin categoría"],
    ["Marca", brand?.name || "Sin marca"],
    ["Unidad", unit ? unit.alias || unit.name : "Sin unidad"],
    ["Modelo", state.modelName || "—"],
    ["Referencia", state.commercialReference || "—"],
    ["Estándar de identificación", state.identificationStandardId || "Sin configurar"],
  ];

  const stockRows: Array<[string, string]> = [
    [editing ? "Stock actual" : "Stock inicial", state.stock.initialStock || "0"],
    ["Punto de reposición", state.stock.reorderPoint || "Sin configurar"],
    ["Almacén preferido", warehouse ? `${warehouse.code} · ${warehouse.name}` : "Sin preferencia"],
    ["Ubicación preferida", location ? location.path || location.name : "Sin preferencia"],
  ];

  return (
    <div className="space-y-4">
      {blockers.length > 0 && (
        <InlineAlert tone="error">
          <span className="block font-bold">Revisa estos puntos antes de guardar:</span>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        </InlineAlert>
      )}
      {warnings.length > 0 && (
        <InlineAlert tone="warning">
          <span className="block font-bold">Advertencias (no bloquean el guardado):</span>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </InlineAlert>
      )}

      <FormSection icon={<Package size={16} />} title="Información general" description="Resumen de los datos comerciales y de identificación.">
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-2xl border border-[#EAF3FB] bg-[#F4F9FD] text-[#8AA0B3]">
            <Package size={26} />
          </div>
          <dl className="grid flex-1 gap-2 sm:grid-cols-2">
            {generalRows.map(([label, value]) => (
              <div key={label} className="rounded-xl border border-[#EAF3FB] bg-[#FBFDFF] px-3 py-2">
                <dt className="text-[10px] font-bold uppercase tracking-wide text-[#6C8398]">{label}</dt>
                <dd className="mt-0.5 truncate text-xs font-semibold text-[#102F4B]">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="mt-3 flex items-center gap-2 text-[11px] text-[#526E85]">
          <ImageIcon size={13} className="text-[#246FC1]" />
          {state.images.length} imagen(es) · {primaryImage ? "con principal definida" : "sin imagen principal"}
        </div>
        {state.description && (
          <p className="mt-2 line-clamp-3 rounded-xl border border-[#EAF3FB] bg-white p-2.5 text-[11px] leading-snug text-[#526E85]">
            {state.description}
          </p>
        )}
      </FormSection>

      <FormSection
        icon={<ClipboardCheck size={16} />}
        title={isVariant ? "Variantes" : "Presentación"}
        description={isVariant ? `${state.variants.length} combinación(es) configuradas.` : "Presentación única del producto simple."}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-xs">
            <caption className="sr-only">Resumen de variantes y precios</caption>
            <thead className="bg-[#F8FCFF] text-[10px] uppercase tracking-wide text-[#6C8398]">
              <tr>
                <th scope="col" className="px-2 py-2 font-bold">Variante</th>
                <th scope="col" className="px-2 py-2 font-bold">SKU</th>
                <th scope="col" className="px-2 py-2 font-bold">Modalidad</th>
                {showCosts && <th scope="col" className="px-2 py-2 font-bold">Costo</th>}
                <th scope="col" className="px-2 py-2 font-bold">Base</th>
                <th scope="col" className="px-2 py-2 font-bold">Impuestos</th>
                <th scope="col" className="px-2 py-2 font-bold">Final</th>
                {showCosts && <th scope="col" className="px-2 py-2 font-bold">Margen</th>}
                <th scope="col" className="px-2 py-2 font-bold">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F8FF]">
              {state.variants.map((variant, index) => {
                const preview = computePricing({
                  cost: variant.cost,
                  priceMode: variant.priceMode,
                  priceValue: variant.priceValue,
                  priceIncludesTax: variant.priceIncludesTax,
                  taxes,
                });
                return (
                  <tr key={variant.key || index}>
                    <th scope="row" className="px-2 py-2 text-left font-semibold text-[#102F4B]">
                      {variant.labels.length ? variant.labels.join(" · ") : "Producto simple"}
                    </th>
                    <td className="px-2 py-2 font-mono text-[11px] text-[#526E85]">{variant.sku || "Automático"}</td>
                    <td className="px-2 py-2 text-[#526E85]">{PRICE_MODE_LABELS[variant.priceMode]}</td>
                    {showCosts && <td className="px-2 py-2 text-[#526E85]">{formatCOP(preview.cost)}</td>}
                    <td className="px-2 py-2 text-[#526E85]">{formatCOP(preview.basePrice)}</td>
                    <td className="px-2 py-2 text-[#526E85]">{formatCOP(preview.taxAmount)}</td>
                    <td className="px-2 py-2 font-bold text-[#102F4B]">{formatCOP(preview.finalPrice)}</td>
                    {showCosts && (
                      <td className="px-2 py-2 text-[#526E85]">
                        {preview.valid ? `${formatPercent(preview.marginPercent)} %` : "—"}
                      </td>
                    )}
                    <td className="px-2 py-2">
                      <span
                        className={
                          variant.isActive
                            ? "inline-flex rounded-full border border-[#B9E6D6] bg-[#ECFAF4] px-1.5 py-0.5 text-[10px] font-bold text-[#178C68]"
                            : "inline-flex rounded-full border border-[#E3EBF2] bg-[#F4F7FA] px-1.5 py-0.5 text-[10px] font-bold text-[#6C8398]"
                        }
                      >
                        {variant.isActive ? "Activa" : "Inactiva"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </FormSection>

      <div className="grid gap-4 lg:grid-cols-2">
        <FormSection icon={<Coins size={16} />} title="Precios e impuestos" description="Comportamiento fiscal y cálculo final por variante.">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#EAF3FB] bg-[#FBFDFF] px-3 py-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">Comportamiento</span>
              <span className="text-xs font-extrabold text-[#102F4B]">{TAX_BEHAVIOR_LABELS[state.taxBehavior]}</span>
            </div>
            {(state.taxBehavior === "taxed" ? state.taxes : []).length === 0 ? (
              <p className="text-[11px] text-[#6C8398]">Sin impuestos configurados.</p>
            ) : (
              <ul className="space-y-1.5">
                {state.taxes.map((tax) => (
                  <li
                    key={tax.taxId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#EAF3FB] bg-white px-3 py-2 text-[11px]"
                  >
                    <span className="font-semibold text-[#102F4B]">{tax.name || tax.code || tax.taxId}</span>
                    <span className="text-[#526E85]">
                      {formatPercent(tax.rate)} % · {formatCOP(tax.fixedAmount)} fijo
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="flex items-start gap-1.5 text-[10px] text-[#8AA0B3]">
              <ShieldCheck size={12} className="mt-0.5 shrink-0" /> Los valores mostrados son una vista previa; el backend
              recalcula impuestos y precios al guardar.
            </p>
          </div>
        </FormSection>

        <FormSection icon={<Warehouse size={16} />} title="Inventario" description="Política de stock del producto.">
          <dl className="grid gap-2 sm:grid-cols-2">
            {stockRows.map(([label, value]) => (
              <div key={label} className="rounded-xl border border-[#EAF3FB] bg-[#FBFDFF] px-3 py-2">
                <dt className="text-[10px] font-bold uppercase tracking-wide text-[#6C8398]">{label}</dt>
                <dd className="mt-0.5 truncate text-xs font-semibold text-[#102F4B]">{value}</dd>
              </div>
            ))}
          </dl>
          {!editing && Number(state.stock.initialStock || 0) > 0 && (
            <p className="mt-2 flex items-start gap-1.5 text-[10px] text-[#246FC1]">
              <CheckCircle2 size={12} className="mt-0.5 shrink-0" /> Se creará automáticamente un movimiento de entrada
              confirmado con el stock inicial.
            </p>
          )}
        </FormSection>
      </div>

      <FormSection icon={<AlertTriangle size={16} />} title="Confirmación" description="Último paso antes de guardar los cambios.">
        <Field
          label="Confirmo que revisé la información del producto"
          error={showErrors ? errors.confirmed : null}
          hint="Puedes volver a cualquier paso para corregir antes de guardar."
        >
          <Switch
            checked={state.confirmed}
            onChange={(next) => patch({ confirmed: next })}
            label="Confirmo que revisé la información del producto"
            description="Verifica precios, variantes e inventario antes de guardar."
          />
        </Field>
      </FormSection>
    </div>
  );
}
