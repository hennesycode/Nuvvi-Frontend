import { useMemo } from "react";
import {
  AlertCircle,
  Boxes,
  Loader2,
  Palette,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/SearchableSelect";
import { expectedCombinationCount, formatCOP } from "../productCalculations";
import type { ProductAttributeRecord, VariantDraft } from "../productTypes";
import type { StepVariantsProps } from "../stepTypes";
import { Field, FieldInfo, FormSection, InlineAlert, MoneyInput, Switch, TextInput } from "../wizardFields";

const PRICE_MODE_SELECT_OPTIONS = [
  { value: "direct", label: "Precio directo", keywords: "precio" },
  { value: "markup", label: "Recargo %", keywords: "markup recargo" },
  { value: "margin", label: "Margen %", keywords: "margen" },
];

function attributeById(attributes: ProductAttributeRecord[] | undefined, id: string) {
  return (attributes || []).find((attribute) => String(attribute.id) === String(id));
}

export function StepVariants({
  state,
  errors,
  showErrors,
  related,
  relatedLoading,
  patch,
  attributesDirty,
  generating,
  onGenerate,
  patchVariant,
  removeVariant,
}: StepVariantsProps) {
  const attributes = useMemo(() => related?.attributes || [], [related]);
  const selectedAttributeIds = state.attributes.map((selection) => selection.attributeId);
  const addAttributeOptions = useMemo<SearchableSelectOption[]>(
    () =>
      attributes
        .filter((attribute) => attribute.is_active !== false && !selectedAttributeIds.includes(String(attribute.id)))
        .map((attribute) => ({
          value: String(attribute.id),
          label: attribute.name,
          sublabel: `${(attribute.values || []).filter((value) => value.is_active !== false).length} valores`,
          keywords: `${attribute.name} ${attribute.code || ""}`,
          group: "Atributos disponibles",
        })),
    [attributes, selectedAttributeIds]
  );

  const expected = expectedCombinationCount(state.attributes);
  const usableSelections = state.attributes.filter(
    (selection) => selection.attributeId && selection.valueIds.length > 0
  );
  const showError = (key: string) => (showErrors ? errors[key] : null);

  const addAttribute = (attributeId: string) => {
    if (!attributeId) return;
    patch({ attributes: [...state.attributes, { attributeId, valueIds: [] }] });
  };

  const removeAttribute = (attributeId: string) => {
    patch({ attributes: state.attributes.filter((selection) => selection.attributeId !== attributeId) });
  };

  const addValue = (attributeId: string, valueId: string) => {
    if (!valueId) return;
    const numeric = Number(valueId);
    if (!Number.isFinite(numeric)) return;
    patch({
      attributes: state.attributes.map((selection) =>
        selection.attributeId === attributeId && !selection.valueIds.includes(numeric)
          ? { ...selection, valueIds: [...selection.valueIds, numeric] }
          : selection
      ),
    });
  };

  const removeValue = (attributeId: string, valueId: number) => {
    patch({
      attributes: state.attributes.map((selection) =>
        selection.attributeId === attributeId
          ? { ...selection, valueIds: selection.valueIds.filter((value) => value !== valueId) }
          : selection
      ),
    });
  };

  return (
    <div className="space-y-4">
      <FormSection
        icon={<Palette size={16} />}
        title="Atributos y valores"
        description="Elige los atributos existentes y los valores que generarán las combinaciones."
        actions={
          <button
            type="button"
            onClick={onGenerate}
            disabled={generating || expected === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#246FC1] px-3 text-xs font-bold text-white transition-colors hover:bg-[#1F5FA8] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {generating ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {generating ? "Generando…" : "Generar combinaciones"}
          </button>
        }
      >
        <div className="space-y-3">
          <div>
            <div className="mb-1 flex items-center gap-1.5">
              <label htmlFor="add-attribute" className="text-[11px] font-bold text-[#39566F]">
                Añadir atributo
              </label>
              <FieldInfo text="Características que diferencian cada presentación del producto. Ej: Color (Rojo, Azul) o Talla (S, M, L)." />
            </div>
            <SearchableSelect
              id="add-attribute"
              options={addAttributeOptions}
              value=""
              onChange={addAttribute}
              placeholder={
                attributes.length === 0
                  ? "No hay atributos registrados"
                  : addAttributeOptions.length === 0
                  ? "Todos los atributos ya están seleccionados"
                  : "Selecciona un atributo"
              }
              searchPlaceholder="Buscar atributo…"
              emptyText="No hay atributos coincidentes"
              loading={relatedLoading}
              disabled={attributes.length === 0 || addAttributeOptions.length === 0}
            />
            <p className="mt-1 text-[11px] text-[#6C8398]">
              Los atributos y valores se crean en Inventario → Configuración → Atributos.
            </p>
          </div>

          {state.attributes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D9ECFA] bg-[#FBFDFF] px-4 py-8 text-center">
              <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-[#EEF6FF] text-[#246FC1]">
                <Boxes size={20} />
              </span>
              <h4 className="mt-2 text-sm font-extrabold text-[#102F4B]">Aún no hay atributos seleccionados</h4>
              <p className="mx-auto mt-1 max-w-md text-[11px] leading-snug text-[#6C8398]">
                Añade al menos un atributo (por ejemplo Color o Talla) con sus valores y genera las combinaciones.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {state.attributes.map((selection) => {
                const attribute = attributeById(attributes, selection.attributeId);
                if (!attribute) return null;
                const selectedValues = (attribute.values || []).filter((value) => selection.valueIds.includes(value.id));
                const availableValues = (attribute.values || []).filter(
                  (value) => value.is_active !== false && !selection.valueIds.includes(value.id)
                );
                return (
                  <li key={selection.attributeId} className="rounded-xl border border-[#EAF3FB] bg-[#FBFDFF] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-[#102F4B]">{attribute.name}</p>
                        <p className="mt-0.5 text-[11px] text-[#6C8398]">
                          {selection.valueIds.length} valor(es) seleccionado(s)
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeAttribute(selection.attributeId)}
                        aria-label={`Quitar el atributo ${attribute.name}`}
                        title="Quitar atributo"
                        className="grid h-7 w-7 place-items-center rounded-lg text-[#526E85] transition-colors hover:bg-[#FFF1F3] hover:text-[#B23A48]"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {selectedValues.map((value) => (
                        <span
                          key={value.id}
                          className="inline-flex items-center gap-1 rounded-full border border-[#CFE3F7] bg-[#EEF6FF] px-2 py-1 text-[11px] font-bold text-[#246FC1]"
                        >
                          {value.value}
                          <button
                            type="button"
                            onClick={() => removeValue(selection.attributeId, value.id)}
                            aria-label={`Quitar el valor ${value.value}`}
                            className="rounded-full p-0.5 hover:bg-white/70"
                          >
                            <X size={11} />
                          </button>
                        </span>
                      ))}
                      <div className="w-full min-w-[180px] flex-1 sm:w-auto sm:flex-none">
                        <SearchableSelect
                          options={availableValues.map((value) => ({
                            value: String(value.id),
                            label: value.value,
                            group: attribute.name,
                          }))}
                          value=""
                          onChange={(valueId) => addValue(selection.attributeId, valueId)}
                          placeholder="Añadir valor"
                          searchPlaceholder={`Buscar valor de ${attribute.name}…`}
                          emptyText="No quedan valores disponibles"
                          ariaLabel={`Añadir valor de ${attribute.name}`}
                          disabled={availableValues.length === 0}
                          className="w-full sm:w-[170px]"
                        />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EAF3FB] bg-white px-3 py-2">
            <p className="text-[11px] font-medium text-[#526E85]">
              {expected === 0
                ? "Selecciona atributos completos para calcular las combinaciones."
                : `Se generarán ${expected} combinación(es) a partir de ${usableSelections.length} atributo(s).`}
            </p>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#246FC1]">
              <Plus size={12} /> {state.variants.length} variante(s) en la matriz
            </span>
          </div>

          {attributesDirty && (
            <InlineAlert tone="warning">
              Los atributos cambiaron desde la última generación. Vuelve a generar las combinaciones para actualizar la
              matriz antes de continuar.
            </InlineAlert>
          )}
          {showError("attributes") && (
            <p role="alert" className="text-xs font-medium text-[#B23A48]">
              {showError("attributes")}
            </p>
          )}
          {showError("generated") && (
            <p role="alert" className="text-xs font-medium text-[#B23A48]">
              {showError("generated")}
            </p>
          )}
          {(showError("count") || showError("duplicates") || showError("keys")) && (
            <div role="alert" className="flex items-start gap-1.5 text-xs font-medium text-[#B23A48]">
              <AlertCircle size={13} className="mt-0.5 shrink-0" />
              {showError("count") || showError("duplicates") || showError("keys")}
            </div>
          )}
        </div>
      </FormSection>

      <FormSection
        icon={<Boxes size={16} />}
        title="Matriz de variantes"
        description="Cada fila corresponde a una combinación. Ajusta SKU, código de barras, costo y precio."
      >
        {state.variants.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D9ECFA] bg-[#FBFDFF] px-4 py-8 text-center">
            <p className="text-sm font-extrabold text-[#102F4B]">Sin variantes generadas</p>
            <p className="mx-auto mt-1 max-w-md text-[11px] text-[#6C8398]">
              Genera las combinaciones para crear la matriz editable. Los SKU vacíos se generan automáticamente según la
              configuración de inventario.
            </p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[980px] text-left text-sm">
                <caption className="sr-only">Matriz editable de variantes del producto</caption>
                <thead className="bg-[#F8FCFF] text-[10px] uppercase tracking-wide text-[#6C8398]">
                  <tr>
                    <th scope="col" className="px-2 py-2 font-bold">Variante</th>
                    <th scope="col" className="px-2 py-2 font-bold">SKU</th>
                    <th scope="col" className="px-2 py-2 font-bold">Código de barras</th>
                    <th scope="col" className="px-2 py-2 font-bold">Costo</th>
                    <th scope="col" className="px-2 py-2 font-bold">Modalidad</th>
                    <th scope="col" className="px-2 py-2 font-bold">Precio / %</th>
                    <th scope="col" className="px-2 py-2 font-bold">Estado</th>
                    <th scope="col" className="px-2 py-2 text-right font-bold">Quitar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F8FF]">
                  {state.variants.map((variant, index) => (
                    <VariantRow
                      key={variant.key || `row-${index}`}
                      variant={variant}
                      index={index}
                      errors={showErrors ? errors : {}}
                      onPatch={(partial) => patchVariant(index, partial)}
                      onRemove={() => removeVariant(index)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <div className="divide-y divide-[#F1F8FF] md:hidden">
              {state.variants.map((variant, index) => (
                <VariantCard
                  key={variant.key || `card-${index}`}
                  variant={variant}
                  index={index}
                  errors={showErrors ? errors : {}}
                  onPatch={(partial) => patchVariant(index, partial)}
                  onRemove={() => removeVariant(index)}
                />
              ))}
            </div>
            <p className="mt-3 flex items-start gap-1.5 text-[11px] text-[#8A5A12]">
              <AlertCircle size={13} className="mt-0.5 shrink-0" />
              Las variantes eliminadas de la matriz se quitarán al guardar el producto.
            </p>
          </>
        )}
      </FormSection>
    </div>
  );
}

function priceLabel(mode: VariantDraft["priceMode"]) {
  if (mode === "markup") return "Recargo";
  if (mode === "margin") return "Margen";
  return "Precio";
}

function VariantRow({
  variant,
  index,
  errors,
  onPatch,
  onRemove,
}: {
  variant: VariantDraft;
  index: number;
  errors: Record<string, string | null | undefined>;
  onPatch: (partial: Partial<VariantDraft>) => void;
  onRemove: () => void;
}) {
  return (
    <tr className="align-top transition-colors hover:bg-[#FBFDFF]">
      <th scope="row" className="max-w-[180px] px-2 py-2.5 text-left font-normal">
        <p className="truncate text-xs font-bold text-[#102F4B]">
          {variant.labels.length ? variant.labels.join(" · ") : `Variante ${index + 1}`}
        </p>
        <p className="mt-0.5 text-[10px] text-[#8AA0B3]">{formatCOP(variant.cost)} costo</p>
      </th>
      <td className="px-2 py-2.5">
        <TextInput
          id={`variant-${index}-sku`}
          value={variant.sku}
          onChange={(value) => onPatch({ sku: value.toUpperCase() })}
          placeholder="Automático"
          maxLength={60}
          invalid={Boolean(errors[`variant-${index}-sku`])}
          ariaLabel={`SKU de la variante ${index + 1}`}
        />
        {errors[`variant-${index}-sku`] && (
          <p role="alert" className="mt-1 text-[10px] font-medium text-[#B23A48]">
            {errors[`variant-${index}-sku`]}
          </p>
        )}
      </td>
      <td className="px-2 py-2.5">
        <TextInput
          id={`variant-${index}-barcode`}
          value={variant.barcode}
          onChange={(value) => onPatch({ barcode: value })}
          placeholder="Opcional"
          maxLength={64}
          invalid={Boolean(errors[`variant-${index}-barcode`])}
          ariaLabel={`Código de barras de la variante ${index + 1}`}
        />
        {errors[`variant-${index}-barcode`] && (
          <p role="alert" className="mt-1 text-[10px] font-medium text-[#B23A48]">
            {errors[`variant-${index}-barcode`]}
          </p>
        )}
      </td>
      <td className="px-2 py-2.5">
        <MoneyInput
          id={`variant-${index}-cost`}
          value={variant.cost}
          onChange={(value) => onPatch({ cost: value })}
          placeholder="0"
          ariaLabel={`Costo de la variante ${index + 1}`}
          invalid={Boolean(errors[`variant-${index}-pricing`])}
        />
      </td>
      <td className="px-2 py-2.5">
        <SearchableSelect
          options={PRICE_MODE_SELECT_OPTIONS}
          value={variant.priceMode}
          onChange={(value) => onPatch({ priceMode: value as VariantDraft["priceMode"] })}
          ariaLabel={`Modalidad de precio de la variante ${index + 1}`}
          searchable={false}
          className="min-w-[130px]"
        />
      </td>
      <td className="px-2 py-2.5">
        {variant.priceMode === "direct" ? (
          <MoneyInput
            id={`variant-${index}-price`}
            value={variant.priceValue}
            onChange={(value) => onPatch({ priceValue: value })}
            placeholder="0"
            ariaLabel={`${priceLabel(variant.priceMode)} de la variante ${index + 1}`}
            invalid={Boolean(errors[`variant-${index}-pricing`])}
          />
        ) : (
          <TextInput
            id={`variant-${index}-price`}
            value={variant.priceValue}
            onChange={(value) => onPatch({ priceValue: value })}
            placeholder="0"
            inputMode="decimal"
            suffix="%"
            ariaLabel={`${priceLabel(variant.priceMode)} de la variante ${index + 1}`}
            invalid={Boolean(errors[`variant-${index}-pricing`])}
          />
        )}
      </td>
      <td className="px-2 py-2.5">
        <div className="flex items-center gap-1.5">
          <Switch
            compact
            checked={variant.isActive}
            onChange={(next) => onPatch({ isActive: next })}
            label={`Variante ${index + 1} activa`}
          />
          <span className={variant.isActive ? "text-[10px] font-semibold text-[#178C68]" : "text-[10px] font-semibold text-[#6C8398]"}>
            {variant.isActive ? "Activa" : "Inactiva"}
          </span>
        </div>
      </td>
      <td className="px-2 py-2.5 text-right">
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Quitar la variante ${index + 1}`}
          title="Quitar variante"
          className="grid h-8 w-8 place-items-center rounded-lg text-[#526E85] transition-colors hover:bg-[#FFF1F3] hover:text-[#B23A48]"
        >
          <Trash2 size={14} />
        </button>
      </td>
    </tr>
  );
}

function VariantCard({
  variant,
  index,
  errors,
  onPatch,
  onRemove,
}: {
  variant: VariantDraft;
  index: number;
  errors: Record<string, string | null | undefined>;
  onPatch: (partial: Partial<VariantDraft>) => void;
  onRemove: () => void;
}) {
  return (
    <article className="space-y-2.5 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-extrabold text-[#102F4B]">
            {variant.labels.length ? variant.labels.join(" · ") : `Variante ${index + 1}`}
          </p>
          <p className="text-[10px] text-[#8AA0B3]">{formatCOP(variant.cost)} costo</p>
        </div>
        <div className="flex items-center gap-1">
          <div className="flex items-center gap-1.5">
            <Switch
              compact
              checked={variant.isActive}
              onChange={(next) => onPatch({ isActive: next })}
              label={`Variante ${index + 1} activa`}
            />
            <span className={variant.isActive ? "text-[10px] font-semibold text-[#178C68]" : "text-[10px] font-semibold text-[#6C8398]"}>
              {variant.isActive ? "Activa" : "Inactiva"}
            </span>
          </div>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Quitar la variante ${index + 1}`}
            className="grid h-8 w-8 place-items-center rounded-lg text-[#526E85] hover:bg-[#FFF1F3] hover:text-[#B23A48]"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="SKU" htmlFor={`variant-${index}-sku-m`} error={errors[`variant-${index}-sku`]}>
          <TextInput
            id={`variant-${index}-sku-m`}
            value={variant.sku}
            onChange={(value) => onPatch({ sku: value.toUpperCase() })}
            placeholder="Automático"
            maxLength={60}
            ariaLabel={`SKU de la variante ${index + 1}`}
          />
        </Field>
        <Field label="Código de barras" htmlFor={`variant-${index}-barcode-m`} error={errors[`variant-${index}-barcode`]}>
          <TextInput
            id={`variant-${index}-barcode-m`}
            value={variant.barcode}
            onChange={(value) => onPatch({ barcode: value })}
            placeholder="Opcional"
            maxLength={64}
            ariaLabel={`Código de barras de la variante ${index + 1}`}
          />
        </Field>
        <Field label="Costo" htmlFor={`variant-${index}-cost-m`}>
          <MoneyInput
            id={`variant-${index}-cost-m`}
            value={variant.cost}
            onChange={(value) => onPatch({ cost: value })}
            placeholder="0"
            ariaLabel={`Costo de la variante ${index + 1}`}
          />
        </Field>
        <Field label="Modalidad" htmlFor={`variant-${index}-mode-m`}>
          <SearchableSelect
            id={`variant-${index}-mode-m`}
            options={PRICE_MODE_SELECT_OPTIONS}
            value={variant.priceMode}
            onChange={(value) => onPatch({ priceMode: value as VariantDraft["priceMode"] })}
            ariaLabel={`Modalidad de precio de la variante ${index + 1}`}
            searchable={false}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label={`${priceLabel(variant.priceMode)}${variant.priceMode === "direct" ? "" : " (%)"}`} htmlFor={`variant-${index}-price-m`} error={errors[`variant-${index}-pricing`]}>
            {variant.priceMode === "direct" ? (
              <MoneyInput
                id={`variant-${index}-price-m`}
                value={variant.priceValue}
                onChange={(value) => onPatch({ priceValue: value })}
                placeholder="0"
                ariaLabel={`${priceLabel(variant.priceMode)} de la variante ${index + 1}`}
              />
            ) : (
              <TextInput
                id={`variant-${index}-price-m`}
                value={variant.priceValue}
                onChange={(value) => onPatch({ priceValue: value })}
                inputMode="decimal"
                suffix="%"
                placeholder="0"
                ariaLabel={`${priceLabel(variant.priceMode)} de la variante ${index + 1}`}
              />
            )}
          </Field>
        </div>
      </div>
    </article>
  );
}
