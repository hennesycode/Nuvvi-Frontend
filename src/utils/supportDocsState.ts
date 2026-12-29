export type SupportDocStatus =
  | "draft"
  | "pending"
  | "processing"
  | "verifying"
  | "validated"
  | "rejected"
  | "requires_attention"
  | string;

export interface StatusPresentation {
  label: string;
  badgeClass: string;
  pillClass: string;
}

export const SUPPORT_DOC_STATUS_MAP: Record<string, StatusPresentation> = {
  draft: {
    label: "Borrador",
    badgeClass: "bg-[#F3F6FA] text-[#526E85] border-[#D9E2EC]",
    pillClass: "bg-[#F1F5F9] text-[#475569]",
  },
  pending: {
    label: "Pendiente",
    badgeClass: "bg-[#EAF4FE] text-[#1D74C5] border-[#CFE4F5]",
    pillClass: "bg-[#EAF4FE] text-[#1D74C5]",
  },
  processing: {
    label: "Procesando",
    badgeClass: "bg-[#FFF8E6] text-[#946200] border-[#F5D487]",
    pillClass: "bg-[#EAF4FE] text-[#1D74C5]",
  },
  verifying: {
    label: "Verificando",
    badgeClass: "bg-[#FFF8E6] text-[#946200] border-[#F5D487]",
    pillClass: "bg-[#FFF8E6] text-[#946200]",
  },
  validated: {
    label: "Validado",
    badgeClass: "bg-[#EBFBF5] text-[#178C68] border-[#B7EBDC]",
    pillClass: "bg-[#EBFBF5] text-[#178C68]",
  },
  rejected: {
    label: "Rechazado",
    badgeClass: "bg-[#FFF5F6] text-[#9B2C3F] border-[#F5C6CD]",
    pillClass: "bg-[#FFF5F6] text-[#9B2C3F]",
  },
  requires_attention: {
    label: "Requiere atención",
    badgeClass: "bg-[#FFF8E6] text-[#946200] border-[#F5D487]",
    pillClass: "bg-[#FFF8E6] text-[#946200]",
  },
};

export function getSupportDocStatus(status: SupportDocStatus): StatusPresentation {
  return SUPPORT_DOC_STATUS_MAP[status] || SUPPORT_DOC_STATUS_MAP.draft;
}

export function canEditSupportRecord(status: SupportDocStatus): boolean {
  return status === "draft" || status === "rejected";
}

export function canRetryEmitSupportRecord(status: SupportDocStatus): boolean {
  return status === "draft" || status === "rejected";
}

export function canReconcileSupportRecord(status: SupportDocStatus): boolean {
  return status === "verifying" || status === "processing";
}

export function isImmutableSupportRecord(status: SupportDocStatus): boolean {
  return status === "validated";
}

export function isResolutionMissingError(code?: string | null, message?: string | null): boolean {
  if (code === "ds_resolution_missing" || code === "na_resolution_missing" || code === "ds_not_ready_production") {
    return true;
  }
  const text = String(message || "").toLowerCase();
  return text.includes("resolución fiscal activa") || text.includes("resolution_number") || text.includes("sin resolución");
}
