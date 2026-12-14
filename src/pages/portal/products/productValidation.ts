import { normalizeDecimalText } from "./productCalculations";
import type { ImageDraft } from "./productTypes";

const SKU_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{1,59}$/;
const BARCODE_PATTERN = /^[A-Za-z0-9._-]{4,64}$/;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGES = 8;

export function productNameError(value: string, maxLength = 200): string | null {
  const name = String(value || "").trim();
  if (!name) return "El nombre del producto es obligatorio.";
  if (name.length < 2) return "Ingresa al menos 2 caracteres.";
  if (name.length > maxLength) return `No puede superar ${maxLength} caracteres.`;
  return null;
}

export function skuError(value: string, required = false): string | null {
  const sku = String(value || "").trim();
  if (!sku) return required ? "El SKU es obligatorio." : null;
  if (!SKU_PATTERN.test(sku)) {
    return "Usa de 2 a 60 caracteres: letras, números, punto, guion o guion bajo.";
  }
  return null;
}

export function barcodeError(value: string): string | null {
  const barcode = String(value || "").trim();
  if (!barcode) return null;
  if (!BARCODE_PATTERN.test(barcode)) {
    return "Usa de 4 a 64 caracteres: letras, números, punto, guion o guion bajo.";
  }
  return null;
}

export function decimalError(
  value: string,
  options: { label?: string; required?: boolean; max?: number; min?: number } = {}
): string | null {
  const { label = "El valor", required = false, max, min = 0 } = options;
  const raw = String(value ?? "").trim();
  if (!raw) return required ? `${label} es obligatorio.` : null;
  const text = normalizeDecimalText(raw);
  if (text === null) return `${label} debe ser un número válido.`;
  const numeric = Number(text);
  if (!Number.isFinite(numeric)) return `${label} debe ser un número válido.`;
  if (numeric < min) return `${label} no puede ser negativo.`;
  if (typeof max === "number" && numeric > max) return `${label} no puede superar ${max}.`;
  return null;
}

export function percentError(
  value: string,
  options: { label?: string; required?: boolean; max?: number; strictMax?: boolean } = {}
): string | null {
  const { label = "El porcentaje", required = false, max = 100, strictMax = false } = options;
  const raw = String(value ?? "").trim();
  if (!raw) return required ? `${label} es obligatorio.` : null;
  const text = normalizeDecimalText(raw);
  if (text === null) return `${label} debe ser un número válido.`;
  const numeric = Number(text);
  if (!Number.isFinite(numeric)) return `${label} debe ser un número válido.`;
  if (numeric < 0) return `${label} no puede ser negativo.`;
  if (strictMax ? numeric >= max : numeric > max) {
    return strictMax ? `${label} debe ser menor que ${max} %.` : `${label} no puede superar ${max} %.`;
  }
  return null;
}

export function taxRateError(value: string): string | null {
  return percentError(value, { label: "La tasa del impuesto", required: true, max: 100 });
}

export function taxFixedError(value: string): string | null {
  return decimalError(value, { label: "El valor fijo del impuesto" });
}

export function stockValueError(value: string, label: string, required = false): string | null {
  return decimalError(value, { label, required, max: 99999999999 });
}

export function integerStockError(value: string, label: string, required = false): string | null {
  const raw = String(value ?? "").trim();
  if (!raw) return required ? `${label} es obligatorio.` : null;
  if (!/^\d+$/.test(raw)) return `${label} debe ser un número entero sin decimales.`;
  const numeric = Number(raw);
  if (!Number.isSafeInteger(numeric) || numeric < 0) return `${label} debe ser un entero válido.`;
  if (numeric > 999999999) return `${label} es demasiado alto.`;
  return null;
}

export function duplicateValueError(values: string[], label: string): string | null {
  const seen = new Map<string, number>();
  values.forEach((raw) => {
    const value = String(raw || "").trim().toLowerCase();
    if (!value) return;
    seen.set(value, (seen.get(value) || 0) + 1);
  });
  for (const [value, count] of seen) {
    if (count > 1) return `El ${label} «${value}» está repetido entre las variantes.`;
  }
  return null;
}

export function imageFileError(file: File): string | null {
  if (!IMAGE_TYPES.includes(file.type)) {
    return "Formato no admitido. Usa JPG, PNG, WebP o GIF.";
  }
  if (file.size > MAX_IMAGE_BYTES) return "La imagen supera el máximo de 5 MB.";
  return null;
}

export function imagesError(images: ImageDraft[]): string | null {
  if (images.length > MAX_IMAGES) return `Puedes adjuntar hasta ${MAX_IMAGES} imágenes.`;
  for (const image of images) {
    if (image.file) {
      const fileError = imageFileError(image.file);
      if (fileError) return `${image.file.name}: ${fileError}`;
    }
    if (String(image.altText || "").length > 160) return "El texto alternativo no puede superar 160 caracteres.";
  }
  const primaries = images.filter((image) => image.isPrimary).length;
  if (primaries > 1) return "Solo una imagen puede ser principal.";
  return null;
}

export function firstError(errors: Record<string, string | null>): string | null {
  for (const value of Object.values(errors)) {
    if (value) return value;
  }
  return null;
}

export function hasErrors(errors: Record<string, string | null>): boolean {
  return Object.values(errors).some(Boolean);
}
