import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, FileX2 } from "lucide-react";

export interface QuotaInfoPayload {
  total_documents: number;
  consumed_documents: number;
  committed_documents?: number;
  available_documents: number;
  module?: string;
  document_type?: string;
  has_active_quota?: boolean;
}

export interface QuotaExhaustedEventDetail {
  message?: string;
  code?: string;
  quota_info?: Partial<QuotaInfoPayload>;
}

interface QuotaExhaustedModalProps {
  open: boolean;
  detail: QuotaExhaustedEventDetail | null;
  onClose: () => void;
}

const numberFormat = new Intl.NumberFormat("es-CO");

export function QuotaExhaustedModal({ open, detail, onClose }: QuotaExhaustedModalProps) {
  const titleId = useId();
  const descId = useId();
  const acceptBtnRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    acceptBtnRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
      }
    };

    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  const info = detail?.quota_info;
  const totalDocuments = Math.max(0, Number(info?.total_documents ?? 0));
  const availableDocuments = Math.max(0, Number(info?.available_documents ?? 0));
  const consumedDocuments = Math.max(0, Number(info?.consumed_documents ?? 0));
  const documentType = (info?.document_type || "").trim();
  const isMissingQuota = detail?.code === "quota_missing" && info?.has_active_quota === false && totalDocuments === 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-[#0B2944]/60 p-4 backdrop-blur-[4px] animate-in fade-in duration-200"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="w-full max-w-md overflow-hidden rounded-3xl border border-red-200/80 bg-white shadow-[0_32px_90px_rgba(11,41,68,0.34)] outline-none animate-in fade-in zoom-in-95 slide-in-from-bottom-3 duration-200"
      >
        {/* Franja superior de alerta */}
        <div className="h-1.5 w-full bg-gradient-to-r from-red-500 via-rose-500 to-red-600" />

        <div className="px-6 pb-6 pt-6 text-center sm:px-7">
          {/* Aviso importante animado */}
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-red-700">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75 motion-reduce:animate-none" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-red-600" />
            </span>
            Aviso importante
          </div>

          {/* Ícono central animado */}
          <div className="relative mx-auto mb-4 flex h-16 w-16 items-center justify-center">
            <span className="absolute inset-0 animate-pulse rounded-full bg-red-100/90 motion-reduce:animate-none" />
            <span className="relative flex h-13 w-13 items-center justify-center rounded-2xl border border-red-200 bg-gradient-to-b from-red-50 to-red-100 text-red-600 shadow-sm">
              <AlertTriangle className="h-7 w-7 animate-bounce motion-reduce:animate-none" style={{ animationDuration: "2.2s" }} />
            </span>
          </div>

          {/* Título y subtítulo */}
          <h2 id={titleId} className="text-xl font-extrabold tracking-tight text-[#102F4B]">
            ¡Te has quedado sin documentos!
          </h2>
          <p className="mt-1 text-sm font-bold text-red-600">
            Documentos no disponibles
            {documentType ? ` · ${documentType}` : ""}
          </p>

          <p id={descId} className="mt-3 text-sm leading-relaxed text-[#526E85]">
            {isMissingQuota
              ? "No tienes un cupo de documentos electrónicos activo o vigente para completar esta operación."
              : detail?.message ||
                "Has alcanzado el límite de documentos electrónicos disponibles en tu plan actual y no es posible continuar con la emisión."}
          </p>

          {/* Línea en rojo con cantidad que tenía y disponibles */}
          <div className="mt-5 rounded-2xl border border-red-200 bg-red-50/95 px-4 py-3 text-left shadow-inner">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-red-800">
              <div className="flex items-center gap-2">
                <FileX2 className="h-4 w-4 shrink-0 text-red-600" />
                <span>
                  Documentos que tenías:{" "}
                  <strong className="font-extrabold text-red-900">
                    {numberFormat.format(totalDocuments)}
                  </strong>
                </span>
              </div>
              <span className="hidden h-3.5 w-px bg-red-200 sm:inline-block" aria-hidden="true" />
              <div>
                <span>
                  Disponibles:{" "}
                  <strong className="rounded-md bg-red-600 px-2 py-0.5 font-extrabold text-white">
                    {numberFormat.format(availableDocuments)}
                  </strong>
                </span>
              </div>
            </div>
            {consumedDocuments > 0 && (
              <p className="mt-2 border-t border-red-200/80 pt-2 text-[11px] font-medium text-red-700/90">
                Documentos consumidos en el período: {numberFormat.format(consumedDocuments)} de{" "}
                {numberFormat.format(totalDocuments)}.
              </p>
            )}
          </div>

          {/* Botón Aceptar */}
          <div className="mt-6">
            <button
              ref={acceptBtnRef}
              type="button"
              onClick={onClose}
              className="inline-flex w-full items-center justify-center rounded-xl bg-[#246FC1] px-5 py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#1F5FA8] active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#246FC1]"
            >
              Aceptar
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
