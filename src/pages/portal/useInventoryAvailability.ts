import { useEffect, useRef, useState } from "react";
import apiClient from "@/api/client";
import type { InventorySection } from "./inventoryMeta";

export type AvailabilityStatus = "idle" | "checking" | "available" | "taken" | "error";

export interface AvailabilityState {
  status: AvailabilityStatus;
  message?: string;
  normalized?: string;
}

interface AvailabilityParams {
  companyId: string;
  resource: InventorySection | null;
  field: "name" | "code" | "matias_unit_id";
  value: string;
  enabled: boolean;
  exclude?: number | null;
  parent?: string;
  warehouse?: string;
}

const IDLE: AvailabilityState = { status: "idle" };

/** Consulta la disponibilidad de un nombre/código con debounce y cancelación. */
export function useInventoryAvailability({
  companyId,
  resource,
  field,
  value,
  enabled,
  exclude,
  parent,
  warehouse,
}: AvailabilityParams): AvailabilityState {
  const [state, setState] = useState<AvailabilityState>(IDLE);
  const sequence = useRef(0);

  useEffect(() => {
    if (!enabled || !resource || !companyId || !String(value || "").trim()) {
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
          normalized: string;
          detail?: string | null;
        }>("/inventory/validate/", {
          params: {
            company_id: companyId,
            resource,
            field,
            value,
            ...(exclude ? { exclude } : {}),
            ...(parent ? { parent } : {}),
            ...(warehouse ? { warehouse } : {}),
          },
          signal: controller.signal,
        });
        if (current !== sequence.current) return;
        setState({
          status: data.available ? "available" : "taken",
          message: data.detail || undefined,
          normalized: data.normalized,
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
  }, [companyId, resource, field, value, enabled, exclude, parent, warehouse]);

  return state;
}

export function useDebouncedValue<T>(value: T, delay = 320): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
