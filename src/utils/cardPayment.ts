/**
 * Utilidades puras para el medio de pago con tarjeta.
 *
 * Los datos sensibles (PAN, CVV) solo se usan en memoria para validar el
 * formulario y tokenizar directamente contra Wompi; nunca se persisten ni se
 * envían al backend de Nuvvi.
 */

export type CardBrand = "visa" | "mastercard" | "amex" | "";

export interface CardBrandMeta {
  key: Exclude<CardBrand, "">;
  label: string;
  logo: string;
  panLength: number;
  cvcLength: number;
  groups: number[];
}

export const CARD_BRANDS: Record<Exclude<CardBrand, "">, CardBrandMeta> = {
  visa: {
    key: "visa",
    label: "Visa",
    logo: "/images/payments/visa.png",
    panLength: 16,
    cvcLength: 3,
    groups: [4, 4, 4, 4],
  },
  mastercard: {
    key: "mastercard",
    label: "Mastercard",
    logo: "/images/payments/mastercard.png",
    panLength: 16,
    cvcLength: 3,
    groups: [4, 4, 4, 4],
  },
  amex: {
    key: "amex",
    label: "American Express",
    logo: "/images/payments/amex.png",
    panLength: 15,
    cvcLength: 4,
    groups: [4, 6, 5],
  },
};

export const CARD_BRAND_ORDER: Array<keyof typeof CARD_BRANDS> = [
  "visa",
  "mastercard",
  "amex",
];

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

export function detectCardBrand(value: string): CardBrand {
  const digits = digitsOnly(value);
  if (!digits) return "";
  if (digits[0] === "4") return "visa";
  if (/^3[47]/.test(digits)) return "amex";
  if (/^5[1-5]/.test(digits)) return "mastercard";
  if (digits[0] === "2") {
    if (digits.length < 4) return "";
    const prefix = Number(digits.slice(0, 4));
    if (prefix >= 2221 && prefix <= 2720) return "mastercard";
  }
  return "";
}

export function luhnCheck(value: string): boolean {
  const digits = digitsOnly(value);
  if (digits.length < 12) return false;
  let sum = 0;
  let doubleDigit = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = digits.charCodeAt(i) - 48;
    if (doubleDigit) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    doubleDigit = !doubleDigit;
  }
  return sum % 10 === 0;
}

export function formatCardNumber(value: string, brandOverride?: CardBrand): string {
  const brand = brandOverride ?? detectCardBrand(value);
  const meta = brand ? CARD_BRANDS[brand] : null;
  const maxDigits = meta ? meta.panLength : 16;
  const digits = digitsOnly(value).slice(0, maxDigits);
  const groups = meta?.groups ?? [4, 4, 4, 4];
  const parts: string[] = [];
  let cursor = 0;
  for (const size of groups) {
    if (cursor >= digits.length) break;
    parts.push(digits.slice(cursor, cursor + size));
    cursor += size;
  }
  return parts.join(" ");
}

export function maskedCardDisplay(value: string, brandOverride?: CardBrand): string {
  const brand = brandOverride ?? detectCardBrand(value);
  const meta = brand ? CARD_BRANDS[brand] : null;
  const totalDigits = meta ? meta.panLength : 16;
  const digits = digitsOnly(value).slice(0, totalDigits);
  const full = digits + "•".repeat(totalDigits - digits.length);
  const groups = meta?.groups ?? [4, 4, 4, 4];
  const parts: string[] = [];
  let cursor = 0;
  for (const size of groups) {
    parts.push(full.slice(cursor, cursor + size));
    cursor += size;
  }
  return parts.join(" ");
}

export function formatExpiry(value: string): string {
  const digits = digitsOnly(value).slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function isValidExpiry(value: string, now: Date = new Date()): boolean {
  const match = /^(\d{2})\/(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  if (month < 1 || month > 12) return false;
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  if (year < currentYear || year > currentYear + 20) return false;
  if (year === currentYear && month < currentMonth) return false;
  return true;
}

export interface CardFormInput {
  number: string;
  holder: string;
  expiry: string;
  cvc: string;
}

export interface CardFormErrors {
  number?: string;
  holder?: string;
  expiry?: string;
  cvc?: string;
}

export interface CardValidationResult {
  brand: CardBrand;
  valid: boolean;
  errors: CardFormErrors;
}

export function validateCardForm(
  input: CardFormInput,
  now: Date = new Date(),
): CardValidationResult {
  const numbers = digitsOnly(input.number);
  const brand = detectCardBrand(numbers);
  const errors: CardFormErrors = {};

  if (!numbers) {
    errors.number = "Ingresa el número de tu tarjeta.";
  } else if (!brand) {
    errors.number = "Aceptamos tarjetas Visa, Mastercard y American Express.";
  } else {
    const meta = CARD_BRANDS[brand];
    if (numbers.length !== meta.panLength) {
      errors.number = `El número debe tener ${meta.panLength} dígitos.`;
    } else if (!luhnCheck(numbers)) {
      errors.number = "Revisa el número de tarjeta: no es válido.";
    }
  }

  const holder = input.holder.trim();
  if (!holder) {
    errors.holder = "Ingresa el nombre como aparece en la tarjeta.";
  } else if (holder.length < 3 || !/[A-Za-zÀ-ÖØ-öø-ÿ]{2,}/.test(holder)) {
    errors.holder = "Escribe el nombre tal como aparece en la tarjeta.";
  }

  if (!input.expiry.trim()) {
    errors.expiry = "Ingresa la fecha de vencimiento (MM/AA).";
  } else if (!/^\d{2}\/\d{2}$/.test(input.expiry.trim())) {
    errors.expiry = "Usa el formato MM/AA.";
  } else if (!isValidExpiry(input.expiry, now)) {
    errors.expiry = "La fecha de vencimiento no es válida o ya expiró.";
  }

  const cvc = digitsOnly(input.cvc);
  if (!cvc) {
    errors.cvc = "Ingresa el CVV.";
  } else if (brand) {
    const expected = CARD_BRANDS[brand].cvcLength;
    if (cvc.length !== expected) {
      errors.cvc = `El CVV debe tener ${expected} dígitos.`;
    }
  } else if (cvc.length < 3 || cvc.length > 4) {
    errors.cvc = "El CVV debe tener 3 o 4 dígitos.";
  }

  return { brand, valid: Object.keys(errors).length === 0, errors };
}
