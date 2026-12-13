import { useEffect, useRef, useState } from "react";
import apiClient from "@/api/client";
import type { AvailabilitySnapshot } from "./productForm";

interface ProductAvailabilityParams {
  companyId: string;
  field: "sku" | "barcode";
  value: string;
  enabled: boolean;
  exclude?: number | null;
}

const IDLE: AvailabilitySnapshot = { status: "idle" };

/** Consulta SKU/código de barras con debounce, cancelando respuestas obsoletas. */
export function useProductAvailability({
  companyId,
  field,
  value,
  enabled,
  exclude,
}: ProductAvailabilityParams): AvailabilitySnapshot {
  const [state, setState] = useState<AvailabilitySnapshot>(IDLE);
  const sequence = useRef(0);

  useEffect(() => {
    if (!enabled || !companyId || !String(value || "").trim()) {
      sequence.current += 1;
      setState(IDLE);
      return;
    }
    const current = ++sequence.current;
    const controller = new AbortController();
    setState({ status: "checking" });
    const timer = window.setTimeout(async () => {
      try {
        const { data } = await apiClient.get<{
          available: boolean;
          normalized?: string | null;
          detail?: string | null;
        }>("/inventory/products/validate/", {
          params: {
            company_id: companyId,
            field,
            value: String(value).trim(),
            ...(exclude ? { exclude } : {}),
          },
          signal: controller.signal,
        });
        if (current !== sequence.current) return;
        setState({
          status: data.available ? "available" : "taken",
          message: data.detail || undefined,
        });
      } catch (error: any) {
        if (current !== sequence.current || controller.signal.aborted || error?.code === "ERR_CANCELED") return;
        const detail =
          error?.response?.data?.detail ||
          error?.response?.data?.value?.[0] ||
          "No se pudo verificar la disponibilidad en este momento.";
        setState({ status: "error", message: String(detail) });
      }
    }, 420);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [companyId, field, value, enabled, exclude]);

  return state;
}
