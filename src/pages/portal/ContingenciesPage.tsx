import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useOutletContext } from "react-router-dom";
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Eye,
  FileText,
  MoreVertical,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import apiClient from "@/api/client";
import { Modal } from "@/components/ui/Modal";
import type { PortalContextData } from "@/components/layout/PortalLayout";

interface TimelineStep {
  key: string;
  label: string;
  done: boolean;
  current: boolean;
  timestamp: string | null;
}

interface TechnicalDetails {
  priority: number;
  failure_category: string;
  last_error_code: string;
  last_error_message: string;
  retry_count: number;
  max_retries: number;
  next_retry_at: string | null;
  deadline_at: string | null;
  deadline_basis: string;
}

interface QueueItem {
  id: string;
  document_kind: string;
  document_kind_label: string;
  document_id: string;
  document_number: string;
  has_fiscal_number: boolean;
  customer_name: string;
  total: string;
  document_status: string;
  status: string;
  commercial_status: "pending_emission" | "contingency" | "processing" | "verifying" | "regularized" | "requires_attention";
  commercial_status_label: string;
  commercial_explanation: string;
  can_cancel: boolean;
  timeline: TimelineStep[];
  is_legal_electronic_invoice: boolean;
  last_checked_at: string | null;
  regularized_at: string | null;
  created_at: string | null;
  technical_details?: TechnicalDetails;
}

interface IncidentItem {
  id: string;
  scope: "company" | "global";
  incident_type_label: string;
  status: string;
  status_label: string;
  title: string;
  reason: string;
  started_at: string | null;
}

interface ContingencyOverviewResponse {
  health: {
    overall_status: string;
  };
  config: {
    queue_paused: boolean;
    auto_transmit_on_recovery: boolean;
  };
  is_admin?: boolean;
  kpis: {
    pending_count: number;
    processing_count?: number;
    regularized_count: number;
    attention_count: number;
  };
  queue_items: QueueItem[];
  incidents: IncidentItem[];
}

type TabKey = "todos" | "pendientes" | "regularizados" | "atencion";

const COMMERCIAL_BADGE: Record<string, string> = {
  pending_emission: "bg-amber-50 text-amber-800 border-amber-200",
  contingency: "bg-orange-50 text-orange-800 border-orange-200",
  processing: "bg-sky-50 text-sky-800 border-sky-200",
  verifying: "bg-indigo-50 text-indigo-800 border-indigo-200",
  regularized: "bg-emerald-50 text-emerald-700 border-emerald-200",
  requires_attention: "bg-rose-50 text-rose-700 border-rose-200",
};

const OVERALL_LABEL: Record<string, { label: string; dot: string; badge: string }> = {
  operational: {
    label: "Sistema operativo",
    dot: "bg-emerald-500",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  degraded: {
    label: "Presenta demoras",
    dot: "bg-amber-500",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
  },
  unstable: {
    label: "Presenta demoras",
    dot: "bg-amber-500",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
  },
  outage: {
    label: "Contingencia activa",
    dot: "bg-orange-500",
    badge: "bg-orange-50 text-orange-800 border-orange-200",
  },
  recovering: {
    label: "Recuperando documentos",
    dot: "bg-sky-500",
    badge: "bg-sky-50 text-sky-700 border-sky-200",
  },
};

function fmtDate(iso: string | null) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("es-CO", {
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export function ContingenciesPage() {
  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const active_company = portal?.active_company;
  const companyId = active_company?.id;
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<TabKey>("todos");
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<QueueItem | null>(null);
  const [showTechDetails, setShowTechDetails] = useState(false);
  const [incidentsModalOpen, setIncidentsModalOpen] = useState(false);
  const [paperModalOpen, setPaperModalOpen] = useState(false);

  const [paperPrefix, setPaperPrefix] = useState("CONT");
  const [paperNumber, setPaperNumber] = useState("");
  const [paperReason, setPaperReason] = useState("Contingencia operativa");
  const [paperCustomerName, setPaperCustomerName] = useState("");
  const [paperCustomerDoc, setPaperCustomerDoc] = useState("");
  const [paperSubtotal, setPaperSubtotal] = useState("0");
  const [paperTax, setPaperTax] = useState("0");
  const [paperTotal, setPaperTotal] = useState("0");

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["contingency-overview", companyId],
    queryFn: async () => {
      const res = await apiClient.get<ContingencyOverviewResponse>("/invoicing/contingency/overview/", {
        params: { company_id: companyId },
      });
      return res.data;
    },
    enabled: Boolean(companyId),
    refetchInterval: 30_000,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["contingency-overview"] });
    queryClient.invalidateQueries({ queryKey: ["contingency-overview-banner"] });
  };

  const processQueueMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.post("/invoicing/contingency/process-queue/", {}, { params: { company_id: companyId } });
      return res.data;
    },
    onSuccess: (res) => {
      const s = res.stats || {};
      toast.success(`Verificación completada: ${s.regularized || 0} regularizado(s).`);
      invalidateAll();
    },
    onError: () => toast.error("No se pudo verificar la cola en este momento."),
  });

  const itemActionMutation = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: "reconcile" | "cancel" }) => {
      const res = await apiClient.post(
        `/invoicing/contingency/queue/${id}/action/`,
        { action },
        { params: { company_id: companyId } }
      );
      return res.data;
    },
    onSuccess: (res) => {
      toast.success(`Estado actualizado: ${res.item?.commercial_status_label || "listo"}`);
      setSelectedItem(null);
      invalidateAll();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.detail || "No se pudo completar la acción solicitada.");
    },
  });

  const togglePauseMutation = useMutation({
    mutationFn: async (paused: boolean) => {
      const res = await apiClient.patch(
        "/invoicing/contingency/config/",
        { queue_paused: paused },
        { params: { company_id: companyId } }
      );
      return res.data;
    },
    onSuccess: (_d, paused) => {
      toast.success(paused ? "Recuperación automática pausada." : "Recuperación automática reanudada.");
      invalidateAll();
    },
    onError: () => toast.error("No se pudo actualizar el estado de automatización."),
  });

  const createPaperMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.post(
        "/invoicing/contingency/paper-invoices/",
        {
          contingency_prefix: paperPrefix,
          contingency_number: paperNumber,
          reason: paperReason,
          customer_name: paperCustomerName,
          customer_document: paperCustomerDoc,
          subtotal: paperSubtotal,
          tax_amount: paperTax,
          total: paperTotal,
        },
        { params: { company_id: companyId } }
      );
      return res.data;
    },
    onSuccess: () => {
      toast.success("Documento previo registrado para regularización.");
      setPaperModalOpen(false);
      setPaperNumber("");
      setPaperCustomerName("");
      setPaperCustomerDoc("");
      invalidateAll();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.detail || "No se pudo registrar el documento.");
    },
  });

  const filteredItems = useMemo(() => {
    const queueItems = data?.queue_items || [];
    const q = search.trim().toLowerCase();
    return queueItems.filter((item) => {
      if (tab === "pendientes") {
        if (!["pending_emission", "contingency", "processing", "verifying"].includes(item.commercial_status)) {
          return false;
        }
      } else if (tab === "regularizados") {
        if (item.commercial_status !== "regularized") return false;
      } else if (tab === "atencion") {
        if (item.commercial_status !== "requires_attention") return false;
      }
      if (!q) return true;
      return (
        item.document_number.toLowerCase().includes(q) ||
        item.customer_name.toLowerCase().includes(q) ||
        item.document_kind_label.toLowerCase().includes(q)
      );
    });
  }, [data?.queue_items, tab, search]);

  const overallKey = data?.health?.overall_status || "operational";
  const overallInfo = OVERALL_LABEL[overallKey] || OVERALL_LABEL.operational;
  const paused = Boolean(data?.config?.queue_paused);

  const exportCsv = () => {
    const rows = [
      ["Documento", "Tipo", "Cliente", "Fecha", "Total", "Estado"],
      ...filteredItems.map((i) => [
        i.document_number,
        i.document_kind_label,
        i.customer_name,
        fmtDate(i.created_at),
        i.total,
        i.commercial_status_label,
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "contingencias-nuvvi.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* Clean Commercial Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2EFFA] bg-white p-5 shadow-sm">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-extrabold tracking-tight text-[#0F2942]">Contingencias</h1>
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold ${overallInfo.badge}`}>
              <span className={`h-2 w-2 rounded-full ${overallInfo.dot}`} />
              {overallInfo.label}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#526E85]">
              <ShieldCheck size={14} className="text-[#246FC1]" />
              {paused ? "Recuperación en pausa" : "Recuperación automática activa"}
            </span>
          </div>
          <p className="text-sm text-[#526E85]">Seguimiento automático de tus documentos electrónicos.</p>
        </div>

        <div className="relative flex items-center gap-2">
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3.5 py-2 text-xs font-semibold text-[#102F4B] hover:bg-[#F8FCFF]"
          >
            <RefreshCw size={14} className={isFetching ? "animate-spin" : ""} />
            Verificar estado
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Opciones avanzadas"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#D9ECFA] bg-white text-[#39566F] hover:bg-[#F8FCFF]"
          >
            <MoreVertical size={16} />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-11 z-30 w-60 rounded-2xl border border-[#D9ECFA] bg-white p-1.5 shadow-lg">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  processQueueMutation.mutate();
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#102F4B] hover:bg-[#F4F9FF]"
              >
                <RefreshCw size={14} className="text-[#246FC1]" />
                Procesar pendientes ahora
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  togglePauseMutation.mutate(!paused);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#102F4B] hover:bg-[#F4F9FF]"
              >
                {paused ? <PlayCircle size={14} className="text-emerald-600" /> : <PauseCircle size={14} className="text-amber-600" />}
                {paused ? "Reanudar recuperación automática" : "Pausar nuevos reintentos"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setPaperModalOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#102F4B] hover:bg-[#F4F9FF]"
              >
                <FileText size={14} className="text-[#246FC1]" />
                Registrar documento previo
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setIncidentsModalOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#102F4B] hover:bg-[#F4F9FF]"
              >
                <Clock size={14} className="text-[#526E85]" />
                Consultar historial de incidencias
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  exportCsv();
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#102F4B] hover:bg-[#F4F9FF]"
              >
                <Download size={14} className="text-[#526E85]" />
                Exportar historial
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Exactly 4 Commercial KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E2EFFA] bg-white p-4">
          <div className="text-xs font-medium text-[#6C8398]">Pendientes</div>
          <div className="mt-1 text-2xl font-extrabold text-[#0F2942]">{data?.kpis?.pending_count ?? 0}</div>
        </div>
        <div className="rounded-2xl border border-[#E2EFFA] bg-white p-4">
          <div className="text-xs font-medium text-[#6C8398]">Procesando</div>
          <div className="mt-1 text-2xl font-extrabold text-[#246FC1]">{data?.kpis?.processing_count ?? 0}</div>
        </div>
        <div className="rounded-2xl border border-[#E2EFFA] bg-white p-4">
          <div className="text-xs font-medium text-[#6C8398]">Regularizados</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-600">{data?.kpis?.regularized_count ?? 0}</div>
        </div>
        <div className="rounded-2xl border border-[#E2EFFA] bg-white p-4">
          <div className="text-xs font-medium text-[#6C8398]">Requieren atención</div>
          <div className="mt-1 text-2xl font-extrabold text-rose-600">{data?.kpis?.attention_count ?? 0}</div>
        </div>
      </div>

      {/* 4 Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2EFFA] bg-white p-3">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ["todos", "Todos"],
              ["pendientes", "Pendientes"],
              ["regularizados", "Regularizados"],
              ["atencion", "Requieren atención"],
            ] as [TabKey, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                tab === key ? "bg-[#246FC1] text-white" : "text-[#39566F] hover:bg-[#F8FCFF]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar documento o cliente..."
            className="h-9 w-full rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] pl-9 pr-3 text-xs text-[#102F4B] placeholder:text-[#6C8398] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#246FC1]/30"
          />
        </div>
      </div>

      {/* Document Table */}
      {isLoading ? (
        <div className="rounded-2xl border border-[#E2EFFA] bg-white p-10 text-center text-sm text-[#5B7690]">
          Cargando seguimiento de documentos...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D6E6F5] bg-[#F8FCFF] p-10 text-center text-sm text-[#5B7690]">
          No hay documentos en esta vista. Cuando ocurra una demora o contingencia, NUVVI los gestionará automáticamente aquí.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E2EFFA] bg-white">
          <table className="min-w-full divide-y divide-[#EEF6FC] text-sm">
            <thead className="bg-[#F8FCFF] text-left text-xs font-semibold uppercase tracking-wider text-[#5B7690]">
              <tr>
                <th className="px-4 py-3">Documento</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF6FC]">
              {filteredItems.map((item) => (
                <tr key={item.id} className="hover:bg-[#F8FCFF]/70">
                  <td className="px-4 py-3 font-semibold text-[#0F2942]">
                    {item.has_fiscal_number ? item.document_number : "Pendiente"}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#526E85]">{item.document_kind_label}</td>
                  <td className="px-4 py-3 text-[#2B465E]">{item.customer_name || "—"}</td>
                  <td className="px-4 py-3 text-xs text-[#526E85]">{fmtDate(item.created_at)}</td>
                  <td className="px-4 py-3 font-medium text-[#0F2942]">
                    $ {Number(item.total || 0).toLocaleString("es-CO")}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        COMMERCIAL_BADGE[item.commercial_status] || COMMERCIAL_BADGE.pending_emission
                      }`}
                    >
                      {item.commercial_status_label || "Pendiente"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setShowTechDetails(false);
                        setSelectedItem(item);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#D9ECFA] bg-white px-3 py-1.5 text-xs font-semibold text-[#102F4B] hover:bg-[#F4F9FF]"
                    >
                      <Eye size={13} />
                      Ver detalle
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Commercial Detail Modal */}
      <Modal
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title="Detalle del documento"
        size="md"
      >
        {selectedItem && (
          <div className="space-y-4 text-sm text-[#102F4B]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF6FC] pb-3">
              <div className="text-base font-bold text-[#0F2942]">
                {selectedItem.has_fiscal_number ? selectedItem.document_number : "Documento pendiente"}
              </div>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                  COMMERCIAL_BADGE[selectedItem.commercial_status] || COMMERCIAL_BADGE.pending_emission
                }`}
              >
                {selectedItem.commercial_status_label}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#F8FCFF] p-3.5 text-xs">
              <div>
                <div className="text-[#6C8398]">Cliente</div>
                <div className="mt-0.5 font-semibold text-[#0F2942]">{selectedItem.customer_name || "—"}</div>
              </div>
              <div>
                <div className="text-[#6C8398]">Total</div>
                <div className="mt-0.5 font-semibold text-[#0F2942]">
                  $ {Number(selectedItem.total || 0).toLocaleString("es-CO")}
                </div>
              </div>
              <div>
                <div className="text-[#6C8398]">Fecha</div>
                <div className="mt-0.5 font-semibold text-[#0F2942]">{fmtDate(selectedItem.created_at)}</div>
              </div>
            </div>

            <div className="rounded-xl border border-[#CFE2F7] bg-[#F4F9FF] p-3 text-xs text-[#102F4B]">
              {selectedItem.commercial_explanation}
            </div>

            <div>
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#6C8398]">Historial</div>
              <div className="space-y-2">
                {(selectedItem.timeline || []).map((step) => (
                  <div key={step.key} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      {step.done ? (
                        <CheckCircle2 size={14} className="text-emerald-600" />
                      ) : step.current ? (
                        <span className="h-2.5 w-2.5 rounded-full bg-[#246FC1]" />
                      ) : (
                        <span className="h-2.5 w-2.5 rounded-full border border-[#B8CCE0]" />
                      )}
                      <span className={step.done || step.current ? "font-semibold text-[#0F2942]" : "text-[#6C8398]"}>
                        {step.label}
                      </span>
                    </div>
                    <span className="text-[#6C8398]">{fmtDate(step.timestamp)}</span>
                  </div>
                ))}
              </div>
            </div>

            {selectedItem.technical_details && (
              <div className="border-t border-[#EEF6FC] pt-3">
                <button
                  type="button"
                  onClick={() => setShowTechDetails((s) => !s)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#526E85] hover:text-[#102F4B]"
                >
                  <ChevronDown size={14} className={showTechDetails ? "rotate-180 transition-transform" : "transition-transform"} />
                  Detalles técnicos (administración)
                </button>
                {showTechDetails && (
                  <div className="mt-2 rounded-xl bg-[#F8FCFF] p-3 text-xs text-[#39566F] space-y-1">
                    <div>Intentos: {selectedItem.technical_details.retry_count} / {selectedItem.technical_details.max_retries}</div>
                    <div>Próxima verificación: {fmtDate(selectedItem.technical_details.next_retry_at)}</div>
                    {selectedItem.technical_details.last_error_message && (
                      <div className="text-rose-700">{selectedItem.technical_details.last_error_message}</div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="rounded-xl border border-[#D9ECFA] px-4 py-2 text-xs font-semibold text-[#39566F]"
              >
                Cerrar
              </button>
              {selectedItem.can_cancel && (
                <button
                  type="button"
                  onClick={() => itemActionMutation.mutate({ id: selectedItem.id, action: "cancel" })}
                  disabled={itemActionMutation.isPending}
                  className="rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  Cancelar pendiente
                </button>
              )}
              {selectedItem.commercial_status !== "regularized" && (
                <button
                  type="button"
                  onClick={() => itemActionMutation.mutate({ id: selectedItem.id, action: "reconcile" })}
                  disabled={itemActionMutation.isPending}
                  className="rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E5DA3]"
                >
                  Consultar estado
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Incidents History Modal (Advanced Options) */}
      <Modal
        open={incidentsModalOpen}
        onClose={() => setIncidentsModalOpen(false)}
        title="Historial de eventos del servicio"
        size="md"
      >
        <div className="space-y-3 text-xs">
          {(data?.incidents || []).length === 0 ? (
            <div className="rounded-xl bg-[#F8FCFF] p-6 text-center text-[#5B7690]">
              No se han registrado incidencias recientes.
            </div>
          ) : (
            (data?.incidents || []).map((inc) => (
              <div key={inc.id} className="rounded-xl border border-[#E2EFFA] p-3">
                <div className="flex items-center justify-between font-semibold text-[#0F2942]">
                  <span>{inc.title}</span>
                  <span>{inc.status_label}</span>
                </div>
                <div className="mt-1 text-[#526E85]">{inc.reason}</div>
                <div className="mt-1 text-[#6C8398]">Inicio: {fmtDate(inc.started_at)}</div>
              </div>
            ))
          )}
        </div>
      </Modal>

      {/* Register Prior Contingency Document Modal (Advanced Options) */}
      <Modal
        open={paperModalOpen}
        onClose={() => setPaperModalOpen(false)}
        title="Registrar documento previamente expedido"
        size="md"
      >
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Prefijo</label>
              <input
                value={paperPrefix}
                onChange={(e) => setPaperPrefix(e.target.value)}
                className="w-full rounded-xl border border-[#D6E6F5] px-3 py-2 text-sm text-[#102F4B]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Número *</label>
              <input
                value={paperNumber}
                onChange={(e) => setPaperNumber(e.target.value)}
                placeholder="0001"
                className="w-full rounded-xl border border-[#D6E6F5] px-3 py-2 text-sm text-[#102F4B]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Cliente *</label>
              <input
                value={paperCustomerName}
                onChange={(e) => setPaperCustomerName(e.target.value)}
                className="w-full rounded-xl border border-[#D6E6F5] px-3 py-2 text-sm text-[#102F4B]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">NIT / Cédula</label>
              <input
                value={paperCustomerDoc}
                onChange={(e) => setPaperCustomerDoc(e.target.value)}
                className="w-full rounded-xl border border-[#D6E6F5] px-3 py-2 text-sm text-[#102F4B]"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Subtotal</label>
              <input
                type="number"
                value={paperSubtotal}
                onChange={(e) => setPaperSubtotal(e.target.value)}
                className="w-full rounded-xl border border-[#D6E6F5] px-3 py-2 text-sm text-[#102F4B]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Impuestos</label>
              <input
                type="number"
                value={paperTax}
                onChange={(e) => setPaperTax(e.target.value)}
                className="w-full rounded-xl border border-[#D6E6F5] px-3 py-2 text-sm text-[#102F4B]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Total</label>
              <input
                type="number"
                value={paperTotal}
                onChange={(e) => setPaperTotal(e.target.value)}
                className="w-full rounded-xl border border-[#D6E6F5] px-3 py-2 text-sm text-[#102F4B]"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#39566F]">Motivo *</label>
            <input
              value={paperReason}
              onChange={(e) => setPaperReason(e.target.value)}
              className="w-full rounded-xl border border-[#D6E6F5] px-3 py-2 text-sm text-[#102F4B]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPaperModalOpen(false)}
              className="rounded-xl border border-[#D6E6F5] px-4 py-2 text-xs font-semibold text-[#39566F]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => createPaperMutation.mutate()}
              disabled={!paperNumber.trim() || !paperCustomerName.trim() || createPaperMutation.isPending}
              className="rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E5DA3] disabled:opacity-50"
            >
              Guardar registro
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
