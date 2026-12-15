import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, Download, Loader2, Printer, ZoomIn, ZoomOut } from "lucide-react";
import "pdfjs-dist/web/pdf_viewer.css";

type Status = "loading" | "ready" | "error";

const secondary = "rounded-lg border border-[#D9ECFA] bg-white px-2.5 py-1.5 text-xs font-bold text-[#246FC1] disabled:opacity-40";

/**
 * Visor PDF.js cargado de forma diferida. Permite validar render real, zoom,
 * navegación multipágina y selección de texto sin depender del plugin nativo.
 */
export function PdfViewer({ url, fileName = "factura.pdf" }: { url: string; fileName?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const docRef = useRef<any>(null);
  const renderTaskRef = useRef<any>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [scale, setScale] = useState(1.15);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setError("");
    setPages(0);
    setPage(1);
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
        pdfjs.GlobalWorkerOptions.workerSrc = `${worker}${worker.includes("?") ? "&" : "?"}v=2`;
        const response = await fetch(url, { credentials: "omit" });
        if (!response.ok) throw new Error(`No se pudo descargar el documento (HTTP ${response.status}).`);
        const buffer = await response.arrayBuffer();
        if (buffer.byteLength < 8) throw new Error("El archivo está vacío o truncado.");
        const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
        if (cancelled) {
          void doc.destroy();
          return;
        }
        docRef.current = doc;
        setPages(doc.numPages);
        setStatus("ready");
      } catch (cause: any) {
        if (!cancelled) {
          setStatus("error");
          setError(cause?.message || "El PDF no se pudo abrir.");
        }
      }
    })();
    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel?.();
      void docRef.current?.destroy?.();
      docRef.current = null;
    };
  }, [url]);

  useEffect(() => {
    if (status !== "ready" || !docRef.current) return;
    let cancelled = false;
    (async () => {
      const doc = docRef.current;
      const pdfPage = await doc.getPage(page);
      if (cancelled) return;
      const viewport = pdfPage.getViewport({ scale });
      const canvas = canvasRef.current;
      const textContainer = textRef.current;
      if (!canvas || !textContainer) return;
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * ratio);
      canvas.height = Math.floor(viewport.height * ratio);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;
      const context = canvas.getContext("2d");
      if (!context) return;
      renderTaskRef.current?.cancel?.();
      renderTaskRef.current = pdfPage.render({
        canvasContext: context,
        viewport,
        transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined,
      });
      await renderTaskRef.current.promise;
      if (cancelled) return;
      textContainer.innerHTML = "";
      textContainer.className = "textLayer";
      textContainer.style.width = `${Math.floor(viewport.width)}px`;
      textContainer.style.height = `${Math.floor(viewport.height)}px`;
      textContainer.style.setProperty("--scale-factor", String(scale));
      const pdfjs = await import("pdfjs-dist");
      const textContent = await pdfPage.getTextContent();
      const textLayer = new pdfjs.TextLayer({ textContentSource: textContent, container: textContainer, viewport });
      await textLayer.render();
    })().catch((cause: any) => {
      if (!cancelled && cause?.name !== "RenderingCancelledException") {
        setError(cause?.message || "No se pudo renderizar la página.");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [status, page, scale]);

  const changeZoom = (delta: number) => setScale((current) => Math.min(3, Math.max(0.5, Number((current + delta).toFixed(2)))));

  if (status === "loading") {
    return (
      <div className="grid h-[55vh] place-items-center rounded-2xl border border-[#D9ECFA] bg-[#FBFDFF] text-sm text-[#526E85]">
        <span className="flex items-center gap-2"><Loader2 size={18} className="animate-spin text-[#246FC1]" /> Cargando documento…</span>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="rounded-2xl border border-[#F2D8A8] bg-[#FFF8E8] p-6 text-center text-sm text-[#8A5A12]">
        <AlertTriangle className="mx-auto mb-2" size={26} />
        <p className="font-bold">No se pudo visualizar el PDF</p>
        <p className="mt-1 text-xs">{error}</p>
        <a className={`${secondary} mt-3 inline-block`} href={url} target="_blank" rel="noreferrer">
          <Download size={12} className="mr-1 inline" /> Descargar de todos modos
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EEF6FC] bg-white px-2 py-1.5">
        <div className="flex items-center gap-1">
          <button type="button" className={secondary} onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1} aria-label="Página anterior"><ChevronLeft size={14} /></button>
          <span className="px-1 text-xs font-semibold tabular-nums text-[#102F4B]">{page} / {pages || 1}</span>
          <button type="button" className={secondary} onClick={() => setPage((current) => Math.min(pages || 1, current + 1))} disabled={page >= (pages || 1)} aria-label="Página siguiente"><ChevronRight size={14} /></button>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" className={secondary} onClick={() => changeZoom(-0.15)} aria-label="Reducir zoom"><ZoomOut size={14} /></button>
          <span className="w-12 text-center text-xs font-semibold tabular-nums text-[#39566F]">{Math.round(scale * 100)}%</span>
          <button type="button" className={secondary} onClick={() => changeZoom(0.15)} aria-label="Aumentar zoom"><ZoomIn size={14} /></button>
        </div>
        <div className="flex items-center gap-1">
          <a className={secondary} href={url} download={fileName}><Download size={12} className="mr-1 inline" /> Descargar</a>
          <button type="button" className={secondary} onClick={() => window.open(url, "_blank", "noopener,noreferrer")}><Printer size={12} className="mr-1 inline" /> Imprimir</button>
        </div>
      </div>
      <div className="max-h-[62vh] overflow-auto rounded-2xl border border-[#D9ECFA] bg-[#EEF3F8] p-3">
        <div className="relative mx-auto w-fit bg-white shadow-sm" style={{ lineHeight: 0 }}>
          <canvas ref={canvasRef} className="block" />
          <div ref={textRef} className="textLayer" />
        </div>
      </div>
    </div>
  );
}
