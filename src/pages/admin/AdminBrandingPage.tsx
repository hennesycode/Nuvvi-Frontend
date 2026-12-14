import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, BadgeCheck, Loader2, Mail, Palette, RefreshCw, Save, ShieldCheck, UploadCloud } from "lucide-react";
import apiClient from "@/api/client";
import { inventoryApiError } from "@/pages/portal/inventoryValidation";
import { inventoryToast } from "@/pages/portal/inventoryToast";

type Environment = "sandbox" | "production";

type BrandingConfig = {
  environment: Environment;
  email_type: string;
  configuration: {
    properties?: { primary_color?: string; secondary_color?: string; border_color?: string; pdf_signature_text?: string; hide_pdf_signature?: boolean };
    greeting_text?: string;
    body_text?: string;
    footer_text?: string;
    subject_template?: string;
  };
  logo_url: string;
  is_active: boolean;
  last_synced_at: string | null;
  last_error: string;
  remote_synced?: boolean;
};

const field = "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]";
const area = "min-h-[92px] w-full rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]";
const primary = "rounded-xl bg-[#246FC1] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50";
const secondary = "rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-xs font-bold text-[#246FC1] disabled:opacity-40";

const DEFAULT_BODY = "{{issuer_name}} ha generado tu factura electrónica de venta.\n\nNúmero de factura: {{document_number}}\nTotal: {{document_total}}\n\nAdjuntamos los documentos electrónicos para consultarlos, descargarlos y conservarlos.\n\nPara consultas, comunícate con {{issuer_email}}.";

export function AdminBrandingPage() {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [environment, setEnvironment] = useState<Environment>("sandbox");
  const [colors, setColors] = useState({ primary_color: "#246FC1", secondary_color: "#102F4B", border_color: "#D9ECFA" });
  const [greeting, setGreeting] = useState("Tu factura electrónica está disponible");
  const [body, setBody] = useState(DEFAULT_BODY);
  const [footer, setFooter] = useState("NUVVI | Facturación electrónica\nTecnología que simplifica tu negocio.\nhttps://nuvvi.cloud");
  const [subject, setSubject] = useState("");
  const [active, setActive] = useState(false);
  const [logoPreview, setLogoPreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [previewHtml, setPreviewHtml] = useState("");

  const branding = useQuery({
    queryKey: ["admin-email-branding", environment],
    retry: false,
    queryFn: async () =>
      (await apiClient.get<BrandingConfig>("/invoicing/branding/email/", { params: { environment, type: "INVOICE" } })).data,
  });

  useEffect(() => {
    const data = branding.data;
    if (!data) return;
    setColors({
      primary_color: data.configuration?.properties?.primary_color || "#246FC1",
      secondary_color: data.configuration?.properties?.secondary_color || "#102F4B",
      border_color: data.configuration?.properties?.border_color || "#D9ECFA",
    });
    setGreeting(data.configuration?.greeting_text || "Tu factura electrónica está disponible");
    setBody(data.configuration?.body_text || DEFAULT_BODY);
    setFooter(data.configuration?.footer_text || "NUVVI | Facturación electrónica");
    setSubject(data.configuration?.subject_template || "");
    setActive(Boolean(data.is_active));
    setLogoPreview(data.logo_url || "");
    setPreviewHtml("");
  }, [branding.data]);

  const payload = () => ({
    environment,
    type: "INVOICE",
    properties: colors,
    greeting_text: greeting,
    body_text: body,
    footer_text: footer,
    subject_template: subject,
    is_active: active,
  });

  const save = async () => {
    setSaving(true);
    try {
      await apiClient.put("/invoicing/branding/email/", payload());
      inventoryToast.success("Marca guardada", "MATIAS confirmó la configuración del correo.");
      await queryClient.invalidateQueries({ queryKey: ["admin-email-branding", environment] });
    } catch (error: any) {
      inventoryToast.error("No se pudo guardar", inventoryApiError(error?.response?.data) || "Verifica la conexión MATIAS.");
    } finally {
      setSaving(false);
    }
  };

  const preview = async () => {
    setPreviewing(true);
    try {
      const response = await apiClient.post<{ preview: Record<string, any> }>("/invoicing/branding/email/preview/", payload());
      const rendered = response.data.preview?.rendered || response.data.preview || {};
      const html = rendered.html || rendered.body || rendered.content || "";
      setPreviewHtml(typeof html === "string" ? html : "");
      if (!html) inventoryToast.info("Vista previa recibida", "MATIAS devolvió datos sin HTML renderizado; revisa la respuesta.");
    } catch (error: any) {
      inventoryToast.error("No se pudo previsualizar", inventoryApiError(error?.response?.data) || "Revisa la conexión.");
    } finally {
      setPreviewing(false);
    }
  };

  const uploadLogo = async (file: File) => {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/gif"].includes(file.type)) {
      inventoryToast.warning("Formato no válido", "El logo de correo debe ser PNG, JPEG o GIF.");
      return;
    }
    if (file.size > 512 * 1024) {
      inventoryToast.warning("Logo demasiado grande", "El máximo es 512 KB.");
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append("logo", file);
      form.append("environment", environment);
      form.append("type", "INVOICE");
      const response = await apiClient.post<BrandingConfig>("/invoicing/branding/email/logo/", form);
      setLogoPreview(response.data.logo_url || URL.createObjectURL(file));
      inventoryToast.success("Logo cargado", "Se aplicará al correo de facturas.");
      await queryClient.invalidateQueries({ queryKey: ["admin-email-branding", environment] });
    } catch (error: any) {
      inventoryToast.error("No se pudo cargar el logo", inventoryApiError(error?.response?.data) || "Revisa formato y tamaño.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const useOfficialLogo = async () => {
    try {
      const response = await fetch("/nuvvi-email-logo.png");
      if (!response.ok) throw new Error("No se encontró el logo oficial.");
      const blob = await response.blob();
      const file = new File([blob], "nuvvi-logo.png", { type: blob.type || "image/png" });
      await uploadLogo(file);
    } catch (error: any) {
      inventoryToast.error("No se pudo usar el logo oficial", String(error?.message || error));
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex gap-3.5">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#E8F0FE] text-[#246FC1]"><Palette size={22} /></span>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#102F4B]">Marca de facturación</h1>
            <p className="mt-1 text-sm text-[#526E85]">Marca blanca NUVVI de correos y assets de facturación. Solo administradores.</p>
          </div>
        </div>
        <div className="flex rounded-xl bg-[#F4F9FD] p-1">
          {(["sandbox", "production"] as Environment[]).map((item) => (
            <button key={item} type="button" onClick={() => setEnvironment(item)}
              className={`rounded-lg px-3 py-2 text-xs font-bold ${environment === item ? "bg-white text-[#102F4B] shadow-sm" : "text-[#526E85]"}`}>
              {item === "sandbox" ? "Sandbox" : "Producción"}
            </button>
          ))}
        </div>
      </header>

      {environment === "production" && (
        <p className="flex items-start gap-2 rounded-xl border border-[#F2D8A8] bg-[#FFF8E8] p-3 text-xs text-[#8A5A12]">
          <AlertTriangle size={15} className="mt-0.5" /> Producción exige token/producto autorizado. Cambios aquí no habilitan emisión fiscal ni modifican documentos históricos.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="space-y-4 rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase text-[#6C8398]">Configuración del correo INVOICE</p>
            <span className="text-[10px] text-[#6C8398]">{branding.data?.last_synced_at ? `Sincronizado ${new Date(branding.data.last_synced_at).toLocaleString("es-CO")}` : "Sin sincronizar"}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="grid h-16 w-28 place-items-center overflow-hidden rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-1">
              {logoPreview ? <img src={logoPreview} alt="Logo NUVVI" className="max-h-full max-w-full object-contain" /> : <Mail size={22} className="text-[#8AA0B3]" />}
            </span>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/gif" className="hidden" onChange={(event) => event.target.files?.[0] && uploadLogo(event.target.files[0])} />
            <div className="flex flex-wrap gap-2">
              <button type="button" className={secondary} onClick={() => fileRef.current?.click()} disabled={uploading}>
                {uploading ? <Loader2 size={12} className="mr-1 inline animate-spin" /> : <UploadCloud size={12} className="mr-1 inline" />} Subir logo
              </button>
              <button type="button" className={secondary} onClick={useOfficialLogo} disabled={uploading}>Usar logo NUVVI</button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {(["primary_color", "secondary_color", "border_color"] as const).map((key) => (
              <label key={key} className="space-y-1 text-[11px] font-semibold text-[#39566F]">
                {key === "primary_color" ? "Principal" : key === "secondary_color" ? "Secundario" : "Bordes"}
                <input type="color" className="h-10 w-full cursor-pointer rounded-xl border border-[#D9ECFA] bg-white p-1" value={colors[key]} onChange={(event) => setColors((current) => ({ ...current, [key]: event.target.value }))} />
              </label>
            ))}
          </div>

          <label className="block space-y-1 text-[11px] font-semibold text-[#39566F]">Asunto (solo si el tipo lo permite)
            <input className={field} value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="Se conserva el asunto fiscal cuando aplica" />
          </label>
          <label className="block space-y-1 text-[11px] font-semibold text-[#39566F]">Saludo
            <input className={field} value={greeting} onChange={(event) => setGreeting(event.target.value)} />
          </label>
          <label className="block space-y-1 text-[11px] font-semibold text-[#39566F]">Mensaje
            <textarea className={area} value={body} onChange={(event) => setBody(event.target.value)} />
          </label>
          <label className="block space-y-1 text-[11px] font-semibold text-[#39566F]">Pie del correo
            <textarea className={area} value={footer} onChange={(event) => setFooter(event.target.value)} />
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-[#39566F]">
            <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} /> Activar esta marca al enviar
          </label>

          {branding.data?.last_error && <p className="rounded-xl bg-[#FFF6F7] p-3 text-[11px] text-[#9B2C3F]">{branding.data.last_error}</p>}

          <div className="flex flex-wrap gap-2">
            <button type="button" className={primary} onClick={save} disabled={saving}>
              {saving ? <Loader2 size={14} className="mr-1 inline animate-spin" /> : <Save size={14} className="mr-1 inline" />} Guardar y sincronizar
            </button>
            <button type="button" className={secondary} onClick={preview} disabled={previewing}>
              {previewing ? <Loader2 size={12} className="mr-1 inline animate-spin" /> : <RefreshCw size={12} className="mr-1 inline" />} Vista previa MATIAS
            </button>
            <button type="button" className={secondary} onClick={() => branding.refetch()} disabled={branding.isFetching}>
              <RefreshCw size={12} className={`mr-1 inline ${branding.isFetching ? "animate-spin" : ""}`} /> Recargar
            </button>
          </div>
          {branding.isError && <p className="text-xs text-[#9B2C3F]">{inventoryApiError((branding.error as any)?.response?.data) || "No se pudo consultar la marca."}</p>}
        </section>

        <section className="space-y-3">
          <p className="text-xs font-bold uppercase text-[#6C8398]">Vista previa local</p>
          <div className="overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white">
            <div className="px-5 py-5 text-white" style={{ backgroundColor: colors.primary_color }}>
              {logoPreview ? <img src={logoPreview} alt="NUVVI" className="mb-3 h-8 object-contain" /> : <p className="mb-3 text-lg font-extrabold">NUVVI</p>}
              <p className="text-lg font-extrabold">{greeting || "Tu factura electrónica está disponible"}</p>
            </div>
            <div className="space-y-3 px-5 py-4 text-xs text-[#39566F]">
              <p className="whitespace-pre-line">{body.replace(/{{recipient_name}}/g, "Cliente de ejemplo").replace(/{{issuer_name}}/g, "Empresa emisora").replace(/{{document_number}}/g, "FV-000123").replace(/{{document_total}}/g, "$ 142.800").replace(/{{issuer_email}}/g, "facturacion@empresa.com")}</p>
              <div className="rounded-xl bg-[#F8FCFF] p-3">
                <p className="text-[10px] font-bold uppercase text-[#6C8398]">Adjuntos</p>
                <p className="mt-1 text-[11px]">Factura electrónica (PDF y XML) · ZIP oficial</p>
              </div>
              <p className="whitespace-pre-line border-t pt-3 text-[10px] text-[#6C8398]" style={{ borderColor: colors.border_color }}>{footer}</p>
            </div>
          </div>
          <div className="rounded-2xl border border-[#EEF6FC] p-3 text-[11px] text-[#526E85]">
            <p className="flex items-center gap-1 font-bold text-[#102F4B]"><BadgeCheck size={14} /> Variables admitidas</p>
            <p className="mt-1">recipient_name · issuer_name · document_number · document_total · issuer_email · document_type · document_dian_url</p>
          </div>
          {previewHtml && (
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase text-[#6C8398]">Vista previa MATIAS</p>
              <iframe title="Vista previa del correo MATIAS" sandbox="" srcDoc={previewHtml} className="h-[380px] w-full rounded-2xl border border-[#D9ECFA] bg-white" />
            </div>
          )}
        </section>
      </div>

      <p className="flex items-start gap-2 rounded-xl bg-[#F8FCFF] p-3 text-[11px] text-[#526E85]">
        <ShieldCheck size={15} className="mt-0.5 shrink-0 text-[#246FC1]" /> La configuración usa el token de la casa de software. Las subcuentas heredan la marca y no pueden modificarla. Sandbox y Producción son independientes.
      </p>
    </div>
  );
}
