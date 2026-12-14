import { useMemo } from "react";
import { Boxes, Info, MapPin, Warehouse } from "lucide-react";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/SearchableSelect";
import type { StepInventoryProps } from "../stepTypes";
import { Field, FormSection, TextInput } from "../wizardFields";

const digitsOnly = (value: string) => value.replace(/\D/g, "");

export function StepInventory({
  state,
  errors,
  showErrors,
  related,
  relatedLoading,
  patch,
  editing = false,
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
  const initialQty = Number(state.stock.initialStock || 0);
  const requiresLocation = !editing && initialQty > 0;

  return (
    <div className="space-y-4">
      <FormSection
        icon={<Boxes size={16} />}
        title="Existencias y reposición"
        description={
          editing
            ? "Consulta las existencias actuales y define el punto de reposición del producto."
            : "Define el stock inicial con el que arranca el producto y su punto de reposición."
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Stock actual"
            htmlFor="stock-initial"
            error={editing ? null : showError("initialStock")}
            tooltip="Cantidad de unidades físicas con las que arranca el producto en inventario (solo enteros). Ej: 10. Al guardar se crea la entrada inicial automáticamente."
            hint={
              editing
                ? "En edición, las existencias se ajustan desde Movimientos de stock."
                : "Solo números enteros sin decimales. Si es mayor a 0, se creará automáticamente el movimiento de entrada."
            }
          >
            <TextInput
              id="stock-initial"
              value={state.stock.initialStock}
              onChange={(value) => patchStock({ initialStock: digitsOnly(value) })}
              inputMode="numeric"
              placeholder="0"
              disabled={editing}
              readOnly={editing}
              invalid={!editing && Boolean(showError("initialStock"))}
            />
          </Field>
          <Field
            label="Punto de reposición"
            htmlFor="stock-reorder"
            error={showError("reorderPoint")}
            tooltip="Cantidad mínima de alerta para saber cuándo volver a comprar o producir este artículo (solo enteros). Ej: 5."
            hint="Opcional. Solo números enteros sin decimales para alertas de reabastecimiento."
          >
            <TextInput
              id="stock-reorder"
              value={state.stock.reorderPoint}
              onChange={(value) => patchStock({ reorderPoint: digitsOnly(value) })}
              inputMode="numeric"
              placeholder="Sin configurar"
              invalid={Boolean(showError("reorderPoint"))}
            />
          </Field>
        </div>
        {!editing && initialQty > 0 && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#CFE3F7] bg-[#EEF6FF] p-3 text-[11px] text-[#1D4F86]">
            <Info size={14} className="mt-0.5 shrink-0" />
            <span>
              Al crear el producto se registrará automáticamente un movimiento de entrada confirmado por{" "}
              <strong>{initialQty}</strong> unidad(es){state.productType === "variant" ? " por variante activa" : ""} en
              la ubicación preferida seleccionada.
            </span>
          </div>
        )}
      </FormSection>

      <FormSection
        icon={<Warehouse size={16} />}
        title="Almacenamiento preferido"
        description={
          requiresLocation
            ? "Obligatorio para registrar la entrada inicial de existencias."
            : "Se usa como destino sugerido al recibir o reponer el producto."
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Almacén preferido"
            htmlFor="stock-warehouse"
            required={requiresLocation}
            error={showError("warehouse")}
            tooltip="Bodega o sede principal donde se almacena este producto. Ej: PRINCIPAL o BODEGA NORTE."
            hint="Solo almacenes activos de la empresa."
          >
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
              invalid={Boolean(showError("warehouse"))}
            />
          </Field>
          <Field
            label="Ubicación preferida"
            htmlFor="stock-location"
            required={requiresLocation}
            error={showError("location")}
            tooltip="Estantería, pasillo o posición exacta dentro del almacén donde se guarda el stock. Ej: A-1 o ESTANTE 2."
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
              invalid={Boolean(showError("location"))}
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
    </div>
  );
}
