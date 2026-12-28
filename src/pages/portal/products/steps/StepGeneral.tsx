import { useMemo } from "react";
import {
  Barcode,
  Boxes,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Package,
  Ruler,
  Tag,
  Tags,
} from "lucide-react";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/SearchableSelect";
import { cn } from "@/lib/utils";
import { ProductImagesField } from "../ProductImagesField";
import { ProductAvailabilityHint } from "../productsUi";
import type { StepGeneralProps } from "../stepTypes";
import { Field, FieldInfo, FormSection, Switch, TextInput } from "../wizardFields";

const DESCRIPTION_MAX = 2000;

export function StepGeneral({
  state,
  errors,
  showErrors,
  related,
  relatedLoading,
  patch,
  skuAvailability,
  barcodeAvailability,
  onTypeChange,
  onAddImages,
  onRemoveImage,
  onDeleteExistingImage,
  onPatchImage,
  deletingImageId,
  companyId,
  productId,
}: StepGeneralProps) {
  const isVariant = state.productType === "variant";

  const categoryOptions = useMemo<SearchableSelectOption[]>(
    () =>
      (related?.categories || []).map((category) => ({
        value: String(category.id),
        label: category.path || category.name,
        sublabel: category.is_active ? undefined : "Inactiva",
        disabled: !category.is_active,
        keywords: category.name,
        group: "Categorías",
      })),
    [related]
  );

  const brandOptions = useMemo<SearchableSelectOption[]>(
    () =>
      (related?.brands || []).map((brand) => ({
        value: String(brand.id),
        label: brand.name,
        sublabel: brand.is_active ? undefined : "Inactiva",
        disabled: !brand.is_active,
        group: "Marcas",
      })),
    [related]
  );

  const unitOptions = useMemo<SearchableSelectOption[]>(
    () =>
      (related?.units || []).map((unit) => ({
        value: String(unit.id),
        label: unit.alias || unit.name,
        sublabel: unit.code ? `Código ${unit.code}` : undefined,
        disabled: unit.is_active === false,
        keywords: `${unit.name} ${unit.alias || ""} ${unit.code || ""}`,
        group: "Unidades habilitadas",
      })),
    [related]
  );

  const identificationOptions = useMemo<SearchableSelectOption[]>(
    () =>
      (related?.identificationStandards || []).map((item) => {
        const value = String(item.id ?? "");
        const label = String(item.name || item.description || item.label || item.code || value);
        return {
          value,
          label,
          sublabel: item.code ? `Código ${item.code}` : undefined,
          keywords: `${label} ${item.code || ""}`,
          group: "Catálogo oficial DIAN",
        };
      }),
    [related]
  );

  const showError = (key: string) => (showErrors ? errors[key] : null);
  const skuManual = !state.autoSku && !isVariant;
  const skuStatus = skuManual ? skuAvailability : { status: "idle" as const };
  const barcodeStatus = !isVariant && state.barcode.trim() ? barcodeAvailability : { status: "idle" as const };

  return (
    <div className="space-y-4">
      <FormSection icon={<Package size={16} />} title="Información general" description="Datos comerciales que identifican el producto.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field
              label="Nombre del producto"
              htmlFor="product-name"
              required
              error={showError("name")}
              counter={`${state.name.length}/200`}
              tooltip="Nombre comercial que aparecerá en facturas, catálogo y reportes. Se guarda en mayúsculas. Ej: CAMISETA ALGODÓN MANGA CORTA."
            >
              <TextInput
                id="product-name"
                value={state.name}
                onChange={(value) => patch({ name: value.toUpperCase() })}
                placeholder="EJ. CAMISETA ALGODÓN MANGA CORTA"
                maxLength={200}
                invalid={Boolean(showError("name"))}
              />
            </Field>
          </div>
          <Field
            label="Categoría"
            htmlFor="product-category"
            hint="Organiza el producto dentro del catálogo."
            tooltip="Agrupación comercial para filtrar y organizar tu inventario. Ej: ROPA, BEBIDAS, TECNOLOGÍA."
          >
            <SearchableSelect
              id="product-category"
              options={categoryOptions}
              value={state.category}
              onChange={(value) => patch({ category: value })}
              placeholder="Sin categoría"
              searchPlaceholder="Buscar categoría…"
              emptyText="No hay categorías registradas"
              loading={relatedLoading}
              clearable={Boolean(state.category)}
            />
          </Field>
          <Field
            label="Marca"
            htmlFor="product-brand"
            hint="Fabricante o marca comercial."
            tooltip="Fabricante o marca comercial del artículo. Ej: NIKE, SAMSUNG, GENÉRICO."
          >
            <SearchableSelect
              id="product-brand"
              options={brandOptions}
              value={state.brand}
              onChange={(value) => patch({ brand: value })}
              placeholder="Sin marca"
              searchPlaceholder="Buscar marca…"
              emptyText="No hay marcas registradas"
              loading={relatedLoading}
              clearable={Boolean(state.brand)}
            />
          </Field>
          <Field
            label="Unidad de medida"
            htmlFor="product-unit"
            required
            error={showError("unit")}
            hint={related && !related.units.length ? "No hay unidades habilitadas. Configúralas en Inventario → Configuración." : undefined}
            tooltip="Unidad en la que vendes y cuentas el stock del producto ante la DIAN. Ej: Unidad (94), Kilogramo (KGM), Litro (LTR)."
          >
            <SearchableSelect
              id="product-unit"
              options={unitOptions}
              value={state.unit}
              onChange={(value) => patch({ unit: value })}
              placeholder="Selecciona la unidad"
              searchPlaceholder="Buscar unidad…"
              emptyText="No hay unidades habilitadas"
              loading={relatedLoading}
              invalid={Boolean(showError("unit"))}
            />
          </Field>
          <Field
            label="Estándar de identificación"
            htmlFor="product-identification"
            hint="Se usa para identificar el ítem en facturación electrónica."
            tooltip="Tipo de código estándar usado en facturación electrónica DIAN. Si usas tu SKU interno, elige «Estándar de adopción del contribuyente» (999); si usas EAN/GTIN, elige GTIN (010)."
          >
            <SearchableSelect
              id="product-identification"
              options={identificationOptions}
              value={state.identificationStandardId}
              onChange={(value) => patch({ identificationStandardId: value })}
              placeholder="Sin configurar"
              searchPlaceholder="Buscar estándar…"
              emptyText="No hay estándares en el catálogo"
              loading={relatedLoading}
              clearable={Boolean(state.identificationStandardId)}
            />
          </Field>
          <Field
            label="Referencia comercial"
            htmlFor="product-reference"
            hint="Opcional. Código interno del proveedor o catálogo."
            counter={`${state.commercialReference.length}/80`}
            tooltip="Código de catálogo o referencia del fabricante/proveedor (en mayúsculas). Ej: REF-2026-AZ."
          >
            <TextInput
              id="product-reference"
              value={state.commercialReference}
              onChange={(value) => patch({ commercialReference: value.toUpperCase() })}
              placeholder="EJ. REF-2026"
              maxLength={80}
            />
          </Field>
          <Field
            label="Modelo"
            htmlFor="product-model"
            hint="Opcional."
            counter={`${state.modelName.length}/120`}
            tooltip="Versión, línea o modelo específico del producto (en mayúsculas). Ej: CLASSIC FIT, PRO MAX."
          >
            <TextInput
              id="product-model"
              value={state.modelName}
              onChange={(value) => patch({ modelName: value.toUpperCase() })}
              placeholder="EJ. CLASSIC FIT"
              maxLength={120}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field
              label="Descripción"
              htmlFor="product-description"
              hint="Opcional. Se usa en el detalle del producto."
              counter={`${state.description.length}/${DESCRIPTION_MAX}`}
              tooltip="Detalle adicional de materiales, presentación o especificaciones (en mayúsculas). Ej: 100% ALGODÓN PEINADO, CUELLO REDONDO."
            >
              <textarea
                id="product-description"
                value={state.description}
                onChange={(event) => patch({ description: event.target.value.toUpperCase() })}
                maxLength={DESCRIPTION_MAX}
                rows={3}
                placeholder="DESCRIBE EL PRODUCTO, MATERIALES O CARACTERÍSTICAS RELEVANTES"
                className="min-h-[84px] w-full resize-y rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-sm text-[#102F4B] uppercase outline-none transition-all placeholder:normal-case placeholder:text-[#8AA0B3] focus:border-[#246FC1] focus:ring-2 focus:ring-[#4F9FF0]/25"
              />
            </Field>
          </div>
        </div>
      </FormSection>

      <FormSection
        icon={<Barcode size={16} />}
        title="Identificación"
        description="Códigos únicos del producto y tipo de presentación."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={isVariant ? "Prefijo de SKU para variantes" : "SKU"}
            htmlFor="product-sku"
            required={false}
            error={showError("sku")}
            tooltip="Código interno único para identificar cada artículo en inventario y ventas. Puedes dejarlo automático (ej. PRD-000001) o escribir uno propio como CAM-001."
            hint={
              isVariant
                ? "Opcional. Se usa para sugerir los SKU de cada variante en el paso 2."
                : state.autoSku
                ? "Se generará automáticamente con el prefijo configurado en inventario."
                : "Debe ser único en la empresa."
            }
            counter={!isVariant && !state.autoSku ? `${state.sku.length}/60` : undefined}
          >
            <TextInput
              id="product-sku"
              value={state.sku}
              onChange={(value) => patch({ sku: value.toUpperCase() })}
              placeholder={state.autoSku && !isVariant ? "Automático" : isVariant ? "Ej. CAM" : "Ej. CAM-001"}
              maxLength={60}
              disabled={state.autoSku && !isVariant}
              invalid={Boolean(showError("sku")) || skuStatus.status === "taken"}
              availability={skuStatus}
              describedBy="product-sku-availability"
            />
            <div id="product-sku-availability" className="mt-1 min-h-[16px]">
              <ProductAvailabilityHint state={skuStatus} />
            </div>
            {!isVariant && (
              <div className="mt-1 flex items-center gap-2">
                <Switch
                  compact
                  checked={state.autoSku}
                  onChange={(next) => patch({ autoSku: next, sku: next ? "" : state.sku })}
                  label="Generar SKU automáticamente"
                />
                <span className="text-[11px] font-semibold text-[#526E85]">Generar SKU automáticamente</span>
              </div>
            )}
          </Field>
          <Field
            label="Código de barras"
            htmlFor="product-barcode"
            error={showError("barcode")}
            tooltip="Código numérico o alfanumérico del lector de barras (EAN-13, UPC, Code128). Ej: 7701234567890."
            hint={
              isVariant
                ? "Cada variante define su propio código de barras en el paso 2."
                : "Opcional. Se valida que no esté repetido."
            }
            counter={!isVariant ? `${state.barcode.length}/64` : undefined}
          >
            <TextInput
              id="product-barcode"
              value={state.barcode}
              onChange={(value) => patch({ barcode: value })}
              placeholder="Ej. 7701234567890"
              maxLength={64}
              disabled={isVariant}
              invalid={Boolean(showError("barcode")) || barcodeStatus.status === "taken"}
              availability={barcodeStatus}
              describedBy="product-barcode-availability"
            />
            <div id="product-barcode-availability" className="mt-1 min-h-[16px]">
              <ProductAvailabilityHint state={barcodeStatus} />
            </div>
          </Field>
        </div>

        <div className="mt-4">
          <div className="mb-2 flex items-center gap-1.5">
            <p className="text-xs font-bold text-[#39566F]">Tipo de producto</p>
            <FieldInfo text="Elige «Producto simple» si tiene un solo precio y SKU (ej. un servicio o una botella). Elige «Con variantes» si cambia por talla, color u otro atributo (ej. Camisa S/M/L)." />
          </div>
          <div role="radiogroup" aria-label="Tipo de producto" className="grid gap-2 sm:grid-cols-2">
            {(
              [
                { value: "simple", label: "Producto simple", description: "Una sola presentación, precio y código.", icon: Package },
                { value: "variant", label: "Con variantes", description: "Combinaciones de color, talla u otros atributos.", icon: Boxes },
              ] as const
            ).map((option) => {
              const selected = state.productType === option.value;
              const Icon = option.icon;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onTypeChange(option.value)}
                  className={cn(
                    "flex items-start gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]",
                    selected ? "border-[#246FC1] bg-[#F1F8FF]" : "border-[#EAF3FB] bg-white hover:border-[#B6D8F4]"
                  )}
                >
                  <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", selected ? "bg-[#246FC1] text-white" : "bg-[#EEF6FF] text-[#246FC1]")}>
                    <Icon size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="text-xs font-extrabold text-[#102F4B]">{option.label}</span>
                      {selected && <CheckCircle2 size={14} className="text-[#246FC1]" />}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-[#6C8398]">{option.description}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {showError("product_type") && (
            <p role="alert" className="mt-1.5 text-xs font-medium text-[#B23A48]">
              {showError("product_type")}
            </p>
          )}
        </div>
      </FormSection>

      <FormSection
        icon={<ImageIcon size={16} />}
        title="Imágenes"
        description="La imagen principal se usa en listados y tarjetas del catálogo."
      >
        <ProductImagesField
          companyId={companyId}
          productId={productId}
          images={state.images}
          error={showErrors ? errors.images : null}
          onAdd={onAddImages}
          onRemove={onRemoveImage}
          onDeleteExisting={onDeleteExistingImage}
          onPatch={onPatchImage}
          deletingImageId={deletingImageId}
        />
      </FormSection>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { icon: Tags, label: "Categoría y marca", value: state.category || state.brand ? "Definidas" : "Sin definir" },
          { icon: Ruler, label: "Unidad", value: unitOptions.find((option) => option.value === state.unit)?.label || "Sin definir" },
          { icon: Tag, label: "Tipo", value: isVariant ? "Con variantes" : "Simple" },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="flex items-center gap-2 rounded-xl border border-[#EAF3FB] bg-[#FBFDFF] px-3 py-2">
              <Icon size={14} className="shrink-0 text-[#246FC1]" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wide text-[#6C8398]">{item.label}</p>
                <p className="truncate text-xs font-semibold text-[#102F4B]">{item.value}</p>
              </div>
            </div>
          );
        })}
      </div>

      <p className="flex items-start gap-1.5 text-[11px] text-[#6C8398]">
        <FileText size={13} className="mt-0.5 shrink-0" />
        Los campos marcados con <span className="font-bold text-[#C94455]">*</span> son obligatorios. Puedes ajustar precios,
        impuestos e inventario en los siguientes pasos.
      </p>
    </div>
  );
}
