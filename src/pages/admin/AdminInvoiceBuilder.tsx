import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  PackagePlus,
  Pencil,
  Plus,
  ReceiptText,
  Sparkles,
  Trash2,
  UserPlus,
  UserRound,
  Wallet,
  X,
} from "lucide-react";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/SearchableSelect";
import {
  createPlatformServiceInvoice,
  fetchPlatformInvoiceCatalog,
  type PlatformClientOption,
} from "@/services/platformInvoicingApi";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { inventoryApiError } from "@/pages/portal/inventoryValidation";
import { AdminQuickCustomerModal } from "./AdminQuickCustomerModal";

interface BuilderLine {
  id: string;
  sourceLabel?: string;
  name: string;
  description: string;
  quantity: string;
  unit_price: string;
  tax_rate: string;
  discount_percent: string;
}

const TAX_OPTIONS: SearchableSelectOption[] = [
  { value: "0.00", label: "0% (Sin IVA / Excluido)" },
  { value: "5.00", label: "5% IVA" },
  { value: "19.00", label: "19% IVA" },
];

const PAYMENT_MEANS_FALLBACK: SearchableSelectOption[] = [
  { value: "47", label: "Transferencia bancaria / PSE / Nequi" },
  { value: "48", label: "Tarjeta de crédito" },
  { value: "49", label: "Tarjeta débito" },
  { value: "10", label: "Efectivo" },
  { value: "42", label: "Consignación bancaria" },
];

const money = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
const fieldCls =
  "h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] placeholder:text-[#8CA3B7] focus:border-[#246FC1] focus:outline-none focus:ring-2 focus:ring-[#246FC1]/15";

function makeLineId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function AdminInvoiceBuilder({
  environment,
  onCreated,
}: {
  environment: "sandbox" | "production";
  onCreated: (invoiceId: string) => void;
}) {
  const navigate = useNavigate();
  const catalogQuery = useQuery({
    queryKey: ["platform-invoice-catalog", environment],
    queryFn: () => fetchPlatformInvoiceCatalog(environment),
  });

  const data = catalogQuery.data;
  const defaultTax = data?.issuer?.is_iva_responsible ? "19.00" : "0.00";

  // Customer selection + dynamic custom clients
  const [customClients, setCustomClients] = useState<PlatformClientOption[]>([]);
  const [selectedClient, setSelectedClient] = useState<PlatformClientOption | null>(null);
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<PlatformClientOption | null>(null);

  // Plan/bundle selector cycle
  const [planCycle, setPlanCycle] = useState<"monthly" | "yearly">("monthly");
  const [planPickerValue, setPlanPickerValue] = useState("");

  // Invoice lines
  const [lines, setLines] = useState<BuilderLine[]>([]);
  const [paymentTerms, setPaymentTerms] = useState<"cash" | "credit">("cash");
  const [meansPaymentId, setMeansPaymentId] = useState("47");
  const [creditDueDate, setCreditDueDate] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const allClients = useMemo(() => {
    const base = data?.clients || [];
    const customKeys = new Set(customClients.map((c) => c.dni));
    return [...customClients, ...base.filter((c) => !customKeys.has(c.dni))];
  }, [customClients, data?.clients]);

  const clientOptions = useMemo<SearchableSelectOption[]>(
    () =>
      allClients.map((c) => ({
        value: c.key,
        label: c.company_name,
        sublabel: `${c.identity_document_code} ${c.dni}${c.verification_digit ? `-${c.verification_digit}` : ""} · ${
          c.source === "nuvvi_client" ? "Cliente NUVVI" : c.source === "custom" ? "Recién creado" : "Facturado antes"
        }`,
        keywords: `${c.company_name} ${c.dni} ${c.email}`,
      })),
    [allClients]
  );

  // Combined plans + bundles picker ("como si fueran productos")
  const planProductOptions = useMemo<SearchableSelectOption[]>(() => {
    const opts: SearchableSelectOption[] = [];
    for (const b of data?.bundles || []) {
      const priceStr = planCycle === "yearly" ? b.yearly_price : b.monthly_price;
      const num = priceStr ? Number(priceStr) : 0;
      opts.push({
        value: `bundle:${b.id}`,
        label: `Combo ${b.name} (${planCycle === "yearly" ? "Anual" : "Mensual"})`,
        sublabel:
          b.quote_only || !priceStr
            ? "Bajo cotización (ingresa el valor)"
            : `${money.format(num)} · ${b.billing_plan_name}${b.payroll_plan_name ? ` + ${b.payroll_plan_name}` : ""}`,
        group: "Combos",
        keywords: `combo bundle ${b.name} ${b.billing_plan_name} ${b.payroll_plan_name}`,
      });
    }
    for (const p of data?.plans || []) {
      const priceStr = planCycle === "yearly" ? p.yearly_price : p.monthly_price;
      const num = priceStr ? Number(priceStr) : 0;
      opts.push({
        value: `plan:${p.id}`,
        label: `${p.name} (${planCycle === "yearly" ? "Anual" : "Mensual"})`,
        sublabel:
          p.quote_only || !priceStr
            ? "Bajo cotización (ingresa el valor)"
            : `${money.format(num)}${p.max_documents_per_month ? ` · ${p.max_documents_per_month} docs/mes` : ""}${
                p.max_employees ? ` · ${p.max_employees} emp` : ""
              }`,
        group: "Planes individuales",
        keywords: `${p.name} ${p.code} ${p.plan_type}`,
      });
    }
    return opts;
  }, [data?.bundles, data?.plans, planCycle]);

  const paymentMeansOptions = useMemo<SearchableSelectOption[]>(() => {
    const rows = data?.catalogs?.payment_means;
    if (!Array.isArray(rows) || rows.length === 0) return PAYMENT_MEANS_FALLBACK;
    return rows.map((r) => ({
      value: String(r.id ?? r.code ?? ""),
      label: String(r.name || r.description || r.id),
      sublabel: r.code ? `Código ${r.code}` : undefined,
    }));
  }, [data?.catalogs?.payment_means]);

  const handlePickPlanProduct = (val: string) => {
    if (!val) return;
    const cycleLabel = planCycle === "yearly" ? "Anual" : "Mensual";
    if (val.startsWith("bundle:")) {
      const id = Number(val.replace("bundle:", ""));
      const b = (data?.bundles || []).find((x) => x.id === id);
      if (b) {
        const price = (planCycle === "yearly" ? b.yearly_price : b.monthly_price) || "0.00";
        setLines((curr) => [
          ...curr,
          {
            id: makeLineId(),
            sourceLabel: "Combo",
            name: `Combo ${b.name} (${cycleLabel})`,
            description: b.short_description || `Suscripción NUVVI · ${b.billing_plan_name}${b.payroll_plan_name ? ` + ${b.payroll_plan_name}` : ""} · Ciclo ${cycleLabel}`,
            quantity: "1",
            unit_price: Number(price).toFixed(2),
            tax_rate: defaultTax,
            discount_percent: "0",
          },
        ]);
      }
    } else if (val.startsWith("plan:")) {
      const id = Number(val.replace("plan:", ""));
      const p = (data?.plans || []).find((x) => x.id === id);
      if (p) {
        const price = (planCycle === "yearly" ? p.yearly_price : p.monthly_price) || "0.00";
        setLines((curr) => [
          ...curr,
          {
            id: makeLineId(),
            sourceLabel: "Plan",
            name: `${p.name} (${cycleLabel})`,
            description: p.short_description || `Suscripción ${p.name} · Ciclo ${cycleLabel}`,
            quantity: "1",
            unit_price: Number(price).toFixed(2),
            tax_rate: defaultTax,
            discount_percent: "0",
          },
        ]);
      }
    }
    setPlanPickerValue("");
  };

  const handleAddCustomLine = () => {
    setLines((curr) => [
      ...curr,
      {
        id: makeLineId(),
        sourceLabel: "Personalizado",
        name: "",
        description: "",
        quantity: "1",
        unit_price: "",
        tax_rate: defaultTax,
        discount_percent: "0",
      },
    ]);
  };

  const totals = useMemo(() => {
    let gross = 0;
    let discount = 0;
    let net = 0;
    let tax = 0;
    for (const line of lines) {
      const qty = Math.max(0, Number(line.quantity) || 0);
      const price = Math.max(0, Number(line.unit_price) || 0);
      const discPct = Math.min(100, Math.max(0, Number(line.discount_percent) || 0));
      const rate = Math.max(0, Number(line.tax_rate) || 0);
      const lineGross = qty * price;
      const lineDisc = lineGross * (discPct / 100);
      const lineNet = lineGross - lineDisc;
      const lineTax = lineNet * (rate / 100);
      gross += lineGross;
      discount += lineDisc;
      net += lineNet;
      tax += lineTax;
    }
    return { gross, discount, net, tax, total: net + tax };
  }, [lines]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) {
      inventoryToast.error("Selecciona un cliente", "Elige un cliente existente o crea uno nuevo.");
      return;
    }
    if (lines.length === 0) {
      inventoryToast.error("Agrega al menos un concepto", "Selecciona un plan, combo o crea un concepto personalizado.");
      return;
    }
    if (lines.some((l) => !l.name.trim() || Number(l.quantity) <= 0 || Number(l.unit_price) < 0)) {
      inventoryToast.error("Conceptos incompletos", "Revisa que cada línea tenga nombre, cantidad y valor válido.");
      return;
    }
    if (paymentTerms === "credit" && !creditDueDate) {
      inventoryToast.error("Fecha requerida", "Indica la fecha de vencimiento para pago a crédito.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createPlatformServiceInvoice({
        environment,
        customer: {
          company_name: selectedClient.company_name,
          dni: selectedClient.dni.replace(/\D+/g, ""),
          email: selectedClient.email || "",
          identity_document_code: selectedClient.identity_document_code || "NIT",
          verification_digit: selectedClient.verification_digit || "",
          type_organization_id: selectedClient.type_organization_id || 1,
          tax_regime_id: selectedClient.tax_regime_id || "2",
          tax_level_id: selectedClient.tax_level_id || "5",
          country_id: selectedClient.country_id || "45",
          address: selectedClient.address || "",
          mobile: selectedClient.mobile || "",
        },
        lines: lines.map((l) => ({
          name: l.name.trim(),
          description: l.description.trim() || l.name.trim(),
          quantity: String(Number(l.quantity) || 1),
          unit_price: Number(l.unit_price || 0).toFixed(2),
          unit_code: "94",
          unit_name: "Unidad",
          tax_rate: l.tax_rate,
          price_includes_tax: false,
          discount_percent: Number(l.discount_percent || 0).toFixed(2),
        })),
        payment_terms: paymentTerms,
        means_payment_id: Number(meansPaymentId) || 47,
        credit_due_date: paymentTerms === "credit" ? creditDueDate : null,
        payment_reference: paymentReference.trim(),
        notes: notes.trim(),
      });
      inventoryToast.success("Factura creada", "El borrador quedó listo para revisar y emitir en DIAN.");
      setSelectedClient(null);
      setLines([]);
      setPaymentReference("");
      setNotes("");
      onCreated(String(created.id));
    } catch (err: any) {
      inventoryToast.error("No se pudo guardar", inventoryApiError(err?.response?.data) || "Verifica los campos.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-6 xl:grid-cols-12 items-start">
      {/* Left: Dynamic customer + Plans/Custom lines + Notes */}
      <div className="xl:col-span-8 space-y-5">
        {/* 1. Cliente */}
        <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">
                <UserRound size={18} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#102F4B]">1. Cliente a facturar</h2>
                <p className="text-xs text-[#6C8398]">Busca un cliente existente o créalo al instante.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => { setEditingCustomer(null); setCustomerModalOpen(true); }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#BFDDFB] bg-[#E8F0FE] px-3.5 py-2 text-xs font-bold text-[#246FC1] hover:bg-[#D8E7FE]"
            >
              <UserPlus size={14} /> Nuevo cliente
            </button>
          </div>

          <SearchableSelect
            options={clientOptions}
            value={selectedClient?.key || ""}
            onChange={(val) => {
              const found = allClients.find((c) => c.key === val) || null;
              setSelectedClient(found);
            }}
            placeholder="Buscar cliente por nombre, razón social, NIT o correo..."
            searchPlaceholder="Escribe NIT, nombre o correo..."
            emptyText="No encontramos ese cliente. Pulsa 'Nuevo cliente' para crearlo."
            loading={catalogQuery.isLoading}
            clearable
            triggerClassName="h-11 leading-none"
          />

          {selectedClient && (
            <div className="flex flex-col gap-3 rounded-xl border border-[#BFDDFB] bg-[#F4F9FF] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <Building2 size={15} className="text-[#246FC1] shrink-0" />
                  <p className="font-bold text-sm text-[#102F4B] truncate">{selectedClient.company_name}</p>
                  <span className="rounded-full bg-white border border-[#D9ECFA] px-2 py-0.5 text-[10px] font-bold text-[#246FC1]">
                    {selectedClient.identity_document_code} {selectedClient.dni}
                    {selectedClient.verification_digit ? `-${selectedClient.verification_digit}` : ""}
                  </span>
                </div>
                <p className="text-xs text-[#39566F]">
                  {selectedClient.email || "Sin correo"} · {selectedClient.mobile || "Sin teléfono"} · {selectedClient.address || "Sin dirección"}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => { setEditingCustomer(selectedClient); setCustomerModalOpen(true); }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D9ECFA] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#39566F] hover:bg-[#F8FCFF]"
                >
                  <Pencil size={13} /> Editar
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedClient(null)}
                  className="inline-flex items-center justify-center rounded-lg border border-[#F5C6CD] bg-white p-1.5 text-[#9B2C3F] hover:bg-[#FFF5F6]"
                  title="Quitar cliente"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* 2. Planes, combos y conceptos personalizados */}
        <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">
                <PackagePlus size={18} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#102F4B]">2. Planes, combos y conceptos</h2>
                <p className="text-xs text-[#6C8398]">Selecciona planes como si fueran productos o agrega conceptos personalizados.</p>
              </div>
            </div>

            <div className="inline-flex rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setPlanCycle("monthly")}
                className={`rounded-lg px-3 py-1.5 transition ${planCycle === "monthly" ? "bg-[#246FC1] text-white" : "text-[#39566F]"}`}
              >
                Mensual
              </button>
              <button
                type="button"
                onClick={() => setPlanCycle("yearly")}
                className={`rounded-lg px-3 py-1.5 transition ${planCycle === "yearly" ? "bg-[#246FC1] text-white" : "text-[#39566F]"}`}
              >
                Anual
              </button>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-12">
            <div className="sm:col-span-8">
              <SearchableSelect
                options={planProductOptions}
                value={planPickerValue}
                onChange={handlePickPlanProduct}
                placeholder="Seleccionar plan o combo para agregar..."
                searchPlaceholder="Buscar plan, combo o nómina..."
                emptyText="No hay planes activos disponibles."
                loading={catalogQuery.isLoading}
                triggerClassName="h-11 leading-none"
              />
            </div>
            <div className="sm:col-span-4">
              <button
                type="button"
                onClick={handleAddCustomLine}
                className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-[#BFDDFB] bg-[#E8F0FE] px-3 text-xs font-bold text-[#246FC1] hover:bg-[#D8E7FE]"
              >
                <Plus size={15} /> Concepto personalizado
              </button>
            </div>
          </div>

          {lines.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D9ECFA] bg-[#F8FCFF] px-4 py-8 text-center">
              <Sparkles size={20} className="mx-auto mb-2 text-[#246FC1]/70" />
              <p className="text-sm font-semibold text-[#102F4B]">Agrega el primer concepto a la factura</p>
              <p className="mt-0.5 text-xs text-[#6C8398]">Elige un plan/combo arriba o pulsa «Concepto personalizado».</p>
            </div>
          ) : (
            <div className="space-y-3">
              {lines.map((line, idx) => {
                const qty = Math.max(0, Number(line.quantity) || 0);
                const price = Math.max(0, Number(line.unit_price) || 0);
                const disc = Math.min(100, Math.max(0, Number(line.discount_percent) || 0));
                const rate = Math.max(0, Number(line.tax_rate) || 0);
                const lineTotal = qty * price * (1 - disc / 100) * (1 + rate / 100);
                return (
                  <div key={line.id} className="rounded-xl border border-[#E6F1FA] bg-[#FBFDFE] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F0FE] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#246FC1]">
                        #{idx + 1} · {line.sourceLabel || "Concepto"}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-extrabold text-[#102F4B]">{money.format(lineTotal)}</span>
                        <button
                          type="button"
                          onClick={() => setLines((curr) => curr.filter((x) => x.id !== line.id))}
                          className="rounded-lg border border-[#F5C6CD] bg-[#FFF5F6] p-1.5 text-[#9B2C3F] hover:bg-[#FDE8EB]"
                          title="Eliminar línea"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-2.5 sm:grid-cols-12 items-end">
                      <div className="sm:col-span-5">
                        <label className="mb-1 block text-[11px] font-semibold text-[#39566F]">Concepto / Plan</label>
                        <input
                          className={fieldCls}
                          value={line.name}
                          onChange={(e) => setLines((curr) => curr.map((l) => (l.id === line.id ? { ...l, name: e.target.value } : l)))}
                          placeholder="Ej. Implementación o Suscripción NUVVI"
                          required
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] font-semibold text-[#39566F]">Cantidad</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          className={fieldCls}
                          value={line.quantity}
                          onChange={(e) => setLines((curr) => curr.map((l) => (l.id === line.id ? { ...l, quantity: e.target.value } : l)))}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] font-semibold text-[#39566F]">Valor unitario</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          className={fieldCls}
                          value={line.unit_price}
                          onChange={(e) => setLines((curr) => curr.map((l) => (l.id === line.id ? { ...l, unit_price: e.target.value } : l)))}
                          placeholder="39900"
                          required
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] font-semibold text-[#39566F]">IVA</label>
                        <SearchableSelect
                          options={TAX_OPTIONS}
                          value={line.tax_rate}
                          onChange={(v) => setLines((curr) => curr.map((l) => (l.id === line.id ? { ...l, tax_rate: v } : l)))}
                          searchable={false}
                          triggerClassName="h-11 leading-none"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className="mb-1 block text-[11px] font-semibold text-[#39566F]">Dto %</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="100"
                          className={fieldCls}
                          value={line.discount_percent}
                          onChange={(e) => setLines((curr) => curr.map((l) => (l.id === line.id ? { ...l, discount_percent: e.target.value } : l)))}
                        />
                      </div>
                    </div>

                    <input
                      className="h-9 w-full rounded-lg border border-[#E6F1FA] bg-white px-3 text-xs text-[#39566F] placeholder:text-[#8CA3B7] focus:border-[#246FC1] focus:outline-none"
                      value={line.description}
                      onChange={(e) => setLines((curr) => curr.map((l) => (l.id === line.id ? { ...l, description: e.target.value } : l)))}
                      placeholder="Descripción adicional (opcional, aparece en el PDF)"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. Observaciones */}
        <section className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-sm space-y-2">
          <label className="block text-sm font-bold text-[#102F4B]">3. Observaciones (opcional)</label>
          <textarea
            rows={2}
            className="w-full rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-sm text-[#102F4B] placeholder:text-[#8CA3B7] focus:border-[#246FC1] focus:outline-none"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notas adicionales para la factura electrónica..."
          />
        </section>
      </div>

      {/* Right: Sticky Totals + Payment */}
      <aside className="xl:col-span-4 xl:sticky xl:top-6 space-y-4">
        <div className="rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">
              <Wallet size={18} />
            </div>
            <h2 className="text-sm font-bold text-[#102F4B]">Resumen y pago</h2>
          </div>

          <div className="space-y-2 rounded-xl bg-[#F8FCFF] border border-[#EEF6FC] p-3.5 text-sm">
            <div className="flex justify-between text-[#39566F]">
              <span>Subtotal bruto</span>
              <span className="font-semibold text-[#102F4B]">{money.format(totals.gross)}</span>
            </div>
            {totals.discount > 0 && (
              <div className="flex justify-between text-[#178C68]">
                <span>Descuentos</span>
                <span className="font-semibold">-{money.format(totals.discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#39566F]">
              <span>Subtotal neto</span>
              <span className="font-semibold text-[#102F4B]">{money.format(totals.net)}</span>
            </div>
            <div className="flex justify-between text-[#39566F]">
              <span>Impuestos (IVA)</span>
              <span className="font-semibold text-[#102F4B]">{money.format(totals.tax)}</span>
            </div>
            <div className="flex justify-between border-t border-[#D9ECFA] pt-2.5 text-base font-extrabold text-[#246FC1]">
              <span>Total</span>
              <span>{money.format(totals.total)}</span>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Forma de pago</label>
              <SearchableSelect
                options={[
                  { value: "cash", label: "Contado" },
                  { value: "credit", label: "Crédito" },
                ]}
                value={paymentTerms}
                onChange={(v) => setPaymentTerms(v === "credit" ? "credit" : "cash")}
                searchable={false}
                triggerClassName="h-11 leading-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Medio de pago DIAN</label>
              <SearchableSelect
                options={paymentMeansOptions}
                value={meansPaymentId}
                onChange={setMeansPaymentId}
                placeholder="Seleccionar medio de pago"
                triggerClassName="h-11 leading-none"
              />
            </div>

            {paymentTerms === "credit" ? (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Fecha de vencimiento</label>
                <input
                  type="date"
                  className={fieldCls}
                  value={creditDueDate}
                  onChange={(e) => setCreditDueDate(e.target.value)}
                  required
                />
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#39566F]">Referencia de pago (opcional)</label>
                <input
                  className={fieldCls}
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="Ej. ref. Wompi o comprobante"
                />
              </div>
            )}
          </div>

          <div className="space-y-2 pt-2">
            <button
              type="submit"
              disabled={submitting || !selectedClient || lines.length === 0}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#246FC1] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#1D5FA8] disabled:opacity-50"
            >
              <ReceiptText size={17} />
              {submitting ? "Guardando factura..." : "Guardar y revisar factura"}
            </button>
            <button
              type="button"
              onClick={() => navigate("/admin/facturacion")}
              className="flex h-10 w-full items-center justify-center rounded-xl border border-[#D9ECFA] bg-white text-xs font-bold text-[#39566F] hover:bg-[#F8FCFF]"
            >
              Volver a Facturas
            </button>
          </div>
          <p className="text-[11px] text-[#6C8398] text-center">
            Emisión como <strong>{data?.issuer?.legal_name || "cuenta principal"}</strong> · Sin manejo de inventario.
          </p>
        </div>
      </aside>

      <AdminQuickCustomerModal
        open={customerModalOpen}
        catalogs={data?.catalogs}
        initialCustomer={editingCustomer}
        onClose={() => { setCustomerModalOpen(false); setEditingCustomer(null); }}
        onConfirm={(customer) => {
          setCustomClients((curr) => [customer, ...curr.filter((c) => c.dni !== customer.dni)]);
          setSelectedClient(customer);
        }}
      />
    </form>
  );
}
