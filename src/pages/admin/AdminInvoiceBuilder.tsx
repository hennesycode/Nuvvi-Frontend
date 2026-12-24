import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Copy,
  FileText,
  Info,
  PackagePlus,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  UserRound,
  Wallet,
  X,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/SearchableSelect";
import {
  createPlatformServiceInvoice,
  fetchPlatformInvoiceCatalog,
  type MatiasCatalogOptionRow,
  type PlatformClientOption,
} from "@/services/platformInvoicingApi";
import {
  computeMoney,
  formatMoneyCOP,
  MoneyError,
  toNumber,
  type MoneyResult,
} from "@/pages/portal/billing/money";
import { inventoryToast } from "@/pages/portal/inventoryToast";
import { inventoryApiError } from "@/pages/portal/inventoryValidation";
import { AdminQuickCustomerModal } from "./AdminQuickCustomerModal";

interface BuilderLine {
  id: string;
  sourceLabel: "Combo" | "Plan" | "Personalizado";
  name: string;
  description: string;
  quantity: string;
  unit_price: string;
  tax_rate: string;
  discount_percent: string;
  quote_only?: boolean;
}

interface LineErrors {
  name?: string;
  quantity?: string;
  unit_price?: string;
  discount_percent?: string;
  description?: string;
}

const TAX_OPTIONS: SearchableSelectOption[] = [
  { value: "0.00", label: "0% · Sin IVA / Excluido" },
  { value: "5.00", label: "5% · IVA reducido" },
  { value: "19.00", label: "19% · IVA general" },
];

const PAYMENT_MEANS_NAMES: Record<string, string> = {
  "1": "Instrumento no definido",
  "10": "Efectivo",
  "20": "Cheque",
  "30": "Transferencia crédito",
  "31": "Transferencia débito",
  "42": "Consignación bancaria",
  "45": "Transferencia crédito bancaria",
  "46": "Transferencia débito interbancario",
  "47": "Transferencia débito bancaria (PSE / Nequi)",
  "48": "Tarjeta de crédito",
  "49": "Tarjeta débito",
  "71": "Bonos",
  "72": "Vales",
  "ZZZ": "Acuerdo mutuo",
};

const PAYMENT_MEANS_FALLBACK: SearchableSelectOption[] = [
  { value: "47", label: "Transferencia débito bancaria (PSE / Nequi)", sublabel: "Código 47" },
  { value: "48", label: "Tarjeta de crédito", sublabel: "Código 48" },
  { value: "49", label: "Tarjeta débito", sublabel: "Código 49" },
  { value: "10", label: "Efectivo", sublabel: "Código 10" },
  { value: "42", label: "Consignación bancaria", sublabel: "Código 42" },
  { value: "20", label: "Cheque", sublabel: "Código 20" },
];

const MAX_LINES = 200;
const MAX_NOTES = 1000;
const MAX_LINE_DESC = 500;
const MAX_REF = 120;

const baseInputCls =
  "admin-control min-h-[44px] w-full rounded-xl border bg-white px-3 text-base text-[#102F4B] placeholder:text-[#8CA3B7] transition-colors focus:outline-none focus:ring-2 sm:text-sm";
const neutralBorderCls = "border-[#D9ECFA] focus:border-[#246FC1] focus:ring-[#246FC1]/15";
const okBorderCls = "border-[#178C68]/70 focus:border-[#178C68] focus:ring-[#178C68]/15";
const errBorderCls = "border-[#C94455] bg-[#FFF7F8] focus:border-[#C94455] focus:ring-[#C94455]/15";

function makeLineId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function getTodayIsoLocal() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatPaymentMeanOption(row: MatiasCatalogOptionRow): SearchableSelectOption | null {
  const value = String(row.id ?? row.code ?? "").trim();
  if (!value) return null;
  const codeKey = String(row.code ?? row.id ?? value).trim();
  const rawLabel = String(
    row.name_means_payment ||
      row.means_payment ||
      row.name_payment ||
      row.name ||
      row.description ||
      row.label ||
      ""
  ).trim();
  const isNumericOnly = /^\d+$/.test(rawLabel);
  const label = (!isNumericOnly && rawLabel) || PAYMENT_MEANS_NAMES[codeKey] || PAYMENT_MEANS_NAMES[value] || `Medio de pago ${codeKey}`;
  return {
    value,
    label,
    sublabel: codeKey ? `Código ${codeKey}` : undefined,
    keywords: `${label} ${codeKey} ${value}`,
  };
}

function validateLine(line: BuilderLine): LineErrors {
  const errs: LineErrors = {};
  const name = line.name.trim();
  if (!name) {
    errs.name = "Ingresa el nombre del plan o concepto.";
  } else if (name.length < 2) {
    errs.name = "Escribe al menos 2 caracteres.";
  } else if (name.length > 200) {
    errs.name = "Máximo 200 caracteres permitidos.";
  }

  const qtyRaw = line.quantity.trim();
  const qty = toNumber(qtyRaw);
  if (!qtyRaw || Number.isNaN(Number(qtyRaw.replace(",", ".")))) {
    errs.quantity = "Ingresa una cantidad válida.";
  } else if (qty <= 0) {
    errs.quantity = "La cantidad debe ser mayor que 0.";
  } else if (qty < 0.001) {
    errs.quantity = "Cantidad mínima: 0.001.";
  }

  const priceRaw = line.unit_price.trim();
  const price = toNumber(priceRaw);
  if (priceRaw === "" || Number.isNaN(Number(priceRaw.replace(",", ".")))) {
    errs.unit_price = "Ingresa el valor unitario (usa 0 solo si es cortesía).";
  } else if (price < 0) {
    errs.unit_price = "El valor no puede ser negativo.";
  }

  const discRaw = line.discount_percent.trim();
  if (discRaw !== "") {
    const disc = toNumber(discRaw);
    if (Number.isNaN(Number(discRaw.replace(",", "."))) || disc < 0 || disc > 100) {
      errs.discount_percent = "El descuento debe estar entre 0% y 100%.";
    }
  }

  if (line.description.length > MAX_LINE_DESC) {
    errs.description = `Máximo ${MAX_LINE_DESC} caracteres.`;
  }

  return errs;
}

function hasLineErrors(errs: LineErrors) {
  return Object.keys(errs).length > 0;
}

function InlineError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-[#9B2C3F]">
      <AlertCircle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>
        <span className="sr-only">Error: </span>
        {message}
      </span>
    </p>
  );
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
  const todayIso = useMemo(() => getTodayIsoLocal(), []);

  // State
  const [customClients, setCustomClients] = useState<PlatformClientOption[]>([]);
  const [selectedClient, setSelectedClient] = useState<PlatformClientOption | null>(null);
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<PlatformClientOption | null>(null);

  const [planCycle, setPlanCycle] = useState<"monthly" | "yearly">("monthly");
  const [planPickerValue, setPlanPickerValue] = useState("");
  const [lines, setLines] = useState<BuilderLine[]>([]);

  const [paymentTerms, setPaymentTerms] = useState<"cash" | "credit">("cash");
  const [meansPaymentId, setMeansPaymentId] = useState("47");
  const [creditDueDate, setCreditDueDate] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [notes, setNotes] = useState("");

  // Validation & feedback state
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  // Refs for scroll & focus management
  const stepClientRef = useRef<HTMLElement>(null);
  const stepLinesRef = useRef<HTMLElement>(null);
  const stepPaymentRef = useRef<HTMLElement>(null);
  const clientSelectRef = useRef<HTMLDivElement>(null);
  const creditDateRef = useRef<HTMLInputElement>(null);
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const announceTimerRef = useRef<number | null>(null);

  const announce = useCallback((text: string) => {
    if (announceTimerRef.current) window.clearTimeout(announceTimerRef.current);
    setLiveAnnouncement("");
    announceTimerRef.current = window.setTimeout(() => setLiveAnnouncement(text), 400);
  }, []);

  useEffect(() => {
    return () => {
      if (announceTimerRef.current) window.clearTimeout(announceTimerRef.current);
    };
  }, []);

  const markTouched = (key: string) => setTouchedFields((prev) => ({ ...prev, [key]: true }));

  const scrollToSection = (ref: React.RefObject<HTMLElement>) => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Clients list merging custom newly created clients + catalog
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

  // Plans & bundles picker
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
            ? "Bajo cotización (debes ingresar el valor)"
            : `${formatMoneyCOP(num)} · ${b.billing_plan_name}${b.payroll_plan_name ? ` + ${b.payroll_plan_name}` : ""}`,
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
            ? "Bajo cotización (debes ingresar el valor)"
            : `${formatMoneyCOP(num)}${p.max_documents_per_month ? ` · ${p.max_documents_per_month} docs/mes` : ""}${
                p.max_employees ? ` · ${p.max_employees} emp` : ""
              }`,
        group: "Planes individuales",
        keywords: `${p.name} ${p.code} ${p.plan_type}`,
      });
    }
    return opts;
  }, [data?.bundles, data?.plans, planCycle]);

  // Human-readable DIAN payment means (prevents "47 · Código 47")
  const paymentMeansOptions = useMemo<SearchableSelectOption[]>(() => {
    const rows = data?.catalogs?.payment_means;
    if (!Array.isArray(rows) || rows.length === 0) return PAYMENT_MEANS_FALLBACK;
    const seen = new Set<string>();
    const mapped: SearchableSelectOption[] = [];
    for (const row of rows) {
      const opt = formatPaymentMeanOption(row);
      if (!opt || seen.has(opt.value)) continue;
      seen.add(opt.value);
      mapped.push(opt);
    }
    return mapped.length > 0 ? mapped : PAYMENT_MEANS_FALLBACK;
  }, [data?.catalogs?.payment_means]);

  // Line item validation
  const lineErrorsById = useMemo<Record<string, LineErrors>>(() => {
    const map: Record<string, LineErrors> = {};
    for (const line of lines) map[line.id] = validateLine(line);
    return map;
  }, [lines]);

  // Global validation summary
  const validation = useMemo(() => {
    const clientError = !selectedClient ? "Selecciona un cliente existente o crea uno nuevo." : "";
    const linesEmptyError = lines.length === 0 ? "Agrega al menos un plan, combo o concepto personalizado." : "";
    const linesTooManyError = lines.length > MAX_LINES ? `Máximo ${MAX_LINES} líneas por factura.` : "";
    const invalidLineIds = lines.filter((l) => hasLineErrors(lineErrorsById[l.id] || {})).map((l) => l.id);

    let paymentError = "";
    if (!meansPaymentId) paymentError = "Selecciona un medio de pago DIAN.";
    let creditDateError = "";
    if (paymentTerms === "credit") {
      if (!creditDueDate) {
        creditDateError = "Indica la fecha de vencimiento para la factura a crédito.";
      } else if (creditDueDate < todayIso) {
        creditDateError = "La fecha de vencimiento no puede ser anterior a hoy.";
      }
    }
    let refError = "";
    if (paymentTerms === "cash" && paymentReference.length > MAX_REF) {
      refError = `Máximo ${MAX_REF} caracteres.`;
    }
    let notesError = "";
    if (notes.length > MAX_NOTES) {
      notesError = `Máximo ${MAX_NOTES} caracteres en observaciones.`;
    }

    const clientOk = !clientError;
    const linesOk = !linesEmptyError && !linesTooManyError && invalidLineIds.length === 0;
    const paymentOk = !paymentError && !creditDateError && !refError && !notesError;

    const issues: Array<{ id: string; section: "client" | "lines" | "payment"; label: string }> = [];
    if (clientError) issues.push({ id: "issue-client", section: "client", label: clientError });
    if (linesEmptyError) issues.push({ id: "issue-lines-empty", section: "lines", label: linesEmptyError });
    if (linesTooManyError) issues.push({ id: "issue-lines-max", section: "lines", label: linesTooManyError });
    if (invalidLineIds.length > 0) {
      issues.push({
        id: "issue-lines-invalid",
        section: "lines",
        label: `Revisa ${invalidLineIds.length} ${invalidLineIds.length === 1 ? "concepto incompleto" : "conceptos incompletos"}.`,
      });
    }
    if (paymentError) issues.push({ id: "issue-pay-mean", section: "payment", label: paymentError });
    if (creditDateError) issues.push({ id: "issue-credit-date", section: "payment", label: creditDateError });
    if (refError) issues.push({ id: "issue-ref", section: "payment", label: refError });
    if (notesError) issues.push({ id: "issue-notes", section: "payment", label: notesError });

    return {
      clientError,
      linesEmptyError,
      linesTooManyError,
      invalidLineIds,
      paymentError,
      creditDateError,
      refError,
      notesError,
      clientOk,
      linesOk,
      paymentOk,
      issues,
      isValid: issues.length === 0,
    };
  }, [creditDueDate, lineErrorsById, lines, meansPaymentId, notes.length, paymentReference.length, paymentTerms, selectedClient, todayIso]);

  // Exact monetary computation using the project's cents + HALF_UP engine
  const moneyResult = useMemo<{ computed: MoneyResult | null; error: string }>(() => {
    if (lines.length === 0) return { computed: null, error: "" };
    try {
      const prepared = lines.map((line) => {
        const qty = Math.max(0.001, toNumber(line.quantity));
        const unitPrice = Math.max(0, toNumber(line.unit_price));
        const discPct = Math.min(100, Math.max(0, toNumber(line.discount_percent)));
        const rate = Math.max(0, toNumber(line.tax_rate));
        const hasTax = rate > 0;
        return {
          quantity: qty,
          unit_price: unitPrice,
          price_includes_tax: false,
          taxes: hasTax
            ? [{ tax_id: "1", code: "01", name: `IVA ${rate}%`, rate }]
            : [],
          discount_type: discPct > 0 ? ("percent" as const) : ("" as const),
          discount_value: discPct,
          tax_behavior: hasTax ? "taxed" : "excluded",
        };
      });
      return { computed: computeMoney(prepared), error: "" };
    } catch (err) {
      return {
        computed: null,
        error: err instanceof MoneyError ? err.message : "No se pudieron calcular los totales.",
      };
    }
  }, [lines]);

  // Line actions
  const handlePickPlanProduct = (val: string) => {
    if (!val) return;
    if (lines.length >= MAX_LINES) {
      inventoryToast.warning("Límite alcanzado", `La factura admite máximo ${MAX_LINES} líneas.`);
      return;
    }
    const cycleLabel = planCycle === "yearly" ? "Anual" : "Mensual";
    if (val.startsWith("bundle:")) {
      const id = Number(val.replace("bundle:", ""));
      const b = (data?.bundles || []).find((x) => x.id === id);
      if (b) {
        const rawPrice = planCycle === "yearly" ? b.yearly_price : b.monthly_price;
        const needsPrice = Boolean(b.quote_only || !rawPrice || Number(rawPrice) <= 0);
        const newLine: BuilderLine = {
          id: makeLineId(),
          sourceLabel: "Combo",
          name: `Combo ${b.name} (${cycleLabel})`,
          description:
            b.short_description ||
            `Suscripción NUVVI · ${b.billing_plan_name}${b.payroll_plan_name ? ` + ${b.payroll_plan_name}` : ""} · Ciclo ${cycleLabel}`,
          quantity: "1",
          unit_price: rawPrice ? Number(rawPrice).toFixed(2) : "",
          tax_rate: defaultTax,
          discount_percent: "0",
          quote_only: needsPrice,
        };
        setLines((curr) => [...curr, newLine]);
        if (needsPrice) {
          inventoryToast.warning(
            "Combo bajo cotización",
            `Se agregó «${newLine.name}». Ingresa el valor unitario acordado con el cliente.`
          );
        } else {
          inventoryToast.success(
            "Combo agregado",
            `${newLine.name} · ${formatMoneyCOP(rawPrice)} (+ IVA ${Number(defaultTax)}%).`
          );
        }
      }
    } else if (val.startsWith("plan:")) {
      const id = Number(val.replace("plan:", ""));
      const p = (data?.plans || []).find((x) => x.id === id);
      if (p) {
        const rawPrice = planCycle === "yearly" ? p.yearly_price : p.monthly_price;
        const needsPrice = Boolean(p.quote_only || !rawPrice || Number(rawPrice) <= 0);
        const newLine: BuilderLine = {
          id: makeLineId(),
          sourceLabel: "Plan",
          name: `${p.name} (${cycleLabel})`,
          description: p.short_description || `Suscripción ${p.name} · Ciclo ${cycleLabel}`,
          quantity: "1",
          unit_price: rawPrice ? Number(rawPrice).toFixed(2) : "",
          tax_rate: defaultTax,
          discount_percent: "0",
          quote_only: needsPrice,
        };
        setLines((curr) => [...curr, newLine]);
        if (needsPrice) {
          inventoryToast.warning(
            "Plan bajo cotización",
            `Se agregó «${newLine.name}». Ingresa el valor unitario acordado.`
          );
        } else {
          inventoryToast.success(
            "Plan agregado",
            `${newLine.name} · ${formatMoneyCOP(rawPrice)} (+ IVA ${Number(defaultTax)}%).`
          );
        }
      }
    }
    setPlanPickerValue("");
    setServerError("");
  };

  const handleAddCustomLine = () => {
    if (lines.length >= MAX_LINES) {
      inventoryToast.warning("Límite alcanzado", `La factura admite máximo ${MAX_LINES} líneas.`);
      return;
    }
    const id = makeLineId();
    setLines((curr) => [
      ...curr,
      {
        id,
        sourceLabel: "Personalizado",
        name: "",
        description: "",
        quantity: "1",
        unit_price: "",
        tax_rate: defaultTax,
        discount_percent: "0",
      },
    ]);
    setServerError("");
    inventoryToast.info("Concepto agregado", "Completa el nombre, cantidad y valor unitario del servicio.");
  };

  const handleDuplicateLine = (line: BuilderLine) => {
    if (lines.length >= MAX_LINES) {
      inventoryToast.warning("Límite alcanzado", `La factura admite máximo ${MAX_LINES} líneas.`);
      return;
    }
    setLines((curr) => {
      const idx = curr.findIndex((item) => item.id === line.id);
      const copy: BuilderLine = { ...line, id: makeLineId() };
      const next = [...curr];
      next.splice(idx + 1, 0, copy);
      return next;
    });
    inventoryToast.success("Línea duplicada", line.name ? `Se duplicó «${line.name}».` : "Se duplicó el concepto.");
  };

  const handleRemoveLine = (line: BuilderLine) => {
    setLines((curr) => curr.filter((x) => x.id !== line.id));
    inventoryToast.info("Concepto eliminado", line.name ? `Se quitó «${line.name}» de la factura.` : "Línea eliminada.");
  };

  const updateLine = (id: string, patch: Partial<BuilderLine>) => {
    setLines((curr) => curr.map((l) => (l.id === id ? { ...l, ...patch } : l)));
    setServerError("");
  };

  const hasUnsavedContent = Boolean(selectedClient || lines.length > 0 || notes.trim() || paymentReference.trim() || creditDueDate);

  const handleResetAll = () => {
    setSelectedClient(null);
    setLines([]);
    setPaymentTerms("cash");
    setMeansPaymentId("47");
    setCreditDueDate("");
    setPaymentReference("");
    setNotes("");
    setTouchedFields({});
    setSubmitted(false);
    setServerError("");
    setResetConfirmOpen(false);
    inventoryToast.info("Formulario limpio", "Puedes iniciar una nueva factura desde cero.");
  };

  const focusIssueSection = (section: "client" | "lines" | "payment") => {
    if (section === "client") {
      scrollToSection(stepClientRef);
      window.setTimeout(() => {
        clientSelectRef.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
      }, 260);
    } else if (section === "lines") {
      scrollToSection(stepLinesRef);
      if (validation.invalidLineIds.length > 0) {
        const firstId = validation.invalidLineIds[0];
        window.setTimeout(() => {
          document.getElementById(`line-name-${firstId}`)?.focus({ preventScroll: true });
        }, 260);
      }
    } else {
      scrollToSection(stepPaymentRef);
      if (validation.creditDateError) {
        window.setTimeout(() => creditDateRef.current?.focus({ preventScroll: true }), 260);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setServerError("");

    if (!validation.isValid) {
      const firstIssue = validation.issues[0];
      inventoryToast.warning(
        `Faltan ${validation.issues.length} ${validation.issues.length === 1 ? "dato" : "datos"} por revisar`,
        firstIssue?.label || "Verifica los pasos marcados antes de guardar."
      );
      if (firstIssue) focusIssueSection(firstIssue.section);
      window.setTimeout(() => errorSummaryRef.current?.focus({ preventScroll: true }), 280);
      return;
    }

    if (moneyResult.error) {
      inventoryToast.error("Error en cálculo", moneyResult.error);
      return;
    }

    if (!selectedClient) return;

    setSubmitting(true);
    const loadingId = inventoryToast.loading(
      "Guardando borrador de factura…",
      "Calculando totales oficiales en el servidor."
    );
    try {
      const created = await createPlatformServiceInvoice({
        environment,
        customer: {
          company_name: selectedClient.company_name,
          dni: selectedClient.dni.replace(/\D+/g, ""),
          email: selectedClient.email || "",
          identity_document_id: selectedClient.identity_document_id || undefined,
          identity_document_code: selectedClient.identity_document_code || "NIT",
          verification_digit: selectedClient.verification_digit || "",
          type_organization_id: selectedClient.type_organization_id || 1,
          tax_regime_id: selectedClient.tax_regime_id || "2",
          tax_level_id: selectedClient.tax_level_id || "5",
          country_id: selectedClient.country_id || "45",
          department_id: selectedClient.department_id || undefined,
          city_id: selectedClient.city_id || undefined,
          address: selectedClient.address || "",
          mobile: selectedClient.mobile || "",
        },
        lines: lines.map((l) => ({
          name: l.name.trim(),
          description: l.description.trim() || l.name.trim(),
          quantity: String(toNumber(l.quantity)),
          unit_price: toNumber(l.unit_price).toFixed(2),
          unit_code: "94",
          unit_name: "Unidad",
          tax_rate: l.tax_rate,
          price_includes_tax: false,
          discount_percent: Math.min(100, Math.max(0, toNumber(l.discount_percent))).toFixed(2),
        })),
        payment_terms: paymentTerms,
        means_payment_id: Number(meansPaymentId) || 47,
        credit_due_date: paymentTerms === "credit" ? creditDueDate : null,
        payment_reference: paymentTerms === "cash" ? paymentReference.trim() : "",
        notes: notes.trim(),
      });
      inventoryToast.dismiss(loadingId);
      inventoryToast.success(
        "Factura creada como borrador",
        `Total calculado para ${selectedClient.company_name}. Ya puedes revisarla y emitirla a DIAN.`
      );
      setSelectedClient(null);
      setLines([]);
      setPaymentReference("");
      setCreditDueDate("");
      setNotes("");
      setTouchedFields({});
      setSubmitted(false);
      onCreated(String(created.id));
    } catch (err: unknown) {
      inventoryToast.dismiss(loadingId);
      const responseData = (err as { response?: { data?: unknown } })?.response?.data;
      const msg = inventoryApiError(responseData) || "No se pudo guardar la factura. Revisa los datos e inténtalo de nuevo.";
      setServerError(msg);
      inventoryToast.error("No se pudo guardar la factura", msg);
    } finally {
      setSubmitting(false);
    }
  };

  // Client missing optional-but-recommended DIAN fields
  const clientRecommendations = useMemo(() => {
    if (!selectedClient) return [];
    const tips: string[] = [];
    if (!selectedClient.email?.trim()) tips.push("correo electrónico para enviar PDF y XML");
    if (!selectedClient.mobile?.trim()) tips.push("teléfono de contacto");
    if (!selectedClient.address?.trim()) tips.push("dirección fiscal");
    return tips;
  }, [selectedClient]);

  const showClientErr = Boolean((submitted || touchedFields.client) && validation.clientError);
  const showCreditErr = Boolean((submitted || touchedFields.creditDueDate) && validation.creditDateError);
  const showNotesErr = Boolean((submitted || touchedFields.notes) && validation.notesError);
  const showRefErr = Boolean((submitted || touchedFields.paymentReference) && validation.refError);
  const selectedPaymentMeanLabel =
    paymentMeansOptions.find((o) => o.value === meansPaymentId)?.label || "Transferencia débito bancaria";

  const stepItems = [
    {
      num: 1,
      title: "Cliente",
      hint: selectedClient ? selectedClient.company_name : "Pendiente",
      done: validation.clientOk,
      hasErr: showClientErr,
      onClick: () => scrollToSection(stepClientRef),
    },
    {
      num: 2,
      title: "Conceptos",
      hint:
        lines.length === 0
          ? "Sin líneas"
          : `${lines.length} ${lines.length === 1 ? "línea" : "líneas"}`,
      done: validation.linesOk,
      hasErr: Boolean(submitted && (!validation.linesOk)),
      onClick: () => scrollToSection(stepLinesRef),
    },
    {
      num: 3,
      title: "Pago y emisión",
      hint: paymentTerms === "credit" ? (creditDueDate ? `Crédito · ${creditDueDate}` : "Crédito") : "Contado",
      done: validation.paymentOk && validation.clientOk && validation.linesOk,
      hasErr: Boolean(submitted && !validation.paymentOk),
      onClick: () => scrollToSection(stepPaymentRef),
    },
  ];

  const totalPreview = moneyResult.computed?.total ?? 0;

  return (
    <div className="invoice-builder-shell space-y-5">
      {/* Polite live region for deferred field error announcements */}
      <div aria-live="polite" className="visually-hidden">
        {liveAnnouncement}
      </div>

      {/* Interactive step-by-step progress strip */}
      <nav
        aria-label="Pasos para crear factura"
        className="flex flex-col gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-3.5 shadow-sm lg:flex-row lg:items-center lg:justify-between"
      >
        <ol className="grid min-w-0 flex-1 gap-2 sm:grid-cols-3">
          {stepItems.map((step) => (
            <li key={step.num} className="min-w-0">
              <button
                type="button"
                onClick={step.onClick}
                className={`flex min-h-[48px] w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                  step.hasErr
                    ? "border-[#E8B3BA] bg-[#FFF5F6] text-[#9B2C3F]"
                    : step.done
                    ? "border-[#B9E8D7] bg-[#F2FBF7] text-[#0F6B52]"
                    : "border-[#E6F1FA] bg-[#F8FCFF] text-[#39566F] hover:border-[#BFDDFB]"
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                    step.hasErr
                      ? "bg-[#C94455] text-white"
                      : step.done
                      ? "bg-[#178C68] text-white"
                      : "bg-[#E8F0FE] text-[#246FC1]"
                  }`}
                >
                  {step.hasErr ? (
                    <AlertCircle size={14} aria-hidden="true" />
                  ) : step.done ? (
                    <CheckCircle2 size={14} aria-hidden="true" />
                  ) : (
                    step.num
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold leading-tight text-[#102F4B]">
                    {step.num}. {step.title}
                  </span>
                  <span className="block truncate text-[11px] opacity-85">{step.hint}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>

        <div className="flex items-center justify-between gap-3 border-t border-[#EEF6FC] pt-3 lg:shrink-0 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
          <div className="min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-[#6C8398]">
              Total estimado
            </span>
            <span className="block text-lg font-extrabold tabular-nums text-[#246FC1]">
              {formatMoneyCOP(totalPreview)}
            </span>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
              environment === "production"
                ? "bg-[#D8F5EB] text-[#0F6B52]"
                : "bg-[#E8F0FE] text-[#246FC1]"
            }`}
          >
            {environment === "production" ? (
              <ShieldAlert size={13} aria-hidden="true" />
            ) : (
              <ShieldCheck size={13} aria-hidden="true" />
            )}
            {environment === "production" ? "Producción" : "Sandbox"}
          </span>
        </div>
      </nav>

      {/* Catalog error banner */}
      {catalogQuery.isError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-[#F5C6CD] bg-[#FFF5F6] p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 text-sm text-[#9B2C3F]">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold">No pudimos cargar el catálogo de clientes y planes</p>
              <p className="text-xs opacity-90">
                Puedes intentar recargar o crear el cliente y conceptos manualmente.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => catalogQuery.refetch()}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#E8B3BA] bg-white px-3.5 text-xs font-bold text-[#9B2C3F] hover:bg-[#FDEBED]"
          >
            <RefreshCw size={14} aria-hidden="true" /> Reintentar
          </button>
        </div>
      )}

      {/* Main responsive form */}
      <form onSubmit={handleSubmit} noValidate aria-label="Formulario para crear factura electrónica">
        <div className="invoice-builder-grid">
          {/* Left flow: Steps 1, 2, 3 (notes) */}
          <div className="min-w-0 space-y-5">
            {/* Validation / Server Error Summary */}
            {((submitted && !validation.isValid) || serverError) && (
              <div
                ref={errorSummaryRef}
                tabIndex={-1}
                role="alert"
                className="rounded-2xl border border-[#E8B3BA] bg-[#FFF5F6] p-4 text-[#9B2C3F] outline-none focus:ring-2 focus:ring-[#C94455]/30"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="text-sm font-bold">
                      {serverError
                        ? "El servidor rechazó el guardado"
                        : `Hay ${validation.issues.length} ${validation.issues.length === 1 ? "punto" : "puntos"} por completar antes de guardar`}
                    </p>
                    {serverError && <p className="text-xs leading-relaxed">{serverError}</p>}
                    {submitted && !validation.isValid && (
                      <ul className="space-y-1 text-xs">
                        {validation.issues.map((issue) => (
                          <li key={issue.id}>
                            <button
                              type="button"
                              onClick={() => focusIssueSection(issue.section)}
                              className="text-left font-semibold underline underline-offset-2 hover:text-[#781D2D]"
                            >
                              {issue.label}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 1: Cliente */}
            <section
              ref={stepClientRef}
              className={`scroll-mt-4 rounded-2xl border bg-white p-4 shadow-sm transition sm:p-5 space-y-4 ${
                showClientErr ? "border-[#E8B3BA]" : "border-[#D9ECFA]"
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">
                    <UserRound size={19} aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="admin-heading-balance text-sm font-bold text-[#102F4B] sm:text-[15px]">
                      1. Cliente a facturar <span aria-hidden="true" className="text-[#C94455]">*</span>
                    </h2>
                    <p className="admin-body-pretty text-xs text-[#6C8398]">
                      Busca por razón social, NIT o correo, o registra un cliente rápido para esta factura.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { setEditingCustomer(null); setCustomerModalOpen(true); }}
                  className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#BFDDFB] bg-[#E8F0FE] px-4 py-2 text-xs font-bold text-[#246FC1] transition hover:bg-[#D8E7FE]"
                >
                  <UserPlus size={15} aria-hidden="true" /> Nuevo cliente
                </button>
              </div>

              <div ref={clientSelectRef}>
                <label htmlFor="invoice-client-select" className="mb-1.5 block text-xs font-semibold text-[#39566F]">
                  Seleccionar cliente
                </label>
                <SearchableSelect
                  id="invoice-client-select"
                  options={clientOptions}
                  value={selectedClient?.key || ""}
                  onChange={(val) => {
                    const found = allClients.find((c) => c.key === val) || null;
                    setSelectedClient(found);
                    markTouched("client");
                    setServerError("");
                    if (found) {
                      inventoryToast.info(
                        "Cliente seleccionado",
                        `${found.company_name} · ${found.identity_document_code} ${found.dni}${found.verification_digit ? `-${found.verification_digit}` : ""}`
                      );
                    }
                  }}
                  placeholder="Buscar cliente por nombre, razón social, NIT o correo…"
                  searchPlaceholder="Escribe NIT, nombre o correo…"
                  emptyText="No encontramos ese cliente. Pulsa «Nuevo cliente» para crearlo."
                  loading={catalogQuery.isLoading}
                  invalid={showClientErr}
                  clearable
                  triggerClassName="h-11 leading-none"
                />
                <InlineError id="invoice-client-error" message={showClientErr ? validation.clientError : undefined} />
              </div>

              {selectedClient && (
                <div className="space-y-3 rounded-xl border border-[#BFDDFB] bg-[#F4F9FF] p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Building2 size={16} className="shrink-0 text-[#246FC1]" aria-hidden="true" />
                        <p className="min-w-0 break-words text-sm font-bold text-[#102F4B]">
                          {selectedClient.company_name}
                        </p>
                        <span className="inline-flex shrink-0 rounded-full border border-[#D9ECFA] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#246FC1]">
                          {selectedClient.identity_document_code} {selectedClient.dni}
                          {selectedClient.verification_digit ? `-${selectedClient.verification_digit}` : ""}
                        </span>
                        <span className="inline-flex shrink-0 rounded-full bg-[#E8F0FE] px-2 py-0.5 text-[10px] font-bold text-[#39566F]">
                          {selectedClient.type_organization_id === 2 ? "Persona natural" : "Persona jurídica"}
                        </span>
                      </div>
                      <dl className="grid gap-1 text-xs text-[#39566F] sm:grid-cols-3 sm:gap-3">
                        <div className="min-w-0">
                          <dt className="text-[10px] font-bold uppercase tracking-wider text-[#6C8398]">Correo</dt>
                          <dd className="truncate font-medium">{selectedClient.email || "Sin correo"}</dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-[10px] font-bold uppercase tracking-wider text-[#6C8398]">Teléfono</dt>
                          <dd className="truncate font-medium">{selectedClient.mobile || "Sin teléfono"}</dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-[10px] font-bold uppercase tracking-wider text-[#6C8398]">Dirección</dt>
                          <dd className="truncate font-medium">{selectedClient.address || "Sin dirección"}</dd>
                        </div>
                      </dl>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5" role="group" aria-label="Acciones del cliente seleccionado">
                      <button
                        type="button"
                        onClick={() => { setEditingCustomer(selectedClient); setCustomerModalOpen(true); }}
                        aria-label="Editar datos del cliente"
                        title="Editar cliente"
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[#D9ECFA] bg-white text-[#246FC1] transition hover:bg-[#E8F0FE]"
                      >
                        <Pencil size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedClient(null);
                          inventoryToast.info("Cliente quitado", "Selecciona otro cliente para continuar.");
                        }}
                        aria-label="Quitar cliente seleccionado"
                        title="Quitar cliente"
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[#F5C6CD] bg-white text-[#9B2C3F] transition hover:bg-[#FFF5F6]"
                      >
                        <X size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {clientRecommendations.length > 0 && (
                    <div className="flex items-start gap-2 rounded-lg border border-[#F3DFA8] bg-[#FFFBEF] px-3 py-2 text-xs text-[#7D5310]">
                      <Info size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                      <p className="min-w-0">
                        Recomendación para emisión DIAN: falta <strong>{clientRecommendations.join(", ")}</strong>. Puedes completarlo con el botón editar.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* STEP 2: Planes, combos y conceptos */}
            <section
              ref={stepLinesRef}
              className={`scroll-mt-4 rounded-2xl border bg-white p-4 shadow-sm transition sm:p-5 space-y-4 ${
                submitted && !validation.linesOk ? "border-[#E8B3BA]" : "border-[#D9ECFA]"
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">
                    <PackagePlus size={19} aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="admin-heading-balance text-sm font-bold text-[#102F4B] sm:text-[15px]">
                      2. Planes, combos y conceptos <span aria-hidden="true" className="text-[#C94455]">*</span>
                    </h2>
                    <p className="admin-body-pretty text-xs text-[#6C8398]">
                      Agrega planes o combos del catálogo NUVVI, o crea líneas personalizadas sin descontar inventario.
                    </p>
                  </div>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Ciclo de precios para planes y combos"
                  className="inline-flex shrink-0 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-1 text-xs font-bold"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={planCycle === "monthly"}
                    onClick={() => setPlanCycle("monthly")}
                    className={`min-h-[36px] flex-1 rounded-lg px-3.5 py-1.5 transition sm:flex-none ${
                      planCycle === "monthly" ? "bg-[#246FC1] text-white shadow-sm" : "text-[#39566F] hover:bg-white"
                    }`}
                  >
                    Mensual
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={planCycle === "yearly"}
                    onClick={() => setPlanCycle("yearly")}
                    className={`min-h-[36px] flex-1 rounded-lg px-3.5 py-1.5 transition sm:flex-none ${
                      planCycle === "yearly" ? "bg-[#246FC1] text-white shadow-sm" : "text-[#39566F] hover:bg-white"
                    }`}
                  >
                    Anual
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <div className="min-w-0 flex-1">
                  <SearchableSelect
                    options={planProductOptions}
                    value={planPickerValue}
                    onChange={handlePickPlanProduct}
                    placeholder={`Seleccionar plan o combo (${planCycle === "yearly" ? "Anual" : "Mensual"})…`}
                    searchPlaceholder="Buscar plan, combo o nómina…"
                    emptyText="No hay planes activos disponibles."
                    loading={catalogQuery.isLoading}
                    ariaLabel="Agregar plan o combo"
                    triggerClassName="h-11 leading-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddCustomLine}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#BFDDFB] bg-[#E8F0FE] px-4 text-xs font-bold text-[#246FC1] transition hover:bg-[#D8E7FE]"
                >
                  <Plus size={16} aria-hidden="true" /> Concepto personalizado
                </button>
              </div>

              {submitted && validation.linesEmptyError && (
                <InlineError id="invoice-lines-empty-error" message={validation.linesEmptyError} />
              )}

              {lines.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#BFDDFB] bg-[#F8FCFF] px-4 py-9 text-center">
                  <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E8F0FE] text-[#246FC1]">
                    <Sparkles size={20} aria-hidden="true" />
                  </div>
                  <p className="text-sm font-bold text-[#102F4B]">Agrega el primer concepto a la factura</p>
                  <p className="admin-body-pretty mx-auto mt-1 max-w-md text-xs text-[#6C8398]">
                    Elige un plan o combo del selector superior para traer nombre y precio automáticamente, o pulsa «Concepto personalizado».
                  </p>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {lines.map((line, idx) => {
                    const errs = lineErrorsById[line.id] || {};
                    const showNameErr = Boolean((submitted || touchedFields[`line:${line.id}:name`]) && errs.name);
                    const showQtyErr = Boolean((submitted || touchedFields[`line:${line.id}:quantity`]) && errs.quantity);
                    const showPriceErr = Boolean((submitted || touchedFields[`line:${line.id}:unit_price`]) && errs.unit_price);
                    const showDiscErr = Boolean((submitted || touchedFields[`line:${line.id}:discount_percent`]) && errs.discount_percent);
                    const showDescErr = Boolean((submitted || touchedFields[`line:${line.id}:description`]) && errs.description);

                    const lineCalc = moneyResult.computed?.lines[idx];
                    const lineReady = !hasLineErrors(errs);
                    const priceNum = toNumber(line.unit_price);
                    const discNum = toNumber(line.discount_percent);

                    return (
                      <article
                        key={line.id}
                        className={`space-y-3.5 rounded-2xl border p-4 transition ${
                          showNameErr || showQtyErr || showPriceErr || showDiscErr || showDescErr
                            ? "border-[#E8B3BA] bg-[#FFFCFD]"
                            : "border-[#DCEBFA] bg-[#FBFDFE]"
                        }`}
                      >
                        {/* Line header */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAF3FB] pb-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center rounded-full bg-[#E8F0FE] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#246FC1]">
                              #{idx + 1} · {line.sourceLabel}
                            </span>
                            {lineReady ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#D8F5EB] px-2 py-0.5 text-[11px] font-bold text-[#0F6B52]">
                                <CheckCircle2 size={11} aria-hidden="true" /> Listo
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF4E0] px-2 py-0.5 text-[11px] font-bold text-[#8A5A12]">
                                <AlertCircle size={11} aria-hidden="true" /> Por completar
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <div className="text-right mr-1">
                              <span className="block text-sm font-extrabold tabular-nums text-[#102F4B]">
                                {formatMoneyCOP(lineCalc?.total ?? 0)}
                              </span>
                              {lineCalc && (
                                <span className="block text-[10px] font-medium tabular-nums text-[#6C8398]">
                                  Neto {formatMoneyCOP(lineCalc.net_amount)}
                                  {lineCalc.tax_amount > 0 ? ` + IVA ${formatMoneyCOP(lineCalc.tax_amount)}` : " · Sin IVA"}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDuplicateLine(line)}
                              aria-label={`Duplicar línea ${idx + 1}`}
                              title="Duplicar línea"
                              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-[#D9ECFA] bg-white text-[#246FC1] transition hover:bg-[#E8F0FE]"
                            >
                              <Copy size={15} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveLine(line)}
                              aria-label={`Eliminar línea ${idx + 1}`}
                              title="Eliminar línea"
                              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-[#F5C6CD] bg-[#FFF5F6] text-[#9B2C3F] transition hover:bg-[#FDE8EB]"
                            >
                              <Trash2 size={15} aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {/* Row A: Concepto + IVA (generous widths so IVA text never clips) */}
                        <div className="grid gap-3 md:grid-cols-12">
                          <div className="md:col-span-7">
                            <label htmlFor={`line-name-${line.id}`} className="mb-1 block text-xs font-semibold text-[#39566F]">
                              Concepto / Plan <span aria-hidden="true" className="text-[#C94455]">*</span>
                            </label>
                            <input
                              id={`line-name-${line.id}`}
                              className={`${baseInputCls} ${
                                showNameErr ? errBorderCls : line.name.trim() && !errs.name ? okBorderCls : neutralBorderCls
                              }`}
                              value={line.name}
                              onChange={(e) => updateLine(line.id, { name: e.target.value })}
                              onBlur={() => markTouched(`line:${line.id}:name`)}
                              placeholder="Ej. Implementación inicial o Suscripción NUVVI"
                              maxLength={200}
                              data-custom-invalid={showNameErr ? "true" : undefined}
                              aria-invalid={showNameErr ? "true" : "false"}
                              aria-describedby={showNameErr ? `line-name-err-${line.id}` : undefined}
                              required
                            />
                            <InlineError id={`line-name-err-${line.id}`} message={showNameErr ? errs.name : undefined} />
                          </div>

                          <div className="md:col-span-5">
                            <label htmlFor={`line-tax-${line.id}`} className="mb-1 block text-xs font-semibold text-[#39566F]">
                              Impuesto (IVA)
                            </label>
                            <SearchableSelect
                              id={`line-tax-${line.id}`}
                              options={TAX_OPTIONS}
                              value={line.tax_rate}
                              onChange={(v) => updateLine(line.id, { tax_rate: v })}
                              searchable={false}
                              triggerClassName="h-11 leading-none"
                            />
                            <span className="mt-1 block text-[11px] text-[#6C8398]">
                              {Number(line.tax_rate) > 0
                                ? `Se suma ${Number(line.tax_rate)}% sobre el valor neto.`
                                : "No grava impuesto en esta línea."}
                            </span>
                          </div>
                        </div>

                        {/* Row B: Cantidad, Valor unitario, Descuento */}
                        <div className="grid gap-3 sm:grid-cols-3">
                          <div>
                            <label htmlFor={`line-qty-${line.id}`} className="mb-1 block text-xs font-semibold text-[#39566F]">
                              Cantidad <span aria-hidden="true" className="text-[#C94455]">*</span>
                            </label>
                            <input
                              id={`line-qty-${line.id}`}
                              type="text"
                              inputMode="decimal"
                              className={`${baseInputCls} tabular-nums ${showQtyErr ? errBorderCls : neutralBorderCls}`}
                              value={line.quantity}
                              onChange={(e) => {
                                const val = e.target.value.replace(/[^0-9.,]/g, "");
                                updateLine(line.id, { quantity: val });
                              }}
                              onBlur={() => {
                                markTouched(`line:${line.id}:quantity`);
                                announce(errs.quantity || "");
                              }}
                              placeholder="1"
                              data-custom-invalid={showQtyErr ? "true" : undefined}
                              aria-invalid={showQtyErr ? "true" : "false"}
                              aria-describedby={showQtyErr ? `line-qty-err-${line.id}` : undefined}
                              required
                            />
                            <InlineError id={`line-qty-err-${line.id}`} message={showQtyErr ? errs.quantity : undefined} />
                          </div>

                          <div>
                            <label htmlFor={`line-price-${line.id}`} className="mb-1 block text-xs font-semibold text-[#39566F]">
                              Valor unitario (COP) <span aria-hidden="true" className="text-[#C94455]">*</span>
                            </label>
                            <div className="relative">
                              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[#6C8398]">
                                $
                              </span>
                              <input
                                id={`line-price-${line.id}`}
                                type="text"
                                inputMode="decimal"
                                className={`${baseInputCls} pl-7 tabular-nums ${showPriceErr ? errBorderCls : neutralBorderCls}`}
                                value={line.unit_price}
                                onChange={(e) => {
                                  const val = e.target.value.replace(/[^0-9.,]/g, "");
                                  updateLine(line.id, { unit_price: val });
                                }}
                                onBlur={() => markTouched(`line:${line.id}:unit_price`)}
                                placeholder="39900"
                                data-custom-invalid={showPriceErr ? "true" : undefined}
                                aria-invalid={showPriceErr ? "true" : "false"}
                                aria-describedby={showPriceErr ? `line-price-err-${line.id}` : `line-price-hint-${line.id}`}
                                required
                              />
                            </div>
                            {!showPriceErr && (
                              <span id={`line-price-hint-${line.id}`} className="mt-1 block text-[11px] tabular-nums text-[#6C8398]">
                                {line.unit_price.trim() === ""
                                  ? "Valor antes de IVA."
                                  : priceNum === 0 && line.quote_only
                                  ? "Bajo cotización: ingresa el monto acordado."
                                  : `${formatMoneyCOP(priceNum)} c/u antes de IVA`}
                              </span>
                            )}
                            <InlineError id={`line-price-err-${line.id}`} message={showPriceErr ? errs.unit_price : undefined} />
                          </div>

                          <div>
                            <label htmlFor={`line-disc-${line.id}`} className="mb-1 block text-xs font-semibold text-[#39566F]">
                              Descuento (%)
                            </label>
                            <div className="relative">
                              <input
                                id={`line-disc-${line.id}`}
                                type="text"
                                inputMode="decimal"
                                className={`${baseInputCls} pr-8 tabular-nums ${showDiscErr ? errBorderCls : neutralBorderCls}`}
                                value={line.discount_percent}
                                onChange={(e) => {
                                  const val = e.target.value.replace(/[^0-9.,]/g, "");
                                  updateLine(line.id, { discount_percent: val });
                                }}
                                onBlur={() => markTouched(`line:${line.id}:discount_percent`)}
                                placeholder="0"
                                data-custom-invalid={showDiscErr ? "true" : undefined}
                                aria-invalid={showDiscErr ? "true" : "false"}
                                aria-describedby={showDiscErr ? `line-disc-err-${line.id}` : undefined}
                              />
                              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#6C8398]">
                                %
                              </span>
                            </div>
                            {!showDiscErr && lineCalc && discNum > 0 && (
                              <span className="mt-1 block text-[11px] font-semibold tabular-nums text-[#178C68]">
                                Ahorro: -{formatMoneyCOP(lineCalc.discount_amount)}
                              </span>
                            )}
                            <InlineError id={`line-disc-err-${line.id}`} message={showDiscErr ? errs.discount_percent : undefined} />
                          </div>
                        </div>

                        {/* Row C: Description */}
                        <div>
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <label htmlFor={`line-desc-${line.id}`} className="text-[11px] font-semibold text-[#6C8398]">
                              Descripción adicional (opcional · aparece en el PDF)
                            </label>
                            <span className="text-[10px] tabular-nums text-[#8CA3B7]">
                              {line.description.length}/{MAX_LINE_DESC}
                            </span>
                          </div>
                          <input
                            id={`line-desc-${line.id}`}
                            className={`${baseInputCls} min-h-[40px] border-[#E6F1FA] text-xs ${
                              showDescErr ? errBorderCls : "focus:border-[#246FC1] focus:ring-[#246FC1]/15"
                            }`}
                            value={line.description}
                            onChange={(e) => updateLine(line.id, { description: e.target.value })}
                            onBlur={() => markTouched(`line:${line.id}:description`)}
                            placeholder="Ej. Vigencia del periodo, alcance del servicio o detalles incluidos…"
                            maxLength={MAX_LINE_DESC}
                            aria-invalid={showDescErr ? "true" : "false"}
                          />
                          <InlineError id={`line-desc-err-${line.id}`} message={showDescErr ? errs.description : undefined} />
                        </div>
                      </article>
                    );
                  })}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#6C8398]">
                    <span>
                      Total de líneas: <strong className="text-[#102F4B]">{lines.length}</strong> / {MAX_LINES}
                    </span>
                    <button
                      type="button"
                      onClick={handleAddCustomLine}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-bold text-[#246FC1] transition hover:bg-[#E8F0FE]"
                    >
                      <Plus size={14} aria-hidden="true" /> Agregar otro concepto
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* STEP 3 (Optional Notes) */}
            <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-sm sm:p-5 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F4F9FF] text-[#246FC1]">
                    <FileText size={17} aria-hidden="true" />
                  </div>
                  <div>
                    <label htmlFor="invoice-notes" className="block text-sm font-bold text-[#102F4B]">
                      Observaciones para la factura (opcional)
                    </label>
                    <p className="text-xs text-[#6C8398]">
                      Se incluye en el documento electrónico y es visible para el cliente.
                    </p>
                  </div>
                </div>
                <span className={`shrink-0 text-[11px] tabular-nums font-semibold ${notes.length > MAX_NOTES ? "text-[#9B2C3F]" : "text-[#8CA3B7]"}`}>
                  {notes.length}/{MAX_NOTES}
                </span>
              </div>
              <textarea
                id="invoice-notes"
                rows={3}
                className={`admin-control w-full rounded-xl border bg-white px-3 py-2.5 text-base text-[#102F4B] placeholder:text-[#8CA3B7] transition-colors focus:outline-none focus:ring-2 sm:text-sm ${
                  showNotesErr ? errBorderCls : neutralBorderCls
                }`}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                onBlur={() => markTouched("notes")}
                maxLength={MAX_NOTES}
                placeholder="Ej. Gracias por confiar en NUVVI. Datos bancarios o condiciones del servicio…"
                aria-invalid={showNotesErr ? "true" : "false"}
              />
              <InlineError id="invoice-notes-error" message={showNotesErr ? validation.notesError : undefined} />
            </section>
          </div>

          {/* Right/Bottom: Summary and payment */}
          <aside ref={stepPaymentRef} className="invoice-builder-aside scroll-mt-4">
            <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-sm sm:p-5 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">
                    <Wallet size={19} aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-[#102F4B] sm:text-[15px]">3. Pago y resumen</h2>
                    <p className="text-[11px] text-[#6C8398]">Confirma condiciones y guarda el borrador.</p>
                  </div>
                </div>
              </div>

              {/* Environment notice */}
              <div
                className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                  environment === "production"
                    ? "border-[#B9E8D7] bg-[#F2FBF7] text-[#0F6B52]"
                    : "border-[#D9ECFA] bg-[#F4F9FF] text-[#246FC1]"
                }`}
              >
                {environment === "production" ? (
                  <ShieldAlert size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                ) : (
                  <ShieldCheck size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                )}
                <p className="min-w-0 leading-relaxed">
                  Ambiente activo:{" "}
                  <strong>{environment === "production" ? "Producción (DIAN real)" : "Sandbox (pruebas)"}</strong>.
                  Se guardará primero como borrador antes de emitir.
                </p>
              </div>

              {/* Container-aware 2-col split on tablet / MacBook 13", single col in sticky aside */}
              <div className="invoice-payment-grid">
                {/* Payment controls */}
                <fieldset className="space-y-3.5 min-w-0">
                  <legend className="text-xs font-bold uppercase tracking-wider text-[#6C8398]">
                    Condiciones de pago
                  </legend>

                  <div>
                    <span className="mb-1.5 block text-xs font-semibold text-[#39566F]">Forma de pago</span>
                    <div role="radiogroup" aria-label="Forma de pago" className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={paymentTerms === "cash"}
                        onClick={() => setPaymentTerms("cash")}
                        className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition ${
                          paymentTerms === "cash"
                            ? "border-[#246FC1] bg-[#E8F0FE] text-[#246FC1] shadow-sm"
                            : "border-[#D9ECFA] bg-white text-[#39566F] hover:bg-[#F8FCFF]"
                        }`}
                      >
                        Contado
                      </button>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={paymentTerms === "credit"}
                        onClick={() => setPaymentTerms("credit")}
                        className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition ${
                          paymentTerms === "credit"
                            ? "border-[#246FC1] bg-[#E8F0FE] text-[#246FC1] shadow-sm"
                            : "border-[#D9ECFA] bg-white text-[#39566F] hover:bg-[#F8FCFF]"
                        }`}
                      >
                        Crédito
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="invoice-payment-mean" className="mb-1 block text-xs font-semibold text-[#39566F]">
                      Medio de pago DIAN <span aria-hidden="true" className="text-[#C94455]">*</span>
                    </label>
                    <SearchableSelect
                      id="invoice-payment-mean"
                      options={paymentMeansOptions}
                      value={meansPaymentId}
                      onChange={(v) => {
                        setMeansPaymentId(v);
                        markTouched("meansPaymentId");
                      }}
                      placeholder="Seleccionar medio de pago"
                      searchPlaceholder="Buscar medio o código…"
                      triggerClassName="h-11 leading-none"
                    />
                    <span className="mt-1 block text-[11px] text-[#6C8398] truncate">
                      Seleccionado: {selectedPaymentMeanLabel}
                    </span>
                  </div>

                  {paymentTerms === "credit" ? (
                    <div>
                      <label htmlFor="invoice-credit-due" className="mb-1 block text-xs font-semibold text-[#39566F]">
                        Fecha de vencimiento <span aria-hidden="true" className="text-[#C94455]">*</span>
                      </label>
                      <input
                        ref={creditDateRef}
                        id="invoice-credit-due"
                        type="date"
                        min={todayIso}
                        className={`${baseInputCls} ${showCreditErr ? errBorderCls : neutralBorderCls}`}
                        value={creditDueDate}
                        onChange={(e) => setCreditDueDate(e.target.value)}
                        onBlur={() => markTouched("creditDueDate")}
                        data-custom-invalid={showCreditErr ? "true" : undefined}
                        aria-invalid={showCreditErr ? "true" : "false"}
                        aria-describedby={showCreditErr ? "invoice-credit-err" : "invoice-credit-hint"}
                        required
                      />
                      {!showCreditErr && (
                        <span id="invoice-credit-hint" className="mt-1 block text-[11px] text-[#6C8398]">
                          Debe ser igual o posterior a hoy ({todayIso}).
                        </span>
                      )}
                      <InlineError id="invoice-credit-err" message={showCreditErr ? validation.creditDateError : undefined} />
                    </div>
                  ) : (
                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label htmlFor="invoice-payment-ref" className="text-xs font-semibold text-[#39566F]">
                          Referencia de pago (opcional)
                        </label>
                        {paymentReference.length > 80 && (
                          <span className="text-[10px] tabular-nums text-[#6C8398]">
                            {paymentReference.length}/{MAX_REF}
                          </span>
                        )}
                      </div>
                      <input
                        id="invoice-payment-ref"
                        className={`${baseInputCls} ${showRefErr ? errBorderCls : neutralBorderCls}`}
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                        onBlur={() => markTouched("paymentReference")}
                        maxLength={MAX_REF}
                        placeholder="Ej. ref. Wompi, comprobante o PSE"
                        aria-invalid={showRefErr ? "true" : "false"}
                      />
                      <InlineError id="invoice-ref-err" message={showRefErr ? validation.refError : undefined} />
                    </div>
                  )}
                </fieldset>

                {/* Totals breakdown & submit */}
                <div className="flex flex-col justify-between gap-4 min-w-0">
                  <div className="space-y-2.5 rounded-2xl border border-[#E6F1FA] bg-[#F8FCFF] p-4 text-sm">
                    <div className="flex items-center justify-between gap-2 text-[#39566F]">
                      <span>Subtotal bruto</span>
                      <span className="font-semibold tabular-nums text-[#102F4B]">
                        {formatMoneyCOP(moneyResult.computed?.subtotal_gross ?? 0)}
                      </span>
                    </div>
                    {(moneyResult.computed?.line_discount_total ?? 0) > 0 && (
                      <div className="flex items-center justify-between gap-2 text-[#178C68]">
                        <span>Descuentos</span>
                        <span className="font-semibold tabular-nums">
                          -{formatMoneyCOP(moneyResult.computed?.line_discount_total ?? 0)}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2 text-[#39566F]">
                      <span>Subtotal neto</span>
                      <span className="font-semibold tabular-nums text-[#102F4B]">
                        {formatMoneyCOP(moneyResult.computed?.subtotal_net ?? 0)}
                      </span>
                    </div>

                    {moneyResult.computed && moneyResult.computed.tax_groups.length > 0 ? (
                      moneyResult.computed.tax_groups.map((grp) => (
                        <div key={`${grp.tax_id}-${grp.rate}`} className="flex items-center justify-between gap-2 text-xs text-[#526E85]">
                          <span>
                            {grp.name} <span className="text-[#8CA3B7]">(base {formatMoneyCOP(grp.taxable_base)})</span>
                          </span>
                          <span className="font-semibold tabular-nums text-[#102F4B]">
                            {formatMoneyCOP(grp.amount)}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-[#39566F]">
                        <span>Impuestos (IVA)</span>
                        <span className="font-semibold tabular-nums text-[#102F4B]">$ 0</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 border-t border-[#D9ECFA] pt-3 text-base font-extrabold text-[#246FC1]">
                      <span>Total a facturar</span>
                      <span className="tabular-nums">{formatMoneyCOP(totalPreview)}</span>
                    </div>

                    {moneyResult.error && (
                      <p className="flex items-start gap-1.5 rounded-lg bg-[#FFF5F6] px-2.5 py-2 text-xs font-medium text-[#9B2C3F]">
                        <AlertCircle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                        <span>{moneyResult.error}</span>
                      </p>
                    )}
                    <p className="text-[10px] leading-snug text-[#6C8398]">
                      Estimación local exacta en centavos (HALF_UP). El servidor recalcula la fuente de verdad al guardar.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#246FC1] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D5FA8] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <ReceiptText size={17} aria-hidden="true" />
                      {submitting
                        ? "Guardando borrador…"
                        : totalPreview > 0
                        ? `Guardar borrador · ${formatMoneyCOP(totalPreview)}`
                        : "Guardar y revisar factura"}
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => navigate("/admin/facturacion")}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-3 text-xs font-bold text-[#39566F] transition hover:bg-[#F8FCFF]"
                      >
                        <ArrowLeft size={14} aria-hidden="true" /> Facturas
                      </button>
                      <button
                        type="button"
                        disabled={!hasUnsavedContent || submitting}
                        onClick={() => setResetConfirmOpen(true)}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#F5C6CD] bg-white px-3 text-xs font-bold text-[#9B2C3F] transition hover:bg-[#FFF5F6] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <RotateCcw size={14} aria-hidden="true" /> Limpiar
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <p className="border-t border-[#EEF6FC] pt-3 text-center text-[11px] text-[#6C8398]">
                Emisión como <strong className="text-[#102F4B]">{data?.issuer?.legal_name || "cuenta principal"}</strong> · Sin manejo de inventario.
              </p>
            </div>
          </aside>
        </div>
      </form>

      {/* Modal: crear/editar cliente rápido */}
      <AdminQuickCustomerModal
        open={customerModalOpen}
        catalogs={data?.catalogs}
        initialCustomer={editingCustomer}
        onClose={() => { setCustomerModalOpen(false); setEditingCustomer(null); }}
        onConfirm={(customer) => {
          setCustomClients((curr) => [customer, ...curr.filter((c) => c.dni !== customer.dni)]);
          setSelectedClient(customer);
          markTouched("client");
          setServerError("");
        }}
      />

      {/* Modal: confirmar limpieza del formulario */}
      <Modal
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        title="Limpiar borrador en pantalla"
        description="Se borrará el cliente seleccionado, los conceptos y las notas que aún no has guardado."
        size="sm"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setResetConfirmOpen(false)}
              className="min-h-[42px] rounded-xl border border-[#D9ECFA] bg-white px-4 text-xs font-bold text-[#39566F] hover:bg-[#F8FCFF]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#C94455] px-4 text-xs font-bold text-white hover:bg-[#A63544]"
            >
              <RotateCcw size={14} aria-hidden="true" /> Sí, limpiar todo
            </button>
          </div>
        }
      >
        <p className="text-sm text-[#39566F]">
          Esta acción no afecta las facturas ya guardadas en el sistema. ¿Deseas empezar de nuevo?
        </p>
      </Modal>
    </div>
  );
}
