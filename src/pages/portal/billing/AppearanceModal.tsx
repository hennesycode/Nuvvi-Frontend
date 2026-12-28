import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, ImageUp, Loader2, Palette, RefreshCw, Save, ShieldCheck, UploadCloud } from "lucide-react";
import apiClient from "@/api/client";
import { Modal } from "@/components/ui/Modal";
import { inventoryApiError } from "../inventoryValidation";
import { inventoryToast } from "../inventoryToast";

type LogoStatus = { status: string; synced: boolean; synced_at: string | null; remote_ref: string; error: string };

type VisualConfig = {
  template_id: string;
  template_name: string;
  logo_url: string;
  logo_asset_id: string;
  logo_sha256: string;
  logo_sync: LogoStatus;
  colors: { primary_color?: string; secondary_color?: string; border_color?: string };
  template_config: Record<string, unknown>;
  synced_at: string | null;
  last_error: string;
};

type TemplateItem = { uuid?: string; id?: string | number; name?: string; template_name?: string; is_custom?: boolean };
type TemplatePreview = { html?: string; css_path?: string; template_name?: string; is_custom?: boolean };

type Tab = "identity" | "templates" | "preview" | "sync";

const TABS: { key: Tab; label: string }[] = [
  { key: "identity", label: "Identidad visual" },
  { key: "templates", label: "Plantillas" },
  { key: "preview", label: "Vista previa" },
  { key: "sync", label: "Sincronización" },
];

const field = "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]";
const primary = "rounded-xl bg-[#246FC1] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50";
const secondary = "rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-xs font-bold text-[#246FC1] disabled:opacity-40";

function normalizeTemplates(value: unknown): TemplateItem[] {
  if (Array.isArray(value)) return value as TemplateItem[];
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of ["data", "dataRecords", "templates", "results"]) {
      const nested = record[key];
      if (Array.isArray(nested)) return nested as TemplateItem[];
      if (nested && typeof nested === "object") {
        const inner = (nested as Record<string, unknown>).data;
        if (Array.isArray(inner)) return inner as TemplateItem[];
      }
    }
  }
  return [];
}

function SyncBadge({ status }: { status: string }) {
  const tone =
    status === "synced"
      ? "bg-[#D8F5EB] text-[#178C68]"
      : status === "failed"
        ? "bg-[#FDEBED] text-[#9B2C3F]"
        : "bg-[#FFF4E0] text-[#8A5A12]";
  const label = status === "synced" ? "Sincronizado" : status === "failed" ? "Fallido" : "Pendiente";
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${tone}`}>{label}</span>;
}

export function AppearanceModal({
  open,
  companyId,
  companyName,
  onClose,
}: {
  open: boolean;
  companyId: string;
  companyName: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<Tab>("identity");
  const [templateName, setTemplateName] = useState("");
  const [colors, setColors] = useState({ primary_color: "#246FC1", secondary_color: "#102F4B", border_color: "#D9ECFA" });
  const [assetId, setAssetId] = useState("");
  const [localLogo, setLocalLogo] = useState("");
  const [logoPreview, setLogoPreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [previewTemplate, setPreviewTemplate] = useState<TemplatePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const config = useQuery({
    queryKey: ["invoice-visual-config", companyId],
    enabled: open && Boolean(companyId),
    retry: false,
    queryFn: async () => (await apiClient.get<VisualConfig>("/invoicing/visual-config/", { params: { company_id: companyId } })).data,
  });

  const templates = useQuery({
    queryKey: ["company-templates", companyId],
    enabled: open && Boolean(companyId),
    retry: false,
    queryFn: async () => (await apiClient.get<{ templates: unknown }>("/invoicing/company/templates/", { params: { company_id: companyId } })).data,
  });

  useEffect(() => {
    const data = config.data;
    if (!data) return;
    setTemplateName(data.template_name || "");
    setColors({
      primary_color: data.colors?.primary_color || "#246FC1",
      secondary_color: data.colors?.secondary_color || "#102F4B",
      border_color: data.colors?.border_color || "#D9ECFA",
    });
    setAssetId(data.logo_asset_id || "");
  }, [config.data]);

  useEffect(() => {
    if (localLogo) {
      setLogoPreview(localLogo);
      return;
    }
    const id = config.data?.logo_asset_id;
    if (!id) {
      setLogoPreview(config.data?.logo_url || "");
      return;
    }
    let active = true;
    let objectUrl = "";
    apiClient
      .get(`/media/assets/${id}/file/`, { params: { company_id: companyId }, responseType: "blob" })
      .then((response) => {
        objectUrl = URL.createObjectURL(response.data);
        if (active) setLogoPreview(objectUrl);
      })
      .catch(() => {
        if (active) setLogoPreview(config.data?.logo_url || "");
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [localLogo, config.data?.logo_asset_id, config.data?.logo_url, companyId]);

  const items = normalizeTemplates(templates.data?.templates);
  const templateError = templates.isError ? inventoryApiError((templates.error as any)?.response?.data) || "No se pudieron consultar las plantillas." : "";
  const logoStatus = config.data?.logo_sync;

  const uploadLogo = async (file: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      inventoryToast.warning("Archivo no válido", "Selecciona una imagen PNG, JPEG, WebP o GIF.");
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append("image", file);
      form.append("module", "branding.logos");
      form.append("company_id", companyId);
      const response = await apiClient.post<{ id: string }>("/media/images/", form, { params: { company_id: companyId } });
      setAssetId(response.data.id);
      setLocalLogo(URL.createObjectURL(file));
      await apiClient.put("/invoicing/visual-config/", { logo_asset_id: response.data.id }, { params: { company_id: companyId } });
      inventoryToast.success("Logo cargado", "Puedes sincronizarlo con tus facturas electrónicas.");
      await queryClient.invalidateQueries({ queryKey: ["invoice-visual-config", companyId] });
    } catch (error: any) {
      inventoryToast.error("No se pudo cargar el logo", inventoryApiError(error?.response?.data) || "Revisa el formato y tamaño.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      await apiClient.put(
        "/invoicing/visual-config/",
        { template_name: templateName, colors, ...(assetId ? { logo_asset_id: assetId } : {}) },
        { params: { company_id: companyId } },
      );
      inventoryToast.success("Apariencia guardada", "Se aplicará a nuevas representaciones gráficas.");
      await queryClient.invalidateQueries({ queryKey: ["invoice-visual-config", companyId] });
    } catch (error: any) {
      inventoryToast.error("No se pudo guardar", inventoryApiError(error?.response?.data) || "Revisa colores y logo.");
    } finally {
      setSaving(false);
    }
  };

  const assign = async (template: TemplateItem) => {
    const uuid = template.uuid || (template.id !== undefined ? String(template.id) : "");
    if (!uuid) return;
    setAssigning(true);
    try {
      await apiClient.post("/invoicing/company/templates/assign/", { template_uuid: uuid }, { params: { company_id: companyId } });
      inventoryToast.success("Plantilla asignada", "La plantilla se aplicará a tus nuevas facturas.");
      await queryClient.invalidateQueries({ queryKey: ["invoice-visual-config", companyId] });
    } catch (error: any) {
      inventoryToast.error("No se pudo asignar", inventoryApiError(error?.response?.data) || "Verifica la conexión del servicio fiscal.");
    } finally {
      setAssigning(false);
    }
  };

  const loadPreview = async (template: TemplateItem) => {
    const id = template.id !== undefined ? String(template.id) : template.uuid || "";
    if (!id) return;
    setPreviewLoading(true);
    try {
      const response = await apiClient.get<{ preview: TemplatePreview }>(`/invoicing/company/templates/${id}/preview/`, { params: { company_id: companyId } });
      setPreviewTemplate(response.data.preview || null);
      setTab("preview");
    } catch (error: any) {
      inventoryToast.error("No se pudo previsualizar", inventoryApiError(error?.response?.data) || "El plan o la plantilla no lo permiten.");
    } finally {
      setPreviewLoading(false);
    }
  };

  const syncLogo = async () => {
    setSyncing(true);
    try {
      const response = await apiClient.post<{ sync: LogoStatus }>(
        "/invoicing/company/logo/sync/",
        { asset_id: assetId || undefined },
        { params: { company_id: companyId } },
      );
      if (response.data.sync?.synced) inventoryToast.success("Logo sincronizado", "El servicio fiscal confirmó la actualización.");
      else inventoryToast.warning("Sincronización pendiente", response.data.sync?.error || "El servicio fiscal no confirmó la operación.");
      await queryClient.invalidateQueries({ queryKey: ["invoice-visual-config", companyId] });
    } catch (error: any) {
      inventoryToast.error("No se pudo sincronizar", inventoryApiError(error?.response?.data) || "Revisa la conexión del servicio fiscal.");
      await queryClient.invalidateQueries({ queryKey: ["invoice-visual-config", companyId] });
    } finally {
      setSyncing(false);
    }
  };

  const previewPrimary = colors.primary_color || "#246FC1";
  const previewBorder = colors.border_color || "#D9ECFA";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Apariencia de factura"
      description="Identidad visual, plantilla y sincronización fiscal."
      icon={<Palette size={20} />}
      size="xl"
      busy={saving}
      footer={
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={secondary} onClick={syncLogo} disabled={syncing || uploading || !config.data?.logo_asset_id}>
              {syncing ? <Loader2 size={12} className="mr-1 inline animate-spin" /> : <ShieldCheck size={12} className="mr-1 inline" />} Sincronizar logo
            </button>
            <span className="text-[10px] text-[#6C8398]">Estado: {logoStatus?.status || "pending"}</span>
          </div>
          <div className="flex gap-2">
            <button type="button" className={secondary} onClick={onClose} disabled={saving}>Cerrar</button>
            <button type="button" className={primary} onClick={save} disabled={saving}>
              {saving ? <Loader2 size={14} className="mr-1 inline animate-spin" /> : <Save size={14} className="mr-1 inline" />} Guardar apariencia
            </button>
          </div>
        </>
      }
    >
      <div className="space-y-4">
        <div role="tablist" aria-label="Apariencia" className="flex gap-1 overflow-x-auto rounded-xl bg-[#F4F9FD] p-1">
          {TABS.map((item) => (
            <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} onClick={() => setTab(item.key)}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-bold transition ${tab === item.key ? "bg-white text-[#102F4B] shadow-sm" : "text-[#526E85] hover:text-[#102F4B]"}`}>
              {item.label}
            </button>
          ))}
        </div>

        {tab === "identity" && (
          <div className="grid gap-5 lg:grid-cols-[1fr_0.9fr]">
            <div className="space-y-4 text-sm text-[#39566F]">
              <section className="space-y-3 rounded-2xl border border-[#EEF6FC] p-4">
                <p className="text-xs font-bold uppercase text-[#6C8398]">Logo de la empresa</p>
                <div className="flex items-center gap-3">
                  <span className="grid h-16 w-16 place-items-center overflow-hidden rounded-xl border border-[#D9ECFA] bg-[#F8FCFF]">
                    {logoPreview ? <img src={logoPreview} alt="Logo empresarial" className="h-full w-full object-contain p-1" /> : <ImageUp size={22} className="text-[#8AA0B3]" />}
                  </span>
                  <div className="space-y-2">
                    <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(event) => event.target.files?.[0] && uploadLogo(event.target.files[0])} />
                    <button type="button" className={secondary} onClick={() => fileRef.current?.click()} disabled={uploading}>
                      {uploading ? <Loader2 size={12} className="mr-1 inline animate-spin" /> : <UploadCloud size={12} className="mr-1 inline" />} Subir logo
                    </button>
                    <p className="text-[10px] text-[#6C8398]">PNG/JPEG/WebP/GIF. Se convierte a PNG y se sincroniza con tus documentos.</p>
                  </div>
                </div>
              </section>

              <section className="space-y-3 rounded-2xl border border-[#EEF6FC] p-4">
                <p className="text-xs font-bold uppercase text-[#6C8398]">Colores empresariales</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  {(["primary_color", "secondary_color", "border_color"] as const).map((key) => (
                    <label key={key} className="space-y-1 text-[11px] font-semibold text-[#39566F]">
                      {key === "primary_color" ? "Principal" : key === "secondary_color" ? "Secundario" : "Bordes"}
                      <input type="color" className="h-10 w-full cursor-pointer rounded-xl border border-[#D9ECFA] bg-white p-1" value={colors[key]} onChange={(event) => setColors((current) => ({ ...current, [key]: event.target.value }))} aria-label={key} />
                    </label>
                  ))}
                </div>
                <label className="block space-y-1 text-[11px] font-semibold text-[#39566F]">Nombre de plantilla
                  <input className={field} value={templateName} onChange={(event) => setTemplateName(event.target.value)} placeholder="NUVVI Modern" />
                </label>
              </section>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase text-[#6C8398]">Vista previa</p>
              <InvoicePreviewCard companyName={companyName} logo={logoPreview} primary={previewPrimary} border={previewBorder} />
            </div>
          </div>
        )}

        {tab === "templates" && (
          <div className="space-y-3 text-sm text-[#39566F]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase text-[#6C8398]">Plantillas disponibles</p>
              <button type="button" className={secondary} onClick={() => templates.refetch()} disabled={templates.isFetching}>
                <RefreshCw size={12} className={`mr-1 inline ${templates.isFetching ? "animate-spin" : ""}`} /> Reconsultar
              </button>
            </div>
            {templates.isLoading ? <p className="text-xs text-[#526E85]"><Loader2 size={14} className="mr-1 inline animate-spin" /> Consultando plantillas…</p> : null}
            {items.length ? (
              <ul className="divide-y divide-[#F1F8FF] rounded-2xl border border-[#EEF6FC]">
                {items.map((template, index) => {
                  const uuid = template.uuid || (template.id !== undefined ? String(template.id) : "");
                  const name = template.name || template.template_name || uuid || `Plantilla ${index + 1}`;
                  const active = config.data?.template_id && uuid === config.data.template_id;
                  return (
                    <li key={uuid || index} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                      <div>
                        <p className="font-bold text-[#102F4B]">{name}{active ? " · activa" : ""}</p>
                        <p className="text-[10px] text-[#6C8398]">{template.is_custom ? "Personalizada" : "Plantilla base"}</p>
                      </div>
                      <div className="flex gap-2">
                        <button type="button" className={secondary} onClick={() => loadPreview(template)} disabled={previewLoading}>Previsualizar</button>
                        <button type="button" className={secondary} onClick={() => assign(template)} disabled={assigning || !uuid}>Asignar</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="space-y-2 rounded-2xl border border-[#EEF6FC] p-4 text-xs">
                <p className="font-bold text-[#102F4B]">Sin plantillas consultadas</p>
                <p className="text-[#526E85]">Configura la conexión fiscal de pruebas para listar las plantillas. También puedes guardar un nombre de plantilla en Identidad visual.</p>
              </div>
            )}
            {templateError && <p className="flex items-start gap-1 rounded-xl bg-[#FFF8E8] p-3 text-[11px] text-[#8A5A12]"><AlertTriangle size={13} className="mt-0.5" /> {templateError}</p>}
            <p className="text-[10px] text-[#6C8398]">La edición avanzada de plantillas está restringida al administrador de la plataforma y depende de tu plan.</p>
          </div>
        )}

        {tab === "preview" && (
          <div className="grid gap-5 lg:grid-cols-[1fr_0.9fr]">
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase text-[#6C8398]">Vista previa de plantilla</p>
              {previewTemplate?.html ? (
                <iframe title="Vista previa de plantilla fiscal" sandbox="" srcDoc={previewTemplate.html} className="h-[55vh] w-full rounded-2xl border border-[#D9ECFA] bg-white" />
              ) : (
                <div className="grid h-[40vh] place-items-center rounded-2xl border border-dashed border-[#D9ECFA] bg-[#FBFDFF] p-6 text-center text-xs text-[#526E85]">
                  <div>
                    <CheckCircle2 className="mx-auto mb-2 text-[#8AA0B3]" size={26} />
                    <p className="font-bold text-[#102F4B]">Selecciona una plantilla</p>
                    <p className="mt-1">Ve a Plantillas y usa “Previsualizar” para ver el diseño oficial de la factura.</p>
                  </div>
                </div>
              )}
            </div>
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase text-[#6C8398]">Vista previa local</p>
              <InvoicePreviewCard companyName={companyName} logo={logoPreview} primary={previewPrimary} border={previewBorder} />
            </div>
          </div>
        )}

        {tab === "sync" && (
          <div className="space-y-3 text-sm text-[#39566F]">
            <div className="grid gap-3 sm:grid-cols-2">
              <section className="space-y-2 rounded-2xl border border-[#EEF6FC] p-4 text-xs">
                <p className="text-[10px] font-bold uppercase text-[#6C8398]">Logo empresarial</p>
                <div className="flex items-center justify-between"><span>Estado</span><SyncBadge status={logoStatus?.status || "pending"} /></div>
                <div className="flex justify-between"><span>SHA-256</span><span className="font-mono text-[10px]">{config.data?.logo_sha256?.slice(0, 16) || "—"}</span></div>
                <div className="flex justify-between"><span>Sincronizado</span><span>{logoStatus?.synced_at ? new Date(logoStatus.synced_at).toLocaleString("es-CO") : "—"}</span></div>
                {logoStatus?.remote_ref && <p className="break-all text-[10px] text-[#526E85]">Ref: {logoStatus.remote_ref}</p>}
                {logoStatus?.error && <p className="rounded-lg bg-[#FFF6F7] p-2 text-[10px] text-[#9B2C3F]">{logoStatus.error}</p>}
                <button type="button" className={secondary} onClick={syncLogo} disabled={syncing || !config.data?.logo_asset_id}>
                  {syncing ? <Loader2 size={12} className="mr-1 inline animate-spin" /> : <ShieldCheck size={12} className="mr-1 inline" />} Sincronizar logo
                </button>
              </section>
              <section className="space-y-2 rounded-2xl border border-[#EEF6FC] p-4 text-xs">
                <p className="text-[10px] font-bold uppercase text-[#6C8398]">Plantilla</p>
                <div className="flex justify-between"><span>Activa</span><span className="font-semibold text-[#102F4B]">{config.data?.template_name || config.data?.template_id || "—"}</span></div>
                <div className="flex justify-between"><span>Última sincronización</span><span>{config.data?.synced_at ? new Date(config.data.synced_at).toLocaleString("es-CO") : "—"}</span></div>
                {config.data?.last_error && <p className="rounded-lg bg-[#FFF6F7] p-2 text-[10px] text-[#9B2C3F]">{config.data.last_error}</p>}
                <p className="text-[10px] text-[#6C8398]">La sincronización de plantilla se realiza al asignarla. Cambiar la apariencia no regenera facturas históricas.</p>
              </section>
            </div>
            <p className="rounded-xl bg-[#F8FCFF] p-3 text-[11px] text-[#526E85]">Sandbox y Producción se configuran por separado. Esta pantalla opera sobre el ambiente de la empresa activa.</p>
          </div>
        )}
      </div>
    </Modal>
  );
}

function InvoicePreviewCard({ companyName, logo, primary, border }: { companyName: string; logo: string; primary: string; border: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border bg-white" style={{ borderColor: border }}>
      <div className="flex items-center justify-between gap-3 px-4 py-4 text-white" style={{ backgroundColor: primary }}>
        <div className="flex items-center gap-2">
          {logo ? <img src={logo} alt="Logo" className="h-8 w-8 rounded bg-white object-contain p-0.5" /> : <span className="grid h-8 w-8 place-items-center rounded bg-white/15 text-[10px] font-bold">LOGO</span>}
          <div>
            <p className="text-sm font-extrabold">{companyName || "Empresa emisora"}</p>
            <p className="text-[10px] opacity-80">NIT 900.000.000-0</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-bold uppercase">Factura electrónica</p>
          <p className="text-[10px] opacity-80">FV-000123</p>
        </div>
      </div>
      <div className="space-y-2 px-4 py-3 text-[11px] text-[#39566F]">
        <div className="flex justify-between"><span>Cliente</span><span className="font-semibold">Cliente de ejemplo</span></div>
        <div className="flex justify-between"><span>Subtotal</span><span>$ 100.000</span></div>
        <div className="flex justify-between"><span>Impuestos</span><span>$ 19.000</span></div>
        <div className="flex justify-between border-t pt-2 text-sm font-extrabold text-[#102F4B]" style={{ borderColor: border }}><span>Total</span><span>$ 119.000</span></div>
      </div>
      <div className="px-4 pb-4 text-center text-[10px] text-[#6C8398]">Generado mediante <span className="font-bold text-[#246FC1]">NUVVI</span></div>
    </div>
  );
}
