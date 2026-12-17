import { useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Cpu,
  FileCheck2,
  FileKey2,
  Hash,
  Loader2,
  Palette,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import apiClient from "@/api/client";
import { Modal } from "@/components/ui/Modal";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { inventoryToast } from "./inventoryToast";
import { inventoryApiError } from "./inventoryValidation";
import { AppearanceModal } from "./billing/AppearanceModal";
import { RadianConfigPanel } from "@/components/radian/RadianConfigPanel";
import { SupportDocConfigSection } from "@/components/support/SupportDocConfigSection";
import { ApiKeysSection } from "@/components/config/ApiKeysSection";

type ConfigTab = "dian" | "company" | "certificate" | "numbering" | "radian";

export interface DianStep {
  key: string;
  number: number;
  title: string;
  status: "done" | "current" | "pending" | "error";
  detail: string;
}

export interface DianReadiness {
  company_id: string;
  company_name: string;
  nit: string;
  environment: string;
  can_manage?: boolean;
  progress_done: number;
  progress_total: number;
  technical_ready: boolean;
  production_ready: boolean;
  missing_fields: string[];
  missing_requirements: string[];
  certificate: {
    status: string;
    expires_at: string | null;
    days_remaining: number | null;
    is_test: boolean;
    subject: string;
    issuer: string;
  };
  numbering: {
    synced: boolean;
    fetched_at: string | null;
    active_invoice_count: number;
    active_invoice_resolutions: Array<Record<string, any>>;
    has_nc_sequence: boolean;
    has_nd_sequence: boolean;
  };
  quota: {
    has_balance: boolean;
    quota: number;
    consumed: number;
    committed: number;
    available: number;
  };
  matias_connected: boolean;
  matias_linked: boolean;
  profile: {
    onboarding_stage: string;
    dian_environment: string;
    software_id: string;
    software_identification: string;
    has_pin: boolean;
    testset_id: string;
    technical_key: string;
    integration_type: string;
    software_type_id: number;
    software_environment_id: number;
    active_test_process_id: string;
    last_test_status: string;
    last_test_summary: Record<string, any>;
    habilitated_at: string | null;
    commercial_production_authorized: boolean;
    commercial_authorized_at: string | null;
    last_synced_at: string | null;
    last_error: string;
  };
  steps: DianStep[];
  guide: Array<{ step: number; title: string; description: string }>;
}

const fieldCls =
  "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] placeholder:text-[#8CA3B8] focus:border-[#246FC1] focus:outline-none";
const btnPrimary =
  "inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1F5FA8] disabled:opacity-50";
const btnSecondary =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3.5 py-2 text-xs font-bold text-[#246FC1] transition hover:bg-[#F8FCFF] disabled:opacity-40";

const ENV_BADGE: Record<string, { label: string; cls: string }> = {
  simulated: { label: "Simulador local", cls: "border-[#D9ECFA] bg-[#F4F9FD] text-[#526E85]" },
  sandbox: { label: "MATIAS Sandbox · Pruebas", cls: "border-[#F5D487] bg-[#FFF8E6] text-[#946200]" },
  dian_habilitacion: { label: "MATIAS Producción · DIAN Habilitación (2)", cls: "border-[#C5DAF7] bg-[#E8F0FE] text-[#246FC1]" },
  dian_produccion: { label: "MATIAS Producción · DIAN Producción (1)", cls: "border-[#B7EBDC] bg-[#EBFBF5] text-[#178C68]" },
};

const STAGE_LABEL: Record<string, string> = {
  pending_config: "Pendiente de configuración",
  configured: "Configurado",
  ready_for_test: "Listo para iniciar",
  testing: "En proceso",
  requires_attention: "Requiere atención",
  habilitated: "Finalizado correctamente",
  failed: "Fallido",
  uncertain: "Estado incierto",
};

export function CompanyConfigPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get("tab") as ConfigTab) || "dian";
  const [tab, setTab] = useState<ConfigTab>(
    ["dian", "company", "certificate", "numbering", "radian"].includes(initialTab) ? initialTab : "dian"
  );
  const [guideOpen, setGuideOpen] = useState(false);
  const [softwareModalOpen, setSoftwareModalOpen] = useState(false);
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [confirmTestOpen, setConfirmTestOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [busyAction, setBusyAction] = useState("");

  // Software form state
  const [swIdent, setSwIdent] = useState("");
  const [swPin, setSwPin] = useState("");
  const [swTestSet, setSwTestSet] = useState("");
  const [swTechKey, setSwTechKey] = useState("");
  const [swEnvId, setSwEnvId] = useState("2");

  // Certificate form state
  const [certFile, setCertFile] = useState<File | null>(null);
  const [certPassword, setCertPassword] = useState("");
  const [certDesc, setCertDesc] = useState("");

  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const activeCompany = portal?.active_company;
  const companyId = activeCompany?.id || "";
  const queryClient = useQueryClient();

  const readinessQuery = useQuery({
    queryKey: ["portal-dian-onboarding", companyId],
    enabled: Boolean(companyId),
    queryFn: async () =>
      (await apiClient.get<DianReadiness>("/portal/dian-onboarding/", { params: { company_id: companyId } })).data,
    refetchInterval: (q) => {
      const stage = q.state.data?.profile?.onboarding_stage;
      return stage === "testing" ? 4500 : false;
    },
  });

  const contingencyConfigQuery = useQuery({
    queryKey: ["portal-contingency-config", companyId],
    enabled: Boolean(companyId),
    queryFn: async () =>
      (
        await apiClient.get<{
          config: {
            auto_queue_enabled: boolean;
            auto_transmit_on_recovery: boolean;
            notify_on_outage: boolean;
            notify_on_recovery: boolean;
            notify_on_attention: boolean;
          };
        }>("/invoicing/contingency/overview/", {
          params: { company_id: companyId },
        })
      ).data.config,
  });

  const updateContingencyConfig = async (patch: Record<string, boolean>) => {
    try {
      await apiClient.patch("/invoicing/contingency/config/", patch, { params: { company_id: companyId } });
      await queryClient.invalidateQueries({ queryKey: ["portal-contingency-config", companyId] });
      inventoryToast.success("Configuración guardada", "Preferencias de recuperación actualizadas.");
    } catch (err: any) {
      inventoryToast.error("Error", inventoryApiError(err?.response?.data) || "No se pudo actualizar la configuración.");
    }
  };

  const data = readinessQuery.data;
  const canManage = Boolean(data?.can_manage);
  const progressPct = data ? Math.round((data.progress_done / data.progress_total) * 100) : 0;

  const switchTab = (next: ConfigTab) => {
    setTab(next);
    setSearchParams({ tab: next }, { replace: true });
  };

  const refreshAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ["portal-dian-onboarding", companyId] });
  };

  const handleSync = async () => {
    setBusyAction("sync");
    try {
      await apiClient.post("/portal/dian-onboarding/sync/", {}, { params: { company_id: companyId } });
      await refreshAll();
      inventoryToast.success("Sincronizado", "Estado DIAN y MATIAS actualizado.");
    } catch (err: any) {
      inventoryToast.error("Error de sincronización", inventoryApiError(err?.response?.data) || "No se pudo consultar MATIAS.");
    } finally {
      setBusyAction("");
    }
  };

  const handlePollTest = async () => {
    setBusyAction("poll");
    try {
      await apiClient.get("/portal/dian-onboarding/test-status/", { params: { company_id: companyId } });
      await refreshAll();
      inventoryToast.success("Estado actualizado", "Se consultó el avance del set de pruebas en MATIAS.");
    } catch (err: any) {
      inventoryToast.error("Error al consultar", inventoryApiError(err?.response?.data) || "No se pudo consultar el set.");
    } finally {
      setBusyAction("");
    }
  };

  const handleSyncResolutions = async () => {
    setBusyAction("resolutions");
    try {
      await apiClient.post("/portal/dian-onboarding/sync-resolutions/", {}, { params: { company_id: companyId } });
      await refreshAll();
      inventoryToast.success("Resoluciones actualizadas", "Se sincronizó la numeración autorizada.");
    } catch (err: any) {
      inventoryToast.error("Error de numeración", inventoryApiError(err?.response?.data) || "No se pudieron sincronizar resoluciones.");
    } finally {
      setBusyAction("");
    }
  };

  const openSoftwareModal = () => {
    setSwIdent(data?.profile.software_identification || "");
    setSwPin("");
    setSwTestSet(data?.profile.testset_id || "");
    setSwTechKey(data?.profile.technical_key || "");
    setSwEnvId(String(data?.profile.software_environment_id || 2));
    setSoftwareModalOpen(true);
  };

  const handleSaveSoftware = async () => {
    setBusyAction("software");
    try {
      await apiClient.post(
        "/portal/dian-onboarding/software/",
        {
          identification: swIdent.trim(),
          pin: swPin.trim() || undefined,
          testsetid: swTestSet.trim(),
          technical_key: swTechKey.trim(),
          environment_id: Number(swEnvId),
          type_id: 1,
          integration_type: "software_propio",
        },
        { params: { company_id: companyId } },
      );
      await refreshAll();
      setSoftwareModalOpen(false);
      inventoryToast.success("Software DIAN guardado", "Configuración registrada en MATIAS.");
    } catch (err: any) {
      inventoryToast.error("Error al guardar software", inventoryApiError(err?.response?.data) || "Revisa los datos ingresados.");
    } finally {
      setBusyAction("");
    }
  };

  const handleUploadCert = async () => {
    if (!certFile || !certPassword) {
      inventoryToast.warning("Campos requeridos", "Selecciona el archivo .p12/.pfx e ingresa su contraseña.");
      return;
    }
    setBusyAction("cert");
    try {
      const form = new FormData();
      form.append("certificate", certFile);
      form.append("password", certPassword);
      form.append("description", certDesc || `Certificado ${data?.company_name || ""}`);
      await apiClient.post("/portal/dian-onboarding/certificate/", form, {
        params: { company_id: companyId },
        headers: { "Content-Type": "multipart/form-data" },
      });
      await refreshAll();
      setCertModalOpen(false);
      setCertFile(null);
      setCertPassword("");
      inventoryToast.success("Certificado cargado", "El certificado digital quedó registrado.");
    } catch (err: any) {
      inventoryToast.error("Error al cargar certificado", inventoryApiError(err?.response?.data) || "No se pudo cargar el certificado.");
    } finally {
      setBusyAction("");
    }
  };

  const handleRunTest = async () => {
    setBusyAction("run_test");
    try {
      await apiClient.post("/portal/dian-onboarding/run-test/", { confirm: true }, { params: { company_id: companyId } });
      await refreshAll();
      setConfirmTestOpen(false);
      inventoryToast.success("Set de pruebas iniciado", "MATIAS comenzó la transmisión del set oficial DIAN.");
    } catch (err: any) {
      inventoryToast.error("No se pudo iniciar el set", inventoryApiError(err?.response?.data) || "Verifica los requisitos previos.");
    } finally {
      setBusyAction("");
    }
  };

  const envMeta = ENV_BADGE[data?.profile.dian_environment || "sandbox"] || ENV_BADGE.sandbox;

  return (
    <div className="space-y-8">
      <section
        aria-labelledby="dian-config-heading"
        className="space-y-5 rounded-3xl border border-[#D9ECFA] bg-white p-5 shadow-[0_8px_24px_rgba(16,47,75,0.04)] sm:p-6"
      >
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EEF6FC] pb-4">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[#E8F0FE] text-[#246FC1]">
            <ShieldCheck size={22} />
          </div>
          <div>
            <span className="inline-block rounded-full bg-[#E8F0FE] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#246FC1]">
              Sección 1 · Facturación electrónica DIAN
            </span>
            <h1 id="dian-config-heading" className="mt-1 text-xl font-extrabold text-[#102F4B]">Configuración y Habilitación DIAN</h1>
            <p className="text-xs text-[#526E85]">
              {activeCompany?.legal_name} · NIT {activeCompany?.nit}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data && (
            <span className={`rounded-full border px-3 py-1 text-xs font-bold ${envMeta.cls}`}>
              {envMeta.label}
            </span>
          )}
          {canManage && (
            <button type="button" onClick={handleSync} disabled={busyAction === "sync"} className={btnSecondary}>
              <RefreshCw size={14} className={busyAction === "sync" ? "animate-spin" : ""} />
              Sincronizar MATIAS
            </button>
          )}
        </div>
      </header>

      <div role="tablist" className="flex gap-1 overflow-x-auto rounded-2xl border border-[#D9ECFA] bg-[#F4F9FD] p-1">
        {[
          { id: "dian" as ConfigTab, label: "Habilitación DIAN", icon: Cpu },
          { id: "company" as ConfigTab, label: "Información empresarial", icon: Building2 },
          { id: "certificate" as ConfigTab, label: "Certificado digital", icon: FileKey2 },
          { id: "numbering" as ConfigTab, label: "Numeración y Apariencia", icon: Hash },
          { id: "radian" as ConfigTab, label: "RADIAN", icon: FileCheck2 },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => switchTab(item.id)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === item.id ? "bg-white text-[#246FC1] shadow-sm" : "text-[#526E85] hover:text-[#102F4B]"
            }`}
          >
            <item.icon size={14} />
            {item.label}
          </button>
        ))}
      </div>

      {tab === "radian" ? (
        <RadianConfigPanel companyId={companyId} />
      ) : readinessQuery.isLoading || !data ? (
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-10 text-center text-sm text-[#526E85]">
          <Loader2 size={22} className="mx-auto mb-2 animate-spin text-[#246FC1]" />
          Verificando estado fiscal en tiempo real...
        </div>
      ) : (
        <>
          {tab === "dian" && (
            <div className="grid gap-5 lg:grid-cols-3">
              <div className="space-y-4 lg:col-span-2">
                <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-[#246FC1]">Progreso de habilitación</p>
                      <h2 className="mt-0.5 text-lg font-extrabold text-[#102F4B]">
                        {data.progress_done} de {data.progress_total} pasos verificados
                      </h2>
                    </div>
                    <span className="rounded-full bg-[#F4F9FD] px-3 py-1 text-xs font-bold text-[#102F4B]">
                      {STAGE_LABEL[data.profile.onboarding_stage] || data.profile.onboarding_stage}
                    </span>
                  </div>
                  <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#E8F1FA]">
                    <div
                      className={`h-full transition-all duration-500 ${data.production_ready ? "bg-[#178C68]" : "bg-[#246FC1]"}`}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>

                  {data.profile.last_error && (
                    <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] p-3 text-xs text-[#9B2C3F]">
                      <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                      <span>{data.profile.last_error}</span>
                    </div>
                  )}

                  <ul className="mt-4 divide-y divide-[#EEF6FC]">
                    {data.steps.map((s) => (
                      <li key={s.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div className="flex items-start gap-3">
                          {s.status === "done" ? (
                            <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#178C68]" />
                          ) : s.status === "error" ? (
                            <ShieldAlert size={18} className="mt-0.5 shrink-0 text-[#9B2C3F]" />
                          ) : s.status === "current" ? (
                            <Loader2 size={18} className="mt-0.5 shrink-0 text-[#246FC1]" />
                          ) : (
                            <Circle size={18} className="mt-0.5 shrink-0 text-[#B8CADB]" />
                          )}
                          <div>
                            <p className="text-sm font-bold text-[#102F4B]">
                              {s.number}. {s.title}
                            </p>
                            <p className="text-xs text-[#526E85]">{s.detail}</p>
                          </div>
                        </div>

                        {canManage && s.key === "company_info" && s.status !== "done" && (
                          <button type="button" onClick={() => switchTab("company")} className={btnSecondary}>
                            Revisar datos
                          </button>
                        )}
                        {canManage && s.key === "certificate" && (
                          <button type="button" onClick={() => setCertModalOpen(true)} className={btnSecondary}>
                            <Upload size={13} /> {s.status === "done" ? "Actualizar" : "Subir .p12/.pfx"}
                          </button>
                        )}
                        {canManage && s.key === "software_dian" && (
                          <button type="button" onClick={openSoftwareModal} className={btnSecondary}>
                            {s.status === "done" ? "Editar software" : "Configurar software"}
                          </button>
                        )}
                        {canManage && s.key === "test_set" && s.status !== "done" && (
                          <button
                            type="button"
                            disabled={data.profile.onboarding_stage === "testing" || !data.profile.software_id || !data.profile.testset_id}
                            onClick={() => setConfirmTestOpen(true)}
                            className={btnPrimary}
                          >
                            <Play size={13} />
                            {data.profile.onboarding_stage === "testing" ? "En ejecución…" : "Iniciar pruebas DIAN"}
                          </button>
                        )}
                        {s.key === "habilitation_result" && data.profile.software_id && (
                          <button type="button" onClick={handlePollTest} disabled={busyAction === "poll"} className={btnSecondary}>
                            <RefreshCw size={13} className={busyAction === "poll" ? "animate-spin" : ""} />
                            Consultar resultado
                          </button>
                        )}
                        {canManage && s.key === "numbering" && (
                          <button type="button" onClick={handleSyncResolutions} disabled={busyAction === "resolutions"} className={btnSecondary}>
                            Sincronizar
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>

                {data.profile.last_test_summary && Object.keys(data.profile.last_test_summary).length > 0 && (
                  <section className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#246FC1]">Seguimiento del set de pruebas MATIAS</p>
                    <div className="mt-3 grid gap-3 text-xs sm:grid-cols-4">
                      <div className="rounded-xl border border-[#D9ECFA] bg-white p-3">
                        <p className="text-[#6C8398]">Estado proveedor</p>
                        <p className="mt-0.5 font-extrabold text-[#102F4B]">{String(data.profile.last_test_summary.raw_status || "—")}</p>
                      </div>
                      <div className="rounded-xl border border-[#D9ECFA] bg-white p-3">
                        <p className="text-[#6C8398]">Enviados</p>
                        <p className="mt-0.5 font-extrabold text-[#102F4B]">{String(data.profile.last_test_summary.sent ?? 0)}</p>
                      </div>
                      <div className="rounded-xl border border-[#D9ECFA] bg-white p-3">
                        <p className="text-[#6C8398]">Aceptados</p>
                        <p className="mt-0.5 font-extrabold text-[#178C68]">{String(data.profile.last_test_summary.accepted ?? 0)}</p>
                      </div>
                      <div className="rounded-xl border border-[#D9ECFA] bg-white p-3">
                        <p className="text-[#6C8398]">Rechazados</p>
                        <p className="mt-0.5 font-extrabold text-[#9B2C3F]">{String(data.profile.last_test_summary.rejected ?? 0)}</p>
                      </div>
                    </div>
                  </section>
                )}

                <SupportDocConfigSection companyId={companyId} />
              </div>

              <aside className="space-y-4">
                <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#102F4B]">Estado comercial</p>
                  {data.production_ready ? (
                    <div className="mt-2 rounded-xl border border-[#B7EBDC] bg-[#EBFBF5] p-3 text-xs text-[#178C68]">
                      <p className="font-extrabold">Empresa autorizada para producción</p>
                      <p className="mt-1">Todos los requisitos fiscales y administrativos están completos.</p>
                    </div>
                  ) : (
                    <div className="mt-2 space-y-2">
                      <div className="rounded-xl border border-[#F5D487] bg-[#FFF8E6] p-3 text-xs text-[#946200]">
                        <p className="font-bold">Producción fiscal bloqueada (fail-closed)</p>
                        <p className="mt-0.5">Completa los requisitos pendientes para habilitar la emisión real.</p>
                      </div>
                      {data.missing_requirements.length > 0 && (
                        <ul className="space-y-1 text-xs text-[#526E85]">
                          {data.missing_requirements.map((req, idx) => (
                            <li key={idx}>• {req}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </section>

                <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
                  <button
                    type="button"
                    onClick={() => setGuideOpen((v) => !v)}
                    className="flex w-full items-center justify-between text-left text-xs font-bold text-[#102F4B]"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <BookOpen size={15} className="text-[#246FC1]" />
                      Guía rápida portal DIAN
                    </span>
                    {guideOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>
                  {guideOpen && (
                    <ol className="mt-3 space-y-2.5 text-xs text-[#526E85]">
                      {data.guide.map((g) => (
                        <li key={g.step} className="rounded-xl bg-[#F8FCFF] p-2.5">
                          <p className="font-bold text-[#102F4B]">{g.step}. {g.title}</p>
                          <p className="mt-0.5">{g.description}</p>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              </aside>

              {canManage && contingencyConfigQuery.data && (
                <section className="lg:col-span-3 rounded-2xl border border-[#D9ECFA] bg-white p-5 space-y-3">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#102F4B]">Continuidad y recuperación automática</h2>
                    <p className="text-xs text-[#526E85]">
                      NUVVI conserva y transmite automáticamente tus documentos cuando el servicio presenta demoras.
                    </p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {(
                      [
                        ["auto_transmit_on_recovery", "Transmitir documentos pendientes automáticamente al restablecerse el servicio"],
                        ["notify_on_outage", "Notificar cuando se presenten demoras o contingencias"],
                        ["notify_on_recovery", "Notificar cuando finalice la recuperación automática"],
                        ["notify_on_attention", "Notificar cuando un documento requiera revisión"],
                      ] as const
                    ).map(([field, label]) => (
                      <label
                        key={field}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#E2EFFA] bg-[#F8FCFF] px-3.5 py-2.5 text-xs font-medium text-[#102F4B]"
                      >
                        <span>{label}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(contingencyConfigQuery.data?.[field])}
                          onChange={(e) => updateContingencyConfig({ [field]: e.target.checked })}
                          className="h-4 w-4 accent-[#246FC1]"
                        />
                      </label>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {tab === "company" && (
            <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 space-y-4">
              <h2 className="text-base font-extrabold text-[#102F4B]">Información fiscal de la empresa</h2>
              {data.missing_fields.length > 0 ? (
                <div className="rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] p-3 text-xs text-[#9B2C3F]">
                  <strong>Campos faltantes para DIAN:</strong> {data.missing_fields.join(", ")}.
                </div>
              ) : (
                <div className="rounded-xl border border-[#B7EBDC] bg-[#EBFBF5] p-3 text-xs font-semibold text-[#178C68]">
                  Todos los campos fiscales obligatorios de la empresa están completos.
                </div>
              )}
              <div className="grid gap-3 text-xs sm:grid-cols-3">
                <div className="rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3">
                  <p className="text-[#6C8398]">Razón social</p>
                  <p className="mt-0.5 font-bold text-[#102F4B]">{activeCompany?.legal_name}</p>
                </div>
                <div className="rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3">
                  <p className="text-[#6C8398]">NIT</p>
                  <p className="mt-0.5 font-bold text-[#102F4B]">{activeCompany?.nit}</p>
                </div>
                <div className="rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3">
                  <p className="text-[#6C8398]">Ambiente</p>
                  <p className="mt-0.5 font-bold text-[#102F4B]">{activeCompany?.environment}</p>
                </div>
              </div>
            </section>
          )}

          {tab === "certificate" && (
            <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-[#102F4B]">Certificado digital (.p12 / .pfx)</h2>
                  <p className="text-xs text-[#526E85]">
                    {data.certificate.is_test ? "Ambiente de pruebas / Sandbox" : "Certificado válido para producción fiscal"}
                  </p>
                </div>
                {canManage && (
                  <button type="button" onClick={() => setCertModalOpen(true)} className={btnPrimary}>
                    <Upload size={14} /> Cargar certificado
                  </button>
                )}
              </div>
              <div className="grid gap-3 text-xs sm:grid-cols-3">
                <div className="rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3">
                  <p className="text-[#6C8398]">Estado</p>
                  <p className="mt-0.5 font-extrabold text-[#102F4B]">{data.certificate.status}</p>
                </div>
                <div className="rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3">
                  <p className="text-[#6C8398]">Vencimiento</p>
                  <p className="mt-0.5 font-bold text-[#102F4B]">
                    {data.certificate.expires_at ? new Date(data.certificate.expires_at).toLocaleDateString("es-CO") : "—"}
                  </p>
                </div>
                <div className="rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-3">
                  <p className="text-[#6C8398]">Días restantes</p>
                  <p className="mt-0.5 font-extrabold text-[#102F4B]">
                    {data.certificate.days_remaining !== null ? `${data.certificate.days_remaining} días` : "—"}
                  </p>
                </div>
              </div>
            </section>
          )}

          {tab === "numbering" && (
            <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-[#102F4B]">Resoluciones DIAN y Apariencia</h2>
                  <p className="text-xs text-[#526E85]">Sincroniza resoluciones de factura y personaliza tus PDF.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {canManage && (
                    <>
                      <button type="button" onClick={() => setAppearanceOpen(true)} className={btnSecondary}>
                        <Palette size={14} /> Apariencia PDF
                      </button>
                      <button type="button" onClick={handleSyncResolutions} disabled={busyAction === "resolutions"} className={btnPrimary}>
                        <RefreshCw size={14} className={busyAction === "resolutions" ? "animate-spin" : ""} /> Sincronizar numeración
                      </button>
                    </>
                  )}
                </div>
              </div>
              {data.numbering.active_invoice_resolutions.length === 0 ? (
                <p className="rounded-xl bg-[#F8FCFF] p-4 text-xs text-[#526E85]">No hay resoluciones de factura activas sincronizadas.</p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#D9ECFA]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FCFF] text-[10px] font-bold uppercase text-[#526E85]">
                      <tr>
                        <th className="p-3">Prefijo</th>
                        <th className="p-3">Resolución</th>
                        <th className="p-3">Rango</th>
                        <th className="p-3">Vigencia</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF6FC]">
                      {data.numbering.active_invoice_resolutions.map((r, i) => (
                        <tr key={i}>
                          <td className="p-3 font-extrabold text-[#102F4B]">{r.prefix || "—"}</td>
                          <td className="p-3 text-[#39566F]">{r.resolution_number}</td>
                          <td className="p-3 text-[#39566F]">{r.range_from} – {r.range_up}</td>
                          <td className="p-3 text-[#526E85]">{r.date_from} al {r.date_up}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </>
      )}

      <Modal
        open={softwareModalOpen}
        onClose={() => setSoftwareModalOpen(false)}
        title="Configurar Software DIAN"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className={btnSecondary} onClick={() => setSoftwareModalOpen(false)}>Cancelar</button>
            <button type="button" className={btnPrimary} disabled={busyAction === "software"} onClick={handleSaveSoftware}>
              {busyAction === "software" ? "Guardando…" : "Guardar en MATIAS"}
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <label className="block text-xs font-bold text-[#39566F]">
            Software ID (DIAN identification)
            <input value={swIdent} onChange={(e) => setSwIdent(e.target.value)} placeholder="UUID del software en la DIAN" className={`${fieldCls} mt-1`} />
          </label>
          <label className="block text-xs font-bold text-[#39566F]">
            PIN del software {data?.profile.has_pin ? "(dejar vacío para conservar el actual)" : ""}
            <input type="password" value={swPin} onChange={(e) => setSwPin(e.target.value)} placeholder="5 dígitos" className={`${fieldCls} mt-1`} />
          </label>
          <label className="block text-xs font-bold text-[#39566F]">
            TestSetId (DIAN habilitación)
            <input value={swTestSet} onChange={(e) => setSwTestSet(e.target.value)} placeholder="UUID del set de pruebas" className={`${fieldCls} mt-1`} />
          </label>
          <label className="block text-xs font-bold text-[#39566F]">
            Clave técnica (opcional en habilitación)
            <input value={swTechKey} onChange={(e) => setSwTechKey(e.target.value)} placeholder="Clave técnica DIAN" className={`${fieldCls} mt-1`} />
          </label>
          <label className="block text-xs font-bold text-[#39566F]">
            Ambiente del software
            <select value={swEnvId} onChange={(e) => setSwEnvId(e.target.value)} className={`${fieldCls} mt-1`}>
              <option value="2">2 · Habilitación DIAN (Pruebas)</option>
              <option value="1">1 · Producción DIAN</option>
            </select>
          </label>
        </div>
      </Modal>

      <Modal
        open={certModalOpen}
        onClose={() => setCertModalOpen(false)}
        title="Cargar certificado digital (.p12 / .pfx)"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className={btnSecondary} onClick={() => setCertModalOpen(false)}>Cancelar</button>
            <button type="button" className={btnPrimary} disabled={busyAction === "cert"} onClick={handleUploadCert}>
              {busyAction === "cert" ? "Subiendo…" : "Subir certificado"}
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <label className="block text-xs font-bold text-[#39566F]">
            Archivo (.p12 / .pfx)
            <input type="file" accept=".p12,.pfx" onChange={(e) => setCertFile(e.target.files?.[0] || null)} className="mt-1 block w-full text-xs text-[#102F4B]" />
          </label>
          <label className="block text-xs font-bold text-[#39566F]">
            Contraseña del certificado (no se almacena en texto plano)
            <input type="password" value={certPassword} onChange={(e) => setCertPassword(e.target.value)} className={`${fieldCls} mt-1`} />
          </label>
          <label className="block text-xs font-bold text-[#39566F]">
            Descripción
            <input value={certDesc} onChange={(e) => setCertDesc(e.target.value)} placeholder="Certificado firma electrónica" className={`${fieldCls} mt-1`} />
          </label>
        </div>
      </Modal>

      <Modal
        open={confirmTestOpen}
        onClose={() => setConfirmTestOpen(false)}
        title="Iniciar set de pruebas DIAN"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className={btnSecondary} onClick={() => setConfirmTestOpen(false)}>Cancelar</button>
            <button type="button" className={btnPrimary} disabled={busyAction === "run_test"} onClick={handleRunTest}>
              {busyAction === "run_test" ? "Iniciando…" : "Confirmar e iniciar"}
            </button>
          </div>
        }
      >
        <p className="text-sm text-[#39566F]">
          Se enviará la solicitud oficial a MATIAS (<code>POST /document/run-test</code>) para el software{" "}
          <strong>#{data?.profile.software_id}</strong> con TestSetId <strong>{data?.profile.testset_id}</strong>.
        </p>
      </Modal>

      {companyId && (
        <AppearanceModal open={appearanceOpen} onClose={() => setAppearanceOpen(false)} companyId={companyId} companyName={activeCompany?.legal_name || ""} />
      )}
      </section>

      {companyId && (
        <ApiKeysSection
          companyId={companyId}
          canManage={canManage}
          companyName={activeCompany?.legal_name}
        />
      )}
    </div>
  );
}
