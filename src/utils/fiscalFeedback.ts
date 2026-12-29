export type FiscalOutcomeKind = "validated" | "rejected" | "processing" | "uncertain";

export type FiscalFeedback = {
  kind: FiscalOutcomeKind;
  toastType: "success" | "error" | "info" | "warning";
  title: string;
  description?: string;
  shouldCloseModal: boolean;
};

export type FiscalRecordLike = {
  status?: string | null;
  fiscal_status?: string | null;
  fiscal_number?: string | null;
  sale_number?: string | null;
  last_error?: string | null;
  last_fiscal_error?: string | null;
};

/**
 * Clasifica el resultado fiscal REAL devuelto por el backend (nunca asume éxito por HTTP 200).
 * Reutilizable en Documento Soporte (DS), Notas de Ajuste (NAS), ventas POS y devoluciones POS.
 */
export function resolveFiscalFeedback(
  record: FiscalRecordLike | null | undefined,
  options: {
    label: string;
    operation?: "emit" | "retry" | "reconcile";
    edited?: boolean;
  }
): FiscalFeedback {
  const { label, operation = "emit", edited = false } = options;
  const rawStatus = String(record?.status || record?.fiscal_status || "").trim().toLowerCase();
  const folio = String(record?.fiscal_number || record?.sale_number || "").trim();
  const errorReason = String(record?.last_error || record?.last_fiscal_error || "").trim();

  if (rawStatus === "validated" || rawStatus === "accepted") {
    const actionLabel =
      operation === "reconcile"
        ? "validado en conciliación"
        : edited
        ? "corregido y validado"
        : "validado correctamente";
    return {
      kind: "validated",
      toastType: "success",
      title: `${label} ${actionLabel}${folio ? ` (${folio})` : ""}.`,
      description: "Ya puedes consultar o descargar el PDF y XML oficiales.",
      shouldCloseModal: true,
    };
  }

  if (rawStatus === "rejected") {
    const verb =
      operation === "reconcile"
        ? "confirmó rechazo para"
        : operation === "retry"
        ? "rechazó nuevamente"
        : "rechazó";
    return {
      kind: "rejected",
      toastType: "error",
      title: `Validación fiscal ${verb} ${label}.`,
      description:
        errorReason ||
        "Corrige los datos fiscales e intenta reenviar este mismo documento sin clonarlo.",
      shouldCloseModal: false,
    };
  }

  if (rawStatus === "verifying" || rawStatus === "uncertain" || rawStatus === "requires_attention") {
    return {
      kind: "uncertain",
      toastType: "warning",
      title: `${label} pendiente de conciliación.`,
      description:
        errorReason ||
        "El estado remoto aún no está confirmado. No reemitas automáticamente; consulta y concilia primero.",
      shouldCloseModal: false,
    };
  }

  return {
    kind: "processing",
    toastType: "info",
    title: `${label} en proceso de validación.`,
    description: "Puedes hacer seguimiento del estado fiscal en el listado o conciliar si tarda.",
    shouldCloseModal: true,
  };
}

export type FiscalRequestErrorInfo = {
  isNetworkError: boolean;
  statusCode: number | null;
  code: string;
  title: string;
  message: string;
};

/**
 * Distingue ausencia de respuesta/error de red de un rechazo fiscal definitivo del servidor.
 */
export function classifyFiscalRequestError(
  err: unknown,
  fallback = "No fue posible procesar el documento."
): FiscalRequestErrorInfo {
  const axiosLike = err as {
    response?: { status?: number; data?: { detail?: string; code?: string; error_code?: string } };
    request?: unknown;
    message?: string;
    code?: string;
  };
  if (!axiosLike?.response) {
    return {
      isNetworkError: true,
      statusCode: null,
      code: axiosLike?.code || "NETWORK_ERROR",
      title: "Sin respuesta del servidor (posible envío en curso).",
      message:
        "No hubo respuesta de red. El documento pudo haberse transmitido: no lo dupliques; recarga y concilia su estado primero.",
    };
  }
  const statusCode = axiosLike.response.status ?? null;
  const data = axiosLike.response.data;
  const code = String(data?.code || data?.error_code || "");
  const message = String(data?.detail || "").trim() || fallback;
  return {
    isNetworkError: false,
    statusCode,
    code,
    title: statusCode === 409 ? "Acción bloqueada por estado o configuración." : message,
    message,
  };
}
