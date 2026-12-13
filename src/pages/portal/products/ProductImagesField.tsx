import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Star, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthenticatedImage } from "./useProductImage";
import type { ImageDraft } from "./productTypes";
import { MAX_IMAGES } from "./productValidation";

function ExistingImagePreview({ companyId, productId, imageId, alt }: { companyId: string; productId: number; imageId: number; alt: string }) {
  const { url, loading, error } = useAuthenticatedImage(companyId, productId, imageId, "medium");
  if (loading) return <div className="h-full w-full animate-pulse bg-[#EAF3FB]" aria-label="Cargando imagen" />;
  if (error || !url) {
    return (
      <div className="grid h-full w-full place-items-center bg-[#F4F9FD] text-[10px] font-semibold text-[#8AA0B3]">
        Sin vista previa
      </div>
    );
  }
  return <img src={url} alt={alt || "Imagen del producto"} className="h-full w-full object-cover" loading="lazy" decoding="async" />;
}

export function ProductImagesField({
  companyId,
  productId,
  images,
  onAdd,
  onRemove,
  onDeleteExisting,
  onPatch,
  deletingImageId,
  error,
}: {
  companyId: string;
  productId?: number;
  images: ImageDraft[];
  onAdd: (files: FileList | File[]) => void;
  onRemove: (localId: string) => void;
  onDeleteExisting: (imageId: number) => void;
  onPatch: (localId: string, partial: { altText?: string; isPrimary?: boolean }) => void;
  deletingImageId: number | null;
  error?: string | null;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState<number | null>(null);
  const signature = images
    .map((image) => `${image.localId}:${image.file ? `${image.file.size}` : "saved"}`)
    .join("|");

  useEffect(() => {
    const next: Record<string, string> = {};
    images.forEach((image) => {
      if (image.file) next[image.localId] = URL.createObjectURL(image.file);
    });
    setPreviews(next);
    return () => {
      Object.values(next).forEach((url) => URL.revokeObjectURL(url));
    };
    // La firma evita recrear las URL al escribir el texto alternativo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={images.length >= MAX_IMAGES}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-dashed border-[#B6D8F4] bg-[#F8FCFF] px-3 text-xs font-bold text-[#246FC1] transition-colors hover:bg-[#EEF6FF] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ImagePlus size={14} /> Añadir imágenes
        </button>
        <span className="text-[11px] text-[#6C8398]">
          {images.length}/{MAX_IMAGES} · JPG, PNG, WebP o GIF · máx. 5 MB
        </span>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          className="sr-only"
          aria-label="Seleccionar imágenes del producto"
          onChange={(event) => {
            if (event.target.files?.length) onAdd(event.target.files);
            event.target.value = "";
          }}
        />
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-[#B23A48]">
          {error}
        </p>
      )}

      {images.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D9ECFA] bg-[#FBFDFF] px-4 py-6 text-center">
          <span className="mx-auto grid h-10 w-10 place-items-center rounded-xl bg-[#EEF6FF] text-[#246FC1]">
            <ImagePlus size={18} />
          </span>
          <p className="mt-2 text-xs font-bold text-[#102F4B]">Sin imágenes</p>
          <p className="mt-0.5 text-[11px] text-[#6C8398]">
            Puedes adjuntar una imagen principal y adicionales. En creación se suben al guardar el producto.
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {images.map((image, index) => {
            const preview = previews[image.localId];
            const busy = deletingImageId !== null && deletingImageId === image.existingId;
            return (
              <li
                key={image.localId}
                className={cn(
                  "overflow-hidden rounded-xl border bg-white",
                  image.isPrimary ? "border-[#246FC1] ring-1 ring-[#4F9FF0]/30" : "border-[#EAF3FB]"
                )}
              >
                <div className="relative aspect-square w-full overflow-hidden bg-[#F4F9FD]">
                  {image.file && preview ? (
                    <img src={preview} alt={image.altText || `Imagen ${index + 1}`} className="h-full w-full object-cover" />
                  ) : productId && image.existingId ? (
                    <ExistingImagePreview
                      companyId={companyId}
                      productId={productId}
                      imageId={image.existingId}
                      alt={image.altText}
                    />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-[10px] text-[#8AA0B3]">Sin vista previa</div>
                  )}
                  {image.isPrimary && (
                    <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-[#246FC1] px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white">
                      <Star size={9} /> Principal
                    </span>
                  )}
                  {busy && (
                    <span className="absolute inset-0 grid place-items-center bg-white/70">
                      <Loader2 size={18} className="animate-spin text-[#246FC1]" />
                    </span>
                  )}
                </div>
                <div className="space-y-1.5 p-2">
                  {image.existingId ? (
                    <p
                      className="truncate text-[10px] text-[#6C8398]"
                      title={image.altText || "Imagen existente"}
                    >
                      {image.altText || "Sin texto alternativo"}
                    </p>
                  ) : (
                    <>
                      <label className="sr-only" htmlFor={`image-alt-${image.localId}`}>
                        Texto alternativo de la imagen {index + 1}
                      </label>
                      <input
                        id={`image-alt-${image.localId}`}
                        value={image.altText}
                        maxLength={160}
                        placeholder="Texto alternativo"
                        onChange={(event) => onPatch(image.localId, { altText: event.target.value })}
                        className="h-8 w-full rounded-lg border border-[#D9ECFA] bg-white px-2 text-[11px] text-[#102F4B] outline-none focus:border-[#246FC1] focus:ring-2 focus:ring-[#4F9FF0]/20"
                      />
                    </>
                  )}
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => onPatch(image.localId, { isPrimary: true })}
                      disabled={image.isPrimary || busy}
                      aria-label={`Marcar como principal la imagen ${index + 1}`}
                      title="Marcar como principal"
                      className={cn(
                        "inline-flex h-7 items-center gap-1 rounded-lg px-1.5 text-[10px] font-bold transition-colors",
                        image.isPrimary
                          ? "text-[#246FC1]"
                          : "text-[#526E85] hover:bg-[#EEF6FF] hover:text-[#246FC1] disabled:opacity-40"
                      )}
                    >
                      <Star size={12} /> {image.isPrimary ? "Principal" : "Hacer principal"}
                    </button>
                    {image.existingId ? (
                      confirming === image.existingId ? (
                        <span className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteExisting(image.existingId as number);
                              setConfirming(null);
                            }}
                            disabled={busy}
                            className="h-7 rounded-lg bg-[#B23A48] px-1.5 text-[10px] font-bold text-white disabled:opacity-50"
                          >
                            Eliminar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirming(null)}
                            className="h-7 rounded-lg border border-[#D9ECFA] px-1.5 text-[10px] font-semibold text-[#526E85]"
                          >
                            No
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirming(image.existingId as number)}
                          disabled={busy}
                          aria-label={`Eliminar la imagen ${index + 1}`}
                          title="Eliminar imagen"
                          className="grid h-7 w-7 place-items-center rounded-lg text-[#526E85] transition-colors hover:bg-[#FFF1F3] hover:text-[#B23A48] disabled:opacity-40"
                        >
                          <Trash2 size={13} />
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={() => onRemove(image.localId)}
                        aria-label={`Quitar la imagen ${index + 1}`}
                        title="Quitar imagen"
                        className="grid h-7 w-7 place-items-center rounded-lg text-[#526E85] transition-colors hover:bg-[#FFF1F3] hover:text-[#B23A48]"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {images.some((image) => image.existingId) && (
        <p className="text-[11px] text-[#8A5A12]">
          Las imágenes existentes se eliminan de inmediato; las nuevas se suben al guardar el producto.
        </p>
      )}
    </div>
  );
}
