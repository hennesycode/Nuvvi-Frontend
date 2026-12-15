import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useOutletContext } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Eye,
  FileText,
  Loader2,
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
  state: "done" | "failed" | "current" | "pending";
  timestamp: string | null;
}

interface ResolutionAction {
  id: string;
  label: string;
  variant: "primary" | "secondary";
  target_route?: string;
}

interface DiagnosticCheck {
  check: string;
  result: string;
  ok: boolean;
}

interface LastDiagnostic {
  diagnosed_at: string;
  problem_code: string;
  problem_title: string;
  responsible_label: string;
  recommended_action_label: string;
  checks_performed: DiagnosticCheck[];
  outcome_message: string;
  found_new_info: boolean;
}

interface ReviewRequestSummary {
  id: string;
  reference: string;
  status: string;
  status_label: string;
  priority: string;
  assigned_to_name: string | null;
  resolution_notes: string;
  created_at: string | null;
}

interface DiagnosisData {
  problem_code: string;
  problem_title: string;
  explanation: string;
  severity: "info" | "warning" | "error";
  can_auto_resolve: boolean;
  responsible: "nuvvi" | "user" | "admin" | "support";
  responsible_label: string;
  recommended_action: ResolutionAction;
  allowed_actions: ResolutionAction[];
  resolution_status: string;
  next_check_at: string | null;
  document_saved: boolean;
  document_issued: boolean;
  review_request?: ReviewRequestSummary | null;
  last_diagnostic?: LastDiagnostic | null;
}

interface TechnicalDetails {
  error_code: string;
  error_message: string;
  attempt_id: string | null;
  attempt_status: string | null;
  remote_uuid: string;
  transmission_attempts: number;
  max_transmission_attempts: number;
  reconciliation_checks: number;
  diagnostic_runs: number;
  next_retry_at: string | null;
  queue_status: string;
  resolution_history: { at: string; action: string; outcome: string; detail: string }[];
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
  diagnosis?: DiagnosisData;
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

const RESPONSIBLE_BADGE: Record<string, string> = {
  nuvvi: "bg-sky-50 text-sky-700 border-sky-200",
  user: "bg-amber-50 text-amber-800 border-amber-200",
  admin: "bg-purple-50 text-purple-700 border-purple-200",
  support: "bg-slate-100 text-slate-700 border-slate-200",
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

function fmtMoney(val: string | number | null | undefined) {
  const num = Number(val || 0);
  return `$${num.toLocaleString("es-CO")}`;
}

export function ContingenciesPage() {
  const navigate = useNavigate();
  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const active_company = portal?.active_company;
  const companyId = active_company?.id;
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<TabKey>("todos");
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<QueueItem | null>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ tone: "success" | "info" | "warning"; text: string } | null>(null);
  const [showTechDetails, setShowTechDetails] = useState(false);
  const [showReviewPanel, setShowReviewPanel] = useState(false);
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
    mutationFn: async ({ id, action }: { id: string; action: string }) => {
      setPendingAction(action);
      const res = await apiClient.post(
        `/invoicing/contingency/queue/${id}/action/`,
        { action },
        { params: { company_id: companyId } }
      );
      return res.data as {
        result?: { status?: string; detail?: string; reference?: string };
        item?: QueueItem;
      };
    },
    onSuccess: (res, vars) => {
      const detailText = res.result?.detail || `Estado actualizado: ${res.item?.commercial_status_label || "listo"}`;
      if (res.result?.status === "blocked") {
        toast.warning(detailText);
        setActionFeedback({ tone: "warning", text: detailText });
      } else if (res.result?.status === "created" || res.result?.status === "already_exists") {
        toast.success(detailText);
        setActionFeedback({ tone: "success", text: detailText });
        setShowReviewPanel(true);
      } else {
        toast.success(detailText);
        setActionFeedback({ tone: "info", text: detailText });
      }
      if (res.item) {
        setSelectedItem(res.item);
      }
      if (vars.action === "cancel") {
        setSelectedItem(null);
      }
      invalidateAll();
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.detail || "No se pudo completar la acción solicitada.";
      toast.error(msg);
      setActionFeedback({ tone: "warning", text: msg });
    },
    onSettled: () => setPendingAction(null),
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

  const openDetailModal = (item: QueueItem) => {
    setShowTechDetails(false);
    setShowReviewPanel(Boolean(item.diagnosis?.review_request));
    setActionFeedback(null);
    setSelectedItem(item);
  };

  const handleResolutionAction = (item: QueueItem, act: ResolutionAction) => {
    if (act.id === "view_review_request") {
      openDetailModal(item);
      setShowReviewPanel(true);
      return;
    }
    if (act.target_route) {
      setSelectedItem(null);
      navigate(act.target_route);
      return;
    }
    if (selectedItem?.id !== item.id) {
      openDetailModal(item);
    }
    itemActionMutation.mutate({ id: item.id, action: act.id });
  };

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
        item.document_kind_label.toLowerCase().includes(q) ||
        (item.diagnosis?.problem_title || "").toLowerCase().includes(q)
      );
    });
  }, [data?.queue_items, tab, search]);

  const overallKey = data?.health?.overall_status || "operational";
  const overallInfo = OVERALL_LABEL[overallKey] || OVERALL_LABEL.operational;
  const paused = Boolean(data?.config?.queue_paused);

  const exportCsv = () => {
    const rows = [
      ["Documento", "Tipo", "Cliente", "Fecha", "Total", "Estado", "Problema", "Responsable"],
      ...filteredItems.map((i) => [
        i.document_number,
        i.document_kind_label,
        i.customer_name,
        fmtDate(i.created_at),
        i.total,
        i.commercial_status_label,
        i.diagnosis?.problem_title || "",
        i.diagnosis?.responsible_label || "",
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
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2EFFA] bg-white p-4 sm:p-5 shadow-sm">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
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
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#D9ECFA] bg-white px-3.5 py-2 text-xs font-semibold text-[#102F4B] hover:bg-[#F8FCFF]"
          >
            <RefreshCw size={14} className={isFetching ? "animate-spin" : ""} />
            Verificar estado
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Opciones avanzadas"
            title="Opciones avanzadas"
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
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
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
              className={`whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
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

      {/* Content: Desktop/Tablet Table + Mobile Cards */}
      {isLoading ? (
        <div className="rounded-2xl border border-[#E2EFFA] bg-white p-10 text-center text-sm text-[#5B7690]">
          Cargando seguimiento de documentos...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D6E6F5] bg-[#F8FCFF] p-10 text-center text-sm text-[#5B7690]">
          No hay documentos en esta vista. Cuando ocurra una demora o contingencia, NUVVI los gestionará automáticamente aquí.
        </div>
      ) : (
        <>
          {/* Desktop Responsive Table (>= 1280px so sidebar + table never clip) */}
          <div className="hidden xl:block overflow-x-auto rounded-2xl border border-[#E2EFFA] bg-white">
            <table className="w-full divide-y divide-[#EEF6FC] text-sm">
              <thead className="bg-[#F8FCFF] text-left text-xs font-semibold uppercase tracking-wider text-[#5B7690]">
                <tr>
                  <th className="px-4 py-3">Documento</th>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3 whitespace-nowrap">Total</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">Diagnóstico</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF6FC]">
                {filteredItems.map((item) => {
                  const diag = item.diagnosis;
                  const recAct = diag?.recommended_action;
                  return (
                    <tr key={item.id} className="hover:bg-[#F8FCFF]/70">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-[#0F2942]">
                          {item.has_fiscal_number ? item.document_number : "Pendiente"}
                        </div>
                        <div className="text-xs text-[#6C8398]">{item.document_kind_label}</div>
                      </td>
                      <td className="px-4 py-3 text-[#2B465E]">
                        <div className="max-w-[190px] truncate font-medium">{item.customer_name || "—"}</div>
                        <div className="text-xs text-[#6C8398] whitespace-nowrap">{fmtDate(item.created_at)}</div>
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#0F2942] whitespace-nowrap">
                        {fmtMoney(item.total)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            COMMERCIAL_BADGE[item.commercial_status] || COMMERCIAL_BADGE.pending_emission
                          }`}
                        >
                          {item.commercial_status_label || "Pendiente"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {diag ? (
                          <div className="space-y-1">
                            <div className="text-xs font-semibold text-[#102F4B]">{diag.problem_title}</div>
                            <span
                              className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                RESPONSIBLE_BADGE[diag.responsible] || RESPONSIBLE_BADGE.nuvvi
                              }`}
                            >
                              {diag.responsible_label}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-[#6C8398]">En seguimiento</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {recAct && item.commercial_status !== "regularized" && (
                            <button
                              type="button"
                              onClick={() => handleResolutionAction(item, recAct)}
                              disabled={itemActionMutation.isPending}
                              className="whitespace-nowrap rounded-xl bg-[#246FC1] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E5DA3] disabled:opacity-50"
                            >
                              {recAct.label}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openDetailModal(item)}
                            title="Ver detalle"
                            aria-label={`Ver detalle de ${item.document_number}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#D9ECFA] bg-white text-[#102F4B] hover:bg-[#F4F9FF]"
                          >
                            <Eye size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Tablet & Mobile Card Layout (< 1280px) */}
          <div className="grid gap-3 sm:grid-cols-2 xl:hidden">
            {filteredItems.map((item) => {
              const diag = item.diagnosis;
              const recAct = diag?.recommended_action;
              return (
                <div key={item.id} className="rounded-2xl border border-[#E2EFFA] bg-white p-4 space-y-3 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-[#0F2942]">
                        {item.has_fiscal_number ? item.document_number : "Pendiente"}
                      </div>
                      <div className="text-xs text-[#6C8398]">{item.document_kind_label}</div>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        COMMERCIAL_BADGE[item.commercial_status] || COMMERCIAL_BADGE.pending_emission
                      }`}
                    >
                      {item.commercial_status_label || "Pendiente"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-[#2B465E]">{item.customer_name || "—"}</span>
                    <span className="shrink-0 font-bold text-[#0F2942] whitespace-nowrap">{fmtMoney(item.total)}</span>
                  </div>
                  <div className="text-xs text-[#6C8398]">{fmtDate(item.created_at)}</div>

                  {diag && (
                    <div className="rounded-xl bg-[#F8FCFF] p-2.5 space-y-1">
                      <div className="text-xs font-semibold text-[#102F4B]">{diag.problem_title}</div>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          RESPONSIBLE_BADGE[diag.responsible] || RESPONSIBLE_BADGE.nuvvi
                        }`}
                      >
                        {diag.responsible_label}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1">
                    {recAct && item.commercial_status !== "regularized" ? (
                      <button
                        type="button"
                        onClick={() => handleResolutionAction(item, recAct)}
                        disabled={itemActionMutation.isPending}
                        className="flex-1 whitespace-nowrap rounded-xl bg-[#246FC1] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1E5DA3] disabled:opacity-50"
                      >
                        {recAct.label}
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={() => openDetailModal(item)}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-xs font-semibold text-[#102F4B] hover:bg-[#F4F9FF]"
                    >
                      <Eye size={14} />
                      Ver detalle
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Smart Resolution Detail Modal with Fixed Footer via Modal prop */}
      <Modal
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title="Detalle del documento"
        size="md"
        footer={
          selectedItem ? (
            <div className="flex flex-wrap justify-end gap-2">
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
              {selectedItem.commercial_status !== "regularized" &&
                selectedItem.diagnosis?.recommended_action && (
                  <button
                    type="button"
                    onClick={() =>
                      handleResolutionAction(selectedItem, selectedItem.diagnosis!.recommended_action)
                    }
                    disabled={itemActionMutation.isPending}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#246FC1] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E5DA3] disabled:opacity-50"
                  >
                    {pendingAction === selectedItem.diagnosis.recommended_action.id && (
                      <Loader2 size={13} className="animate-spin" />
                    )}
                    {pendingAction === "request_support"
                      ? "Enviando solicitud..."
                      : selectedItem.diagnosis.recommended_action.label}
                  </button>
                )}
            </div>
          ) : undefined
        }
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
                  {selectedItem.commercial_status_label || "Pendiente"}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#F8FCFF] p-3.5 text-xs">
                <div>
                  <div className="text-[#6C8398]">Cliente</div>
                  <div className="mt-0.5 font-semibold text-[#0F2942]">{selectedItem.customer_name || "—"}</div>
                </div>
                <div>
                  <div className="text-[#6C8398]">Total</div>
                  <div className="mt-0.5 font-semibold text-[#0F2942] whitespace-nowrap">{fmtMoney(selectedItem.total)}</div>
                </div>
                <div>
                  <div className="text-[#6C8398]">Fecha</div>
                  <div className="mt-0.5 font-semibold text-[#0F2942]">{fmtDate(selectedItem.created_at)}</div>
                </div>
              </div>

              {/* Visible Action Feedback Banner */}
              {actionFeedback && (
                <div
                  className={`rounded-xl border p-3 text-xs font-medium ${
                    actionFeedback.tone === "success"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : actionFeedback.tone === "warning"
                        ? "border-amber-200 bg-amber-50 text-amber-900"
                        : "border-sky-200 bg-sky-50 text-sky-900"
                  }`}
                >
                  {actionFeedback.text}
                </div>
              )}

              {/* Highlighted Problem Diagnosis Card */}
              {selectedItem.diagnosis ? (
                <div
                  className={`rounded-2xl border p-4 space-y-2.5 ${
                    selectedItem.diagnosis.severity === "error"
                      ? "border-rose-200 bg-rose-50/70"
                      : selectedItem.diagnosis.severity === "warning"
                        ? "border-amber-200 bg-amber-50/70"
                        : "border-[#CFE2F7] bg-[#F4F9FF]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#0F2942]">
                      <AlertTriangle size={15} className="text-amber-600 shrink-0" />
                      <span>{selectedItem.diagnosis.problem_title}</span>
                    </div>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                        RESPONSIBLE_BADGE[selectedItem.diagnosis.responsible] || RESPONSIBLE_BADGE.nuvvi
                      }`}
                    >
                      {selectedItem.diagnosis.responsible_label}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#2B465E]">{selectedItem.diagnosis.explanation}</p>

                  {/* Visible Diagnostic Results Block */}
                  {selectedItem.diagnosis.last_diagnostic && (
                    <div className="rounded-xl border border-black/5 bg-white/90 p-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#39566F]">
                        <span>Resultado del diagnóstico</span>
                        <span className="font-normal text-[#6C8398]">
                          {fmtDate(selectedItem.diagnosis.last_diagnostic.diagnosed_at)}
                        </span>
                      </div>
                      <div className="space-y-1">
                        {selectedItem.diagnosis.last_diagnostic.checks_performed.map((c, idx) => (
                          <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-[#2B465E]">
                              {c.ok ? "✓" : "!"} {c.check}
                            </span>
                            <span className={c.ok ? "font-semibold text-emerald-700" : "font-semibold text-rose-700"}>
                              {c.result}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="border-t border-[#EEF6FC] pt-1.5 text-[11px] font-medium text-[#102F4B]">
                        {selectedItem.diagnosis.last_diagnostic.outcome_message}
                      </div>
                    </div>
                  )}

                  {/* Active Review Request Card */}
                  {selectedItem.diagnosis.review_request && showReviewPanel && (
                    <div className="rounded-xl border border-[#C5DAF7] bg-white p-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between font-bold text-[#0F2942]">
                        <span>Solicitud {selectedItem.diagnosis.review_request.reference}</span>
                        <span className="rounded-full bg-[#E8F0FE] px-2 py-0.5 text-[11px] text-[#246FC1]">
                          {selectedItem.diagnosis.review_request.status_label}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#526E85]">
                        Responsable asignado: {selectedItem.diagnosis.review_request.assigned_to_name || "Pendiente de asignación"}
                      </div>
                      {selectedItem.diagnosis.review_request.resolution_notes && (
                        <div className="rounded-lg bg-[#F8FCFF] p-2 text-[11px] text-[#102F4B]">
                          {selectedItem.diagnosis.review_request.resolution_notes}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {selectedItem.diagnosis.allowed_actions
                      .filter((a) => a.id === "run_diagnostic")
                      .map((act) => (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() => handleResolutionAction(selectedItem, act)}
                          disabled={itemActionMutation.isPending}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 py-1.5 text-xs font-semibold text-[#102F4B] hover:bg-[#F8FCFF] disabled:opacity-50"
                        >
                          {pendingAction === "run_diagnostic" && <Loader2 size={12} className="animate-spin" />}
                          {pendingAction === "run_diagnostic" ? "Analizando documento..." : act.label}
                        </button>
                      ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-[#CFE2F7] bg-[#F4F9FF] p-3 text-xs text-[#102F4B]">
                  {selectedItem.commercial_explanation}
                </div>
              )}

              {/* Factual Document Timeline */}
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#6C8398]">Estado del documento</div>
                <div className="space-y-2">
                  {(selectedItem.timeline || []).map((step) => (
                    <div key={step.key} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        {step.state === "done" ? (
                          <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                        ) : step.state === "failed" ? (
                          <AlertTriangle size={14} className="text-rose-600 shrink-0" />
                        ) : step.state === "current" ? (
                          <span className="h-2.5 w-2.5 rounded-full bg-[#246FC1] shrink-0" />
                        ) : (
                          <span className="h-2.5 w-2.5 rounded-full border border-[#B8CCE0] shrink-0" />
                        )}
                        <span
                          className={
                            step.state === "failed"
                              ? "font-semibold text-rose-700"
                              : step.state === "done" || step.state === "current"
                                ? "font-semibold text-[#0F2942]"
                                : "text-[#6C8398]"
                          }
                        >
                          {step.label}
                        </span>
                      </div>
                      <span className="text-[#6C8398]">{fmtDate(step.timestamp)}</span>
                    </div>
                  ))}
                </div>
                {selectedItem.last_checked_at && (
                  <div className="mt-2 text-[11px] text-[#6C8398]">
                    Última verificación: {fmtDate(selectedItem.last_checked_at)}
                  </div>
                )}
              </div>

              {/* Admin-only Technical Diagnosis Accordion (collapsed by default) */}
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
                      <div>
                        Intentos de transmisión: {selectedItem.technical_details.transmission_attempts} /{" "}
                        {selectedItem.technical_details.max_transmission_attempts}
                      </div>
                      <div>Consultas de conciliación: {selectedItem.technical_details.reconciliation_checks}</div>
                      <div>Diagnósticos ejecutados: {selectedItem.technical_details.diagnostic_runs}</div>
                      <div>Intento asociado: {selectedItem.technical_details.attempt_id || "Sin registro"}</div>
                      {selectedItem.technical_details.remote_uuid && (
                        <div>ID remoto: {selectedItem.technical_details.remote_uuid}</div>
                      )}
                      <div>Próxima verificación: {fmtDate(selectedItem.technical_details.next_retry_at)}</div>
                      {selectedItem.technical_details.error_message && (
                        <div className="text-rose-700">{selectedItem.technical_details.error_message}</div>
                      )}
                    </div>
                  )}
                </div>
              )}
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
        <div className="max-h-[60dvh] overflow-y-auto space-y-3 text-xs">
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
