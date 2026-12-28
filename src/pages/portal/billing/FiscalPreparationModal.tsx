import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, CircleSlash, Loader2, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import apiClient from "@/api/client";
import { Modal } from "@/components/ui/Modal";
import { inventoryApiError } from "../inventoryValidation";
import { inventoryToast } from "../inventoryToast";

type Check = { key: string; label: string; status: "ok" | "warning" | "error"; detail: string };
type Resolution = {
  id: string;
  resolution_number: string;
  prefix: string;
  type_document_id: number;
  range_from: number;
  range_up: number;
  initial_number: number;
  date_from: string;
  date_up: string;
  active: boolean;
};
type RangesResponse = { resolutions: Resolution[]; warnings: string[]; source: string; environment: string };
type PreparationResponse = {
  prepared: boolean;
  quota_exhausted?: boolean;
  preparation_id?: string;
  document_uuid?: string;
  payload_hash?: string;
  invoice_version?: number;
  checks?: Check[];
  blocking?: string[];
  warnings?: string[];
  totals?: Record<string, string>;
  resolution?: Resolution | null;
  payload?: Record<string, unknown>;
  stale?: boolean;
  detail?: string;
};

const field = "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]";
const primary = "rounded-xl bg-[#246FC1] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50";
const secondary = "rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-xs font-bold text-[#246FC1] disabled:opacity-40";

function statusIcon(status: Check["status"]) {
  if (status === "ok") return <CheckCircle2 size={15} className="text-[#178C68]" />;
  if (status === "warning") return <AlertTriangle size={15} className="text-[#8A5A12]" />;
  return <XCircle size={15} className="text-[#9B2C3F]" />;
}

export function FiscalPreparationModal({
  open,
  onClose,
  companyId,
  invoiceId,
  dirty,
  onPrepared,
}: {
  open: boolean;
  onClose: () => void;
  companyId: string;
  invoiceId: string;
  dirty: boolean;
  onPrepared?: () => void;
}) {
  const queryClient = useQueryClient();
  const [resolutionId, setResolutionId] = useState("");
  const [graphic, setGraphic] = useState(true);
  const [sendEmail, setSendEmail] = useState(false);
  const [result, setResult] = useState<PreparationResponse | null>(null);

  const ranges = useQuery({
    queryKey: ["numbering-ranges", companyId],
    enabled: open && Boolean(companyId),
    retry: false,
    staleTime: 5 * 60_000,
    queryFn: async () =>
      (await apiClient.get<RangesResponse>("/invoicing/numbering-ranges/", { params: { company_id: companyId, sync: 0 } })).data,
  });

  const preparation = useQuery({
    queryKey: ["invoice-preparation", companyId, invoiceId],
    enabled: open && Boolean(companyId && invoiceId),
    retry: false,
    queryFn: async () =>
      (await apiClient.get<PreparationResponse>(`/invoicing/invoices/${invoiceId}/preparation/`, { params: { company_id: companyId } })).data,
  });

  const resolutions = useMemo(() => ranges.data?.resolutions || [], [ranges.data?.resolutions]);
  useEffect(() => {
    if (resolutionId) return;
    if (resolutions.length === 1) setResolutionId(resolutions[0].id);
  }, [resolutions, resolutionId]);

  useEffect(() => {
    if (!open) {
      setResult(null);
      return;
    }
    if (preparation.data?.prepared && preparation.data.resolution) {
      setResult(preparation.data);
      setResolutionId(preparation.data.resolution.id);
    }
  }, [open, preparation.data]);

  const refresh = useMutation({
    retry: false,
    mutationFn: async () =>
      (await apiClient.get<RangesResponse>("/invoicing/numbering-ranges/", { params: { company_id: companyId, sync: 1 } })).data,
    onSuccess: (data) => {
      queryClient.setQueryData(["numbering-ranges", companyId], data);
      if (data.warnings?.length) inventoryToast.info("Resoluciones actualizadas", data.warnings[0]);
      else inventoryToast.success("Resoluciones actualizadas");
    },
    onError: (error: any) => inventoryToast.error("No se pudieron actualizar las resoluciones", inventoryApiError(error?.response?.data)),
  });

  const prepare = useMutation({
    retry: false,
    mutationFn: async () =>
      (
        await apiClient.post<PreparationResponse>(
          `/invoicing/invoices/${invoiceId}/prepare/`,
          { resolution_id: resolutionId, graphic_representation: graphic, send_email: sendEmail },
          { params: { company_id: companyId } }
        )
      ).data,
    onSuccess: async (data) => {
      setResult(data);
      await queryClient.invalidateQueries({ queryKey: ["invoice-preparation", companyId, invoiceId] });
      if (data.prepared) {
        inventoryToast.success("Factura preparada", "Documento fiscal generado localmente; aún no se ha emitido.");
        onPrepared?.();
      } else if (data.quota_exhausted) {
        onClose();
      } else {
        inventoryToast.error("Preparación bloqueada", data.blocking?.[0] || "Corrige los datos señalados.");
      }
    },
    onError: (error: any) => {
      const errData = error?.response?.data;
      const isQuota =
        error?.response?.status === 402 ||
        errData?.quota_exhausted === true ||
        errData?.code === "quota_exhausted" ||
        errData?.code === "quota_missing";
      if (isQuota) {
        onClose();
        return;
      }
      const detail = inventoryApiError(errData) || "No se pudo preparar la factura.";
      setResult({ prepared: false, detail: String(detail).slice(0, 300) });
      inventoryToast.error("No se pudo preparar", String(detail).slice(0, 300));
    },
  });

  const checks = result?.checks || [];
  const blocking = result?.blocking || [];
  const warnings = result?.warnings || [];
  const prepared = Boolean(result?.prepared);
  const selectedResolution = useMemo(
    () => resolutions.find((item) => item.id === resolutionId) || result?.resolution || null,
    [resolutions, resolutionId, result]
  );
  const stale = prepared && dirty;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Preparar factura electrónica"
      description="Validación fiscal y construcción del documento electrónico. No se emite ni se consume numeración."
      size="xl"
      busy={prepare.isPending}
      footer={
        <>
          <button type="button" className={secondary} onClick={onClose}>Cerrar</button>
          <button
            type="button"
            className={primary}
            disabled={prepare.isPending || !resolutionId || !invoiceId}
            onClick={() => prepare.mutate()}
          >
            {prepare.isPending ? <Loader2 size={14} className="mr-1 inline animate-spin" /> : <ShieldCheck size={14} className="mr-1 inline" />}
            {prepare.isPending ? "Validando…" : "Validar y preparar"}
          </button>
        </>
      }
    >
      <div className="space-y-5 text-sm text-[#39566F]">
        {!invoiceId && (
          <p className="rounded-xl border border-[#E3A6AE] bg-[#FFF6F7] p-3 text-xs font-semibold text-[#9B2C3F]">
            Guarda el borrador antes de preparar la factura.
          </p>
        )}
        {dirty && (
          <p className="flex items-center gap-2 rounded-xl bg-[#FFF4E0] p-3 text-xs font-semibold text-[#8A5A12]">
            <AlertTriangle size={14} /> Hay cambios sin guardar. Guárdalos para preparar la versión vigente.
          </p>
        )}

        <section className="rounded-2xl border border-[#D9ECFA] p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="min-w-[240px] flex-1 space-y-1 text-xs font-semibold text-[#39566F]">
              Resolución de numeración
              <select className={field} value={resolutionId} onChange={(event) => setResolutionId(event.target.value)}>
                <option value="">Selecciona una resolución</option>
                {resolutions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.resolution_number} · {item.prefix || "sin prefijo"} · {item.date_from} a {item.date_up}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className={secondary} onClick={() => refresh.mutate()} disabled={refresh.isPending}>
              <RefreshCw size={13} className={`mr-1 inline ${refresh.isPending ? "animate-spin" : ""}`} /> Actualizar resoluciones
            </button>
          </div>
          {selectedResolution && (
            <p className="mt-2 text-xs text-[#526E85]">
              Rango {selectedResolution.range_from}–{selectedResolution.range_up} · consecutivo inicial {selectedResolution.initial_number} ·
              ambiente {ranges.data?.environment || "sandbox"}
            </p>
          )}
          {!resolutions.length && !ranges.isLoading && (
            <p className="mt-2 flex items-center gap-2 text-xs font-semibold text-[#8A5A12]">
              <AlertTriangle size={14} /> No hay resoluciones disponibles para factura electrónica.
              {ranges.data?.warnings?.[0] ? ` ${ranges.data.warnings[0]}` : ""}
            </p>
          )}
          {ranges.isError && <p className="mt-2 text-xs font-semibold text-[#9B2C3F]">No se pudieron consultar las resoluciones.</p>}
          {ranges.data?.warnings?.map((warning) => (
            <p key={warning} className="mt-1 text-[11px] text-[#8A5A12]">{warning}</p>
          ))}
        </section>

        <section className="grid gap-3 rounded-2xl border border-[#D9ECFA] p-4 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-xs font-semibold text-[#39566F]">
            <input type="checkbox" checked={graphic} onChange={(event) => setGraphic(event.target.checked)} />
            Solicitar representación gráfica (PDF)
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-[#39566F]">
            <input type="checkbox" checked={sendEmail} onChange={(event) => setSendEmail(event.target.checked)} />
            Enviar por correo al adquiriente
          </label>
          <p className="sm:col-span-2 text-[11px] text-[#6C8398]">
            En esta fase no se genera PDF fiscal ni se envían correos. Las opciones quedan registradas en la preparación.
          </p>
        </section>

        {checks.length > 0 && (
          <section aria-label="Validaciones fiscales" className="rounded-2xl border border-[#D9ECFA] p-4">
            <h3 className="text-sm font-extrabold text-[#102F4B]">Validaciones</h3>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {checks.map((check) => (
                <li key={check.key} className="flex items-start gap-2 rounded-xl bg-[#F8FCFF] p-2.5 text-xs">
                  <span className="mt-0.5">{statusIcon(check.status)}</span>
                  <span>
                    <span className="block font-bold text-[#102F4B]">{check.label}</span>
                    <span className="text-[#526E85]">{check.detail}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {blocking.length > 0 && (
          <section className="rounded-2xl border border-[#E3A6AE] bg-[#FFF6F7] p-4 text-xs text-[#9B2C3F]">
            <p className="flex items-center gap-2 font-extrabold"><CircleSlash size={14} /> Preparación bloqueada</p>
            <ul className="mt-2 list-disc pl-5">
              {blocking.map((message) => <li key={message}>{message}</li>)}
            </ul>
          </section>
        )}
        {warnings.length > 0 && (
          <section className="rounded-2xl border border-[#F2D8A8] bg-[#FFF8E8] p-4 text-xs text-[#8A5A12]">
            <p className="flex items-center gap-2 font-extrabold"><AlertTriangle size={14} /> Advertencias</p>
            <ul className="mt-2 list-disc pl-5">
              {warnings.map((message) => <li key={message}>{message}</li>)}
            </ul>
          </section>
        )}

        {prepared && result && (
          <section className="rounded-2xl border border-[#BFE8D8] bg-[#F2FBF7] p-4 text-xs text-[#178C68]">
            <p className="flex items-center gap-2 text-sm font-extrabold"><CheckCircle2 size={16} /> Preparación generada</p>
            <dl className="mt-3 grid gap-2 sm:grid-cols-2">
              <div><dt className="text-[10px] font-bold uppercase text-[#6C8398]">UUID del documento</dt><dd className="break-all font-mono">{result.document_uuid}</dd></div>
              <div><dt className="text-[10px] font-bold uppercase text-[#6C8398]">Versión</dt><dd>v{result.invoice_version}</dd></div>
              <div><dt className="text-[10px] font-bold uppercase text-[#6C8398]">Huella del payload</dt><dd className="break-all font-mono">{result.payload_hash}</dd></div>
              <div><dt className="text-[10px] font-bold uppercase text-[#6C8398]">Total</dt><dd>${Number(result.totals?.total || 0).toLocaleString("es-CO")} COP</dd></div>
            </dl>
            {result.payload && (
              <details className="mt-3 text-[#39566F]">
                <summary className="cursor-pointer font-bold text-[#246FC1]">Ver JSON fiscal preparado</summary>
                <pre className="mt-2 max-h-64 overflow-auto rounded-xl bg-[#0F2A44] p-3 text-[10px] leading-relaxed text-[#D8F5EB]">
                  {JSON.stringify(result.payload, null, 2)}
                </pre>
              </details>
            )}
            <p className="mt-3 font-semibold">Documento preparado localmente. No tiene CUFE ni validez fiscal hasta la emisión.</p>
            {stale && (
              <p className="mt-2 flex items-center gap-2 rounded-xl bg-[#FFF4E0] p-2 font-semibold text-[#8A5A12]">
                <AlertTriangle size={13} /> Hay cambios sin guardar: esta preparación quedará invalidada al guardar.
              </p>
            )}
          </section>
        )}

        {result?.detail && !prepared && (
          <p role="alert" className="rounded-xl border border-[#E3A6AE] bg-[#FFF6F7] p-3 text-xs font-semibold text-[#9B2C3F]">{result.detail}</p>
        )}
      </div>
    </Modal>
  );
}
