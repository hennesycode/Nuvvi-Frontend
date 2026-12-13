import { useMemo } from "react";
import { Boxes, CalendarClock, Hash, MapPin, ShieldAlert, Warehouse } from "lucide-react";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/SearchableSelect";
import type { StepInventoryProps } from "../stepTypes";
import { Field, FormSection, InlineAlert, Switch, TextInput } from "../wizardFields";

export function StepInventory({
  state,
  errors,
  showErrors,
  related,
  relatedLoading,
  patch,
}: StepInventoryProps) {
  const showError = (key: string) => (showErrors ? errors[key] : null);

  const warehouseOptions = useMemo<SearchableSelectOption[]>(
    () =>
      (related?.warehouses || [])
        .filter((warehouse) => warehouse.is_active)
        .map((warehouse) => ({
          value: String(warehouse.id),
          label: `${warehouse.code} · ${warehouse.name}`,
          sublabel: [warehouse.city_name, warehouse.address].filter(Boolean).join(" · ") || undefined,
          keywords: `${warehouse.code} ${warehouse.name} ${warehouse.city_name || ""}`,
          group: "Almacenes activos",
        })),
    [related]
  );

  const locationOptions = useMemo<SearchableSelectOption[]>(
    () =>
      (related?.locations || [])
        .filter(
          (location) =>
            location.is_active &&
            (!state.stock.warehouse || String(location.warehouse || "") === state.stock.warehouse)
        )
        .map((location) => ({
          value: String(location.id),
          label: location.path || `${location.warehouse_name || ""}/${location.code}`,
          sublabel: location.name,
          keywords: `${location.name} ${location.code}`,
          group: "Ubicaciones del almacén",
        })),
    [related, state.stock.warehouse]
  );

  const patchStock = (partial: Partial<typeof state.stock>) => patch({ stock: { ...state.stock, ...partial } });

  return (
    <div className="space-y-4">
      <FormSection
        icon={<Boxes size={16} />}
        title="Política de inventario por producto"
        description="Define mínimos y puntos de reposición. Las existencias no se editan aquí."
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="Stock mínimo"
            htmlFor="stock-min"
            required
            error={showError("minStock")}
            hint="Cantidad mínima que debe permanecer disponible."
          >
            <TextInput
              id="stock-min"
              value={state.stock.minStock}
              onChange={(value) => patchStock({ minStock: value })}
              inputMode="decimal"
              placeholder="0"
              invalid={Boolean(showError("minStock"))}
            />
          </Field>
          <Field
            label="Stock máximo"
            htmlFor="stock-max"
            error={showError("maxStock")}
            hint="Opcional. Límite superior recomendado."
          >
            <TextInput
              id="stock-max"
              value={state.stock.maxStock}
              onChange={(value) => patchStock({ maxStock: value })}
              inputMode="decimal"
              placeholder="Sin límite"
              invalid={Boolean(showError("maxStock"))}
            />
          </Field>
          <Field
            label="Punto de reposición"
            htmlFor="stock-reorder"
            error={showError("reorderPoint")}
            hint="Opcional. Se usa para generar alertas de reabastecimiento."
          >
            <TextInput
              id="stock-reorder"
              value={state.stock.reorderPoint}
              onChange={(value) => patchStock({ reorderPoint: value })}
              inputMode="decimal"
              placeholder="Sin configurar"
              invalid={Boolean(showError("reorderPoint"))}
            />
          </Field>
        </div>
        {showError("range") && (
          <p role="alert" className="mt-2 text-xs font-medium text-[#B23A48]">
            {showError("range")}
          </p>
        )}
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#EAF3FB] bg-[#FBFDFF] p-3 text-[11px] text-[#526E85]">
          <ShieldAlert size={14} className="mt-0.5 shrink-0 text-[#6C8398]" />
          Las existencias iniciales y los movimientos se gestionan en una fase posterior. Esta política se aplica por
          producto en la empresa activa.
        </div>
      </FormSection>

      <FormSection
        icon={<Warehouse size={16} />}
        title="Almacenamiento preferido"
        description="Se usa como destino sugerido al recibir o reponer el producto."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Almacén preferido" htmlFor="stock-warehouse" hint="Solo almacenes activos de la empresa.">
            <SearchableSelect
              id="stock-warehouse"
              options={warehouseOptions}
              value={state.stock.warehouse}
              onChange={(value) => patchStock({ warehouse: value, location: "" })}
              placeholder="Sin preferencia"
              searchPlaceholder="Buscar almacén…"
              emptyText="No hay almacenes activos"
              loading={relatedLoading}
              clearable={Boolean(state.stock.warehouse)}
            />
          </Field>
          <Field
            label="Ubicación preferida"
            htmlFor="stock-location"
            error={showError("location")}
            hint={state.stock.warehouse ? "Ubicaciones del almacén seleccionado." : "Selecciona primero un almacén."}
          >
            <SearchableSelect
              id="stock-location"
              options={locationOptions}
              value={state.stock.location}
              onChange={(value) => patchStock({ location: value })}
              placeholder="Sin preferencia"
              searchPlaceholder="Buscar ubicación…"
              emptyText="No hay ubicaciones en el almacén"
              loading={relatedLoading}
              disabled={!state.stock.warehouse}
              clearable={Boolean(state.stock.location)}
            />
          </Field>
        </div>
        {state.stock.warehouse && locationOptions.length === 0 && !relatedLoading && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#F0D9A8] bg-[#FFF8E8] p-3 text-[11px] text-[#8A5A12]">
            <MapPin size={14} className="mt-0.5 shrink-0" />
            El almacén seleccionado no tiene ubicaciones activas. Puedes crearlas en Inventario → Configuración.
          </div>
        )}
      </FormSection>

      <FormSection
        icon={<Hash size={16} />}
        title="Controles avanzados"
        description="Estos controles se habilitarán cuando el módulo de existencias esté disponible."
      >
        <div className="grid gap-2.5 sm:grid-cols-3">
          <Switch
            checked={false}
            onChange={() => undefined}
            label="Controlar lotes"
            description="Trazabilidad por lote de producción."
            disabled
            disabledNote="Disponible en fase posterior"
          />
          <Switch
            checked={false}
            onChange={() => undefined}
            label="Controlar series"
            description="Identifica unidades individuales."
            disabled
            disabledNote="Disponible en fase posterior"
          />
          <Switch
            checked={false}
            onChange={() => undefined}
            label="Controlar vencimiento"
            description="Alertas por fecha de caducidad."
            disabled
            disabledNote="Disponible en fase posterior"
          />
        </div>
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#CFE3F7] bg-[#EEF6FF] p-3 text-[11px] text-[#1D4F86]">
          <CalendarClock size={14} className="mt-0.5 shrink-0" />
          Lotes, series y vencimiento requieren el módulo de existencias. La política de stock sí se guarda desde ahora.
        </div>
        <InlineAlert tone="info">
          El stock disponible se calculará con los movimientos de inventario en la siguiente fase.
        </InlineAlert>
      </FormSection>
    </div>
  );
}
