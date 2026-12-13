import { useEffect, useState } from "react";
import apiClient from "@/api/client";

interface AuthenticatedImageState {
  url: string | null;
  loading: boolean;
  error: boolean;
}

export type ProductImageVariant = "thumbnail" | "medium" | "full";

// Deduplica solicitudes concurrentes de la misma variante (listado + detalle).
const inFlight = new Map<string, Promise<Blob>>();

function loadImage(
  companyId: string,
  productId: number | string,
  imageId: number | string,
  variant: ProductImageVariant
): Promise<Blob> {
  const key = `${companyId}:${productId}:${imageId}:${variant}`;
  const pending = inFlight.get(key);
  if (pending) return pending;
  const request = apiClient
    .get<Blob>(`/inventory/products/${productId}/images/${imageId}/file/`, {
      params: { variant, company_id: companyId },
      responseType: "blob",
    })
    .then((response) => response.data)
    .finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}

/**
 * Descarga una imagen protegida con el JWT y la expone como blob URL.
 * Nunca se usa `<img src>` directo a la ruta de media. Cada componente pide la
 * variante que necesita (thumbnail/medium/full) para no descargar el original.
 */
export function useAuthenticatedImage(
  companyId: string | null | undefined,
  productId: number | string | null | undefined,
  imageId: number | string | null | undefined,
  variant: ProductImageVariant = "thumbnail"
): AuthenticatedImageState {
  const [state, setState] = useState<AuthenticatedImageState>({ url: null, loading: true, error: false });

  useEffect(() => {
    if (!companyId || !productId || !imageId) {
      setState({ url: null, loading: false, error: false });
      return;
    }
    let objectUrl: string | null = null;
    let active = true;
    setState({ url: null, loading: true, error: false });
    loadImage(companyId, productId, imageId, variant)
      .then((response) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(response);
        setState({ url: objectUrl, loading: false, error: false });
      })
      .catch(() => {
        if (!active) return;
        setState({ url: null, loading: false, error: true });
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [companyId, productId, imageId, variant]);

  return state;
}
