import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, ReceiptText, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/SearchableSelect";
import {
  createPlatformServiceInvoice,
  fetchPlatformInvoiceCatalog,
  updatePlatformServiceInvoice,
} from "@/services/platformInvoicingApi";
import { buildPaymentMeanOptions } from "@/utils/paymentMeans";
import type { InvoiceRow } from "@/pages/portal/billing/billingTypes";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { inventoryApiError } from "@/pages/portal/inventoryValidation";

interface EditableLine {
  id: string;
  name: string;
  description: string;
  quantity: string;
  unit_price: string;
  tax_rate: string;
  discount_percent: string;
}

const DOC_TYPES: SearchableSelectOption[] = [
  { value: "NIT", label: "NIT", sublabel: "Persona jurídica / Empresa" },
  { value: "CC", label: "Cédula de ciudadanía", sublabel: "CC" },
  { value: "CE", label: "Cédula de extranjería", sublabel: "CE" },
  { value: "PP", label: "Pasaporte", sublabel: "PP" },
];

const TAX_OPTIONS: SearchableSelectOption[] = [
  { value: "0.00", label: "0% (Sin IVA / Excluido)" },
  { value: "5.00", label: "5% IVA" },
  { value: "19.00", label: "19% IVA" },
];

const fieldCls =
  "h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] placeholder:text-[#8CA3B7] focus:border-[#246FC1] focus:outline-none focus:ring-2 focus:ring-[#246FC1]/15";

const money = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

function newLine(defaultTaxRate: string): EditableLine {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: "",
    description: "",
    quantity: "1",
    unit_price: "",
    tax_rate: defaultTaxRate,
    discount_percent: "0",
  };
}

export type DraftInvoiceLike = InvoiceRow & {
  customer_snapshot?: Record<string, unknown>;
  payment_terms?: string;
  credit_due_date?: string | null;
  notes?: string;
  payments?: Array<{ means_payment_id?: number; reference?: string }>;
  lines?: Array<{
    id?: string | number;
    product_name?: string;
    description?: string;
    quantity?: string | number;
    unit_price?: string | number;
    discount_percent?: string | number;
    taxes?: Array<{ rate?: string | number }>;
  }>;
};

export function ServiceInvoiceModal({
  open,
  environment,
  defaultIvaResponsible,
  draftInvoice,
  onClose,
  onSaved,
}: {
  open: boolean;
  environment: "sandbox" | "production";
  defaultIvaResponsible: boolean;
  draftInvoice?: DraftInvoiceLike | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const defaultTax = defaultIvaResponsible ? "19.00" : "0.00";
  const [personType, setPersonType] = useState<"juridica" | "natural">("juridica");
  const [docType, setDocType] = useState("NIT");
  const [docNumber, setDocNumber] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [address, setAddress] = useState("");
  const [paymentTerms, setPaymentTerms] = useState<"cash" | "credit">("cash");
  const [meansPaymentId, setMeansPaymentId] = useState("47");
  const [creditDueDate, setCreditDueDate] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<EditableLine[]>([newLine(defaultTax)]);
  const [submitting, setSubmitting] = useState(false);

  const catalogQuery = useQuery({
    queryKey: ["platform-invoice-catalog", environment],
    enabled: open,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: () => fetchPlatformInvoiceCatalog(environment),
  });
  const paymentMeansOptions = useMemo(
    () => buildPaymentMeanOptions(catalogQuery.data?.catalogs?.payment_means),
    [catalogQuery.data?.catalogs?.payment_means]
  );

  useEffect(() => {
    if (!open) return;
    if (draftInvoice) {
      const snap = (draftInvoice.customer_snapshot || {}) as Record<string, unknown>;
      setPersonType(Number(snap.type_organization_id) === 2 ? "natural" : "juridica");
      setDocType(String(snap.identity_document_code || "NIT"));
      setDocNumber(String(draftInvoice.customer_dni || "").replace(/\D+/g, ""));
      setCompanyName(String(draftInvoice.customer_name || ""));
      setEmail(String(snap.email || ""));
      setMobile(String(snap.mobile || ""));
      setAddress(String(snap.address || ""));
      setPaymentTerms(draftInvoice.payment_terms === "credit" ? "credit" : "cash");
      setCreditDueDate(String(draftInvoice.credit_due_date || ""));
      setNotes(String(draftInvoice.notes || ""));
      setMeansPaymentId(String(draftInvoice.payments?.[0]?.means_payment_id || 47));
      setPaymentReference(String(draftInvoice.payments?.[0]?.reference || ""));
      const mapped = (draftInvoice.lines || []).map((l) => ({
        id: String(l.id),
        name: l.product_name || "",
        description: l.description || "",
        quantity: String(l.quantity || "1"),
        unit_price: String(l.unit_price || "0"),
        tax_rate: l.taxes?.[0]?.rate ? Number(l.taxes[0].rate).toFixed(2) : "0.00",
        discount_percent: String(l.discount_percent || "0"),
      }));
      setLines(mapped.length ? mapped : [newLine(defaultTax)]);
    } else {
      setPersonType("juridica");
      setDocType("NIT");
      setDocNumber("");
      setCompanyName("");
      setEmail("");
      setMobile("");
      setAddress("");
      setPaymentTerms("cash");
      setMeansPaymentId("47");
      setCreditDueDate("");
      setPaymentReference("");
      setNotes("");
      setLines([newLine(defaultTax)]);
    }
  }, [open, draftInvoice, defaultTax]);

  const totals = useMemo(() => {
    let subtotal = 0;
    let discount = 0;
    let tax = 0;
    for (const line of lines) {
      const qty = Math.max(0, Number(line.quantity) || 0);
      const price = Math.max(0, Number(line.unit_price) || 0);
      const discPct = Math.min(100, Math.max(0, Number(line.discount_percent) || 0));
      const rate = Math.max(0, Number(line.tax_rate) || 0);
      const gross = qty * price;
      const discAmt = gross * (discPct / 100);
      const net = gross - discAmt;
      const taxAmt = net * (rate / 100);
      subtotal += net;
      discount += discAmt;
      tax += taxAmt;
    }
    return { subtotal, discount, tax, total: subtotal + tax };
  }, [lines]);

  const updateLine = (id: string, patch: Partial<EditableLine>) => {
    setLines((curr) => curr.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDoc = docNumber.replace(/\D+/g, "");
    if (!companyName.trim() || !cleanDoc) {
      inventoryToast.error("Datos incompletos", "Ingresa la razón social o nombre y el documento (solo dígitos).");
      return;
    }
    if (lines.some((l) => !l.name.trim() || Number(l.quantity) <= 0 || Number(l.unit_price) < 0)) {
      inventoryToast.error("Conceptos incompletos", "Cada línea requiere nombre, cantidad mayor a 0 y valor válido.");
      return;
    }
    if (paymentTerms === "credit" && !creditDueDate) {
      inventoryToast.error("Fecha requerida", "Indica la fecha de vencimiento para pago a crédito.");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        environment,
        customer: {
          company_name: companyName.trim(),
          dni: cleanDoc,
          email: email.trim(),
          identity_document_code: docType,
          type_organization_id: personType === "juridica" ? 1 : 2,
          country_id: "45",
          address: address.trim(),
          mobile: mobile.trim(),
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
      };
      if (draftInvoice?.id) {
        await updatePlatformServiceInvoice(draftInvoice.id, payload);
        inventoryToast.success("Borrador actualizado", "La factura de servicio fue actualizada.");
      } else {
        await createPlatformServiceInvoice(payload);
        inventoryToast.success("Factura creada", "El borrador quedó listo para revisar y emitir en DIAN.");
      }
      onSaved();
      onClose();
    } catch (err: any) {
      inventoryToast.error("No se pudo guardar", inventoryApiError(err?.response?.data) || "Verifica los campos.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={draftInvoice ? "Editar factura propia (borrador)" : "Nueva factura electrónica de servicio"}
      description="Emisión directa Casa de Software NUVVI · Sin inventario ni límite local"
      size="xl"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-[#6C8398]">
            Total estimado: <strong className="text-sm text-[#102F4B]">{money.format(totals.total)}</strong>
          </div>
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#D9ECFA] bg-white px-4 py-2.5 text-sm font-semibold text-[#39566F] hover:bg-[#F8FCFF]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="platform-service-invoice-form"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-[#246FC1] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1D5FA8] disabled:opacity-50"
            >
              <ReceiptText size={16} />
              {submitting ? "Guardando..." : draftInvoice ? "Guardar cambios" : "Guardar borrador"}
            </button>
          </div>
        </div>
      }
    >
      <form id="platform-service-invoice-form" onSubmit={handleSubmit} className="space-y-5">
        {/* Adquiriente */}
        <section className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h3 className="text-sm font-bold text-[#102F4B]">1. Datos del adquiriente (cliente)</h3>
            <div className="inline-flex rounded-xl border border-[#D9ECFA] bg-white p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => { setPersonType("juridica"); setDocType("NIT"); }}
                className={`rounded-lg px-3 py-1.5 transition ${personType === "juridica" ? "bg-[#246FC1] text-white" : "text-[#39566F]"}`}
              >
                Persona jurídica
              </button>
              <button
                type="button"
                onClick={() => { setPersonType("natural"); setDocType("CC"); }}
                className={`rounded-lg px-3 py-1.5 transition ${personType === "natural" ? "bg-[#246FC1] text-white" : "text-[#39566F]"}`}
              >
                Persona natural
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Tipo documento</label>
              <SearchableSelect
                options={DOC_TYPES}
                value={docType}
                onChange={setDocType}
                searchable={false}
                triggerClassName="h-11 leading-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">NIT / Cédula (sin puntos)</label>
              <input
                className={fieldCls}
                value={docNumber}
                onChange={(e) => setDocNumber(e.target.value.replace(/\D+/g, ""))}
                placeholder="901234567"
                inputMode="numeric"
                required
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-1">
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Razón social / Nombre completo</label>
              <input
                className={fieldCls}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Empresa Ejemplo S.A.S."
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Correo para envío factura</label>
              <input
                type="email"
                className={fieldCls}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="facturas@cliente.com"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Teléfono</label>
              <input
                className={fieldCls}
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="3001234567"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Dirección</label>
              <input
                className={fieldCls}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Calle 10 # 20-30"
              />
            </div>
          </div>
        </section>

        {/* Líneas de servicio */}
        <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#102F4B]">2. Conceptos / Servicios facturados</h3>
              <p className="text-xs text-[#6C8398]">Sin manejo de inventario. El backend recalcula impuestos y totales con precisión exacta.</p>
            </div>
            <button
              type="button"
              onClick={() => setLines((curr) => [...curr, newLine(defaultTax)])}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#BFDDFB] bg-[#E8F0FE] px-3 py-2 text-xs font-bold text-[#246FC1] hover:bg-[#D8E7FE]"
            >
              <Plus size={14} /> Agregar línea
            </button>
          </div>

          <div className="space-y-3">
            {lines.map((line, idx) => (
              <div key={line.id} className="rounded-xl border border-[#E6F1FA] bg-[#FBFDFE] p-3 grid gap-2.5 sm:grid-cols-12 items-end">
                <div className="sm:col-span-4">
                  <label className="mb-1 block text-[11px] font-semibold text-[#39566F]">Concepto #{idx + 1}</label>
                  <input
                    className={fieldCls}
                    value={line.name}
                    onChange={(e) => updateLine(line.id, { name: e.target.value })}
                    placeholder="Suscripción NUVVI Negocio (Mensual)"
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
                    onChange={(e) => updateLine(line.id, { quantity: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[#39566F]">Valor unitario (COP)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className={fieldCls}
                    value={line.unit_price}
                    onChange={(e) => updateLine(line.id, { unit_price: e.target.value })}
                    placeholder="39900"
                    required
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[#39566F]">IVA</label>
                  <SearchableSelect
                    options={TAX_OPTIONS}
                    value={line.tax_rate}
                    onChange={(v) => updateLine(line.id, { tax_rate: v })}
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
                    onChange={(e) => updateLine(line.id, { discount_percent: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={lines.length === 1}
                    onClick={() => setLines((curr) => curr.filter((x) => x.id !== line.id))}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] text-[#9B2C3F] disabled:opacity-35"
                    title="Quitar línea"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <div className="sm:col-span-12">
                  <input
                    className="h-9 w-full rounded-lg border border-[#E6F1FA] bg-white px-3 text-xs text-[#39566F] placeholder:text-[#8CA3B7] focus:border-[#246FC1] focus:outline-none"
                    value={line.description}
                    onChange={(e) => updateLine(line.id, { description: e.target.value })}
                    placeholder="Descripción adicional (opcional, aparece en la representación gráfica)"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col items-end gap-1 border-t border-[#EEF6FC] pt-3 text-xs text-[#39566F]">
            <div>Subtotal neto: <strong className="text-[#102F4B]">{money.format(totals.subtotal)}</strong></div>
            {totals.discount > 0 && <div>Descuentos: <strong className="text-[#178C68]">-{money.format(totals.discount)}</strong></div>}
            <div>Impuestos (IVA): <strong className="text-[#102F4B]">{money.format(totals.tax)}</strong></div>
            <div className="text-sm font-extrabold text-[#246FC1]">Total: {money.format(totals.total)}</div>
          </div>
        </section>

        {/* Pago y observaciones */}
        <section className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
              searchPlaceholder="Buscar medio de pago…"
              triggerClassName="h-11 leading-none"
            />
          </div>
          {paymentTerms === "credit" ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Vencimiento crédito</label>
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
                placeholder="Ref. Wompi o comprobante"
              />
            </div>
          )}
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="mb-1 block text-xs font-semibold text-[#39566F]">Observaciones</label>
            <textarea
              rows={2}
              className="w-full rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-sm text-[#102F4B] placeholder:text-[#8CA3B7] focus:border-[#246FC1] focus:outline-none"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notas adicionales para la factura electrónica..."
            />
          </div>
        </section>
      </form>
    </Modal>
  );
}
