import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { formatMoneyCOP } from "@/pages/portal/billing/money";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { posApi } from "@/services/posApi";

const PERIODS = [
  { value: "today", label: "Hoy" },
  { value: "yesterday", label: "Ayer" },
  { value: "week", label: "Semana" },
  { value: "month", label: "Mes" },
  { value: "custom", label: "Personalizado" },
] as const;

export default function PosReportsPage() {
  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const companyId = portal?.active_company?.id || "";
  const queryClient = useQueryClient();

  const [period, setPeriod] = useState<(typeof PERIODS)[number]["value"]>("today");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [establishmentId, setEstablishmentId] = useState("");
  const [registerId, setRegisterId] = useState("");
  const [documentMode, setDocumentMode] = useState("");
  const [fiscalStatus, setFiscalStatus] = useState("");
  const [exporting, setExporting] = useState<string | null>(null);
  const [recoveringId, setRecoveringId] = useState<string | null>(null);

  const filterParams = {
    period,
    date_from: period === "custom" ? dateFrom || undefined : undefined,
    date_to: period === "custom" ? dateTo || undefined : undefined,
    establishment_id: establishmentId || undefined,
    register_id: registerId || undefined,
    document_mode: documentMode || undefined,
    fiscal_status: fiscalStatus || undefined,
  };

  const estQuery = useQuery({
    queryKey: ["pos-establishments", companyId],
    enabled: Boolean(companyId),
    queryFn: () => posApi.listEstablishments(companyId),
  });
  const regQuery = useQuery({
    queryKey: ["pos-registers", companyId],
    enabled: Boolean(companyId),
    queryFn: () => posApi.listRegisters(companyId),
  });
  const reportQuery = useQuery({
    queryKey: ["pos-reports", companyId, filterParams],
    enabled: Boolean(companyId),
    queryFn: () => posApi.getReports(companyId, filterParams),
  });
  const recoveryQuery = useQuery({
    queryKey: ["pos-smart-recovery", companyId],
    enabled: Boolean(companyId),
    queryFn: () => posApi.getSmartRecovery(companyId),
  });

  const handleExport = async (fmt: "csv" | "xlsx" | "pdf") => {
    setExporting(fmt);
    try {
      const blob = await posApi.exportReportsBlob(companyId, filterParams, fmt);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `reporte_pos.${fmt}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      inventoryToast.error("No se pudo exportar el reporte o no tienes permisos suficientes.");
    } finally {
      setExporting(null);
    }
  };

  const handleRecoverIssue = async (entityType: "pos_sale" | "pos_return", entityId: string) => {
    setRecoveringId(entityId);
    try {
      if (entityType === "pos_sale") {
        await posApi.recoverSaleFiscal(companyId, entityId);
      } else {
        await posApi.recoverReturnFiscal(companyId, entityId);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["pos-smart-recovery", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["pos-reports", companyId] }),
      ]);
      inventoryToast.success("Conciliación ejecutada.");
    } catch {
      inventoryToast.error("No se pudo conciliar la operación.");
    } finally {
      setRecoveringId(null);
    }
  };

  const rep = reportQuery.data;
  const k = rep?.kpis;
  const sr = recoveryQuery.data;

  return (
    <div className="space-y-5">
      {/* Header + Exportaciones */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-extrabold text-[#102F4B]">
            <BarChart3 size={22} className="text-[#1D74C5]" /> Reportes POS y Supervisión
          </h1>
          <p className="text-xs text-[#64748B]">
            Indicadores comerciales, financieros, control de caja y estado fiscal (zona horaria America/Bogota).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => handleExport("xlsx")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE6F0] bg-white px-3 py-2 text-xs font-bold text-[#13795B] hover:bg-[#F2FBF8]"
          >
            <FileSpreadsheet size={14} /> {exporting === "xlsx" ? "Exportando..." : "Excel"}
          </button>
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => handleExport("csv")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE6F0] bg-white px-3 py-2 text-xs font-bold text-[#102F4B] hover:bg-[#F8FBFE]"
          >
            <Download size={14} /> CSV
          </button>
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => handleExport("pdf")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#102F4B] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#19456E]"
          >
            <FileText size={14} /> PDF
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="space-y-3 rounded-2xl border border-[#DCE6F0] bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => setPeriod(p.value)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                period === p.value ? "bg-[#1D74C5] text-white" : "bg-[#F8FBFE] text-[#4E647B] hover:bg-[#EFF6FC]"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {period === "custom" && (
            <>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="rounded-xl border border-[#D4DFEA] px-3 py-2 text-xs text-[#102F4B]"
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="rounded-xl border border-[#D4DFEA] px-3 py-2 text-xs text-[#102F4B]"
              />
            </>
          )}
          <select
            value={establishmentId}
            onChange={(e) => setEstablishmentId(e.target.value)}
            className="rounded-xl border border-[#D4DFEA] bg-white px-3 py-2 text-xs text-[#102F4B]"
          >
            <option value="">Todos los establecimientos</option>
            {(estQuery.data || []).map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
          <select
            value={registerId}
            onChange={(e) => setRegisterId(e.target.value)}
            className="rounded-xl border border-[#D4DFEA] bg-white px-3 py-2 text-xs text-[#102F4B]"
          >
            <option value="">Todas las cajas</option>
            {(regQuery.data || []).map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <select
            value={documentMode}
            onChange={(e) => setDocumentMode(e.target.value)}
            className="rounded-xl border border-[#D4DFEA] bg-white px-3 py-2 text-xs text-[#102F4B]"
          >
            <option value="">Todos los documentos</option>
            <option value="pos_equivalent">POS electrónico (20)</option>
            <option value="fev">Factura electrónica (FEV)</option>
          </select>
          <select
            value={fiscalStatus}
            onChange={(e) => setFiscalStatus(e.target.value)}
            className="rounded-xl border border-[#D4DFEA] bg-white px-3 py-2 text-xs text-[#102F4B]"
          >
            <option value="">Todos los estados fiscales</option>
            <option value="accepted">Aceptada</option>
            <option value="processing">Procesando</option>
            <option value="uncertain">Incierta</option>
            <option value="rejected">Rechazada</option>
          </select>
        </div>
      </div>

      {/* KPIs principales separados (Comerciales / Financieros / Fiscales) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Ventas brutas", val: formatMoneyCOP(k?.gross_sales || 0), sub: `${k?.sales_count || 0} venta(s)` },
          { label: "Descuentos", val: formatMoneyCOP(k?.discounts_total || 0), sub: "Aplicados en POS" },
          { label: "Devoluciones", val: formatMoneyCOP(k?.returns_total || 0), sub: "Notas crédito del periodo" },
          { label: "Ventas netas", val: formatMoneyCOP(k?.net_sales || 0), sub: "Brutas menos devoluciones", accent: "text-[#1D74C5]" },
          { label: "Total cobrado", val: formatMoneyCOP(k?.collected_total || 0), sub: "Pagos registrados" },
          { label: "Efectivo neto recibido", val: formatMoneyCOP(k?.cash_collected_net || 0), sub: "Descontando cambio", accent: "text-[#13795B]" },
          { label: "Ticket promedio", val: formatMoneyCOP(k?.average_ticket || 0), sub: "Por venta confirmada" },
          {
            label: "Docs. pendientes",
            val: String(k?.pending_fiscal_docs || 0),
            sub: "Sin resultado definitivo",
            accent: Number(k?.pending_fiscal_docs || 0) > 0 ? "text-[#B45309]" : "text-[#13795B]",
          },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-[#DCE6F0] bg-white p-4">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">{card.label}</p>
            <p className={`mt-1 text-xl font-black ${card.accent || "text-[#102F4B]"}`}>{card.val}</p>
            <p className="mt-0.5 text-[11px] text-[#64748B]">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Medios de pago, Control de caja y Estado fiscal */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-[#DCE6F0] bg-white p-4">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#102F4B]">
            <Wallet size={16} className="text-[#1D74C5]" /> Medios de pago
          </h2>
          <div className="space-y-2 text-xs">
            {(rep?.by_payment_method || []).length === 0 ? (
              <p className="text-[#64748B]">Sin pagos registrados en el periodo.</p>
            ) : (
              (rep?.by_payment_method || []).map((pm) => (
                <div key={pm.name} className="flex items-center justify-between border-b border-[#F1F5F9] pb-1.5 last:border-0">
                  <span className="font-semibold text-[#102F4B]">
                    {pm.name} <span className="text-[11px] text-[#64748B]">({pm.count})</span>
                  </span>
                  <span className="font-bold text-[#102F4B]">{formatMoneyCOP(pm.total)}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#DCE6F0] bg-white p-4">
          <h2 className="mb-3 text-sm font-extrabold text-[#102F4B]">Control de caja</h2>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[#64748B]">Turnos abiertos</span>
              <span className="font-bold text-[#102F4B]">{rep?.cash_control.open_shifts || 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Turnos cerrados</span>
              <span className="font-bold text-[#102F4B]">{rep?.cash_control.closed_shifts || 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Faltantes acumulados</span>
              <span className="font-bold text-[#C8374B]">{formatMoneyCOP(rep?.cash_control.shortages_total || 0)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Sobrantes acumulados</span>
              <span className="font-bold text-[#13795B]">{formatMoneyCOP(rep?.cash_control.overages_total || 0)}</span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#DCE6F0] bg-white p-4">
          <h2 className="mb-3 text-sm font-extrabold text-[#102F4B]">Estado fiscal POS</h2>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[#64748B]">POS aceptados (Tipo 20)</span>
              <span className="font-bold text-[#13795B]">{rep?.fiscal_summary.pos_accepted || 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">FEV desde POS aceptadas</span>
              <span className="font-bold text-[#13795B]">{rep?.fiscal_summary.fev_accepted || 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Notas de ajuste aceptadas</span>
              <span className="font-bold text-[#13795B]">{rep?.fiscal_summary.notes_accepted || 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Rechazados</span>
              <span className="font-bold text-[#C8374B]">{rep?.fiscal_summary.rejected || 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Pendientes / en conciliación</span>
              <span className="font-bold text-[#B45309]">{rep?.fiscal_summary.pending_or_uncertain || 0}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Top productos + Por cajero / caja */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#DCE6F0] bg-white p-4">
          <h2 className="mb-3 text-sm font-extrabold text-[#102F4B]">Productos más vendidos</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FBFE] text-[11px] font-bold uppercase text-[#64748B]">
                <tr>
                  <th className="px-2.5 py-2">Producto</th>
                  <th className="px-2.5 py-2 text-right">Cant.</th>
                  <th className="px-2.5 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF3F8]">
                {(rep?.top_products || []).length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-2.5 py-6 text-center text-[#64748B]">
                      Sin productos vendidos en este rango.
                    </td>
                  </tr>
                ) : (
                  (rep?.top_products || []).map((p) => (
                    <tr key={`${p.product_name}-${p.variant_sku}`}>
                      <td className="px-2.5 py-2 font-semibold text-[#102F4B]">{p.product_name}</td>
                      <td className="px-2.5 py-2 text-right">{Number(p.quantity)}</td>
                      <td className="px-2.5 py-2 text-right font-bold text-[#102F4B]">{formatMoneyCOP(p.total)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-[#DCE6F0] bg-white p-4">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#102F4B]">
            <ShieldAlert size={16} className="text-[#1D74C5]" /> NUVVI Smart Recovery POS
          </h2>
          {sr && sr.issues.length === 0 ? (
            <div className="flex items-center gap-2 rounded-xl border border-[#BCE2D5] bg-[#F2FBF8] p-3 text-xs text-[#13795B]">
              <CheckCircle2 size={16} /> Todas las operaciones POS están conciliadas y al día.
            </div>
          ) : (
            <div className="space-y-2 text-xs">
              {(sr?.issues || []).map((iss) => (
                <div key={iss.entity_id} className="flex items-center justify-between gap-2 rounded-xl border border-[#F2D091] bg-[#FFFBEB] p-2.5">
                  <div>
                    <p className="font-bold text-[#102F4B]">
                      {iss.reference} · <span className="uppercase">{iss.fiscal_status}</span>
                    </p>
                    <p className="text-[11px] text-[#4E647B]">{iss.cause}</p>
                    <p className="text-[10px] text-[#9A6700]">Responsable: {iss.responsible}</p>
                  </div>
                  <button
                    type="button"
                    disabled={recoveringId === iss.entity_id}
                    onClick={() => handleRecoverIssue(iss.entity_type, iss.entity_id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#102F4B] px-2.5 py-1.5 text-[11px] font-bold text-white"
                  >
                    <RefreshCw size={12} className={recoveringId === iss.entity_id ? "animate-spin" : ""} /> Conciliar
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
