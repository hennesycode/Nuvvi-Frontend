import { useCallback, useEffect, useState } from "react";
import apiClient from "@/api/client";
import type { SignedImageVariant } from "./productTypes";

interface AuthenticatedImageState {
  url: string | null;
  loading: boolean;
  error: boolean;
}

export type ProductImageVariant = "thumbnail" | "medium" | "full";

// Deduplica solicitudes concurrentes de la misma variante (listado + detalle).
const inFlight = new Map<string, Promise<Blob>>();
const signedInFlight = new Map<string, Promise<SignedImageVariant | null>>();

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

/** Renueva una URL firmada con deduplicación para no saturar el backend. */
export async function requestSignedVariant(
  companyId: string,
  productId: number | string,
  imageId: number | string,
  variant: ProductImageVariant
): Promise<SignedImageVariant | null> {
  const key = `${companyId}:${productId}:${imageId}:${variant}`;
  const pending = signedInFlight.get(key);
  if (pending) return pending;
  const request = apiClient
    .get<SignedImageVariant>(`/inventory/products/${productId}/images/${imageId}/url/`, {
      params: { company_id: companyId, variant },
    })
    .then((response) => response.data)
    .catch(() => null)
    .finally(() => signedInFlight.delete(key));
  signedInFlight.set(key, request);
  return request;
}

/**
 * Descarga una imagen protegida con el JWT y la expone como blob URL.
 * Es el fallback cuando no hay CDN configurado o la URL firmada falla.
 */
export function useAuthenticatedImage(
  companyId: string | null | undefined,
  productId: number | string | null | undefined,
  imageId: number | string | null | undefined,
  variant: ProductImageVariant = "thumbnail",
  enabled = true
): AuthenticatedImageState {
  const [state, setState] = useState<AuthenticatedImageState>({ url: null, loading: true, error: false });

  useEffect(() => {
    if (!enabled || !companyId || !productId || !imageId) {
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
  }, [companyId, productId, imageId, variant, enabled]);

  return state;
}

/**
 * Mantiene una URL firmada vigente: renueva al acercarse el vencimiento y ante
 * un error de carga, sin repetir solicitudes simultáneas para la misma imagen.
 */
export function useSignedImage(
  companyId: string,
  productId: number | string,
  imageId: number | string | null | undefined,
  variant: ProductImageVariant,
  urls?: Record<string, SignedImageVariant>
) {
  const initial = urls?.[variant];
  const directUrlKey = urls?.[variant]?.url;
  const [direct, setDirect] = useState<SignedImageVariant | undefined>(initial);

  useEffect(() => {
    setDirect(urls?.[variant]);
  }, [urls, variant, directUrlKey]);

  const refresh = useCallback(async () => {
    if (!imageId) return null;
    const next = await requestSignedVariant(companyId, productId, imageId, variant);
    if (next) setDirect(next);
    return next;
  }, [companyId, productId, imageId, variant]);

  useEffect(() => {
    if (!direct) return;
    const remainingMs = direct.expires_at * 1000 - Date.now();
    // Renueva ~30 s antes del vencimiento; si ya venció, renueva de inmediato.
    const delay = Math.max(1000, remainingMs - 30_000);
    const timer = window.setTimeout(() => {
      void refresh();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [direct, refresh]);

  const onError = useCallback(() => {
    setDirect(undefined);
    void refresh();
  }, [refresh]);

  return { direct, refresh, onError };
}
