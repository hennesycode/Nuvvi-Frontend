import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Palette, RefreshCw, Save } from "lucide-react";
import apiClient from "@/api/client";
import { Modal } from "@/components/ui/Modal";
import { inventoryApiError } from "../inventoryValidation";
import { inventoryToast } from "../inventoryToast";

type VisualConfig = {
  template_id: string;
  template_name: string;
  logo_url: string;
  colors: { primary_color?: string; secondary_color?: string; border_color?: string };
  template_config: Record<string, unknown>;
  synced_at: string | null;
  last_error: string;
};

type TemplateItem = { uuid?: string; id?: string | number; name?: string; template_name?: string };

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
  const [templateName, setTemplateName] = useState("");
  const [colors, setColors] = useState({ primary_color: "#246FC1", secondary_color: "#102F4B", border_color: "#D9ECFA" });
  const [logoUrl, setLogoUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [assigning, setAssigning] = useState(false);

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
    setLogoUrl(data.logo_url || "");
    setColors({
      primary_color: data.colors?.primary_color || "#246FC1",
      secondary_color: data.colors?.secondary_color || "#102F4B",
      border_color: data.colors?.border_color || "#D9ECFA",
    });
  }, [config.data]);

  const items = normalizeTemplates(templates.data?.templates);
  const templateError = templates.isError ? inventoryApiError((templates.error as any)?.response?.data) || "No se pudieron consultar las plantillas." : "";

  const save = async () => {
    setSaving(true);
    try {
      await apiClient.put("/invoicing/visual-config/", { template_name: templateName, colors, logo_url: logoUrl }, { params: { company_id: companyId } });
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
      inventoryToast.success("Plantilla asignada", "MATIAS aplicará la plantilla seleccionada.");
      await queryClient.invalidateQueries({ queryKey: ["invoice-visual-config", companyId] });
    } catch (error: any) {
      inventoryToast.error("No se pudo asignar", inventoryApiError(error?.response?.data) || "Verifica la conexión con MATIAS.");
    } finally {
      setAssigning(false);
    }
  };

  const previewPrimary = colors.primary_color || "#246FC1";
  const previewBorder = colors.border_color || "#D9ECFA";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Apariencia de factura"
      description="Identidad visual de NUVVI y de la empresa para nuevas representaciones gráficas."
      icon={<Palette size={20} />}
      size="lg"
      busy={saving}
      footer={
        <>
          <button type="button" className={secondary} onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="button" className={primary} onClick={save} disabled={saving}>
            {saving ? <Loader2 size={14} className="mr-1 inline animate-spin" /> : <Save size={14} className="mr-1 inline" />} Guardar apariencia
          </button>
        </>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-4 text-sm text-[#39566F]">
          <section className="space-y-2 rounded-2xl border border-[#EEF6FC] p-4">
            <p className="text-xs font-bold uppercase text-[#6C8398]">Plantilla MATIAS</p>
            {templates.isLoading ? (
              <p className="text-xs text-[#526E85]"><Loader2 size={14} className="mr-1 inline animate-spin" /> Consultando plantillas…</p>
            ) : items.length ? (
              <ul className="space-y-2">
                {items.slice(0, 6).map((template, index) => {
                  const uuid = template.uuid || (template.id !== undefined ? String(template.id) : "");
                  const name = template.name || template.template_name || uuid || `Plantilla ${index + 1}`;
                  const active = config.data?.template_id && uuid === config.data.template_id;
                  return (
                    <li key={uuid || index} className="flex items-center justify-between gap-2 rounded-xl border border-[#EEF6FC] px-3 py-2 text-xs">
                      <span className="min-w-0 truncate font-semibold text-[#102F4B]">{name}{active ? " · activa" : ""}</span>
                      <button type="button" className={secondary} disabled={assigning || !uuid} onClick={() => assign(template)}>Asignar</button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="space-y-2">
                <input className={field} value={templateName} onChange={(event) => setTemplateName(event.target.value)} placeholder="Nombre o identificador de plantilla" aria-label="Plantilla" />
                <p className="text-[10px] text-[#6C8398]">Puedes guardar el nombre de la plantilla y sincronizarla cuando MATIAS esté disponible.</p>
              </div>
            )}
            {templateError && <p className="flex items-start gap-1 rounded-xl bg-[#FFF8E8] p-2 text-[11px] text-[#8A5A12]"><AlertTriangle size={13} className="mt-0.5" /> {templateError}</p>}
            <button type="button" className={secondary} onClick={() => templates.refetch()} disabled={templates.isFetching}>
              <RefreshCw size={12} className={`mr-1 inline ${templates.isFetching ? "animate-spin" : ""}`} /> Reconsultar
            </button>
          </section>

          <section className="space-y-3 rounded-2xl border border-[#EEF6FC] p-4">
            <p className="text-xs font-bold uppercase text-[#6C8398]">Colores</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {(["primary_color", "secondary_color", "border_color"] as const).map((key) => (
                <label key={key} className="space-y-1 text-[11px] font-semibold text-[#39566F]">
                  {key === "primary_color" ? "Principal" : key === "secondary_color" ? "Secundario" : "Bordes"}
                  <input type="color" className="h-10 w-full cursor-pointer rounded-xl border border-[#D9ECFA] bg-white p-1" value={colors[key]} onChange={(event) => setColors((current) => ({ ...current, [key]: event.target.value }))} aria-label={key} />
                </label>
              ))}
            </div>
            <label className="block space-y-1 text-[11px] font-semibold text-[#39566F]">Logo de la empresa (URL HTTPS)
              <input className={field} value={logoUrl} onChange={(event) => setLogoUrl(event.target.value)} placeholder="https://…/logo.png" />
            </label>
            <p className="text-[10px] text-[#6C8398]">La personalización avanzada de Blade/CSS queda restringida al administrador de la plataforma.</p>
          </section>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold uppercase text-[#6C8398]">Vista previa</p>
          <div className="overflow-hidden rounded-2xl border bg-white" style={{ borderColor: previewBorder }}>
            <div className="flex items-center justify-between gap-3 px-4 py-4 text-white" style={{ backgroundColor: previewPrimary }}>
              <div className="flex items-center gap-2">
                {logoUrl ? <img src={logoUrl} alt="Logo" className="h-8 w-8 rounded bg-white object-contain p-0.5" /> : <span className="grid h-8 w-8 place-items-center rounded bg-white/15 text-[10px] font-bold">LOGO</span>}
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
              <div className="flex justify-between border-t pt-2 text-sm font-extrabold text-[#102F4B]" style={{ borderColor: previewBorder }}><span>Total</span><span>$ 119.000</span></div>
            </div>
            <div className="px-4 pb-4 text-center text-[10px] text-[#6C8398]">Generado mediante <span className="font-bold text-[#246FC1]">NUVVI</span></div>
          </div>
          {config.data?.synced_at && <p className="text-[10px] text-[#6C8398]">Última sincronización: {new Date(config.data.synced_at).toLocaleString("es-CO")}</p>}
        </div>
      </div>
    </Modal>
  );
}
