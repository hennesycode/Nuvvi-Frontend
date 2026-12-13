import { useEffect, useState } from "react";
import apiClient from "@/api/client";

interface AuthenticatedImageState {
  url: string | null;
  loading: boolean;
  error: boolean;
}

/**
 * Descarga una imagen protegida con el JWT y la expone como blob URL.
 * Nunca se usa `<img src>` directo a la ruta de media.
 */
export function useAuthenticatedImage(
  companyId: string | null | undefined,
  productId: number | string | null | undefined,
  imageId: number | string | null | undefined,
  thumb = true
): AuthenticatedImageState {
  const [state, setState] = useState<AuthenticatedImageState>({ url: null, loading: true, error: false });

  useEffect(() => {
    if (!companyId || !productId || !imageId) {
      setState({ url: null, loading: false, error: false });
      return;
    }
    const controller = new AbortController();
    let objectUrl: string | null = null;
    let active = true;
    setState({ url: null, loading: true, error: false });
    apiClient
      .get<Blob>(`/inventory/products/${productId}/images/${imageId}/file/`, {
        params: { ...(thumb ? { thumb: 1 } : {}), company_id: companyId },
        responseType: "blob",
        signal: controller.signal,
      })
      .then((response) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(response.data);
        setState({ url: objectUrl, loading: false, error: false });
      })
      .catch((error: any) => {
        if (!active || controller.signal.aborted || error?.code === "ERR_CANCELED") return;
        setState({ url: null, loading: false, error: true });
      });
    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [companyId, productId, imageId, thumb]);

  return state;
}
