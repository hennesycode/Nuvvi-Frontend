export type PersonType = "juridica" | "natural";
export type FiscalDocumentType = "NIT" | "CC";

const DIAN_NIT_WEIGHTS = [71, 67, 59, 53, 47, 43, 41, 37, 29, 23, 19, 17, 13, 7, 3] as const;

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, "");
}

/**
 * Normalizes a Colombian NIT/CC input.
 * If the user pastes a NIT with a verification digit (e.g. "901234567-4"),
 * keeps only the base number so the DV can be computed unambiguously.
 */
export function sanitizeDocumentInput(raw: string, docType: FiscalDocumentType): string {
  const maxLen = docType === "NIT" ? 15 : 10;
  const trimmed = raw.trim();
  const base = docType === "NIT" && trimmed.includes("-") ? trimmed.split("-")[0] : trimmed;
  return onlyDigits(base).slice(0, maxLen);
}

/**
 * Official Colombian DIAN modulo-11 verification digit (DV) calculation.
 * Mirrors backend `apps/companies/services.py::calculate_nit_verification_digit`.
 */
export function calculateNitVerificationDigit(value: string): string {
  const digits = onlyDigits(value);
  if (!digits || digits.length > 15) return "";
  const padded = digits.padStart(15, "0");
  let total = 0;
  for (let i = 0; i < 15; i += 1) {
    total += Number(padded[i]) * DIAN_NIT_WEIGHTS[i];
  }
  const remainder = total % 11;
  return String(remainder === 0 || remainder === 1 ? remainder : 11 - remainder);
}

/**
 * Returns a Colombian NIT or CC strictly as plain digits (no dots, commas, or spaces).
 */
export function formatFiscalDocument(digits: string, docType: FiscalDocumentType): string {
  return sanitizeDocumentInput(digits, docType);
}

export interface FieldValidation {
  valid: boolean;
  message: string;
}

export function validateCompanyName(value: string, personType: PersonType | null): FieldValidation {
  const trimmed = value.trim();
  if (!trimmed) {
    return {
      valid: false,
      message:
        personType === "natural"
          ? "Ingresa tu nombre completo o el de tu negocio."
          : "Ingresa la razón social de tu empresa.",
    };
  }
  if (trimmed.length < 2) {
    return { valid: false, message: "Mínimo 2 caracteres." };
  }
  if (trimmed.length > 120) {
    return { valid: false, message: "Máximo 120 caracteres." };
  }
  return {
    valid: true,
    message: personType === "natural" ? "Nombre válido" : "Razón social válida",
  };
}

export interface DocumentValidation extends FieldValidation {
  verificationDigit: string;
}

export function validateFiscalDocument(
  digits: string,
  docType: FiscalDocumentType,
): DocumentValidation {
  const clean = sanitizeDocumentInput(digits, docType);
  if (!clean) {
    return {
      valid: false,
      message:
        docType === "NIT"
          ? "Ingresa el NIT sin dígito de verificación."
          : "Ingresa tu número de cédula.",
      verificationDigit: "",
    };
  }

  if (docType === "NIT") {
    if (clean.length < 6) {
      const missing = 6 - clean.length;
      return {
        valid: false,
        message: `Falta${missing === 1 ? "" : "n"} ${missing} dígito${missing === 1 ? "" : "s"} (mínimo 6 para NIT).`,
        verificationDigit: "",
      };
    }
    if (clean.length > 15) {
      return {
        valid: false,
        message: "El NIT no debe superar 15 dígitos.",
        verificationDigit: "",
      };
    }
    const dv = calculateNitVerificationDigit(clean);
    return {
      valid: true,
      message: `NIT válido · DV ${dv} calculado automáticamente`,
      verificationDigit: dv,
    };
  }

  // Cédula de ciudadanía
  if (clean.length < 6) {
    const missing = 6 - clean.length;
    return {
      valid: false,
      message: `Falta${missing === 1 ? "" : "n"} ${missing} dígito${missing === 1 ? "" : "s"} (entre 6 y 10 dígitos).`,
      verificationDigit: "",
    };
  }
  if (clean.length > 10) {
    return {
      valid: false,
      message: "La cédula debe tener máximo 10 dígitos.",
      verificationDigit: "",
    };
  }
  return {
    valid: true,
    message: "Cédula válida",
    verificationDigit: "",
  };
}
