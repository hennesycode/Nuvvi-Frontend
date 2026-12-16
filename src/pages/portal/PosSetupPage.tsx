import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownCircle, ArrowUpCircle, Building2, Lock, Monitor, Plus, Settings, Store, Unlock } from "lucide-react";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { Modal } from "@/components/ui/Modal";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { posApi, type PosShift } from "@/services/posApi";

export default function PosSetupPage() {
  const { portal } = useOutletContext<{ portal?: PortalContextData }>();
  const companyId = portal?.active_company?.id || "";
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<"shifts" | "registers" | "establishments">("shifts");
  const [estModalOpen, setEstModalOpen] = useState(false);
  const [regModalOpen, setRegModalOpen] = useState(false);
  const [cfgModalOpen, setCfgModalOpen] = useState(false);
  const [openShiftRegId, setOpenShiftRegId] = useState<string | null>(null);
  const [closeShiftTarget, setCloseShiftTarget] = useState<PosShift | null>(null);
  const [cashMoveShift, setCashMoveShift] = useState<PosShift | null>(null);

  const [estForm, setEstForm] = useState({ name: "", code: "", address: "", city_name: "Bogotá", phone: "", is_default: true });
  const [regForm, setRegForm] = useState({ establishment: "", name: "", terminal_number: "", cashier_type: "Caja principal", sales_code_prefix: "POS" });
  const [shiftOpenForm, setShiftOpenForm] = useState({ opening_cash_amount: "0", opening_notes: "" });
  const [shiftCloseForm, setShiftCloseForm] = useState({ counted_cash_amount: "0", closing_notes: "" });
  const [cashForm, setCashForm] = useState({ movement_type: "cash_in" as "cash_in" | "cash_out", amount: "", reason: "" });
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

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["pos-config", companyId] }),
      queryClient.invalidateQueries({ queryKey: ["pos-establishments", companyId] }),
      queryClient.invalidateQueries({ queryKey: ["pos-registers", companyId] }),
      queryClient.invalidateQueries({ queryKey: ["pos-shifts", companyId] }),
    ]);
  };

  const summary = cfgQuery.data?.summary;
  const establishments = estQuery.data || [];
  const registers = regQuery.data || [];
  const shifts = shiftsQuery.data || [];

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
              Establecimientos, terminales, apertura/cierre de caja y configuración fiscal MATIAS (`type_document_id: 20`).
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
              if (!regForm.establishment && establishments[0]) {
                setRegForm((f) => ({ ...f, establishment: establishments[0].id }));
              }
              setRegModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white"
          >
            <Plus size={14} /> Nueva caja
          </button>
        </div>
      </header>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#526E85]">Establecimientos activos</p>
          <p className="mt-1 text-2xl font-extrabold text-[#102F4B]">{summary?.establishments_active ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#526E85]">Cajas configuradas</p>
          <p className="mt-1 text-2xl font-extrabold text-[#102F4B]">{summary?.registers_active ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-[#526E85]">Turnos abiertos</p>
          <p className="mt-1 text-2xl font-extrabold text-[#178C68]">{summary?.open_shifts ?? 0}</p>
        </div>
      </section>

      <div className="flex flex-wrap gap-1 rounded-2xl border border-[#D9ECFA] bg-white p-2">
        {[
          { id: "shifts", label: "Turnos y arqueos" },
          { id: "registers", label: "Cajas / Terminales" },
          { id: "establishments", label: "Establecimientos" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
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

          {shifts.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#526E85]">No hay turnos registrados. Crea un establecimiento y una caja para abrir turno.</p>
          ) : (
            <div className="space-y-2">
              {shifts.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3.5 text-xs">
                  <div>
                    <p className="font-bold text-[#102F4B]">
                      {s.register_name} ({s.terminal_number}) · {s.establishment_name}
                    </p>
                    <p className="text-[11px] text-[#526E85]">
                      Cajero: {s.cashier_email} · Apertura: $ {Number(s.opening_cash_amount).toLocaleString("es-CO")} · Esperado: ${" "}
                      {Number(s.expected_cash_amount).toLocaleString("es-CO")}
                      {s.cash_difference !== null && ` · Dif: $ ${Number(s.cash_difference).toLocaleString("es-CO")}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        s.status === "open"
                          ? "border-[#B7EBDC] bg-[#EBFBF5] text-[#178C68]"
                          : "border-[#D9E2EC] bg-[#F3F6FA] text-[#526E85]"
                      }`}
                    >
                      {s.status === "open" ? "Abierto" : "Cerrado"}
                    </span>
                    {s.status === "open" && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setCashForm({ movement_type: "cash_in", amount: "", reason: "" });
                            setCashMoveShift(s);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#CFE4F5] bg-white px-2.5 py-1 text-[11px] font-bold text-[#102F4B]"
                        >
                          <ArrowUpCircle size={12} /> Mov. efectivo
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShiftCloseForm({ counted_cash_amount: s.expected_cash_amount, closing_notes: "" });
                            setCloseShiftTarget(s);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#102F4B] px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          <Lock size={12} /> Cerrar caja
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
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
                <div key={r.id} className="rounded-xl border border-[#E4F0FA] bg-[#F8FCFF] p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-[#102F4B] inline-flex items-center gap-1.5">
                      <Monitor size={14} className="text-[#1D74C5]" /> {r.name}
                    </p>
                    <span className="font-mono text-[11px] text-[#526E85]">{r.terminal_number}</span>
                  </div>
                  <p className="text-[11px] text-[#526E85]">
                    {r.establishment_name} · {r.cashier_type} · Prefijo venta: {r.sales_code_prefix}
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
        </div>
      </Modal>

      <Modal
        open={regModalOpen}
        onClose={() => setRegModalOpen(false)}
        title="Nueva caja / terminal POS"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRegModalOpen(false)} className="rounded-xl border border-[#CFE4F5] px-4 py-2 text-xs font-bold text-[#102F4B]">
              Cancelar
            </button>
            <button
              type="button"
              disabled={!regForm.establishment || !regForm.name.trim() || !regForm.terminal_number.trim()}
              onClick={async () => {
                await posApi.createRegister(companyId, regForm);
                await refresh();
                setRegModalOpen(false);
                inventoryToast.success("Caja POS creada.");
              }}
              className="rounded-xl bg-[#1D74C5] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              Guardar caja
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
          <div className="flex gap-2">
            <button type="button" onClick={() => setCashForm((f) => ({ ...f, movement_type: "cash_in" }))} className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold ${cashForm.movement_type === "cash_in" ? "border-[#178C68] bg-[#EBFBF5] text-[#178C68]" : "border-[#CFE4F5] text-[#526E85]"}`}>
              <ArrowUpCircle size={13} /> Ingreso
            </button>
            <button type="button" onClick={() => setCashForm((f) => ({ ...f, movement_type: "cash_out" }))} className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold ${cashForm.movement_type === "cash_out" ? "border-[#9B2C3F] bg-[#FFF5F6] text-[#9B2C3F]" : "border-[#CFE4F5] text-[#526E85]"}`}>
              <ArrowDownCircle size={13} /> Retiro
            </button>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Monto *</label>
            <input type="number" min="1" value={cashForm.amount} onChange={(e) => setCashForm((f) => ({ ...f, amount: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Motivo *</label>
            <input value={cashForm.reason} onChange={(e) => setCashForm((f) => ({ ...f, reason: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(closeShiftTarget)}
        onClose={() => setCloseShiftTarget(null)}
        title="Cerrar turno y arqueo"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCloseShiftTarget(null)} className="rounded-xl border border-[#CFE4F5] px-4 py-2 text-xs font-bold text-[#102F4B]">
              Cancelar
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!closeShiftTarget) return;
                await posApi.closeShift(companyId, closeShiftTarget.id, shiftCloseForm);
                await refresh();
                setCloseShiftTarget(null);
                inventoryToast.success("Turno cerrado y arqueo guardado.");
              }}
              className="rounded-xl bg-[#102F4B] px-4 py-2 text-xs font-bold text-white"
            >
              Confirmar cierre
            </button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <p className="rounded-xl bg-[#F8FCFF] p-2.5 text-[#526E85]">
            Esperado en caja: <strong className="text-[#102F4B]">$ {Number(closeShiftTarget?.expected_cash_amount || 0).toLocaleString("es-CO")}</strong>
          </p>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Efectivo contado *</label>
            <input type="number" min="0" value={shiftCloseForm.counted_cash_amount} onChange={(e) => setShiftCloseForm((f) => ({ ...f, counted_cash_amount: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#102F4B]">Observaciones de cierre</label>
            <input value={shiftCloseForm.closing_notes} onChange={(e) => setShiftCloseForm((f) => ({ ...f, closing_notes: e.target.value }))} className="w-full rounded-xl border border-[#CFE4F5] px-3 py-2 text-xs text-[#102F4B]" />
          </div>
        </div>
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
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
