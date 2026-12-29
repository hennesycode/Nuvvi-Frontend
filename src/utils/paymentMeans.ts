import type { SearchableSelectOption } from "@/components/ui/SearchableSelect";

/**
 * Catálogo oficial en español de medios de pago DIAN / UN-ECE 4461 (GET /payment-means).
 * Mantiene el ID entero fiscal para el backend (`means_payment_id`) y nunca expone
 * etiquetas numéricas o placeholders tipo "Código 47" / "Medio de pago 14".
 */
export const PAYMENT_MEANS_NAMES: Record<string, string> = {
  "1": "Instrumento no definido",
  "2": "Crédito ACH",
  "3": "Débito ACH",
  "4": "Reversión débito de demanda ACH",
  "5": "Reversión crédito de demanda ACH",
  "6": "Crédito de demanda ACH",
  "7": "Débito de demanda ACH",
  "8": "Mantener",
  "9": "Clearing nacional o regional",
  "10": "Efectivo",
  "11": "Reversión crédito de ahorro",
  "12": "Reversión débito de ahorro",
  "13": "Crédito de ahorro",
  "14": "Débito de ahorro",
  "15": "Bookentry crédito",
  "16": "Bookentry débito",
  "17": "Concentración de demanda en efectivo / Desembolso crédito (CCD)",
  "18": "Concentración de demanda en efectivo / Desembolso débito (CCD)",
  "19": "Crédito pago corporativo (CTP)",
  "20": "Cheque",
  "21": "Proyecto bancario",
  "22": "Proyecto bancario certificado",
  "23": "Cheque bancario",
  "24": "Nota cambiaria esperando aceptación",
  "25": "Cheque certificado",
  "26": "Cheque local",
  "27": "Débito pago corporativo (CTP)",
  "28": "Crédito intercambio corporativo (CTX)",
  "29": "Débito intercambio corporativo (CTX)",
  "30": "Transferencia crédito",
  "31": "Transferencia débito",
  "32": "Concentración de demanda en efectivo / Desembolso crédito plus (CCD+)",
  "33": "Concentración de demanda en efectivo / Desembolso débito plus (CCD+)",
  "34": "Pago y depósito preacordado (PPD)",
  "35": "Concentración de ahorro / Desembolso crédito (CCD)",
  "36": "Concentración de ahorro / Desembolso débito (CCD)",
  "37": "Pago corporativo de ahorro crédito (CTP)",
  "38": "Pago corporativo de ahorro débito (CTP)",
  "39": "Crédito intercambio corporativo de ahorro (CTX)",
  "40": "Débito intercambio corporativo de ahorro (CTX)",
  "41": "Concentración de ahorro / Desembolso crédito plus (CCD+)",
  "42": "Consignación bancaria",
  "43": "Concentración de ahorro / Desembolso débito plus (CCD+)",
  "44": "Nota cambiaria",
  "45": "Transferencia crédito bancaria",
  "46": "Transferencia débito interbancario",
  "47": "Transferencia débito bancaria",
  "48": "Tarjeta de crédito",
  "49": "Tarjeta débito",
  "50": "Postgiro",
  "51": "Telex estándar bancario",
  "52": "Pago comercial urgente",
  "53": "Pago tesorería urgente",
  "60": "Nota promisoria",
  "61": "Nota promisoria firmada por el acreedor",
  "62": "Nota promisoria firmada por el acreedor, avalada por el banco",
  "63": "Nota promisoria firmada por el acreedor, avalada por un tercero",
  "64": "Nota promisoria firmada por el banco",
  "65": "Nota promisoria firmada por el banco y avalada por otro banco",
  "66": "Nota promisoria firmada",
  "67": "Nota promisoria firmada por un tercero y avalada por un banco",
  "70": "Retiro de nota por el acreedor",
  "71": "Bonos",
  "72": "Vales",
  "74": "Retiro de nota por el acreedor sobre un banco",
  "75": "Retiro de nota por el acreedor, avalada por otro banco",
  "76": "Retiro de nota por el acreedor, avalada por un tercero",
  "77": "Retiro de nota por el acreedor sobre un tercero",
  "78": "Retiro de nota por el acreedor sobre un tercero avalada por un banco",
  "91": "Nota bancaria transferible",
  "92": "Cheque local transferible",
  "93": "Giro referenciado",
  "94": "Giro urgente",
  "95": "Giro formato abierto",
  "96": "Método de pago solicitado no usado",
  "97": "Clearing entre partners",
  "ZZZ": "Acuerdo mutuo",
};

export const PRIORITY_PAYMENT_MEANS = [10, 47, 49, 48, 42, 20, 30, 31, 1];

export interface NormalizedPaymentMean {
  id: number;
  code: string;
  name: string;
}

export const DEFAULT_PAYMENT_MEANS: NormalizedPaymentMean[] = [
  { id: 10, code: "10", name: "Efectivo" },
  { id: 47, code: "47", name: "Transferencia débito bancaria" },
  { id: 49, code: "49", name: "Tarjeta débito" },
  { id: 48, code: "48", name: "Tarjeta de crédito" },
  { id: 42, code: "42", name: "Consignación bancaria" },
  { id: 20, code: "20", name: "Cheque" },
];

const PLACEHOLDER_LABEL_RE = /^(?:c[oó]digo|medio(?:\s+de\s+pago)?|id)\s*[:#-]?\s*[0-9a-zA-Z_-]+$/i;

export function isMeaningfulPaymentMeanLabel(raw: unknown): boolean {
  const text = String(raw ?? "").trim();
  if (!text) return false;
  if (/^\d+$/.test(text)) return false;
  if (PLACEHOLDER_LABEL_RE.test(text)) return false;
  return true;
}

export function resolvePaymentMeanName(
  id: string | number | null | undefined,
  rawName?: unknown,
  code?: string | number | null,
): string {
  if (isMeaningfulPaymentMeanLabel(rawName)) {
    return String(rawName).trim();
  }
  const candidates = [code, id];
  for (const cand of candidates) {
    const key = String(cand ?? "").trim().toUpperCase();
    if (!key) continue;
    if (PAYMENT_MEANS_NAMES[key]) return PAYMENT_MEANS_NAMES[key];
    if (/^\d+$/.test(key)) {
      const normalized = String(Number(key));
      if (PAYMENT_MEANS_NAMES[normalized]) return PAYMENT_MEANS_NAMES[normalized];
    }
  }
  return "";
}

export function normalizePaymentMeans(rows: unknown): NormalizedPaymentMean[] {
  if (!Array.isArray(rows) || rows.length === 0) {
    return [...DEFAULT_PAYMENT_MEANS];
  }
  const seen = new Set<number>();
  const mapped: NormalizedPaymentMean[] = [];

  for (const item of rows) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const idNum = Number(raw.id ?? raw.code);
    if (!Number.isFinite(idNum) || idNum <= 0) continue;
    if (seen.has(idNum)) continue;
    const codeKey = String(raw.code ?? idNum).trim();
    const rawLabel =
      raw.name_means_payment ||
      raw.means_payment ||
      raw.name_payment ||
      raw.name ||
      raw.description ||
      raw.label ||
      "";
    const name = resolvePaymentMeanName(idNum, rawLabel, codeKey);
    if (!name) continue;
    seen.add(idNum);
    mapped.push({ id: idNum, code: codeKey || String(idNum), name });
  }

  if (mapped.length === 0) {
    return [...DEFAULT_PAYMENT_MEANS];
  }

  return mapped.sort((a, b) => {
    const idxA = PRIORITY_PAYMENT_MEANS.indexOf(a.id);
    const idxB = PRIORITY_PAYMENT_MEANS.indexOf(b.id);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.name.localeCompare(b.name, "es-CO");
  });
}

export function buildPaymentMeanOptions(rows: unknown): SearchableSelectOption[] {
  return normalizePaymentMeans(rows).map((item) => ({
    value: String(item.id),
    label: item.name,
    keywords: `${item.name} ${item.code} ${item.id}`,
  }));
}
