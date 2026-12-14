import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Package,
  Save,
  Sparkles,
} from "lucide-react";
import apiClient from "@/api/client";
import { Modal } from "@/components/ui/Modal";
import { loadInventoryPages } from "../inventoryPagination";
import { inventoryApiError } from "../inventoryValidation";
import { inventoryToast } from "../inventoryToast";
import type { InventoryPage } from "../inventoryMeta";
import { combinationSignature, variantSkuFromLabels } from "./productCalculations";
import {
  buildProductBlockers,
  buildProductPayload,
  buildProductWarnings,
  decimalText,
  emptyFormState,
  emptyVariantDraft,
  formStateFromDetail,
  validateProductForm,
} from "./productForm";
import {
  MAX_IMAGES,
  firstError,
  hasErrors,
  imageFileError,
} from "./productValidation";
import type {
  AttributeSelection,
  CatalogTaxItem,
  ProductBrandOption,
  ProductCategoryOption,
  ProductDetailRecord,
  ProductFormState,
  ProductLocationOption,
  ProductRelatedData,
  ProductUnitOption,
  ProductWarehouseOption,
  ProductAttributeRecord,
  VariantDraft,
} from "./productTypes";
import { useProductAvailability } from "./useProductAvailability";
import { InlineAlert, WizardStepper, type WizardStepMeta } from "./wizardFields";
import { StepGeneral } from "./steps/StepGeneral";
import { StepVariants } from "./steps/StepVariants";
import { StepPricing } from "./steps/StepPricing";
import { StepInventory } from "./steps/StepInventory";
import { StepReview } from "./steps/StepReview";

const STEPS: WizardStepMeta[] = [
  { id: "general", label: "General", shortLabel: "General" },
  { id: "variants", label: "Variantes", shortLabel: "Variantes" },
  { id: "pricing", label: "Precios e impuestos", shortLabel: "Precios" },
  { id: "inventory", label: "Inventario", shortLabel: "Stock" },
  { id: "review", label: "Revisión", shortLabel: "Revisar" },
];

const STEP_KEYS = ["general", "variants", "pricing", "stock", "review"] as const;

function selectionsSignature(selections: AttributeSelection[]): string {
  return JSON.stringify(
    [...selections]
      .map((selection) => [String(selection.attributeId), [...selection.valueIds].sort((a, b) => a - b)] as const)
      .sort((a, b) => a[0].localeCompare(b[0]))
  );
}

async function fetchRelated(companyId: string): Promise<ProductRelatedData> {
  const fetchAll = <T,>(resource: string) =>
    loadInventoryPages<T>(async (page) =>
      (
        await apiClient.get<InventoryPage<T>>(`/inventory/${resource}/`, {
          params: { company_id: companyId, page, page_size: 100 },
        })
      ).data
    );
  const [categories, brands, units, warehouses, locations, attributes] = await Promise.all([
    fetchAll<ProductCategoryOption>("categories"),
    fetchAll<ProductBrandOption>("brands"),
    fetchAll<ProductUnitOption>("units"),
    fetchAll<ProductWarehouseOption>("warehouses"),
    fetchAll<ProductLocationOption>("locations"),
    fetchAll<ProductAttributeRecord>("attributes"),
  ]);
  const { data: catalogs } = await apiClient.get<{
    taxes?: CatalogTaxItem[];
    type_item_identifications?: ProductRelatedData["identificationStandards"];
  }>("/inventory/catalogs/", { params: { company_id: companyId } });
  return {
    categories,
    brands,
    units,
    warehouses,
    locations,
    attributes,
    identificationStandards: catalogs?.type_item_identifications || [],
    taxes: catalogs?.taxes || [],
  };
}

export function ProductWizard({
  companyId,
  productId,
  onClose,
  onSaved,
}: {
  companyId: string;
  productId?: number;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const editing = Boolean(productId);
  const queryClient = useQueryClient();
  const scrollRef = useRef<HTMLDivElement>(null);
  const savedProductIdRef = useRef<number | null>(null);
  const uploadedImageIds = useRef<Set<string>>(new Set());
  const [state, setState] = useState<ProductFormState>(() => emptyFormState());
  const [initialized, setInitialized] = useState(!editing);
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0);
  const [attempted, setAttempted] = useState<Record<number, boolean>>({});
  const [serverError, setServerError] = useState("");
  const [uploadLabel, setUploadLabel] = useState("");
  const [pricingKey, setPricingKey] = useState("simple");
  const [generatedSignature, setGeneratedSignature] = useState("");

  const detailQuery = useQuery({
    queryKey: ["product-detail", companyId, productId],
    enabled: editing,
    retry: false,
    queryFn: async () =>
      (
        await apiClient.get<ProductDetailRecord>(`/inventory/products/${productId}/`, {
          params: { company_id: companyId },
        })
      ).data,
  });

  const relatedQuery = useQuery({
    queryKey: ["product-wizard-related", companyId],
    enabled: Boolean(companyId),
    retry: false,
    staleTime: 60_000,
    queryFn: async () => fetchRelated(companyId),
  });

  const related = relatedQuery.data;

  useEffect(() => {
    if (initialized) return;
    if (!detailQuery.data) return;
    if (relatedQuery.isLoading) return;
    const next = formStateFromDetail(detailQuery.data, relatedQuery.data);
    setState(next);
    setGeneratedSignature(selectionsSignature(next.attributes));
    setPricingKey(next.variants[0]?.key || "simple");
    setInitialized(true);
  }, [initialized, detailQuery.data, relatedQuery.isLoading, relatedQuery.data]);

  const isVariant = state.productType === "variant";
  const skuAvailability = useProductAvailability({
    companyId,
    field: "sku",
    value: state.sku,
    enabled: Boolean(companyId) && !isVariant && !state.autoSku && Boolean(state.sku.trim()) && Boolean(related),
    exclude: state.variants[0]?.id ?? null,
  });
  const barcodeAvailability = useProductAvailability({
    companyId,
    field: "barcode",
    value: state.barcode,
    enabled: Boolean(companyId) && !isVariant && Boolean(state.barcode.trim()) && Boolean(related),
    exclude: state.variants[0]?.id ?? null,
  });

  const currentSignature = selectionsSignature(state.attributes);
  const attributesDirty =
    isVariant && state.attributes.length > 0 && generatedSignature !== "" && generatedSignature !== currentSignature;

  const validationOptions = useMemo(
    () => ({ skuAvailability, barcodeAvailability, attributesDirty, editing }),
    [skuAvailability, barcodeAvailability, attributesDirty, editing]
  );
  const validation = useMemo(() => validateProductForm(state, validationOptions), [state, validationOptions]);
  const warnings = useMemo(() => buildProductWarnings(state, related), [state, related]);
  const blockers = useMemo(() => buildProductBlockers(state, validationOptions), [state, validationOptions]);
  const showErrors = Boolean(attempted[step]);

  useEffect(() => {
    const keys = state.variants.map((variant, index) => variant.key || `variant-${index}`);
    if (!keys.includes(pricingKey)) setPricingKey(keys[0] || "");
  }, [state.variants, pricingKey]);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [step]);

  const patch = (partial: Partial<ProductFormState>) =>
    setState((previous) => ({
      ...previous,
      ...partial,
      confirmed: "confirmed" in partial ? Boolean(partial.confirmed) : false,
    }));

  const patchVariant = (index: number, partial: Partial<VariantDraft>) =>
    setState((previous) => ({
      ...previous,
      confirmed: false,
      variants: previous.variants.map((variant, position) =>
        position === index ? { ...variant, ...partial } : variant
      ),
    }));

  const removeVariant = (index: number) =>
    setState((previous) => ({
      ...previous,
      confirmed: false,
      variants: previous.variants.filter((_, position) => position !== index),
    }));

  const patchTax = (index: number, partial: Partial<{ rate: string; fixedAmount: string }>) =>
    setState((previous) => ({
      ...previous,
      confirmed: false,
      taxes: previous.taxes.map((tax, position) => (position === index ? { ...tax, ...partial } : tax)),
    }));

  const removeTax = (index: number) =>
    setState((previous) => ({
      ...previous,
      confirmed: false,
      taxes: previous.taxes.filter((_, position) => position !== index),
    }));

  const addTax = (item: CatalogTaxItem) => {
    const taxId = String(item.id ?? "");
    if (!taxId) {
      inventoryToast.warning("Impuesto no válido", "El catálogo no devolvió un identificador para este impuesto.");
      return;
    }
    setState((previous) => {
      if (previous.taxes.some((tax) => tax.taxId === taxId)) return previous;
      return {
        ...previous,
        confirmed: false,
        taxes: [
          ...previous.taxes,
          {
            taxId,
            code: item.code || "",
            name: item.name_taxe || item.name || item.description || item.label || item.code || taxId,
            rate: decimalText(item.rate ?? item.percentage ?? "0") || "0",
            fixedAmount: "0",
          },
        ],
      };
    });
  };

  const changeTaxBehavior = (behavior: "taxed" | "exempt" | "excluded") => {
    if (behavior === state.taxBehavior) return;
    if (behavior !== "taxed" && state.taxes.length) {
      inventoryToast.info(
        "Impuestos retirados",
        "Un producto exento o excluido no puede tener impuestos configurados. Los impuestos se quitaron del formulario."
      );
    }
    setState((previous) => ({
      ...previous,
      confirmed: false,
      taxBehavior: behavior,
      taxes: behavior === "taxed" ? previous.taxes : [],
    }));
  };

  const applyToAll = () => {
    const selected = state.variants.find((variant, index) => (variant.key || `variant-${index}`) === pricingKey);
    if (!selected) return;
    setState((previous) => ({
      ...previous,
      confirmed: false,
      variants: previous.variants.map((variant) => ({
        ...variant,
        cost: selected.cost,
        priceMode: selected.priceMode,
        priceValue: selected.priceValue,
        priceIncludesTax: selected.priceIncludesTax,
      })),
    }));
    inventoryToast.success("Precio aplicado", "Se copió el costo y la modalidad a todas las variantes.");
  };

  const changeType = (type: "simple" | "variant") => {
    if (type === state.productType) return;
    if (type === "variant") {
      setState((previous) => ({
        ...previous,
        productType: "variant",
        attributes: [],
        variants: [],
        autoSku: false,
        confirmed: false,
      }));
      setGeneratedSignature("");
      setPricingKey("");
      inventoryToast.info("Producto con variantes", "Selecciona atributos y genera las combinaciones en el paso 2.");
    } else {
      setState((previous) => ({
        ...previous,
        productType: "simple",
        attributes: [],
        autoSku: Boolean(previous.autoSku),
        variants: [
          {
            ...emptyVariantDraft(),
            sku: previous.sku,
            barcode: previous.barcode,
            cost: previous.variants[0]?.cost || "",
            priceMode: previous.variants[0]?.priceMode || "direct",
            priceValue: previous.variants[0]?.priceValue || "",
            priceIncludesTax: previous.variants[0]?.priceIncludesTax || false,
          },
        ],
        confirmed: false,
      }));
      setGeneratedSignature("");
      setPricingKey("simple");
      inventoryToast.info("Producto simple", "Se conservó una presentación con el precio de la primera variante.");
    }
  };

  const addImages = (files: FileList | File[]) => {
    const incoming = Array.from(files);
    const accepted: File[] = [];
    const problems: string[] = [];
    incoming.forEach((file) => {
      const problem = imageFileError(file);
      if (problem) problems.push(`${file.name}: ${problem}`);
      else accepted.push(file);
    });
    if (accepted.length) {
      const room = Math.max(0, MAX_IMAGES - state.images.length);
      if (accepted.length > room) problems.push(`Solo se permiten ${MAX_IMAGES} imágenes por producto.`);
      setState((previous) => {
        const drafts = accepted.slice(0, room).map((file, index) => ({
          localId: `new-${Date.now()}-${index}-${file.name.replace(/[^A-Za-z0-9]/g, "").slice(0, 12)}`,
          file,
          altText: "",
          isPrimary: false,
        }));
        const merged = [...previous.images, ...drafts];
        if (merged.length && !merged.some((image) => image.isPrimary)) merged[0] = { ...merged[0], isPrimary: true };
        return { ...previous, images: merged, confirmed: false };
      });
    }
    if (problems.length) {
      inventoryToast.warning("Algunas imágenes no se agregaron", problems.slice(0, 2).join(" "));
    }
  };

  const removeImage = (localId: string) =>
    setState((previous) => {
      const images = previous.images.filter((image) => image.localId !== localId);
      if (images.length && !images.some((image) => image.isPrimary)) images[0] = { ...images[0], isPrimary: true };
      return { ...previous, images, confirmed: false };
    });

  const patchImage = (localId: string, partial: { altText?: string; isPrimary?: boolean }) =>
    setState((previous) => ({
      ...previous,
      confirmed: false,
      images: previous.images.map((image) => {
        if (partial.isPrimary) {
          return { ...image, isPrimary: image.localId === localId };
        }
        return image.localId === localId ? { ...image, ...partial } : image;
      }),
    }));

  const generate = useMutation({
    mutationFn: async () => {
      const signature = selectionsSignature(state.attributes);
      const { data } = await apiClient.post<{
        combinations: Array<{ attribute_value_ids: number[]; labels: string[] }>;
      }>(
        "/inventory/products/generate-variants/",
        {
          attributes: state.attributes
            .filter((selection) => selection.attributeId && selection.valueIds.length)
            .map((selection) => ({ attribute: Number(selection.attributeId), values: selection.valueIds })),
        },
        { params: { company_id: companyId } }
      );
      return { data, signature };
    },
    onSuccess: ({ data, signature }) => {
      const combinations = (data.combinations || []).filter(
        (combination) => Array.isArray(combination.attribute_value_ids) && combination.attribute_value_ids.length
      );
      if (!combinations.length) {
        inventoryToast.warning("Sin combinaciones", "El servidor no devolvió combinaciones para los atributos seleccionados.");
        return;
      }
      setState((previous) => {
        const existing = new Map(previous.variants.map((variant) => [variant.key, variant]));
        const variants = combinations.map<VariantDraft>((combination) => {
          const ids = combination.attribute_value_ids.map(Number).filter((value) => Number.isFinite(value));
          const key = combinationSignature(ids);
          const labels = (combination.labels || []).map(String);
          const current = existing.get(key);
          if (current) {
            return { ...current, attributeValueIds: ids, labels: labels.length ? labels : current.labels };
          }
          return {
            id: null,
            key,
            labels,
            attributeValueIds: ids,
            sku: variantSkuFromLabels(previous.sku, labels),
            barcode: "",
            cost: "",
            priceMode: "direct",
            priceValue: "",
            priceIncludesTax: false,
            isActive: true,
          };
        });
        return { ...previous, variants, confirmed: false };
      });
      setGeneratedSignature(signature);
      setPricingKey((current) => current || "");
      inventoryToast.success(
        "Combinaciones generadas",
        `${combinations.length} variante(s) listas para editar. Los SKU vacíos se generan automáticamente al guardar.`
      );
    },
    onError: (error: any) => {
      const message =
        inventoryApiError(error?.response?.data) ||
        "No se pudieron generar las combinaciones. Revisa los atributos e intenta de nuevo.";
      inventoryToast.error("Generación fallida", message);
    },
  });

  const deleteImage = useMutation({
    mutationFn: async (imageId: number) =>
      apiClient.delete(`/inventory/products/${productId}/images/${imageId}/`, {
        params: { company_id: companyId },
      }),
    onSuccess: async (_data, imageId) => {
      setState((previous) => {
        const images = previous.images.filter((image) => image.existingId !== imageId);
        if (images.length && !images.some((image) => image.isPrimary)) images[0] = { ...images[0], isPrimary: true };
        return { ...previous, images };
      });
      await queryClient.invalidateQueries({ queryKey: ["product-detail", companyId, productId] });
      await queryClient.invalidateQueries({ queryKey: ["products-list", companyId] });
      inventoryToast.success("Imagen eliminada", "La imagen se quitó del producto.");
    },
    onError: (error: any) => {
      const message = inventoryApiError(error?.response?.data) || "No se pudo eliminar la imagen.";
      inventoryToast.error("No se pudo eliminar la imagen", message);
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = buildProductPayload(state, editing);
      let id = productId ?? savedProductIdRef.current ?? undefined;
      if (id) {
        await apiClient.patch(`/inventory/products/${id}/`, payload, { params: { company_id: companyId } });
      } else {
        const { data } = await apiClient.post<{ id?: number }>("/inventory/products/", payload, {
          params: { company_id: companyId },
        });
        id = Number(data?.id);
        if (!id) throw new Error("El servidor no devolvió el identificador del producto creado.");
        savedProductIdRef.current = id;
      }
      const pending = state.images.filter(
        (image) => image.file && !uploadedImageIds.current.has(image.localId)
      );
      try {
        for (let index = 0; index < pending.length; index += 1) {
          const image = pending[index];
          setUploadLabel(`Subiendo imagen ${index + 1} de ${pending.length}…`);
          const body = new FormData();
          body.append("image", image.file as File);
          if (image.altText.trim()) body.append("alt_text", image.altText.trim());
          if (image.isPrimary) body.append("is_primary", "true");
          await apiClient.post(`/inventory/products/${id}/images/`, body, {
            params: { company_id: companyId },
          });
          uploadedImageIds.current.add(image.localId);
        }
      } catch (error: any) {
        const detail = inventoryApiError(error?.response?.data) || "Intenta subirlas de nuevo desde el detalle.";
        throw new Error(`El producto se guardó, pero falló la carga de imágenes. ${detail}`);
      }
      return { id, uploaded: pending.length };
    },
    onSuccess: async ({ id, uploaded }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["products-list", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["products-stats", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["product-detail", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["product-detail", companyId, id] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-stock", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["stock-options", companyId] }),
      ]);
      inventoryToast.success(
        editing ? "Producto actualizado" : "Producto creado",
        `${state.name.trim() || "Producto"}${uploaded ? ` · ${uploaded} imagen(es) subidas.` : "."}`
      );
      onSaved?.();
      onClose();
    },
    onError: (error: any) => {
      const message =
        error?.message ||
        inventoryApiError(error?.response?.data) ||
        "No se pudo guardar el producto. Intenta de nuevo.";
      setServerError(message);
      inventoryToast.error("No se pudo guardar el producto", message);
    },
    onSettled: () => setUploadLabel(""),
  });

  const goNext = () => {
    const key = STEP_KEYS[step];
    if (hasErrors(validation[key])) {
      setAttempted((previous) => ({ ...previous, [step]: true }));
      inventoryToast.warning("Revisa el paso", firstError(validation[key]) || "Hay campos pendientes.");
      return;
    }
    const next = Math.min(STEPS.length - 1, step + 1);
    setReached((current) => Math.max(current, next));
    setStep(next);
  };

  const submit = () => {
    const failingIndex = STEP_KEYS.findIndex((key) => hasErrors(validation[key]));
    if (failingIndex !== -1) {
      setAttempted((previous) => ({ ...previous, [failingIndex]: true }));
      setReached((current) => Math.max(current, failingIndex));
      setStep(failingIndex);
      inventoryToast.warning(
        `Revisa ${STEPS[failingIndex].label.toLowerCase()}`,
        firstError(validation[STEP_KEYS[failingIndex]]) || "Hay campos pendientes."
      );
      return;
    }
    saveMutation.mutate();
  };

  const busy = saveMutation.isPending;
  const queryError = editing && detailQuery.isError;
  const loading = !queryError && (!initialized || (editing && detailQuery.isLoading));
  const currentStepErrors = Object.values(validation[STEP_KEYS[step]]).filter(
    (message): message is string => Boolean(message)
  );
  const footer = (
    <>
      <p className="text-[11px] font-medium text-[#6C8398]">
        Paso {step + 1} de {STEPS.length} · {STEPS[step].label}
        {uploadLabel ? <span className="ml-1 text-[#246FC1]">{uploadLabel}</span> : null}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setStep((current) => Math.max(0, current - 1))}
          disabled={step === 0 || busy}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm font-semibold text-[#39566F] transition-colors hover:bg-[#F1F8FF] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ArrowLeft size={15} /> Anterior
        </button>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="h-10 rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm font-semibold text-[#39566F] transition-colors hover:bg-[#F1F8FF] disabled:opacity-50"
        >
          Cancelar
        </button>
        {step < STEPS.length - 1 ? (
          <button
            type="button"
            onClick={goNext}
            disabled={busy || loading || queryError}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#246FC1] px-4 text-sm font-bold text-white shadow-[0_6px_16px_rgba(36,111,193,0.22)] transition-all hover:bg-[#1F5FA8] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Siguiente <ArrowRight size={15} />
          </button>
        ) : (
          <button
            type="button"
            onClick={submit}
            disabled={busy || loading || queryError}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#246FC1] px-4 text-sm font-bold text-white shadow-[0_6px_16px_rgba(36,111,193,0.22)] transition-all hover:bg-[#1F5FA8] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            {busy ? "Guardando…" : editing ? "Guardar cambios" : "Crear producto"}
          </button>
        )}
      </div>
    </>
  );

  const variantStepBlocked = isVariant && (attributesDirty || state.variants.length === 0);

  return (
    <Modal
      open
      onClose={onClose}
      title={editing ? "Editar producto" : "Nuevo producto"}
      description={editing ? detailQuery.data?.name || "Actualiza la información del producto." : "Asistente de creación de producto en cinco pasos."}
      icon={<Package size={20} />}
      size="lg"
      busy={busy}
      footer={footer}
      bodyClassName="bg-[#F8FCFF]"
    >
      <div ref={scrollRef} />
      {loading ? (
        <div className="space-y-3" role="status" aria-label="Cargando producto">
          <div className="h-12 animate-pulse rounded-xl bg-[#EEF6FC]" />
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-16 animate-pulse rounded-xl bg-white" />
          ))}
        </div>
      ) : queryError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F2C9D0] bg-[#FFF6F7] p-4 text-sm text-[#9B2C3F]">
          <span className="flex items-center gap-2">
            <AlertTriangle size={16} /> No se pudo cargar el producto.
          </span>
          <button type="button" onClick={() => detailQuery.refetch()} className="font-bold underline">
            Reintentar
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <WizardStepper
            steps={STEPS}
            current={step}
            reached={reached}
            onSelect={(index) => {
              setStep(index);
              setReached((current) => Math.max(current, index));
            }}
          />

          {relatedQuery.isError && (
            <InlineAlert
              tone="error"
              action={
                <button type="button" onClick={() => relatedQuery.refetch()} className="font-bold underline">
                  Reintentar
                </button>
              }
            >
              No se pudieron cargar catálogos de inventario (categorías, marcas, unidades, atributos). Algunas opciones
              no estarán disponibles.
            </InlineAlert>
          )}

          {serverError && <InlineAlert tone="error">{serverError}</InlineAlert>}

          {!companyId && <InlineAlert tone="warning">Selecciona una empresa para crear productos.</InlineAlert>}

          {step === 0 && (
            <StepGeneral
              state={state}
              errors={validation.general}
              showErrors={showErrors}
              related={related}
              relatedLoading={relatedQuery.isLoading}
              relatedError={relatedQuery.isError}
              onRetryRelated={() => relatedQuery.refetch()}
              patch={patch}
              skuAvailability={skuAvailability}
              barcodeAvailability={barcodeAvailability}
              onTypeChange={changeType}
              onAddImages={addImages}
              onRemoveImage={removeImage}
              onDeleteExistingImage={(imageId) => deleteImage.mutate(imageId)}
              onPatchImage={patchImage}
              deletingImageId={deleteImage.isPending ? (deleteImage.variables as number) : null}
              companyId={companyId}
              productId={productId}
            />
          )}

          {step === 1 &&
            (isVariant ? (
              <StepVariants
                state={state}
                errors={validation.variants}
                showErrors={showErrors}
                related={related}
                relatedLoading={relatedQuery.isLoading}
                relatedError={relatedQuery.isError}
                onRetryRelated={() => relatedQuery.refetch()}
                patch={patch}
                attributesDirty={attributesDirty}
                generating={generate.isPending}
                onGenerate={() => generate.mutate()}
                patchVariant={patchVariant}
                removeVariant={removeVariant}
              />
            ) : (
              <div className="space-y-3 rounded-2xl border border-[#EAF3FB] bg-white p-6 text-center">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#EEF6FF] text-[#246FC1]">
                  <Package size={22} />
                </span>
                <h3 className="text-sm font-extrabold text-[#102F4B]">Este producto es simple</h3>
                <p className="mx-auto max-w-md text-xs leading-snug text-[#6C8398]">
                  Los productos simples tienen una sola presentación con su propio SKU, código de barras y precio. Si
                  necesitas combinaciones, cambia el tipo a «Con variantes» en el paso 1.
                </p>
                <button
                  type="button"
                  onClick={() => setStep(0)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 text-xs font-bold text-[#246FC1] hover:bg-[#F1F8FF]"
                >
                  <ArrowLeft size={14} /> Volver a General
                </button>
              </div>
            ))}

          {step === 2 && (
            <StepPricing
              state={state}
              errors={validation.pricing}
              showErrors={showErrors}
              related={related}
              relatedLoading={relatedQuery.isLoading}
              relatedError={relatedQuery.isError}
              onRetryRelated={() => relatedQuery.refetch()}
              patch={patch}
              selectedKey={pricingKey}
              onSelectVariant={setPricingKey}
              patchVariant={patchVariant}
              onTaxBehaviorChange={changeTaxBehavior}
              onAddTax={addTax}
              onRemoveTax={removeTax}
              patchTax={patchTax}
              onApplyToAll={applyToAll}
            />
          )}

          {step === 3 && (
            <StepInventory
              state={state}
              errors={validation.stock}
              showErrors={showErrors}
              related={related}
              relatedLoading={relatedQuery.isLoading}
              relatedError={relatedQuery.isError}
              onRetryRelated={() => relatedQuery.refetch()}
              patch={patch}
              editing={editing}
            />
          )}

          {step === 4 && (
            <StepReview
              state={state}
              errors={validation.review}
              showErrors={showErrors}
              related={related}
              relatedLoading={relatedQuery.isLoading}
              relatedError={relatedQuery.isError}
              onRetryRelated={() => relatedQuery.refetch()}
              patch={patch}
              editing={editing}
              warnings={warnings}
              blockers={blockers}
            />
          )}

          {step < 4 && variantStepBlocked && (
            <p className="flex items-start gap-1.5 text-[11px] font-medium text-[#8A5A12]">
              <Sparkles size={13} className="mt-0.5 shrink-0" />
              {attributesDirty
                ? "Genera las combinaciones del paso 2 antes de guardar."
                : "Selecciona atributos y genera combinaciones en el paso 2 para continuar."}
            </p>
          )}

          {step < 4 && currentStepErrors.length === 0 && (
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#178C68]">
              <Check size={13} /> Sin bloqueos en este paso.
            </p>
          )}

          {step < 4 && currentStepErrors.length > 0 && showErrors && (
            <div role="alert" className="flex items-start gap-1.5 rounded-xl border border-[#F2C9D0] bg-[#FFF6F7] p-3 text-[11px] font-medium text-[#9B2C3F]">
              <AlertCircle size={13} className="mt-0.5 shrink-0" />
              <span>
                {currentStepErrors.slice(0, 2).join(" ")}
                {currentStepErrors.length > 2 ? ` (+${currentStepErrors.length - 2} pendientes)` : ""}
              </span>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
