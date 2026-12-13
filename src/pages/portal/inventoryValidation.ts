export type { AttributeValue } from "./inventoryMeta";
import type { AttributeValue } from "./inventoryMeta";

export type CodeKind = "warehouse" | "location";

const CODE_PATTERNS: Record<CodeKind, RegExp> = {
  warehouse: /^[A-Z0-9][A-Z0-9_-]{0,29}$/,
  location: /^[A-Z0-9][A-Z0-9_.-]{0,39}$/,
};

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function normalizeInventoryCode(value: string, kind: CodeKind): string {
  return String(value || "")
    .trim()
    .replace(/\s+/g, "-")
    .toUpperCase()
    .slice(0, kind === "warehouse" ? 30 : 40);
}

export function isHexColor(value: string): boolean {
  return HEX_COLOR.test(String(value || "").trim());
}

export function nameError(value: string, maxLength = 120): string | null {
  const name = String(value || "").trim();
  if (name.length < 2) return "Ingresa al menos 2 caracteres.";
  if (name.length > maxLength) return `No puede superar ${maxLength} caracteres.`;
  return null;
}

export function codeError(value: string, kind: CodeKind, required = false): string | null {
  const code = normalizeInventoryCode(value, kind);
  if (!code) return required ? "El código es obligatorio." : null;
  if (!CODE_PATTERNS[kind].test(code)) {
    return kind === "warehouse"
      ? "Usa letras, números, guion o guion bajo (máx. 30)."
      : "Usa letras, números, punto, guion o guion bajo (máx. 40).";
  }
  return null;
}

export function attributeCodeError(value: string): string | null {
  const code = String(value || "").trim().toLowerCase().replace(/\s+/g, "-").slice(0, 60);
  if (!code) return null;
  if (!/^[a-z0-9][a-z0-9_-]{0,59}$/.test(code)) {
    return "Usa minúsculas, números, guion o guion bajo (máx. 60).";
  }
  return null;
}

export function attributeCodeFromName(value: string): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function skuPrefixError(value: string): string | null {
  const prefix = String(value || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{2,10}$/.test(prefix)) return "Usa de 2 a 10 letras o números.";
  return null;
}

export function lowStockThresholdError(value: string): string | null {
  const raw = String(value ?? "").trim();
  if (!raw) return "Ingresa un umbral.";
  const numeric = Number(raw.replace(",", "."));
  if (!Number.isFinite(numeric)) return "Ingresa un número válido.";
  if (numeric < 0) return "El umbral no puede ser negativo.";
  if (numeric > 99999999999) return "El umbral es demasiado alto.";
  return null;
}

export function attributeValuesError(values: AttributeValue[]): string | null {
  if (!values.length) return "Añade al menos un valor para este atributo.";
  const seen = new Set<string>();
  for (const value of values) {
    const label = String(value.value || "").trim();
    if (!label) return "Todos los valores deben tener un texto.";
    const key = label.toLowerCase();
    if (seen.has(key)) return `El valor «${label}» está repetido.`;
    seen.add(key);
    if (value.color_hex && !isHexColor(value.color_hex)) {
      return `El color de «${label}» debe ser hexadecimal, por ejemplo #1D5FA8.`;
    }
  }
  return null;
}

export function validAttributeValues(values: AttributeValue[]): boolean {
  return attributeValuesError(values) === null;
}

export function prepareAttributeValues(values: AttributeValue[]): AttributeValue[] {
  return values.map((value, index) => ({
    ...value,
    value: String(value.value || "").trim(),
    color_hex: value.color_hex ? String(value.color_hex).trim() : "",
    sort_order: index,
  }));
}

export function availableChoices<T extends { id: number; is_active: boolean }>(items: T[], excludeId?: number): T[] {
  return items.filter((item) => item.is_active && item.id !== excludeId);
}

export function inventoryNeedsInitialization(settings: {
  initialized_at: string | null;
  default_warehouse: number | null;
  default_unit: number | null;
}): boolean {
  return !settings.initialized_at || !settings.default_warehouse || !settings.default_unit;
}

/** Convierte una respuesta de DRF en un mensaje legible y acotado. */
export function inventoryApiError(data: unknown): string {
  if (typeof data === "string") return data;
  if (Array.isArray(data)) return data.map(inventoryApiError).filter(Boolean).join(" ");
  if (data && typeof data === "object") {
    return Object.entries(data as Record<string, unknown>)
      .map(([key, value]) => {
        const prefix = key === "detail" || key === "non_field_errors" ? "" : `${key}: `;
        return `${prefix}${inventoryApiError(value)}`;
      })
      .filter(Boolean)
      .join(" ");
  }
  return "";
}
