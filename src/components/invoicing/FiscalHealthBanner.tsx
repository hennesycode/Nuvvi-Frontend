import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Clock, RefreshCw, ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";
import apiClient from "@/api/client";

interface ContingencyOverviewLite {
  health: {
    overall_status: string;
  };
  kpis: {
    pending_count: number;
    processing_count?: number;
    attention_count: number;
  };
}

export function FiscalHealthBanner({ companyId }: { companyId?: string }) {
  const { data } = useQuery({
    queryKey: ["contingency-overview-banner", companyId],
    queryFn: async () => {
      const res = await apiClient.get<ContingencyOverviewLite>("/invoicing/contingency/overview/", {
        params: companyId ? { company_id: companyId } : undefined,
      });
      return res.data;
    },
    enabled: Boolean(companyId),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  if (!data) return null;

  const status = data.health?.overall_status || "operational";
  const pending = (data.kpis?.pending_count || 0) + (data.kpis?.processing_count || 0);
  const attention = data.kpis?.attention_count || 0;

  if (status === "operational" && pending === 0 && attention === 0) {
    return null;
  }

  const isOutage = status === "outage";
  const isRecovering = status === "recovering";
  const isDegraded = status === "degraded" || status === "unstable";

  const tone = isOutage
    ? "border-orange-200 bg-orange-50/90 text-orange-950"
    : isRecovering
      ? "border-sky-200 bg-sky-50/90 text-sky-900"
      : isDegraded || attention > 0
        ? "border-amber-200 bg-amber-50/90 text-amber-900"
        : "border-[#CFE2F7] bg-[#F4F9FF] text-[#102F4B]";

  const Icon = isOutage
    ? ShieldAlert
    : isRecovering
      ? RefreshCw
      : isDegraded || attention > 0
        ? AlertTriangle
        : pending > 0
          ? Clock
          : CheckCircle2;

  const headline = isOutage
    ? "Modo contingencia activo. Puedes continuar facturando; NUVVI transmitirá automáticamente al restablecerse el servicio."
    : isRecovering
      ? "Servicio de facturación restablecido. Estamos procesando automáticamente tus documentos pendientes."
      : isDegraded
        ? "La facturación electrónica presenta demoras. Tus operaciones se conservan de forma segura."
        : attention > 0
          ? `${attention} documento(s) requieren atención.`
          : `${pending} documento(s) en gestión automática.`;

  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${tone}`}>
      <div className="flex items-center gap-2.5">
        <Icon size={18} className="shrink-0" />
        <span className="font-medium">{headline}</span>
      </div>
      <Link
        to="/app/facturacion/contingencias"
        className="inline-flex items-center gap-1.5 rounded-xl bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#102F4B] shadow-sm ring-1 ring-black/5 hover:bg-white"
      >
        Ver seguimiento
      </Link>
    </div>
  );
}
