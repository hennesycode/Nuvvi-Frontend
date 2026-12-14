import type { AvailabilitySnapshot } from "./productForm";
import type {
  CatalogTaxItem,
  ProductFieldErrors,
  ProductFormState,
  ProductRelatedData,
  TaxDraft,
  VariantDraft,
} from "./productTypes";

export interface StepCommonProps {
  state: ProductFormState;
  errors: ProductFieldErrors;
  showErrors: boolean;
  related?: ProductRelatedData;
  relatedLoading: boolean;
  relatedError: boolean;
  onRetryRelated: () => void;
  patch: (partial: Partial<ProductFormState>) => void;
}

export interface StepGeneralProps extends StepCommonProps {
  skuAvailability: AvailabilitySnapshot;
  barcodeAvailability: AvailabilitySnapshot;
  onTypeChange: (type: "simple" | "variant") => void;
  onAddImages: (files: FileList | File[]) => void;
  onRemoveImage: (localId: string) => void;
  onDeleteExistingImage: (imageId: number) => void;
  onPatchImage: (localId: string, partial: { altText?: string; isPrimary?: boolean }) => void;
  deletingImageId: number | null;
  companyId: string;
  productId?: number;
}

export interface StepVariantsProps extends StepCommonProps {
  attributesDirty: boolean;
  generating: boolean;
  onGenerate: () => void;
  patchVariant: (index: number, partial: Partial<VariantDraft>) => void;
  removeVariant: (index: number) => void;
}

export interface StepPricingProps extends StepCommonProps {
  selectedKey: string;
  onSelectVariant: (key: string) => void;
  patchVariant: (index: number, partial: Partial<VariantDraft>) => void;
  onTaxBehaviorChange: (behavior: "taxed" | "exempt" | "excluded") => void;
  onAddTax: (item: CatalogTaxItem) => void;
  onRemoveTax: (index: number) => void;
  patchTax: (index: number, partial: Partial<TaxDraft>) => void;
  onApplyToAll: () => void;
}

export interface StepInventoryProps extends StepCommonProps {
  editing?: boolean;
}

export interface StepReviewProps extends StepCommonProps {
  editing?: boolean;
  warnings: string[];
  blockers: string[];
}
