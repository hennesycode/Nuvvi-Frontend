import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Building2,
  CheckCircle2,
  Clock,
  DollarSign,
  Eye,
  FileText,
  Lock,
  Monitor,
  Pencil,
  Plus,
  Printer,
  Settings,
  Store,
  Unlock,
  Users,
} from "lucide-react";
import apiClient from "@/api/client";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { PosArqueoCloseModal } from "@/components/pos/PosArqueoCloseModal";
import { Modal } from "@/components/ui/Modal";
import { formatMoneyCOP } from "@/pages/portal/billing/money";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { posApi, type PosShift } from "@/services/posApi";

type SetupTab = "shifts" | "history" | "movements" | "registers" | "establishments";

type ShiftDetailData = {
  shift_id: string;
  shift_number: string;
  status: string;
  register_name: string;
  establishment_name: string;
  cashier_email: string;
  opened_at: string;
  closed_at: string | null;
  blind_mode: boolean;
  reconciliation: {
    blind_mode?: boolean;
    opening_cash_amount?: string;
    cash_sales_net?: string;
    reconstructed_expected_cash?: string;
  };
  payments_by_method: Array<{ name: string; category: string; total: string; count: number }>;
  sales: Array<{ id: string; sale_number: string; total: string }>;
  cash_movements: Array<{
    id: string;
    movement_type: string;
    movement_type_label: string;
    amount: string;
    reason: string;
    reference: string;
    created_by_email: string;
    created_at: string;
  }>;
};

const MOVEMENT_TYPE_LABELS: Record<string, { label: string; color: string }> = {
  cash_in: { label: "Ingreso", color: "bg-[#E9F7F1] text-[#146C50]" },
  cash_out: { label: "Retiro", color: "bg-[#FEF2F2] text-[#B91C1C]" },
  security_drop: { label: "Retiro de seguridad", color: "bg-[#FFF7ED] text-[#C2410C]" },
  adj_in: { label: "Ajuste positivo", color: "bg-[#EBF4FC] text-[#1D74C5]" },
  adj_out: { label: "Ajuste negativo", color: "bg-[#FEF2F2] text-[#B91C1C]" },
  cash_handover: { label: "Entrega de efectivo", color: "bg-[#F3E8FF] text-[#6D28D9]" },
};

export default function PosSetupPage() {
  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const companyId = portal?.active_company?.id || "";
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<SetupTab>("shifts");
  const [estModalOpen, setEstModalOpen] = useState(false);
  const [regModalOpen, setRegModalOpen] = useState(false);
  const [editingRegisterId, setEditingRegisterId] = useState<string | null>(null);
  const [cfgModalOpen, setCfgModalOpen] = useState(false);
  const [openShiftRegId, setOpenShiftRegId] = useState<string | null>(null);
  const [closeShiftTarget, setCloseShiftTarget] = useState<PosShift | null>(null);
  const [detailShiftId, setDetailShiftId] = useState<string | null>(null);
  const [cashMoveShift, setCashMoveShift] = useState<PosShift | null>(null);

  const [estForm, setEstForm] = useState({ name: "", code: "", address: "", city_name: "Bogotá", phone: "", default_location: "", is_default: true });
  const [regForm, setRegForm] = useState({ establishment: "", location: "", name: "", terminal_number: "", cashier_type: "Caja principal", sales_code_prefix: "POS" });
  const [shiftOpenForm, setShiftOpenForm] = useState({ opening_cash_amount: "0", opening_notes: "" });
  const [cashForm, setCashForm] = useState({
    movement_type: "cash_in" as "cash_in" | "cash_out" | "security_drop" | "adj_in" | "adj_out" | "cash_handover",
    amount: "",
    reason: "",
    reference: "",
  });
  const [cfgForm, setCfgForm] = useState({
    default_document_mode: "pos_equivalent" as "pos_equivalent" | "fev",
    pos_resolution_number: "",
    pos_prefix: "",
    software_owner_name: "",
    software_company_name: "NUVVI",
    software_name: "NUVVI POS",
    thermal_paper_width_mm: 80,
    print_paper_size: "80mm" as "58mm" | "80mm" | "letter",
    print_trade_name: "",
    print_address: "",
    print_contact_info: "",
    print_footer_message: "¡Gracias por tu compra!",
    print_show_cashier: true,
    print_show_payment_methods: true,
    print_margin_mm: 4,
    print_font_size_px: 11,
    blind_cash_count: false,
    require_supervisor_for_difference: false,
    cash_difference_tolerance: "0",
  });

  const controlCenterQuery = useQuery({
    queryKey: ["pos-control-center", companyId],
    enabled: Boolean(companyId),
    queryFn: () => posApi.getControlCenter(companyId),
  });
  const shiftDetailQuery = useQuery({
    queryKey: ["pos-shift-detail", companyId, detailShiftId],
    enabled: Boolean(companyId && detailShiftId),
    queryFn: () => posApi.getShiftDetail(companyId, detailShiftId!),
  });
  const cfgQuery = useQuery({
    queryKey: ["pos-config", companyId],
    enabled: Boolean(companyId),
    queryFn: () => posApi.getConfig(companyId),
  });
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
  const shiftsQuery = useQuery({
    queryKey: ["pos-shifts", companyId],
    enabled: Boolean(companyId),
    queryFn: () => posApi.listShifts(companyId),
  });
  const locationsQuery = useQuery({
    queryKey: ["inventory-locations-pos", companyId],
    enabled: Boolean(companyId),
    queryFn: async () => {
      const res = await apiClient.get<{ results?: Array<{ id: string; name: string; warehouse_name?: string; is_active?: boolean }> }>(
        "/inventory/locations/",
        { params: { company_id: companyId, page_size: 200 } }
      );
      return (res.data?.results || []).filter((l) => l.is_active !== false);
    },
  });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["pos-control-center", companyId] }),
      queryClient.invalidateQueries({ queryKey: ["pos-config", companyId] }),
      queryClient.invalidateQueries({ queryKey: ["pos-establishments", companyId] }),
      queryClient.invalidateQueries({ queryKey: ["pos-registers", companyId] }),
      queryClient.invalidateQueries({ queryKey: ["pos-shifts", companyId] }),
      ...(detailShiftId ? [queryClient.invalidateQueries({ queryKey: ["pos-shift-detail", companyId, detailShiftId] })] : []),
    ]);
  };

  const establishments = estQuery.data || [];
  const registers = regQuery.data || [];
  const shifts = shiftsQuery.data || [];
  const locations = locationsQuery.data || [];
  const openShifts = shifts.filter((s) => s.status === "open" || s.status === "closing");
  const closedShifts = shifts.filter((s) => s.status === "closed");
  const cc = controlCenterQuery.data;
  const detailData = shiftDetailQuery.data as ShiftDetailData | undefined;
  const recentMovements = shifts
    .flatMap((s) =>
      (s.cash_movements || []).map((m) => ({
        ...m,
        shift_number: s.shift_number,
        register_name: s.register_name,
      }))
    )
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const openReceiptHtml = async (shiftId: string, paperSize: string) => {
    const html = await posApi.fetchShiftCloseReceiptHtml(companyId, shiftId, paperSize);
    const win = window.open("", "_blank", "width=460,height=720");
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
    }
  };

  const openReceiptPdf = async (shiftId: string, paperSize: string) => {
    const blob = await posApi.fetchShiftCloseReceiptPdfBlob(companyId, shiftId, paperSize);
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank");
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF4FE] text-[#1D74C5]">
            <Store size={22} />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-[#102F4B]">Punto de venta (POS) · Cajas y turnos</h1>
            <p className="text-xs text-[#526E85]">
              Establecimientos, terminales, apertura/cierre de caja y configuración fiscal MATIAS (Documento Equivalente POS · Tipo 20).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const c = cfgQuery.data?.config;
              if (c) {
                setCfgForm({
                  default_document_mode: c.default_document_mode,
                  pos_resolution_number: c.pos_resolution_number,
                  pos_prefix: c.pos_prefix,
                  software_owner_name: c.software_owner_name,
                  software_company_name: c.software_company_name,
                  software_name: c.software_name,
                  thermal_paper_width_mm: c.thermal_paper_width_mm,
                  print_paper_size: (c.print_paper_size || "80mm") as "58mm" | "80mm" | "letter",
                  print_trade_name: c.print_trade_name || "",
                  print_address: c.print_address || "",
                  print_contact_info: c.print_contact_info || "",
                  print_footer_message: c.print_footer_message || "¡Gracias por tu compra!",
                  print_show_cashier: c.print_show_cashier ?? true,
                  print_show_payment_methods: c.print_show_payment_methods ?? true,
                  print_margin_mm: c.print_margin_mm ?? 4,
                  print_font_size_px: c.print_font_size_px ?? 11,
                  blind_cash_count: c.blind_cash_count ?? false,
                  require_supervisor_for_difference: c.require_supervisor_for_difference ?? false,
                  cash_difference_tolerance: c.cash_difference_tolerance ?? "0",
                });
              }
              setCfgModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE4F5] bg-white px-3.5 py-2 text-xs font-bold text-[#102F4B]"
          >
            <Settings size={14} /> Config. POS
          </button>
          <button
            type="button"
            onClick={() => setEstModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE4F5] bg-white px-3.5 py-2 text-xs font-bold text-[#102F4B]"
          >
            <Building2 size={14} /> Nuevo establecimiento
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingRegisterId(null);
              setRegForm({
                establishment: establishments[0]?.id || "",
                location: locations[0]?.id || "",
                name: "",
                terminal_number: "",
                cashier_type: "Caja principal",
                sales_code_prefix: "POS",
              });
              setRegModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white"
          >
            <Plus size={14} /> Nueva caja
          </button>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-[#526E85]">
            <span>Cajas activas</span>
            <Monitor size={14} className="text-[#1D74C5]" />
          </div>
          <p className="mt-1.5 text-xl font-black text-[#102F4B]">{cc?.active_registers ?? registers.length}</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-[#526E85]">
            <span>Turnos abiertos</span>
            <Unlock size={14} className="text-[#178C68]" />
          </div>
          <p className="mt-1.5 text-xl font-black text-[#178C68]">{cc?.open_shifts ?? openShifts.length}</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-[#526E85]">
            <span>Cajeros activos</span>
            <Users size={14} className="text-[#1D74C5]" />
          </div>
          <p className="mt-1.5 text-xl font-black text-[#102F4B]">{cc?.active_cashiers ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-[#526E85]">
            <span>Ventas hoy</span>
            <DollarSign size={14} className="text-[#1D74C5]" />
          </div>
          <p className="mt-1.5 text-lg font-black text-[#102F4B]">{formatMoneyCOP(cc?.sales_today_total ?? "0")}</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-[#526E85]">
            <span>Efectivo hoy</span>
            <ArrowDownCircle size={14} className="text-[#178C68]" />
          </div>
          <p className="mt-1.5 text-lg font-black text-[#178C68]">{formatMoneyCOP(cc?.cash_today_total ?? "0")}</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-[#526E85]">
            <span>Cierres c/ dif.</span>
            <AlertTriangle size={14} className="text-[#D97706]" />
          </div>
          <p className="mt-1.5 text-xl font-black text-[#D97706]">{cc?.closes_with_difference ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-3.5">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-[#526E85]">
            <span>Docs. pendientes</span>
            <Clock size={14} className="text-[#C2410C]" />
          </div>
          <p className="mt-1.5 text-xl font-black text-[#C2410C]">{cc?.pending_fiscal_docs ?? 0}</p>
        </div>
      </section>

      <div className="flex flex-wrap gap-1 rounded-2xl border border-[#D9ECFA] bg-white p-2">
        {[
          { id: "shifts", label: "Turnos activos" },
          { id: "history", label: "Historial de cierres" },
          { id: "movements", label: "Movimientos de efectivo" },
          { id: "registers", label: "Cajas / Terminales" },
          { id: "establishments", label: "Establecimientos" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as SetupTab)}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              tab === item.id ? "bg-[#102F4B] text-white" : "text-[#526E85] hover:bg-[#F3F8FD]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "shifts" && (
        <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4 space-y-3">
          {registers.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {registers
                .filter((r) => r.is_active && !r.open_shift_id)
                .map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setShiftOpenForm({ opening_cash_amount: "0", opening_notes: "" });
                      setOpenShiftRegId(r.id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#B7EBDC] bg-[#EBFBF5] px-3 py-1.5 text-xs font-bold text-[#178C68]"
                  >
                    <Unlock size={13} /> Abrir turno: {r.name} ({r.terminal_number})
                  </button>
                ))}
            </div>
          )}

          {openShifts.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#526E85]">No hay turnos abiertos en este momento. Abre un turno en una caja activa.</p>
          ) : (
            <div className="space-y-2">
              {openShifts.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3.5 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-[#E9F7F1] px-2 py-0.5 text-[10px] font-bold text-[#146C50]">
                        {s.shift_number || "TURNO"}
                      </span>
                      <p className="font-bold text-[#102F4B]">
                        {s.register_name} ({s.terminal_number}) · {s.establishment_name}
                      </p>
                    </div>
                    <p className="mt-1 text-[11px] text-[#526E85]">
                      Cajero: {s.cashier_email} · Apertura: {formatMoneyCOP(s.opening_cash_amount)} · Esperado:{" "}
                      {s.payment_breakdown?.blind_mode ? "Oculto (arqueo ciego)" : formatMoneyCOP(s.expected_cash_amount)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailShiftId(s.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#102F4B] hover:bg-[#F4F9FE]"
                    >
                      <Eye size={12} /> Ver detalle
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCashForm({ movement_type: "cash_in", amount: "", reason: "", reference: "" });
                        setCashMoveShift(s);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#102F4B] hover:bg-[#F4F9FE]"
                    >
                      <ArrowUpCircle size={12} /> Mov. efectivo
                    </button>
                    <button
                      type="button"
                      onClick={() => setCloseShiftTarget(s)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#102F4B] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#1A4369]"
                    >
                      <Lock size={12} /> Arqueo y cierre
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "history" && (
        <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4 space-y-3">
          <div>
            <h2 className="text-sm font-extrabold text-[#102F4B]">Historial de cierres y arqueos</h2>
            <p className="text-[11px] text-[#526E85]">Consulta diferencias, entregas de efectivo y descarga el comprobante de cierre.</p>
          </div>
          {closedShifts.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#526E85]">No hay turnos cerrados registrados todavía.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E6F0FA] text-[11px] uppercase text-[#526E85]">
                    <th className="py-2 pr-3">Turno</th>
                    <th className="py-2 pr-3">Caja / Cajero</th>
                    <th className="py-2 pr-3 text-right">Esperado</th>
                    <th className="py-2 pr-3 text-right">Contado</th>
                    <th className="py-2 pr-3 text-right">Diferencia</th>
                    <th className="py-2 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {closedShifts.map((s) => {
                    const diff = Number(s.cash_difference || 0);
                    return (
                      <tr key={s.id} className="border-b border-[#F1F6FB] hover:bg-[#F8FCFF]">
                        <td className="py-2.5 pr-3">
                          <p className="font-bold text-[#102F4B]">{s.shift_number || s.id.slice(0, 8)}</p>
                          <p className="text-[10px] text-[#526E85]">
                            {s.closed_at ? new Date(s.closed_at).toLocaleString("es-CO") : "-"}
                          </p>
                        </td>
                        <td className="py-2.5 pr-3">
                          <p className="font-semibold text-[#102F4B]">{s.register_name}</p>
                          <p className="text-[11px] text-[#526E85]">{s.cashier_email}</p>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-semibold text-[#102F4B]">
                          {formatMoneyCOP(s.expected_cash_amount)}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-bold text-[#102F4B]">
                          {formatMoneyCOP(s.counted_cash_amount ?? 0)}
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              Math.abs(diff) < 0.01
                                ? "bg-[#E9F7F1] text-[#146C50]"
                                : diff < 0
                                  ? "bg-[#FEF2F2] text-[#B91C1C]"
                                  : "bg-[#FFF7ED] text-[#C2410C]"
                            }`}
                          >
                            {Math.abs(diff) < 0.01 ? <CheckCircle2 size={10} /> : <AlertTriangle size={10} />}
                            {formatMoneyCOP(diff)}
                          </span>
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDetailShiftId(s.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1 text-[11px] font-bold text-[#102F4B]"
                            >
                              <Eye size={12} /> Detalle
                            </button>
                            <button
                              type="button"
                              onClick={() => void openReceiptPdf(s.id, "letter")}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1D74C5]"
                            >
                              <FileText size={12} /> PDF
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === "movements" && (
        <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4 space-y-3">
          <div>
            <h2 className="text-sm font-extrabold text-[#102F4B]">Movimientos de efectivo (trazabilidad inmutable)</h2>
            <p className="text-[11px] text-[#526E85]">Ingresos, retiros, retiros de seguridad, ajustes y entregas al cierre.</p>
          </div>
          {recentMovements.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#526E85]">No hay movimientos de efectivo registrados.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E6F0FA] text-[11px] uppercase text-[#526E85]">
                    <th className="py-2 pr-3">Fecha</th>
                    <th className="py-2 pr-3">Tipo</th>
                    <th className="py-2 pr-3">Motivo / Referencia</th>
                    <th className="py-2 pr-3">Responsable</th>
                    <th className="py-2 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {recentMovements.map((m) => {
                    const meta = MOVEMENT_TYPE_LABELS[m.movement_type] || {
                      label: m.movement_type,
                      color: "bg-slate-100 text-slate-700",
                    };
                    return (
                      <tr key={m.id} className="border-b border-[#F1F6FB]">
                        <td className="py-2 pr-3 text-[11px] text-[#526E85]">
                          {new Date(m.created_at).toLocaleString("es-CO")}
                        </td>
                        <td className="py-2 pr-3">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.color}`}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-[#102F4B]">
                          <p className="font-semibold">{m.reason}</p>
                          {m.reference && <p className="text-[10px] text-[#526E85]">Ref: {m.reference}</p>}
                        </td>
                        <td className="py-2 pr-3 text-[11px] text-[#526E85]">{m.created_by_email}</td>
                        <td className="py-2 text-right font-bold text-[#102F4B]">{formatMoneyCOP(m.amount)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === "registers" && (
        <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          {registers.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#526E85]">No hay cajas POS registradas.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {registers.map((r) => (
                <div key={r.id} className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3.5 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-[#102F4B] inline-flex items-center gap-1.5">
                      <Monitor size={14} className="text-[#1D74C5]" /> {r.name}
                    </p>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-[#526E85]">{r.terminal_number}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRegisterId(r.id);
                          setRegForm({
                            establishment: r.establishment,
                            location: r.location || "",
                            name: r.name,
                            terminal_number: r.terminal_number,
                            cashier_type: r.cashier_type,
                            sales_code_prefix: r.sales_code_prefix,
                          });
                          setRegModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1 text-[11px] font-bold text-[#102F4B] hover:bg-[#F3F8FD]"
                      >
                        <Pencil size={11} /> Editar
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#526E85]">
                    {r.establishment_name} · {r.cashier_type} · Prefijo venta: {r.sales_code_prefix}
                  </p>
                  <p className="text-[11px]">
                    <span className="text-[#526E85]">Ubicación de inventario: </span>
                    {r.location_name ? (
                      <span className="font-bold text-[#146C50]">{r.location_name}</span>
                    ) : (
                      <span className="rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-bold text-[#B91C1C]">
                        Sin asignar (requerida para vender)
                      </span>
                    )}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "establishments" && (
        <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          {establishments.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#526E85]">No hay establecimientos registrados.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {establishments.map((e) => (
                <div key={e.id} className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-[#102F4B]">{e.name}</p>
                    <span className="font-mono text-[11px] text-[#526E85]">{e.code}</span>
                  </div>
                  <p className="text-[11px] text-[#526E85]">
                    {e.address || "Sin dirección"} · {e.city_name} · Cajas: {e.registers_count}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <Modal
        open={estModalOpen}
        onClose={() => setEstModalOpen(false)}
        title="Nuevo establecimiento POS"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEstModalOpen(false)} className="rounded-xl border border-[#CFE4F5] px-4 py-2 text-xs font-bold text-[#102F4B]">
              Cancelar
            </button>
            <button
              type="button"
              disabled={!estForm.name.trim() || !estForm.code.trim()}
              onClick={async () => {
                await posApi.createEstablishment(companyId, estForm);
                await refresh();
                setEstModalOpen(false);
                inventoryToast.success("Establecimiento POS creado.");
              }}
              className="rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              Guardar
            </button>
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Nombre *</label>
            <input value={estForm.name} onChange={(e) => setEstForm((f) => ({ ...f, name: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Código *</label>
            <input value={estForm.code} onChange={(e) => setEstForm((f) => ({ ...f, code: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Dirección física</label>
            <input value={estForm.address} onChange={(e) => setEstForm((f) => ({ ...f, address: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Ubicación de inventario predeterminada</label>
            <select
              value={estForm.default_location}
              onChange={(e) => setEstForm((f) => ({ ...f, default_location: e.target.value }))}
              className="w-full rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]"
            >
              <option value="">Selecciona ubicación (opcional)...</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.warehouse_name ? `${loc.warehouse_name} · ` : ""}{loc.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Modal>

      <Modal
        open={regModalOpen}
        onClose={() => {
          setRegModalOpen(false);
          setEditingRegisterId(null);
        }}
        title={editingRegisterId ? "Editar caja / terminal POS" : "Nueva caja / terminal POS"}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setRegModalOpen(false);
                setEditingRegisterId(null);
              }}
              className="rounded-xl border border-[#CFE4F5] px-4 py-2 text-xs font-bold text-[#102F4B]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!regForm.establishment || !regForm.name.trim() || !regForm.terminal_number.trim() || !regForm.location}
              onClick={async () => {
                if (editingRegisterId) {
                  await posApi.updateRegister(companyId, editingRegisterId, regForm);
                  inventoryToast.success("Caja POS actualizada.");
                } else {
                  await posApi.createRegister(companyId, regForm);
                  inventoryToast.success("Caja POS creada.");
                }
                await refresh();
                setRegModalOpen(false);
                setEditingRegisterId(null);
              }}
              className="rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              {editingRegisterId ? "Guardar cambios" : "Guardar caja"}
            </button>
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Establecimiento *</label>
            <select value={regForm.establishment} onChange={(e) => setRegForm((f) => ({ ...f, establishment: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]">
              <option value="">Selecciona establecimiento...</option>
              {establishments.map((e) => (
                <option key={e.id} value={e.id}>{e.name} ({e.code})</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Ubicación de inventario *</label>
            <select value={regForm.location} onChange={(e) => setRegForm((f) => ({ ...f, location: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]">
              <option value="">Selecciona ubicación de inventario...</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.warehouse_name ? `${loc.warehouse_name} · ` : ""}{loc.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Nombre de caja *</label>
            <input value={regForm.name} onChange={(e) => setRegForm((f) => ({ ...f, name: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Número de terminal *</label>
            <input value={regForm.terminal_number} onChange={(e) => setRegForm((f) => ({ ...f, terminal_number: e.target.value }))} placeholder="CJ001" className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(openShiftRegId)}
        onClose={() => setOpenShiftRegId(null)}
        title="Abrir turno de caja"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpenShiftRegId(null)} className="rounded-xl border border-[#CFE4F5] px-4 py-2 text-xs font-bold text-[#102F4B]">
              Cancelar
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!openShiftRegId) return;
                await posApi.openShift(companyId, { register_id: openShiftRegId, ...shiftOpenForm });
                await refresh();
                setOpenShiftRegId(null);
                inventoryToast.success("Turno de caja abierto.");
              }}
              className="rounded-xl bg-[#178C68] px-4 py-2 text-xs font-bold text-white"
            >
              Abrir turno
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Base inicial en efectivo *</label>
            <input type="number" min="0" value={shiftOpenForm.opening_cash_amount} onChange={(e) => setShiftOpenForm((f) => ({ ...f, opening_cash_amount: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Observaciones</label>
            <input value={shiftOpenForm.opening_notes} onChange={(e) => setShiftOpenForm((f) => ({ ...f, opening_notes: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(cashMoveShift)}
        onClose={() => setCashMoveShift(null)}
        title="Movimiento de efectivo en turno"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCashMoveShift(null)} className="rounded-xl border border-[#CFE4F5] px-4 py-2 text-xs font-bold text-[#102F4B]">
              Cancelar
            </button>
            <button
              type="button"
              disabled={!cashForm.amount || !cashForm.reason.trim()}
              onClick={async () => {
                if (!cashMoveShift) return;
                await posApi.addCashMovement(companyId, cashMoveShift.id, cashForm);
                await refresh();
                setCashMoveShift(null);
                inventoryToast.success("Movimiento registrado.");
              }}
              className="rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              Registrar
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Tipo de movimiento</label>
            <select
              value={cashForm.movement_type}
              onChange={(e) => setCashForm((f) => ({ ...f, movement_type: e.target.value as typeof f.movement_type }))}
              className="w-full rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]"
            >
              <option value="cash_in">Ingreso adicional de efectivo</option>
              <option value="cash_out">Retiro de efectivo</option>
              <option value="security_drop">Retiro de seguridad / consignación parcial</option>
              <option value="adj_in">Ajuste positivo</option>
              <option value="adj_out">Ajuste negativo</option>
              <option value="cash_handover">Entrega parcial / total de efectivo</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Monto *</label>
            <input type="number" min="1" value={cashForm.amount} onChange={(e) => setCashForm((f) => ({ ...f, amount: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Motivo *</label>
            <input value={cashForm.reason} onChange={(e) => setCashForm((f) => ({ ...f, reason: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Referencia / Soporte</label>
            <input value={cashForm.reference} onChange={(e) => setCashForm((f) => ({ ...f, reference: e.target.value }))} placeholder="Opcional (recibo, sobre, etc.)" className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
        </div>
      </Modal>

      <PosArqueoCloseModal
        isOpen={Boolean(closeShiftTarget)}
        shift={closeShiftTarget}
        companyId={companyId}
        denominations={cfgQuery.data?.config.cash_denominations || []}
        blindCashCount={Boolean(cfgQuery.data?.config.blind_cash_count)}
        onClose={() => setCloseShiftTarget(null)}
        onClosed={() => {
          void refresh();
          setCloseShiftTarget(null);
        }}
      />

      <Modal
        open={Boolean(detailShiftId)}
        onClose={() => setDetailShiftId(null)}
        title={`Detalle de turno ${detailData?.shift_number || ""}`}
        size="lg"
        footer={
          <div className="flex flex-wrap justify-between gap-2 w-full">
            <div className="flex flex-wrap gap-2">
              {detailShiftId && (
                <>
                  <button
                    type="button"
                    onClick={() => void openReceiptHtml(detailShiftId, "80mm")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs font-bold text-[#102F4B]"
                  >
                    <Printer size={13} /> Tirilla 80mm
                  </button>
                  <button
                    type="button"
                    onClick={() => void openReceiptHtml(detailShiftId, "58mm")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs font-bold text-[#102F4B]"
                  >
                    <Printer size={13} /> 58mm
                  </button>
                  <button
                    type="button"
                    onClick={() => void openReceiptPdf(detailShiftId, "letter")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs font-bold text-[#1D74C5]"
                  >
                    <FileText size={13} /> Comprobante PDF
                  </button>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setDetailShiftId(null)}
              className="rounded-xl bg-[#102F4B] px-4 py-2 text-xs font-bold text-white"
            >
              Cerrar
            </button>
          </div>
        }
      >
        {shiftDetailQuery.isLoading ? (
          <p className="py-6 text-center text-xs text-[#526E85]">Cargando detalle del turno...</p>
        ) : detailData ? (
          <div className="space-y-4 text-xs">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
                <p className="text-[10px] font-bold uppercase text-[#526E85]">Fondo inicial</p>
                <p className="mt-1 font-extrabold text-[#102F4B]">{formatMoneyCOP(detailData.reconciliation.opening_cash_amount || 0)}</p>
              </div>
              <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
                <p className="text-[10px] font-bold uppercase text-[#526E85]">Ventas efectivo</p>
                <p className="mt-1 font-extrabold text-[#178C68]">{formatMoneyCOP(detailData.reconciliation.cash_sales_net || 0)}</p>
              </div>
              <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
                <p className="text-[10px] font-bold uppercase text-[#526E85]">Esperado en caja</p>
                <p className="mt-1 font-extrabold text-[#102F4B]">
                  {detailData.blind_mode
                    ? "Oculto (arqueo ciego)"
                    : formatMoneyCOP(detailData.reconciliation.reconstructed_expected_cash || 0)}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3">
                <p className="text-[10px] font-bold uppercase text-[#526E85]">Ventas del turno</p>
                <p className="mt-1 font-extrabold text-[#1D74C5]">{detailData.sales.length}</p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#E4F0FA] p-3 space-y-1.5">
                <p className="font-extrabold text-[#102F4B]">Medios de pago del turno</p>
                {detailData.payments_by_method.length === 0 ? (
                  <p className="text-[#526E85]">Sin cobros registrados.</p>
                ) : (
                  detailData.payments_by_method.map((pm) => (
                    <div key={pm.name} className="flex justify-between">
                      <span className="text-[#526E85]">{pm.name} ({pm.count})</span>
                      <span className="font-bold text-[#102F4B]">{formatMoneyCOP(pm.total)}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="rounded-xl border border-[#E4F0FA] p-3 space-y-1.5">
                <p className="font-extrabold text-[#102F4B]">Movimientos de efectivo ({detailData.cash_movements.length})</p>
                {detailData.cash_movements.length === 0 ? (
                  <p className="text-[#526E85]">Sin movimientos registrados.</p>
                ) : (
                  <div className="max-h-36 overflow-y-auto space-y-1">
                    {detailData.cash_movements.map((m) => (
                      <div key={m.id} className="flex justify-between">
                        <span className="text-[#526E85]">{MOVEMENT_TYPE_LABELS[m.movement_type]?.label || m.movement_type}: {m.reason}</span>
                        <span className="font-bold text-[#102F4B]">{formatMoneyCOP(m.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={cfgModalOpen}
        onClose={() => setCfgModalOpen(false)}
        title="Configuración general POS"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCfgModalOpen(false)} className="rounded-xl border border-[#CFE4F5] px-4 py-2 text-xs font-bold text-[#102F4B]">
              Cancelar
            </button>
            <button
              type="button"
              onClick={async () => {
                await posApi.updateConfig(companyId, cfgForm);
                await refresh();
                setCfgModalOpen(false);
                inventoryToast.success("Configuración POS guardada.");
              }}
              className="rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white"
            >
              Guardar configuración
            </button>
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Documento por defecto</label>
            <select value={cfgForm.default_document_mode} onChange={(e) => setCfgForm((f) => ({ ...f, default_document_mode: e.target.value as "pos_equivalent" | "fev" }))} className="w-full rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]">
              <option value="pos_equivalent">Documento Equivalente POS (20)</option>
              <option value="fev">Factura Electrónica de Venta (7)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Ancho tirilla térmica (mm)</label>
            <select value={cfgForm.thermal_paper_width_mm} onChange={(e) => setCfgForm((f) => ({ ...f, thermal_paper_width_mm: Number(e.target.value) }))} className="w-full rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]">
              <option value={80}>80 mm</option>
              <option value={58}>58 mm</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Resolución POS</label>
            <input value={cfgForm.pos_resolution_number} onChange={(e) => setCfgForm((f) => ({ ...f, pos_resolution_number: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Prefijo POS</label>
            <input value={cfgForm.pos_prefix} onChange={(e) => setCfgForm((f) => ({ ...f, pos_prefix: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Propietario software (`software_manufacturer`)</label>
            <input value={cfgForm.software_owner_name} onChange={(e) => setCfgForm((f) => ({ ...f, software_owner_name: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Nombre software POS</label>
            <input value={cfgForm.software_name} onChange={(e) => setCfgForm((f) => ({ ...f, software_name: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
          <div className="sm:col-span-2 border-t border-[#E6F0FA] pt-3">
            <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-[#1D74C5]">Configuración de impresión POS</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#102F4B]">Tamaño de papel</label>
                <select
                  value={cfgForm.print_paper_size}
                  onChange={(e) => setCfgForm((f) => ({ ...f, print_paper_size: e.target.value as "58mm" | "80mm" | "letter" }))}
                  className="w-full rounded-xl border border-[#CFE4F5] bg-white px-3 py-2 text-xs text-[#102F4B]"
                >
                  <option value="58mm">Térmica 58 mm</option>
                  <option value="80mm">Térmica 80 mm</option>
                  <option value="letter">Carta</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#102F4B]">Nombre comercial en tirilla</label>
                <input value={cfgForm.print_trade_name} onChange={(e) => setCfgForm((f) => ({ ...f, print_trade_name: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#102F4B]">Dirección impresa</label>
                <input value={cfgForm.print_address} onChange={(e) => setCfgForm((f) => ({ ...f, print_address: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#102F4B]">Contacto (teléfono / web)</label>
                <input value={cfgForm.print_contact_info} onChange={(e) => setCfgForm((f) => ({ ...f, print_contact_info: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-[#102F4B]">Mensaje de agradecimiento</label>
                <input value={cfgForm.print_footer_message} onChange={(e) => setCfgForm((f) => ({ ...f, print_footer_message: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#102F4B]">Márgenes (mm)</label>
                <input type="number" min={2} max={15} value={cfgForm.print_margin_mm} onChange={(e) => setCfgForm((f) => ({ ...f, print_margin_mm: Number(e.target.value || 4) }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#102F4B]">Tamaño de texto (px)</label>
                <input type="number" min={9} max={14} value={cfgForm.print_font_size_px} onChange={(e) => setCfgForm((f) => ({ ...f, print_font_size_px: Number(e.target.value || 11) }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-[#102F4B]">
                <input type="checkbox" checked={cfgForm.print_show_cashier} onChange={(e) => setCfgForm((f) => ({ ...f, print_show_cashier: e.target.checked }))} />
                Mostrar cajero en comprobante
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-[#102F4B]">
                <input type="checkbox" checked={cfgForm.print_show_payment_methods} onChange={(e) => setCfgForm((f) => ({ ...f, print_show_payment_methods: e.target.checked }))} />
                Mostrar medios de pago y cambio
              </label>
              <div className="sm:col-span-2 border-t border-[#E6F0FA] pt-3 mt-1 space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wide text-[#1D74C5]">Control de arqueo y cierre</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#102F4B]">
                    <input type="checkbox" checked={cfgForm.blind_cash_count} onChange={(e) => setCfgForm((f) => ({ ...f, blind_cash_count: e.target.checked }))} />
                    Arqueo ciego (ocultar esperado al cajero)
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#102F4B]">
                    <input type="checkbox" checked={cfgForm.require_supervisor_for_difference} onChange={(e) => setCfgForm((f) => ({ ...f, require_supervisor_for_difference: e.target.checked }))} />
                    Exigir supervisor si hay diferencia
                  </label>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#102F4B]">Tolerancia de diferencia (COP)</label>
                    <input type="number" min={0} value={cfgForm.cash_difference_tolerance} onChange={(e) => setCfgForm((f) => ({ ...f, cash_difference_tolerance: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
