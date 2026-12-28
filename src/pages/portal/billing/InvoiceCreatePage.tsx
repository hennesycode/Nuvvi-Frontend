import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  Loader2,
  Package,
  Pencil,
  Plus,
  ReceiptText,
  Save,
  Search,
  Trash2,
  UserRound,
  UserRoundPlus,
  Wallet,
} from "lucide-react";
import apiClient from "@/api/client";
import { FiscalHealthBanner } from "@/components/invoicing/FiscalHealthBanner";
import { API_URL } from "@/config/env";
import type { PortalContextData } from "@/components/layout/PortalLayout";
import { Modal } from "@/components/ui/Modal";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { cn } from "@/lib/utils";
import type { InventoryPage } from "../inventoryMeta";
import { inventoryApiError } from "../inventoryValidation";
import { inventoryToast } from "../inventoryToast";
import { loadInventoryPages } from "../inventoryPagination";
import { activeStockLocations } from "../stockOptions";
import { stockKey, useLocationStock } from "../useLocationStock";
import { useDebouncedValue } from "../useInventoryAvailability";
import { ProductThumb } from "../products/productsUi";
import { ProductWizard } from "../products/ProductWizard";
import type {
  ProductDetailRecord,
  ProductListRow,
  ProductLocationOption,
  ProductVariantRecord,
  ProductWarehouseOption,
  SignedImageUrls,
} from "../products/productTypes";
import { ClientModal } from "./ClientModal";
import { FiscalPreparationModal } from "./FiscalPreparationModal";
import { EmissionConfirmModal, EmissionProgressModal, EmissionResultModal } from "./EmissionModals";
import type { EmissionResolution, EmissionState, EmissionSummary } from "./EmissionModals";
import type { CatalogRecord, ContactRow, InvoiceRow } from "./billingTypes";
import { MoneyError, computeMoney, formatMoneyCOP, toNumber } from "./money";
import type { MoneyLineInput, MoneyTax } from "./money";

const field = "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]";
const primary = "rounded-xl bg-[#246FC1] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50";
const secondary = "rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-xs font-bold text-[#246FC1] disabled:opacity-40";
const MANAGE_ROLES = ["Titular", "Owner", "Admin", "Accountant", "Seller"];
const PRICE_ROLES = ["Titular", "Owner", "Admin", "Accountant"];
const PAYMENT_MEANS_NAMES: Record<string, string> = {
  "1": "Instrumento no definido",
  "2": "Crédito ACH",
  "3": "Débito ACH",
  "4": "Reversión débito de demanda ACH",
  "5": "Reversión crédito de demanda ACH",
  "6": "Crédito de demanda ACH",
  "7": "Débito de demanda ACH",
  "8": "Mantener",
  "9": "Clearing nacional o regional",
  "10": "Efectivo",
  "11": "Reversión crédito de ahorro",
  "12": "Reversión débito de ahorro",
  "13": "Crédito de ahorro",
  "14": "Débito de ahorro",
  "15": "Bookentry crédito",
  "16": "Bookentry débito",
  "17": "Concentración de demanda en efectivo / Desembolso crédito (CCD)",
  "18": "Concentración de demanda en efectivo / Desembolso débito (CCD)",
  "19": "Crédito pago corporativo (CTP)",
  "20": "Cheque",
  "21": "Proyecto bancario",
  "22": "Proyecto bancario certificado",
  "23": "Cheque bancario",
  "24": "Nota cambiaria esperando aceptación",
  "25": "Cheque certificado",
  "26": "Cheque local",
  "27": "Débito pago corporativo (CTP)",
  "28": "Crédito intercambio corporativo (CTX)",
  "29": "Débito intercambio corporativo (CTX)",
  "30": "Transferencia crédito",
  "31": "Transferencia débito",
  "32": "Concentración de demanda en efectivo / Desembolso crédito plus (CCD+)",
  "33": "Concentración de demanda en efectivo / Desembolso débito plus (CCD+)",
  "34": "Pago y depósito preacordado (PPD)",
  "35": "Concentración de ahorro / Desembolso crédito (CCD)",
  "36": "Concentración de ahorro / Desembolso débito (CCD)",
  "37": "Pago corporativo de ahorro crédito (CTP)",
  "38": "Pago corporativo de ahorro débito (CTP)",
  "39": "Crédito intercambio corporativo de ahorro (CTX)",
  "40": "Débito intercambio corporativo de ahorro (CTX)",
  "41": "Concentración de ahorro / Desembolso crédito plus (CCD+)",
  "42": "Consignación bancaria",
  "43": "Concentración de ahorro / Desembolso débito plus (CCD+)",
  "44": "Nota cambiaria",
  "45": "Transferencia crédito bancaria",
  "46": "Transferencia débito interbancario",
  "47": "Transferencia débito bancaria",
  "48": "Tarjeta de crédito",
  "49": "Tarjeta débito",
  "50": "Postgiro",
  "51": "Telex estándar bancario",
  "52": "Pago comercial urgente",
  "53": "Pago tesorería urgente",
  "60": "Nota promisoria",
  "61": "Nota promisoria firmada por el acreedor",
  "62": "Nota promisoria firmada por el acreedor, avalada por el banco",
  "63": "Nota promisoria firmada por el acreedor, avalada por un tercero",
  "64": "Nota promisoria firmada por el banco",
  "65": "Nota promisoria firmada por el banco y avalada por otro banco",
  "66": "Nota promisoria firmada",
  "67": "Nota promisoria firmada por un tercero y avalada por un banco",
  "70": "Retiro de nota por el acreedor",
  "71": "Bonos",
  "72": "Vales",
  "74": "Retiro de nota por el acreedor sobre un banco",
  "75": "Retiro de nota por el acreedor, avalada por otro banco",
  "76": "Retiro de nota por el acreedor, avalada por un tercero",
  "77": "Retiro de nota por el acreedor sobre un tercero",
  "78": "Retiro de nota por el acreedor sobre un tercero avalada por un banco",
  "91": "Nota bancaria transferible",
  "92": "Cheque local transferible",
  "93": "Giro referenciado",
  "94": "Giro urgente",
  "95": "Giro formato abierto",
  "96": "Método de pago solicitado no usado",
  "97": "Clearing entre partners",
};
const PRIORITY_PAYMENT_MEANS = [10, 47, 49, 48, 42, 20, 30, 31, 1];

type CustomerDraft = {
  id?: string;
  company_name: string;
  dni: string;
  email: string;
  identity_document_id: string;
  identity_document_code?: string;
  type_organization_id?: number;
  tax_regime_id?: string;
  tax_level_id?: string;
  country_id?: string;
  department_id?: string;
  city_id?: string;
  address?: string;
  postal_code?: string;
  mobile?: string;
  verification_digit?: string;
  consumer_final?: boolean;
  contact_id?: string;
};

type InvoiceLineDraft = {
  key: string;
  variant_id: number;
  product_id: number;
  product_name: string;
  variant_sku: string;
  variant_label: string;
  unit_name: string;
  quantity: string;
  unit_price: string;
  price_includes_tax: boolean;
  taxes: MoneyTax[];
  tax_behavior: string;
  discount_type: "" | "percent" | "amount";
  discount_value: string;
  discount_reason: string;
  image_id?: number | null;
  image_urls?: SignedImageUrls;
};

type PaymentDraft = {
  key: string;
  payment_method_id: 1 | 2;
  means_payment_id: number;
  means_payment_name: string;
  value_paid: string;
  reference: string;
  due_date: string;
  duration_days: string;
  auto_value?: boolean;
};

type DraftPayload = {
  client_uuid?: string;
  version?: number;
  customer_id?: string;
  customer?: Record<string, unknown>;
  warehouse_id?: number | null;
  location_id?: number | null;
  notes?: string;
  payment_terms?: "cash" | "credit";
  credit_due_date?: string | null;
  credit_days?: number | null;
  global_discount?: { type: string; value: string };
  lines: Array<Record<string, unknown>>;
  payments: Array<Record<string, unknown>>;
};

function newKey() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function newClientUuid() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function withoutKey<T extends { key: string }>(item: T) {
  const copy: Record<string, unknown> = { ...item };
  delete copy.key;
  return copy;
}

function safeErrorMessage(error: any, fallback: string) {
  const detail = inventoryApiError(error?.response?.data) || error?.message || fallback;
  if (typeof detail === "string" && (detail.includes("<!DOCTYPE") || detail.includes("<html"))) {
    return "El servidor no pudo guardar la factura. Intenta de nuevo.";
  }
  return String(detail).slice(0, 300);
}

function taxLabel(taxes: MoneyTax[], behavior: string) {
  if (taxes.length) {
    return taxes
      .map((tax) => {
        const name = String(tax.name || "Impuesto").trim();
        if (toNumber(tax.fixed_amount) > 0) return `${name} $${formatMoneyCOP(tax.fixed_amount)}`;
        return name.includes("%") ? name : `${name} ${toNumber(tax.rate)}%`;
      })
      .join(" + ");
  }
  if (behavior === "exempt") return "Exento";
  if (behavior === "excluded") return "Excluido";
  return "Sin impuesto";
}

function formatAmountDisplay(raw: string, decimals = 0) {
  const normalized = String(raw ?? "").replace(",", ".");
  if (!normalized) return "";
  const [intPart, decPart] = normalized.split(".");
  const intDigits = (intPart || "0").replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  const formattedInt = intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  if (decimals > 0 && decPart !== undefined) {
    const dec = decPart.replace(/\D/g, "").slice(0, decimals);
    return dec ? `${formattedInt || "0"},${dec}` : formattedInt;
  }
  return formattedInt;
}

function parseAmountDisplay(display: string, decimals = 0) {
  const cleaned = display.replace(/\./g, "").replace(",", ".");
  const numeric = cleaned.replace(decimals > 0 ? /[^\d.]/g : /\D/g, "");
  if (decimals === 0) return numeric;
  const [intPart, ...rest] = numeric.split(".");
  const dec = rest.join("").slice(0, decimals);
  return dec ? `${intPart || "0"}.${dec}` : intPart || "";
}

function AmountInput({
  value,
  onChange,
  decimals = 0,
  className = "",
  ariaLabel,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  decimals?: number;
  className?: string;
  ariaLabel?: string;
  disabled?: boolean;
}) {
  return (
    <div className={`relative ${className}`}>
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#526E85]">$</span>
      <input
        className={`${field} pl-7`}
        inputMode="decimal"
        value={formatAmountDisplay(value, decimals)}
        onChange={(event) => onChange(parseAmountDisplay(event.target.value, decimals))}
        aria-label={ariaLabel}
        disabled={disabled}
      />
    </div>
  );
}

function PercentInput({
  value,
  onChange,
  ariaLabel,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
  disabled?: boolean;
}) {
  return (
    <div className="relative">
      <input
        className={`${field} pr-8`}
        inputMode="numeric"
        value={formatAmountDisplay(value, 0)}
        onChange={(event) => onChange(parseAmountDisplay(event.target.value, 0))}
        aria-label={ariaLabel}
        disabled={disabled}
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#526E85]">%</span>
    </div>
  );
}

function contactToCustomer(contact: ContactRow): CustomerDraft {
  return {
    id: contact.id,
    contact_id: contact.id,
    company_name: contact.company_name,
    dni: contact.dni,
    email: contact.email,
    identity_document_id: String(contact.identity_document_id || "1"),
    identity_document_code: contact.identity_document_code,
    type_organization_id: contact.type_organization_id,
    tax_regime_id: contact.tax_regime_id,
    tax_level_id: contact.tax_level_id,
    country_id: contact.country_id,
    department_id: contact.department_id,
    city_id: contact.city_id,
    address: contact.address,
    postal_code: contact.postal_code,
    mobile: contact.mobile,
    verification_digit: contact.verification_digit,
  };
}

function consumerFinalCustomer(): CustomerDraft {
  return {
    company_name: "Consumidor final",
    dni: "222222222222",
    email: "",
    identity_document_id: "1",
    identity_document_code: "13",
    type_organization_id: 2,
    tax_regime_id: "2",
    tax_level_id: "5",
    country_id: "45",
    postal_code: "000000",
    consumer_final: true,
  };
}

export function InvoiceCreatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const draftId = searchParams.get("draft") || "";
  const { portal, isLoading } = useOutletContext<{ portal?: PortalContextData; isLoading: boolean }>();
  const company = portal?.active_company;
  const companyId = company?.id || "";
  const companyName = company?.legal_name || "";
  const companyNit = company?.nit || "";
  const role = company?.role_label || "";
  const canManage = MANAGE_ROLES.includes(role);
  const canEditPrice = PRICE_ROLES.includes(role);

  const [customer, setCustomer] = useState<CustomerDraft | null>(null);
  const [clientQuery, setClientQuery] = useState("");
  const clientSearch = useDebouncedValue(clientQuery.trim(), 320);
  const [clientResultsOpen, setClientResultsOpen] = useState(false);
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<ContactRow | null>(null);
  const [warehouse, setWarehouse] = useState("");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [globalType, setGlobalType] = useState<"" | "percent" | "amount">("");
  const [globalValue, setGlobalValue] = useState("0");
  const [lines, setLines] = useState<InvoiceLineDraft[]>([]);
  const [payments, setPayments] = useState<PaymentDraft[]>([]);
  const [productSearch, setProductSearch] = useState("");
  const productQuery = useDebouncedValue(productSearch.trim(), 300);
  const [pendingProduct, setPendingProduct] = useState<ProductDetailRecord | null>(null);
  const [addingProductId, setAddingProductId] = useState<number | null>(null);
  const [productWizardOpen, setProductWizardOpen] = useState(false);
  const [discountKey, setDiscountKey] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [fiscalOpen, setFiscalOpen] = useState(false);
  const [confirmData, setConfirmData] = useState<{ invoiceId: string; summary: EmissionSummary; resolutions: EmissionResolution[] } | null>(null);
  const [emissionInvoiceId, setEmissionInvoiceId] = useState("");
  const [emissionTotal, setEmissionTotal] = useState(0);
  const [progressOpen, setProgressOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [emissionState, setEmissionState] = useState<EmissionState>({
    invoiceStatus: "prepared",
    attemptStatus: "queued",
    fiscalNumber: "",
    cufe: "",
    inventoryState: "",
    quotaState: "",
    lastError: "",
    rejectionReason: "",
    simulated: false,
  });
  const [emissionBusy, setEmissionBusy] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [draftVersion, setDraftVersion] = useState<number | null>(null);
  const [clientUuid, setClientUuid] = useState(() => newClientUuid());
  const [savedSnapshot, setSavedSnapshot] = useState("");
  const [lastSavedAt, setLastSavedAt] = useState<string>("");
  const loadedDraft = useRef<string>("");
  const settledEmission = useRef<string>("");
  const settlementTimer = useRef<number | null>(null);

  const dirtySnapshot = useMemo(
    () =>
      JSON.stringify({
        customer,
        warehouse,
        location,
        notes,
        globalType,
        globalValue,
        lines: lines.map(withoutKey),
        payments: payments.map(withoutKey),
      }),
    [customer, warehouse, location, notes, globalType, globalValue, lines, payments]
  );
  const dirty = Boolean(savedSnapshot) ? dirtySnapshot !== savedSnapshot : Boolean(customer || lines.length || payments.length || notes || warehouse || location);

  useEffect(() => {
    if (!isLoading && !companyId) navigate("/app/facturacion", { replace: true });
  }, [isLoading, companyId, navigate]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const options = useQuery({
    queryKey: ["invoice-options", companyId],
    enabled: Boolean(companyId),
    retry: false,
    staleTime: 60_000,
    queryFn: async () => {
      const getAll = <T,>(resource: string) =>
        loadInventoryPages<T>(async (page) =>
          (
            await apiClient.get<InventoryPage<T>>(`/inventory/${resource}/`, {
              params: { company_id: companyId, page, page_size: 100 },
            })
          ).data
        );
      const [warehouses, locations] = await Promise.all([getAll<ProductWarehouseOption>("warehouses"), getAll<ProductLocationOption>("locations")]);
      return { warehouses, locations };
    },
  });

  const catalogsQuery = useQuery({
    queryKey: ["billing-catalogs", companyId],
    enabled: Boolean(companyId),
    retry: false,
    staleTime: 5 * 60_000,
    queryFn: async () => (await apiClient.get<Record<string, CatalogRecord[]>>("/portal/catalogs/", { params: { company_id: companyId } })).data,
  });
  const paymentMeans = useMemo(() => {
    const items = catalogsQuery.data?.payment_means;
    const mapped = items?.length
      ? items
          .map((item) => {
            const raw = item as Record<string, unknown>;
            const id = toNumber((raw.id ?? raw.code) as string | number | null | undefined);
            const codeKey = String(raw.code ?? raw.id ?? id).trim();
            const knownName = PAYMENT_MEANS_NAMES[codeKey] || PAYMENT_MEANS_NAMES[String(id)];
            const rawLabel = String(
              raw.name_means_payment ||
                raw.means_payment ||
                raw.name_payment ||
                raw.name ||
                raw.description ||
                raw.label ||
                ""
            ).trim();
            const isNumericOnly = /^\d+$/.test(rawLabel);
            const name = (!isNumericOnly && rawLabel) || knownName || "";
            return { id, name };
          })
          .filter((item) => item.id > 0 && item.name)
      : [
          { id: 10, name: "Efectivo" },
          { id: 47, name: "Transferencia débito bancaria" },
          { id: 49, name: "Tarjeta débito" },
          { id: 48, name: "Tarjeta de crédito" },
          { id: 42, name: "Consignación bancaria" },
          { id: 20, name: "Cheque" },
        ];
    const seen = new Set<number>();
    const unique = mapped.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
    return unique.sort((a, b) => {
      const idxA = PRIORITY_PAYMENT_MEANS.indexOf(a.id);
      const idxB = PRIORITY_PAYMENT_MEANS.indexOf(b.id);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.name.localeCompare(b.name, "es-CO");
    });
  }, [catalogsQuery.data?.payment_means]);

  const contacts = useQuery({
    queryKey: ["billing-contacts", companyId, clientSearch],
    enabled: Boolean(companyId) && clientSearch.length >= 2,
    retry: false,
    queryFn: async () =>
      (
        await apiClient.get<InventoryPage<ContactRow>>("/portal/contacts/", {
          params: { company_id: companyId, search: clientSearch, contact_type: "customer", is_active: true, page_size: 10 },
        })
      ).data,
  });

  const products = useQuery({
    queryKey: ["invoice-products", companyId, productQuery],
    enabled: Boolean(companyId) && productQuery.length >= 2,
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await apiClient.get<InventoryPage<ProductListRow>>("/inventory/products/", {
          params: { company_id: companyId, search: productQuery, page_size: 8, is_active: true },
        })
      ).data,
  });

  const availability = useLocationStock(companyId, [location], Boolean(location));
  const availableFor = (variantId: number) => (availability.data ? availability.data.get(stockKey(variantId, location)) ?? 0 : null);

  const locations = activeStockLocations(options.data?.locations || [], options.data?.warehouses || []);
  const selectedLocationInfo = useMemo(
    () => locations.find((item) => String(item.id) === location) || null,
    [locations, location]
  );

  const money = useMemo(() => {
    try {
      const result = computeMoney(
        lines.map<MoneyLineInput>((line) => ({
          quantity: line.quantity,
          unit_price: line.unit_price,
          price_includes_tax: line.price_includes_tax,
          taxes: line.taxes,
          discount_type: line.discount_type,
          discount_value: line.discount_value,
          tax_behavior: line.tax_behavior,
        })),
        { type: globalType, value: globalValue }
      );
      return { result, error: "" };
    } catch (error) {
      return { result: null, error: error instanceof MoneyError ? error.message : "No se pudo calcular la factura." };
    }
  }, [lines, globalType, globalValue]);

  const stockErrors = useMemo(() => {
    const result = new Map<string, string>();
    if (!location) return result;
    lines.forEach((line) => {
      const available = availability.data ? availability.data.get(stockKey(line.variant_id, location)) ?? 0 : null;
      if (available === null) return;
      if (toNumber(line.quantity) > available + 1e-9) {
        result.set(line.key, `Disponible: ${available.toLocaleString("es-CO", { maximumFractionDigits: 3 })}`);
      }
    });
    return result;
  }, [lines, location, availability.data]);

  const paymentsTotal = payments.reduce((total, payment) => total + toNumber(payment.value_paid), 0);
  const cashPaidTotal = payments
    .filter((payment) => payment.payment_method_id !== 2)
    .reduce((total, payment) => total + toNumber(payment.value_paid), 0);
  const creditTotal = payments
    .filter((payment) => payment.payment_method_id === 2)
    .reduce((total, payment) => total + toNumber(payment.value_paid), 0);
  const draftTotal = money.result?.total ?? 0;
  const balanceDue = Math.max(Math.round(draftTotal * 100 - cashPaidTotal * 100) / 100, 0);
  const defaultPaymentMeans = useMemo(
    () => paymentMeans.find((item) => /efectivo/i.test(item.name)) || paymentMeans[0] || { id: 10, name: "Efectivo" },
    [paymentMeans]
  );
  const paymentMeanOptions = useMemo(
    () => paymentMeans.map((item) => ({ value: String(item.id), label: item.name })),
    [paymentMeans]
  );
  const creditMissingDue = payments.some((payment) => payment.payment_method_id === 2 && !payment.due_date);

  useEffect(() => {
    if (!lines.length) {
      setPayments((current) => (current.length === 1 && current[0].auto_value ? [] : current));
      return;
    }
    setPayments((current) => {
      if (!current.length) {
        return [
          {
            key: newKey(),
            payment_method_id: 1,
            means_payment_id: defaultPaymentMeans.id,
            means_payment_name: defaultPaymentMeans.name,
            value_paid: draftTotal ? String(draftTotal) : "0",
            reference: "",
            due_date: "",
            duration_days: "",
            auto_value: true,
          },
        ];
      }
      if (current.length === 1 && current[0].auto_value) {
        const only = current[0];
        const nextValue = draftTotal ? String(draftTotal) : "0";
        const nextMeansId = paymentMeans.some((item) => item.id === only.means_payment_id) ? only.means_payment_id : defaultPaymentMeans.id;
        const nextMeansName = paymentMeans.find((item) => item.id === nextMeansId)?.name || defaultPaymentMeans.name;
        if (only.value_paid !== nextValue || only.means_payment_id !== nextMeansId || only.means_payment_name !== nextMeansName) {
          return [{ ...only, value_paid: nextValue, means_payment_id: nextMeansId, means_payment_name: nextMeansName }];
        }
      }
      return current;
    });
  }, [draftTotal, defaultPaymentMeans, lines.length, paymentMeans]);

  const updatePayment = (key: string, changes: Partial<PaymentDraft>) =>
    setPayments((current) => current.map((payment) => (payment.key === key ? { ...payment, ...changes } : payment)));

  const draftQuery = useQuery({
    queryKey: ["invoice-draft", companyId, draftId],
    enabled: Boolean(companyId && draftId),
    retry: false,
    queryFn: async () => (await apiClient.get<Record<string, any>>(`/invoicing/invoices/${draftId}/`, { params: { company_id: companyId } })).data,
  });

  const preparationQuery = useQuery({
    queryKey: ["invoice-preparation", companyId, draftId],
    enabled: Boolean(companyId && draftId),
    retry: false,
    queryFn: async () =>
      (await apiClient.get<Record<string, any>>(`/invoicing/invoices/${draftId}/preparation/`, { params: { company_id: companyId } })).data,
  });

  const emissionConfig = useQuery({
    queryKey: ["emission-config", companyId],
    enabled: Boolean(companyId),
    retry: false,
    staleTime: 60_000,
    queryFn: async () => (await apiClient.get<{ simulator_enabled: boolean; real_emission_enabled: boolean; sandbox_emission_enabled?: boolean; production_emission_enabled?: boolean; environment: string }>("/invoicing/emission-config/", { params: { company_id: companyId } })).data,
  });

  const emissionQuery = useQuery({
    queryKey: ["invoice-emission", companyId, emissionInvoiceId],
    enabled: Boolean(companyId && emissionInvoiceId && progressOpen),
    retry: false,
    queryFn: async () => (await apiClient.get<Record<string, any>>(`/invoicing/invoices/${emissionInvoiceId}/emission/`, { params: { company_id: companyId } })).data,
    refetchInterval: (query) => {
      const data = query.state.data as Record<string, any> | undefined;
      if (!data) return 700;
      const attemptStatus = data.attempt?.status;
      const terminal = ["validated", "rejected", "uncertain", "failed"].includes(attemptStatus) || ["validated", "rejected", "uncertain"].includes(data.invoice_status);
      return terminal ? false : 700;
    },
  });

  const emissionData = emissionQuery.data;
  const refetchEmission = emissionQuery.refetch;

  const emissionDocumentsQuery = useQuery({
    queryKey: ["invoice-documents", companyId, emissionInvoiceId],
    enabled: Boolean(companyId && emissionInvoiceId && emissionState.invoiceStatus === "validated" && !emissionState.simulated),
    retry: false,
    queryFn: async () => (await apiClient.get<{ documents: Record<string, any>[]; availability: Record<string, any> }>(`/invoicing/invoices/${emissionInvoiceId}/documents/`, { params: { company_id: companyId } })).data,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return 800;
      const pdf = data.availability?.pdf;
      if (pdf?.available || pdf?.status === "missing" || pdf?.status === "failed") return false;
      return 800;
    },
  });
  const emissionPdf = emissionDocumentsQuery.data?.documents?.find((item) => item.document_type === "pdf" && item.status === "available");
  const emissionPdfUrl = emissionPdf ? `${API_URL}${emissionPdf.signed_path}` : undefined;
  const documentsPending = Boolean(
    emissionState.invoiceStatus === "validated" &&
      !emissionState.simulated &&
      !emissionPdfUrl &&
      emissionDocumentsQuery.data?.availability?.pdf?.status !== "missing"
  );

  useEffect(() => {
    const data = emissionData as Record<string, any> | undefined;
    if (!data) return;
    const attempt = data.attempt || {};
    const next: EmissionState = {
      invoiceStatus: data.invoice_status || "",
      attemptStatus: attempt.status || "",
      fiscalNumber: data.fiscal_number || attempt.fiscal_number || "",
      cufe: data.cufe || "",
      inventoryState: data.inventory_state || "",
      quotaState: data.quota_state || "",
      lastError: data.last_error || "",
      rejectionReason: data.rejection_reason || attempt.message || "",
      simulated: Boolean(attempt.simulated),
      validatedAt: data.validated_at,
    };
    setEmissionState(next);
    const terminal = ["validated", "rejected", "uncertain", "failed"].includes(next.attemptStatus) || ["validated", "rejected", "uncertain"].includes(next.invoiceStatus);
    if (!terminal) return;
    setProgressOpen(false);
    setResultOpen(true);
    if (settledEmission.current === emissionInvoiceId) return;
    settledEmission.current = emissionInvoiceId;
    queryClient.invalidateQueries({ queryKey: ["invoices", companyId] });
    queryClient.invalidateQueries({ queryKey: ["invoice-summary", companyId] });
    queryClient.invalidateQueries({ queryKey: ["invoice-products", companyId] });
    queryClient.invalidateQueries({ queryKey: ["stock-location-balances", companyId] });
    queryClient.invalidateQueries({ queryKey: ["invoice-preparation", companyId, emissionInvoiceId] });
    void refetchEmission();
  }, [emissionData, refetchEmission, companyId, emissionInvoiceId, queryClient]);

  useEffect(
    () => () => {
      if (settlementTimer.current) window.clearTimeout(settlementTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!draftId || !draftQuery.data || loadedDraft.current === draftId) return;
    const invoice = draftQuery.data as any;
    loadedDraft.current = draftId;
    const snapshot = invoice.customer_snapshot || {};
    const loadedCustomer: CustomerDraft = {
      id: invoice.customer || undefined,
      contact_id: snapshot.contact_id || invoice.customer || undefined,
      company_name: invoice.customer_name,
      dni: invoice.customer_dni,
      email: snapshot.email || "",
      identity_document_id: String(snapshot.identity_document_id || "1"),
      identity_document_code: snapshot.identity_document_code,
      type_organization_id: snapshot.type_organization_id,
      tax_regime_id: snapshot.tax_regime_id,
      tax_level_id: snapshot.tax_level_id,
      country_id: snapshot.country_id,
      department_id: snapshot.department_id,
      city_id: snapshot.city_id,
      address: snapshot.address,
      postal_code: snapshot.postal_code,
      mobile: snapshot.mobile,
      verification_digit: snapshot.verification_digit,
      consumer_final: Boolean(snapshot.consumer_final),
    };
    const loadedLines: InvoiceLineDraft[] = (invoice.lines || []).map((line: any) => ({
      key: newKey(),
      variant_id: line.variant,
      product_id: line.product,
      product_name: line.product_name,
      variant_sku: line.variant_sku,
      variant_label: line.variant_label,
      unit_name: line.unit_name,
      quantity: String(Number(line.quantity)),
      unit_price: String(Number(line.unit_price)),
      price_includes_tax: Boolean(line.price_includes_tax),
      taxes: (line.taxes || []).map((tax: any) => ({
        tax_id: tax.tax_id,
        code: tax.code,
        name: tax.name,
        rate: Number(tax.rate),
        kind: tax.kind,
        fixed_amount: tax.kind === "fixed" ? Number(tax.amount) / Math.max(Number(line.quantity), 1) : 0,
      })),
      tax_behavior: line.tax_behavior,
      discount_type: Number(line.discount_percent) > 0 ? "percent" : Number(line.discount_amount) > 0 ? "amount" : "",
      discount_value: Number(line.discount_percent) > 0 ? String(Number(line.discount_percent)) : String(Number(line.discount_amount || 0)),
      discount_reason: "",
      image_id: null,
    }));
    const loadedPayments: PaymentDraft[] = (invoice.payments || []).map((payment: any) => ({
      key: newKey(),
      payment_method_id: payment.payment_method_id,
      means_payment_id: payment.means_payment_id,
      means_payment_name: payment.means_payment_name,
      value_paid: String(Number(payment.value_paid)),
      reference: payment.reference || "",
      due_date: payment.due_date || "",
      duration_days: payment.duration_days ? String(payment.duration_days) : "",
    }));
    const loadedWarehouse = String(invoice.warehouse || "");
    const loadedLocation = String(invoice.location || "");
    const loadedNotes = invoice.notes || "";
    const loadedGlobalType = (invoice.global_discount_type || "") as "" | "percent" | "amount";
    const loadedGlobalValue = String(invoice.global_discount_value || "0");
    setCustomer(loadedCustomer);
    setWarehouse(loadedWarehouse);
    setLocation(loadedLocation);
    setNotes(loadedNotes);
    setGlobalType(loadedGlobalType);
    setGlobalValue(loadedGlobalValue);
    setDraftVersion(invoice.version);
    if (invoice.client_uuid) setClientUuid(invoice.client_uuid);
    setLines(loadedLines);
    setPayments(loadedPayments);
    setSavedSnapshot(
      JSON.stringify({
        customer: loadedCustomer,
        warehouse: loadedWarehouse,
        location: loadedLocation,
        notes: loadedNotes,
        globalType: loadedGlobalType,
        globalValue: loadedGlobalValue,
        lines: loadedLines.map(withoutKey),
        payments: loadedPayments.map(withoutKey),
      })
    );
    setLastSavedAt(invoice.updated_at);
  }, [draftId, draftQuery.data]);

  const save = useMutation({
    retry: false,
    mutationFn: async () => {
      if (!customer) throw new Error("Selecciona un cliente o usa Consumidor final.");
      if (!lines.length) throw new Error("Agrega al menos un producto a la factura.");
      if (!location) throw new Error("Agrega un producto con ubicación de inventario.");
      if (money.error) throw new Error(money.error);
      if (stockErrors.size) throw new Error("Corrige las cantidades que superan el stock disponible.");
      if (paymentsTotal > draftTotal + 0.001) throw new Error("Los pagos superan el total. Ajusta los medios de pago.");
      if (creditMissingDue) throw new Error("Indica la fecha de vencimiento del pago a crédito.");
      const credit = payments.find((payment) => payment.payment_method_id === 2);
      if (credit && !credit.due_date) throw new Error("Indica la fecha de vencimiento del pago a crédito.");
      const payload: DraftPayload = {
        client_uuid: clientUuid,
        customer_id: customer.id,
        customer: {
          company_name: customer.company_name,
          dni: customer.dni,
          email: customer.email,
          identity_document_id: customer.identity_document_id,
          identity_document_code: customer.identity_document_code,
          type_organization_id: customer.type_organization_id,
          tax_regime_id: customer.tax_regime_id,
          tax_level_id: customer.tax_level_id,
          country_id: customer.country_id,
          department_id: customer.department_id,
          city_id: customer.city_id,
          address: customer.address,
          postal_code: customer.postal_code,
          mobile: customer.mobile,
          verification_digit: customer.verification_digit,
          consumer_final: customer.consumer_final || false,
        },
        warehouse_id: warehouse ? Number(warehouse) : null,
        location_id: location ? Number(location) : null,
        notes,
        payment_terms: credit ? "credit" : "cash",
        credit_due_date: credit?.due_date || null,
        credit_days: credit?.duration_days ? Number(credit.duration_days) : null,
        global_discount: { type: globalType, value: globalValue || "0" },
        lines: lines.map((line) => ({
          variant_id: line.variant_id,
          quantity: line.quantity,
          description: line.product_name,
          discount_type: line.discount_type,
          discount_value: line.discount_value || "0",
          discount_reason: line.discount_reason,
          ...(canEditPrice ? { unit_price: line.unit_price } : {}),
        })),
        payments: payments.map((payment) => ({
          payment_method_id: payment.payment_method_id,
          means_payment_id: payment.means_payment_id,
          means_payment_name: payment.means_payment_name,
          value_paid: payment.value_paid || "0",
          reference: payment.reference,
          due_date: payment.payment_method_id === 2 ? payment.due_date || null : null,
          duration_days: payment.duration_days ? Number(payment.duration_days) : null,
        })),
      };
      if (draftId) {
        payload.version = draftVersion ?? undefined;
        return (await apiClient.put<InvoiceRow>(`/invoicing/invoices/${draftId}/`, payload, { params: { company_id: companyId } })).data;
      }
      return (await apiClient.post<InvoiceRow>("/invoicing/invoices/", payload, { params: { company_id: companyId } })).data;
    },
    onSuccess: async (saved) => {
      inventoryToast.success("Borrador guardado", `${saved.display_number || "Borrador"} · ${formatMoneyCOP(saved.total)}`);
      setDraftVersion(saved.version ?? null);
      setLastSavedAt(saved.updated_at);
      setSavedSnapshot(dirtySnapshot);
      await queryClient.invalidateQueries({ queryKey: ["invoices", companyId] });
      await queryClient.invalidateQueries({ queryKey: ["invoice-summary", companyId] });
      await queryClient.invalidateQueries({ queryKey: ["invoice-preparation", companyId, draftId] });
      if (!draftId) navigate(`/app/facturacion/nueva?draft=${saved.id}`, { replace: true });
    },
    onError: (error: any) => {
      const status = error?.response?.status;
      const detail = safeErrorMessage(error, "No se pudo guardar el borrador.");
      if (status === 409) {
        setMessage("Otro usuario guardó esta factura. Recarga el borrador antes de continuar.");
        queryClient.invalidateQueries({ queryKey: ["invoice-draft", companyId, draftId] });
      } else {
        setMessage(detail);
      }
      inventoryToast.error("No se pudo guardar el borrador", detail);
    },
  });

  const deleteDraft = useMutation({
    retry: false,
    mutationFn: async () => {
      if (!draftId) return;
      await apiClient.delete(`/invoicing/invoices/${draftId}/`, { params: { company_id: companyId } });
    },
    onSuccess: async () => {
      inventoryToast.success("Borrador eliminado");
      await queryClient.invalidateQueries({ queryKey: ["invoices", companyId] });
      await queryClient.invalidateQueries({ queryKey: ["invoice-summary", companyId] });
      navigate("/app/facturacion/borradores", { replace: true });
    },
    onError: (error: any) => inventoryToast.error("No se pudo eliminar", safeErrorMessage(error, "No se pudo eliminar el borrador.")),
  });

  const addVariantDirectly = async (
    detailData: ProductDetailRecord,
    variant: ProductVariantRecord,
    listProduct?: ProductListRow
  ) => {
    setMessage("");
    let targetLocationId = location;
    let availableInTarget: number | null = location ? availableFor(variant.id) : null;

    if (!targetLocationId || availableInTarget === null) {
      const balancesPage = await apiClient.get<InventoryPage<{ variant: number; location: number; quantity: string }>>(
        "/inventory/stock-balances/",
        { params: { company_id: companyId, variant: variant.id, page_size: 100 } }
      );
      const balanceRows = (balancesPage.data?.results || []).filter((row) =>
        locations.some((loc) => loc.id === row.location)
      );

      if (!targetLocationId) {
        const preferredLocId = detailData.stock_policy?.preferred_location;
        const preferredWithStock = preferredLocId
          ? balanceRows.find((row) => row.location === preferredLocId && Number(row.quantity) > 0)
          : undefined;
        const bestWithStock = [...balanceRows]
          .filter((row) => Number(row.quantity) > 0)
          .sort((a, b) => Number(b.quantity) - Number(a.quantity))[0];
        const preferredActiveLoc = preferredLocId ? locations.find((loc) => loc.id === preferredLocId) : undefined;
        const fallbackLoc = locations[0];

        const chosenLocId =
          preferredWithStock?.location ??
          bestWithStock?.location ??
          preferredActiveLoc?.id ??
          fallbackLoc?.id;

        if (!chosenLocId) {
          const msg = "No hay almacenes ni ubicaciones activas configuradas en inventario.";
          setMessage(msg);
          inventoryToast.warning("Sin ubicación activa", msg);
          return;
        }
        const locObj = locations.find((loc) => loc.id === chosenLocId);
        targetLocationId = String(chosenLocId);
        setLocation(targetLocationId);
        if (locObj?.warehouse) setWarehouse(String(locObj.warehouse));
        const matchedRow = balanceRows.find((row) => row.location === chosenLocId);
        availableInTarget = matchedRow ? Number(matchedRow.quantity) : 0;
      } else {
        const matchedRow = balanceRows.find((row) => String(row.location) === targetLocationId);
        availableInTarget = matchedRow ? Number(matchedRow.quantity) : 0;
      }
    }

    if (availableInTarget <= 0) {
      const msg = `«${detailData.name}» no tiene existencias disponibles en la ubicación seleccionada.`;
      setMessage(msg);
      inventoryToast.warning("Sin existencias", msg);
      return;
    }

    const baseVal = toNumber(variant.base_price ?? 0);
    const finalVal = toNumber(variant.final_price ?? 0);
    const useBaseWithoutTax = !variant.price_includes_tax && baseVal > 0 && finalVal > baseVal;
    const price = String(useBaseWithoutTax ? baseVal : (finalVal || baseVal));
    const lineIncludesTax = useBaseWithoutTax ? false : Boolean(variant.price_includes_tax);
    const taxes: MoneyTax[] = (detailData.taxes || []).map((tax) => ({
      tax_id: String(tax.tax_id),
      code: tax.code || "",
      name: tax.name,
      rate: toNumber(tax.rate),
      fixed_amount: toNumber(tax.fixed_amount),
    }));

    const primaryImg = detailData.images?.find((img) => img.is_primary) || detailData.images?.[0];
    const resolvedImageId = detailData.primary_image_id ?? primaryImg?.id ?? listProduct?.primary_image_id ?? null;
    const resolvedImageUrls = detailData.primary_image_urls ?? primaryImg?.urls ?? listProduct?.primary_image_urls;

    let exceeded = false;
    setLines((current) => {
      const existing = current.find(
        (line) =>
          line.variant_id === variant.id &&
          line.unit_price === price &&
          line.discount_type === "" &&
          line.price_includes_tax === lineIncludesTax
      );
      if (existing) {
        const next = toNumber(existing.quantity) + 1;
        if (next > availableInTarget!) {
          exceeded = true;
          return current;
        }
        return current.map((line) => (line.key === existing.key ? { ...line, quantity: String(next) } : line));
      }
      return [
        ...current,
        {
          key: newKey(),
          variant_id: variant.id,
          product_id: detailData.id,
          product_name: detailData.name,
          variant_sku: variant.sku || "",
          variant_label: (variant.labels || []).join(" · ") || "",
          unit_name: detailData.unit_name || "",
          quantity: "1",
          unit_price: price,
          price_includes_tax: lineIncludesTax,
          taxes,
          tax_behavior: detailData.tax_behavior || "taxed",
          discount_type: "",
          discount_value: "0",
          discount_reason: "",
          image_id: resolvedImageId,
          image_urls: resolvedImageUrls,
        },
      ];
    });

    if (exceeded) {
      const msg = `Solo hay ${availableInTarget.toLocaleString("es-CO", { maximumFractionDigits: 3 })} unidades disponibles.`;
      setMessage(msg);
      inventoryToast.warning("Stock insuficiente", msg);
      return;
    }

    setProductSearch("");
    setPendingProduct(null);
  };

  const handlePickProduct = async (product: ProductListRow) => {
    setMessage("");
    setAddingProductId(product.id);
    try {
      const detailData = await queryClient.fetchQuery({
        queryKey: ["invoice-product-detail", companyId, String(product.id)],
        queryFn: async () =>
          (
            await apiClient.get<ProductDetailRecord>(`/inventory/products/${product.id}/`, {
              params: { company_id: companyId },
            })
          ).data,
      });
      const activeVariants = (detailData.variants || []).filter((variant) => variant.is_active !== false);
      if (activeVariants.length === 0) {
        setMessage("Este producto no tiene variantes activas.");
        return;
      }
      if (activeVariants.length === 1) {
        await addVariantDirectly(detailData, activeVariants[0], product);
      } else {
        setPendingProduct(detailData);
        setProductSearch("");
      }
    } catch (error: any) {
      setMessage(safeErrorMessage(error, "No se pudo cargar el producto."));
    } finally {
      setAddingProductId(null);
    }
  };

  const removeLine = (key: string) => setLines((current) => current.filter((line) => line.key !== key));

  const applyDiscount = (key: string, type: "" | "percent" | "amount", value: string, reason: string) => {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, discount_type: type, discount_value: value, discount_reason: reason } : line)));
    setDiscountKey(null);
  };

  const handleFacturar = async () => {
    setMessage("");
    if (!lines.length) { setMessage("Agrega al menos un producto a la factura."); return; }
    if (!customer) { setMessage("Selecciona un cliente o usa Consumidor final."); return; }
    if (!location) { setMessage("Agrega un producto con ubicación de inventario."); return; }
    if (money.error || !money.result) { setMessage(money.error || "Revisa los importes de la factura."); return; }
    if (stockErrors.size) { setMessage("Corrige las cantidades que superan el stock disponible."); return; }
    if (paymentsTotal > (money.result.total + 0.001)) { setMessage("Los pagos superan el total. Ajusta los medios de pago."); return; }
    if (creditMissingDue) { setMessage("Indica la fecha de vencimiento del pago a crédito."); return; }
    setEmissionBusy(true);
    try {
      let invoiceId = draftId;
      if (dirty || !invoiceId) {
        const saved = await save.mutateAsync();
        invoiceId = saved.id;
      }
      const ranges = (await apiClient.get<{ resolutions: EmissionResolution[]; warnings: string[] }>("/invoicing/numbering-ranges/", { params: { company_id: companyId, sync: 0 } })).data;
      if (!ranges.resolutions.length) {
        setMessage(ranges.warnings?.[0] || "No hay resoluciones disponibles. Revisa la configuración fiscal.");
        setFiscalOpen(true);
        return;
      }
      const summary: EmissionSummary = {
        customerName: customer.company_name,
        customerDni: customer.dni,
        references: lines.length,
        subtotal: money.result.subtotal_gross,
        subtotalNet: money.result.subtotal_net,
        discounts: money.result.line_discount_total + money.result.global_discount_total,
        taxes: money.result.tax_total,
        taxGroups: money.result.tax_groups,
        total: money.result.total,
        paymentLabel: payments.some((payment) => payment.payment_method_id === 2) ? "Crédito" : "Contado",
        environment: company?.environment || "sandbox",
      };
      setConfirmData({ invoiceId, summary, resolutions: ranges.resolutions });
      setEmissionTotal(money.result.total);
    } catch (error: any) {
      const detail = safeErrorMessage(error, "No se pudo guardar la factura.");
      setMessage(detail);
      inventoryToast.error("No se pudo iniciar la facturación", detail);
    } finally {
      setEmissionBusy(false);
    }
  };

  const confirmEmission = async (resolutionId: string, simulate: boolean, scenario: string) => {
    if (!confirmData) return;
    settledEmission.current = "";
    setEmissionBusy(true);
    setMessage("");
    try {
      const existing = (await apiClient.get<Record<string, any>>(`/invoicing/invoices/${confirmData.invoiceId}/preparation/`, { params: { company_id: companyId } })).data;
      const resolution = confirmData.resolutions.find((item) => item.id === resolutionId);
      const matches = existing.prepared && !existing.stale && (!resolution || existing.resolution_number === resolution.resolution_number);
      if (!matches) {
        const prepared = (await apiClient.post<Record<string, any>>(`/invoicing/invoices/${confirmData.invoiceId}/prepare/`, { resolution_id: resolutionId, graphic_representation: true, send_email: false }, { params: { company_id: companyId } })).data;
        if (!prepared.prepared) {
          setConfirmData(null);
          setMessage(prepared.blocking?.[0] || "Revisa la preparación fiscal de la factura.");
          if (!prepared.quota_exhausted) {
            inventoryToast.error("Preparación bloqueada", prepared.blocking?.[0] || "Corrige los datos fiscales.");
            setFiscalOpen(true);
          }
          return;
        }
      }
      const issued = (await apiClient.post<Record<string, any>>(`/invoicing/invoices/${confirmData.invoiceId}/issue/`, { simulate, simulation_scenario: scenario }, { params: { company_id: companyId } })).data;
      setEmissionInvoiceId(confirmData.invoiceId);
      setEmissionState({
        invoiceStatus: "prepared",
        attemptStatus: issued.status || "queued",
        fiscalNumber: "",
        cufe: "",
        inventoryState: "reserved",
        quotaState: "reserved",
        lastError: "",
        rejectionReason: "",
        simulated: Boolean(issued.simulated),
      });
      setConfirmData(null);
      setResultOpen(false);
      setProgressOpen(true);
      await queryClient.invalidateQueries({ queryKey: ["invoice-emission", companyId, confirmData.invoiceId] });
    } catch (error: any) {
      const errData = error?.response?.data;
      const isQuota =
        error?.response?.status === 402 ||
        errData?.quota_exhausted === true ||
        errData?.code === "quota_exhausted" ||
        errData?.code === "quota_missing";
      const detail = safeErrorMessage(error, "No se pudo emitir la factura.");
      setMessage(detail);
      if (isQuota) {
        setConfirmData(null);
      } else {
        inventoryToast.error("No se pudo emitir", detail);
      }
    } finally {
      setEmissionBusy(false);
    }
  };

  const reconcileEmission = async () => {
    if (!emissionInvoiceId) return;
    setReconciling(true);
    try {
      await apiClient.post(`/invoicing/invoices/${emissionInvoiceId}/reconcile/`, {}, { params: { company_id: companyId } });
      await emissionQuery.refetch();
      inventoryToast.info("Consulta realizada", "Revisa el estado fiscal actualizado.");
    } catch (error: any) {
      inventoryToast.error("No se pudo consultar", safeErrorMessage(error, "Intenta de nuevo más tarde."));
    } finally {
      setReconciling(false);
    }
  };

  const leave = () => navigate("/app/facturacion");
  const openFiscal = () => {
    if (!draftId) {
      setMessage("Guarda el borrador antes de preparar la factura.");
      inventoryToast.info("Guarda el borrador", "La preparación fiscal usa la versión guardada.");
      return;
    }
    if (dirty) {
      setMessage("Guarda los cambios antes de preparar la factura.");
      inventoryToast.info("Guarda los cambios", "La preparación fiscal usa la versión guardada.");
      return;
    }
    setMessage("");
    setFiscalOpen(true);
  };
  const requestClose = () => {
    if (dirty) setDiscardOpen(true);
    else leave();
  };

  const savingDisabled = save.isPending || !canManage || Boolean(money.error) || !lines.length || !customer || !location || stockErrors.size > 0;
  const activeLine = lines.find((line) => line.key === discountKey) || null;

  if (!isLoading && company && !canManage) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-[#D9ECFA] bg-white p-6 text-center">
        <h1 className="text-lg font-extrabold text-[#102F4B]">Sin permiso para preparar facturas</h1>
        <p className="mt-2 text-sm text-[#526E85]">Tu rol actual ({role}) no puede crear facturas en esta empresa.</p>
        <button type="button" className={`${primary} mt-4`} onClick={() => navigate("/app/facturacion")}>Volver a facturación</button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 pb-4">
      <FiscalHealthBanner companyId={company?.id} />
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <button type="button" onClick={requestClose} className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#D9ECFA] bg-white text-[#246FC1] hover:bg-[#F4F9FD]" aria-label="Volver a facturación">
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#102F4B]">{draftId ? "Editar borrador" : "Nueva factura electrónica"}</h1>
            <p className="mt-1 text-sm text-[#526E85]">Calcula, guarda y recupera la factura sin emitirla ni descontar existencias.</p>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold text-[#39566F]">
              <span>{companyName}</span>
              <span aria-hidden="true">·</span>
              <span>{companyNit || "Sin NIT"}</span>
              <span aria-hidden="true">·</span>
              <span className={cn("rounded-full px-2.5 py-0.5 text-[10px] uppercase", company?.environment === "production" ? "bg-[#D8F5EB] text-[#178C68]" : "bg-[#FFF4E0] text-[#8A5A12]")}>{company?.environment || "sandbox"}</span>
              {draftVersion !== null && <span className="rounded-full bg-[#E8F0FE] px-2.5 py-0.5 text-[10px] font-bold text-[#246FC1]">v{draftVersion}</span>}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={secondary} disabled={!lines.length && !customer} onClick={() => setPreviewOpen(true)}><Eye size={14} className="mr-1 inline" /> Vista previa</button>
          <button type="button" className={primary} onClick={handleFacturar} disabled={emissionBusy || save.isPending}>
            {emissionBusy ? <Loader2 size={14} className="mr-1 inline animate-spin" /> : <ReceiptText size={14} className="mr-1 inline" />}
            Facturar
          </button>
          <button type="button" className={secondary} onClick={() => save.mutate()} disabled={savingDisabled}>
            {save.isPending ? <Loader2 size={14} className="mr-1 inline animate-spin" /> : <Save size={14} className="mr-1 inline" />}
            {save.isPending ? "Guardando…" : draftId ? "Guardar cambios" : "Guardar borrador"}
          </button>
        </div>
      </header>

      {draftId && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#D9ECFA] bg-[#FBFDFF] px-4 py-2 text-xs text-[#526E85]">
          <span>Borrador</span>
          <span>·</span>
          <span>{dirty ? "Cambios pendientes" : lastSavedAt ? `Guardado ${new Date(lastSavedAt).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })}` : "Sin cambios"}</span>
          <button type="button" className="ml-auto font-bold text-[#9B2C3F] hover:underline" onClick={() => setDeleteOpen(true)}>Eliminar borrador</button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#D9ECFA] bg-white px-4 py-2 text-xs text-[#526E85]">
        <span className="font-bold text-[#102F4B]">Preparación fiscal</span>
        <span>·</span>
        <span>Ambiente {company?.environment || "sandbox"}</span>
        <span>·</span>
        <span>
          {preparationQuery.data?.prepared && !dirty
            ? `Preparada v${preparationQuery.data.invoice_version} · ${preparationQuery.data.resolution_number}`
            : preparationQuery.data?.prepared && dirty
            ? "Cambios sin guardar invalidan la preparación"
            : "Sin preparar"}
        </span>
        <button type="button" className="ml-auto font-bold text-[#246FC1] hover:underline" onClick={openFiscal}>
          {preparationQuery.data?.prepared && !dirty ? "Revisar preparación" : "Preparar factura"}
        </button>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-[#102F4B]">Cliente</h2>
                <p className="text-xs text-[#526E85]">Busca un cliente existente o créalo sin salir de la factura.</p>
              </div>
              <span className={cn("rounded-full px-2.5 py-1 text-[10px] font-bold", customer?.consumer_final ? "bg-[#FFF4E0] text-[#8A5A12]" : "bg-[#F4F9FD] text-[#526E85]")}>
                {customer?.consumer_final ? "Consumidor final" : "Adquiriente"}
              </span>
            </div>
            {customer ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F8FCFF] p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#102F4B]">{customer.company_name}</p>
                  <p className="text-xs text-[#526E85]">{customer.dni} · {customer.email || "Sin correo"}</p>
                </div>
                <div className="flex gap-2">
                  {!customer.consumer_final && customer.id && (
                    <button type="button" className={secondary} onClick={() => { setEditingContact({ ...(customer as any), id: customer.id } as ContactRow); setClientModalOpen(true); }}>Editar</button>
                  )}
                  <button type="button" className={secondary} onClick={() => setCustomer(null)}>Quitar</button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
                  <input
                    className={`${field} pl-9`}
                    value={clientQuery}
                    onChange={(event) => { setClientQuery(event.target.value); setClientResultsOpen(true); }}
                    onFocus={() => setClientResultsOpen(true)}
                    placeholder="Buscar por nombre, NIT o cédula"
                    aria-label="Buscar cliente"
                  />
                </div>
                {clientResultsOpen && clientSearch.length >= 2 && (
                  <div className="max-h-48 overflow-y-auto rounded-xl border border-[#D9ECFA] bg-white">
                    {contacts.isLoading ? <p className="p-3 text-xs text-[#6C8398]">Buscando…</p> : !contacts.data?.results.length ? <p className="p-3 text-xs text-[#6C8398]">Sin coincidencias. Puedes crearlo.</p> : contacts.data.results.map((item) => (
                      <button key={item.id} type="button" className="block w-full border-b border-[#F1F8FF] p-3 text-left last:border-0 hover:bg-[#F8FCFF]" onClick={() => { setCustomer(contactToCustomer(item)); setClientQuery(""); setClientResultsOpen(false); }}>
                        <span className="block text-sm font-bold text-[#102F4B]">{item.company_name}</span>
                        <span className="block text-xs text-[#526E85]">{item.dni} · {item.email || "Sin correo"}</span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={secondary} onClick={() => { setEditingContact(null); setClientModalOpen(true); }}><UserRoundPlus size={14} className="mr-1 inline" /> Crear cliente</button>
                  <button type="button" className={secondary} onClick={() => { setCustomer(consumerFinalCustomer()); setClientQuery(""); }}><UserRound size={14} className="mr-1 inline" /> Consumidor final</button>
                </div>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-[#102F4B]">Productos</h2>
                <p className="text-xs text-[#526E85]">
                  Busca un producto y presiona para agregarlo directamente.
                  {selectedLocationInfo && (
                    <span className="ml-2 inline-flex items-center rounded-full bg-[#EEF6FF] px-2 py-0.5 text-[10px] font-bold text-[#246FC1]">
                      Bodega: {selectedLocationInfo.path || selectedLocationInfo.name}
                    </span>
                  )}
                </p>
              </div>
              <button type="button" className={secondary} onClick={() => setProductWizardOpen(true)}><Plus size={14} className="mr-1 inline" /> Crear producto</button>
            </div>
            <div className="space-y-2">
              <div className="relative">
                <Package size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C8398]" />
                <input
                  className={`${field} pl-9`}
                  value={productSearch}
                  onChange={(event) => setProductSearch(event.target.value)}
                  placeholder="Buscar por nombre, SKU o código de barras"
                  aria-label="Buscar producto"
                />
              </div>
              {productQuery.length >= 2 && (
                <div className="max-h-48 overflow-y-auto rounded-xl border border-[#D9ECFA] bg-white">
                  {products.isLoading ? <p className="p-3 text-xs text-[#6C8398]">Buscando…</p> : !products.data?.results.length ? <p className="p-3 text-xs text-[#6C8398]">Sin productos.</p> : products.data.results.map((product) => (
                    <button
                      key={product.id}
                      type="button"
                      disabled={addingProductId === product.id}
                      className="flex w-full items-center justify-between gap-3 border-b border-[#F1F8FF] p-3 text-left last:border-0 hover:bg-[#F8FCFF] disabled:opacity-60"
                      onClick={() => handlePickProduct(product)}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <ProductThumb
                          companyId={companyId}
                          productId={product.id}
                          imageId={product.primary_image_id}
                          name={product.name}
                          urls={product.primary_image_urls}
                          size="sm"
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold text-[#102F4B]">{product.name}</span>
                          <span className="block text-xs text-[#526E85]">{product.sku || "Sin SKU"} · {Number(product.total_stock || 0).toLocaleString("es-CO", { maximumFractionDigits: 3 })} disponibles</span>
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2 text-xs font-bold text-[#246FC1]">
                        {addingProductId === product.id && <Loader2 size={13} className="animate-spin" />}
                        {formatMoneyCOP(product.final_price ?? product.base_price)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {pendingProduct && (
                <div className="rounded-xl border border-[#CFE3F7] bg-[#F8FCFF] p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#102F4B]">Selecciona la variante de {pendingProduct.name}</p>
                    <button type="button" className="text-[11px] font-semibold text-[#526E85] hover:underline" onClick={() => setPendingProduct(null)}>Cerrar</button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(pendingProduct.variants || [])
                      .filter((variant) => variant.is_active !== false)
                      .map((variant) => (
                        <button
                          key={variant.id}
                          type="button"
                          onClick={() => addVariantDirectly(pendingProduct, variant)}
                          className="rounded-xl border border-[#D9ECFA] bg-white px-3 py-1.5 text-xs font-bold text-[#102F4B] transition-colors hover:border-[#246FC1] hover:bg-[#EEF6FF] hover:text-[#246FC1]"
                        >
                          {[...(variant.labels || []), variant.sku].filter(Boolean).join(" · ") || `Variante ${variant.id}`} ·{" "}
                          <span className="text-[#246FC1]">{formatMoneyCOP(variant.final_price ?? variant.base_price)}</span>
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {!lines.length ? (
              <p className="mt-3 rounded-xl border border-dashed border-[#D9ECFA] p-6 text-center text-xs text-[#6C8398]">Aún no hay productos. Busca uno y agrégalo a la factura.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <caption className="sr-only">Productos de la factura</caption>
                  <thead className="bg-[#F8FCFF] text-[#6C8398]">
                    <tr>
                      <th className="p-2">Producto</th>
                      <th className="p-2">Unidad</th>
                      <th className="p-2 text-right">Stock</th>
                      <th className="p-2">Cantidad</th>
                      <th className="p-2">Precio</th>
                      <th className="p-2">Descuento</th>
                      <th className="p-2">Impuesto</th>
                      <th className="p-2 text-right">Total</th>
                      <th className="p-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F8FF]">
                    {lines.map((line, index) => {
                      const computed = money.result?.lines[index];
                      const stockError = stockErrors.get(line.key);
                      const available = availableFor(line.variant_id);
                      return (
                        <tr key={line.key} className={stockError ? "bg-[#FFF6F7]" : undefined}>
                          <td className="p-2">
                            <div className="flex items-center gap-2">
                              <ProductThumb companyId={companyId} productId={line.product_id} imageId={line.image_id} name={line.product_name} urls={line.image_urls} size="sm" />
                              <span className="min-w-0">
                                <span className="block truncate font-bold text-[#102F4B]">{line.product_name}</span>
                                <span className="block text-[10px] text-[#526E85]">{line.variant_label && line.variant_label !== line.variant_sku ? `${line.variant_label} · ` : ""}<span className="font-mono">{line.variant_sku || "Sin SKU"}</span></span>
                                {line.price_includes_tax && <span className="block text-[10px] text-[#8A5A12]">Precio con IVA incluido</span>}
                              </span>
                            </div>
                          </td>
                          <td className="p-2 text-[#526E85]">{line.unit_name || "—"}</td>
                          <td className="p-2 text-right tabular-nums text-[#526E85]">
                            {available === null ? "…" : available.toLocaleString("es-CO", { maximumFractionDigits: 3 })}
                            {stockError && <span className="block text-[10px] font-bold text-[#9B2C3F]">{stockError}</span>}
                          </td>
                          <td className="p-2">
                            <input
                              aria-label={`Cantidad ${index + 1}`}
                              className={`${field} h-9 w-20`}
                              inputMode="decimal"
                              value={line.quantity}
                              onChange={(event) => setLines((current) => current.map((item) => (item.key === line.key ? { ...item, quantity: event.target.value } : item)))}
                            />
                          </td>
                          <td className="p-2">
                            {canEditPrice ? (
                              <AmountInput
                                ariaLabel={`Precio ${index + 1}`}
                                className="w-32"
                                decimals={2}
                                value={line.unit_price}
                                onChange={(value) => setLines((current) => current.map((item) => (item.key === line.key ? { ...item, unit_price: value } : item)))}
                              />
                            ) : (
                              <span className="tabular-nums text-[#39566F]">{formatMoneyCOP(line.unit_price)}</span>
                            )}
                          </td>
                          <td className="p-2">
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 rounded-lg border border-[#D9ECFA] px-1.5 py-1 text-[10px] font-bold text-[#246FC1] hover:bg-[#F4F9FD]"
                              onClick={() => setDiscountKey(line.key)}
                            >
                              <Pencil size={11} />
                              {line.discount_type === "percent" && toNumber(line.discount_value) > 0
                                ? `${toNumber(line.discount_value)}%`
                                : line.discount_type === "amount" && toNumber(line.discount_value) > 0
                                ? formatMoneyCOP(line.discount_value)
                                : "Sin descuento"}
                            </button>
                            {computed && computed.discount_amount > 0 && <span className="mt-1 block text-[10px] text-[#178C68]">−{formatMoneyCOP(computed.discount_amount)}</span>}
                          </td>
                          <td className="p-2 text-[11px] text-[#526E85]">{taxLabel(line.taxes, line.tax_behavior)}</td>
                          <td className="p-2 text-right font-bold tabular-nums text-[#102F4B]">{formatMoneyCOP(computed?.total ?? 0)}</td>
                          <td className="p-2 text-right">
                            <button type="button" aria-label={`Quitar ${line.product_name}`} className="rounded-lg p-2 text-[#9B2C3F] hover:bg-[#FDEBED]" onClick={() => removeLine(line.key)}><Trash2 size={14} /></button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {lines.length > 0 && money.error && <p role="alert" className="mt-3 rounded-xl border border-[#E3A6AE] bg-[#FFF6F7] p-3 text-xs font-semibold text-[#9B2C3F]">{money.error}</p>}
          </section>

          <section className="space-y-3 rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-[#102F4B]">Descuento general</h2>
                <p className="text-xs text-[#526E85]">Se distribuye proporcionalmente entre las líneas y reduce sus bases gravables.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-1" role="group" aria-label="Tipo de descuento general">
                  {([
                    { value: "", label: "Sin descuento" },
                    { value: "percent", label: "% Porcentaje" },
                    { value: "amount", label: "$ Valor fijo" },
                  ] as const).map((option) => (
                    <button
                      key={option.value || "none"}
                      type="button"
                      aria-pressed={globalType === option.value}
                      onClick={() => {
                        setGlobalType(option.value);
                        setGlobalValue("0");
                      }}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                        globalType === option.value ? "bg-white text-[#102F4B] shadow-sm" : "text-[#526E85] hover:text-[#102F4B]"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                {globalType === "percent" && (
                  <div className="w-28">
                    <PercentInput
                      value={globalValue}
                      onChange={(value) => setGlobalValue(value === "" ? "" : String(Math.min(100, toNumber(value))))}
                      ariaLabel="Porcentaje del descuento general"
                    />
                  </div>
                )}
                {globalType === "amount" && (
                  <AmountInput
                    value={globalValue}
                    onChange={setGlobalValue}
                    className="w-36"
                    ariaLabel="Valor del descuento general"
                  />
                )}
              </div>
            </div>
            {globalType && (
              <p className="text-[11px] font-semibold text-[#178C68]">
                Descuento aplicado: −{formatMoneyCOP(money.result?.global_discount_total ?? 0)}
              </p>
            )}
          </section>

          <section className="space-y-2 rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="invoice-notes" className="text-sm font-extrabold text-[#102F4B]">Observaciones</label>
              <span className="text-[10px] font-semibold tabular-nums text-[#6C8398]">{notes.length}/2000</span>
            </div>
            <textarea
              id="invoice-notes"
              className="min-h-24 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              maxLength={2000}
              placeholder="Notas internas o para el cliente…"
            />
            <p className="text-[11px] text-[#6C8398]">Se conservan en el borrador y se incluyen en la representación gráfica cuando aplique.</p>
          </section>

          <section className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <div className="mb-3">
              <h2 className="text-sm font-extrabold text-[#102F4B]">Formas y medios de pago</h2>
              <p className="text-xs text-[#526E85]">Contado o crédito. El valor sugerido es el total; ajústalo si es necesario.</p>
            </div>
            {payments.length ? (
              <div className="space-y-3">
                {payments.map((payment, index) => (
                  <div key={payment.key} className="space-y-3 rounded-xl border border-[#EEF6FC] bg-[#FBFDFF] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-[#6C8398]">Pago {index + 1}</p>
                      {payments.length > 1 && (
                        <button
                          type="button"
                          className="text-[11px] font-bold text-[#9B2C3F] hover:underline"
                          onClick={() => setPayments((current) => current.filter((item) => item.key !== payment.key))}
                        >
                          Quitar
                        </button>
                      )}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <span className="block text-xs font-semibold text-[#39566F]">Condición</span>
                        <SearchableSelect
                          options={[
                            { value: "1", label: "Contado" },
                            { value: "2", label: "Crédito" },
                          ]}
                          value={String(payment.payment_method_id)}
                          onChange={(value) => {
                            const method = Number(value) === 2 ? 2 : 1;
                            updatePayment(payment.key, {
                              payment_method_id: method,
                              ...(method === 1 ? { due_date: "", duration_days: "" } : {}),
                            });
                          }}
                          searchable={false}
                          ariaLabel="Condición de pago"
                        />
                      </div>
                      <div className="space-y-1">
                        <span className="block text-xs font-semibold text-[#39566F]">Medio de pago</span>
                        <SearchableSelect
                          options={paymentMeanOptions}
                          value={String(payment.means_payment_id)}
                          onChange={(value) => {
                            const selected = paymentMeans.find((item) => String(item.id) === value);
                            updatePayment(payment.key, { means_payment_id: Number(value), means_payment_name: selected?.name || "" });
                          }}
                          searchPlaceholder="Buscar medio de pago…"
                          ariaLabel="Medio de pago"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-[#39566F]">Valor</label>
                        <AmountInput
                          value={payment.value_paid}
                          onChange={(value) => updatePayment(payment.key, { value_paid: value, auto_value: false })}
                          decimals={2}
                          ariaLabel={`Valor del pago ${index + 1}`}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-[#39566F]">Referencia (opcional)</label>
                        <input
                          className={field}
                          value={payment.reference}
                          onChange={(event) => updatePayment(payment.key, { reference: event.target.value })}
                          maxLength={120}
                          placeholder="N.º de transacción"
                        />
                      </div>
                      {payment.payment_method_id === 2 && (
                        <>
                          <div className="space-y-1">
                            <label className="block text-xs font-semibold text-[#39566F]">Vencimiento *</label>
                            <input
                              type="date"
                              className={field}
                              value={payment.due_date}
                              onChange={(event) => updatePayment(payment.key, { due_date: event.target.value })}
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-xs font-semibold text-[#39566F]">Plazo (días)</label>
                            <input
                              className={field}
                              inputMode="numeric"
                              value={payment.duration_days}
                              onChange={(event) => updatePayment(payment.key, { duration_days: event.target.value.replace(/\D/g, "").slice(0, 3) })}
                            />
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-[#D9ECFA] p-4 text-center text-xs text-[#6C8398]">Agrega productos para sugerir automáticamente el medio de pago.</p>
            )}
            <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#526E85]">
              <Wallet size={14} />
              {creditTotal > 0
                ? `Pagado hoy ${formatMoneyCOP(cashPaidTotal)} · A crédito ${formatMoneyCOP(creditTotal)} · Saldo pendiente ${formatMoneyCOP(balanceDue)}`
                : `Pagado ${formatMoneyCOP(cashPaidTotal)} · Saldo ${formatMoneyCOP(balanceDue)}`}
            </p>
            {paymentsTotal > draftTotal + 0.001 && (
              <p role="alert" className="mt-2 text-xs font-bold text-[#9B2C3F]">Los pagos superan el total. Ajusta los medios de pago antes de guardar.</p>
            )}
            {creditMissingDue && (
              <p role="alert" className="mt-2 text-xs font-bold text-[#9B2C3F]">Indica la fecha de vencimiento del pago a crédito.</p>
            )}
          </section>
        </div>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-[#D9ECFA] bg-[#FBFDFF] p-4">
            <h2 className="text-sm font-extrabold text-[#102F4B]">Emisor</h2>
            <dl className="mt-3 space-y-2 text-xs text-[#39566F]">
              <div><dt className="text-[10px] font-bold uppercase text-[#6C8398]">Razón social</dt><dd>{companyName}</dd></div>
              <div><dt className="text-[10px] font-bold uppercase text-[#6C8398]">NIT</dt><dd>{companyNit || "—"}</dd></div>
              <div><dt className="text-[10px] font-bold uppercase text-[#6C8398]">Ambiente</dt><dd className="capitalize">{company?.environment || "sandbox"}</dd></div>
              <div><dt className="text-[10px] font-bold uppercase text-[#6C8398]">Documento</dt><dd>Factura electrónica de venta</dd></div>
            </dl>
          </section>
          <section className="sticky top-4 rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <div className="flex items-center gap-2"><ReceiptText size={16} className="text-[#246FC1]" /><h2 className="text-sm font-extrabold text-[#102F4B]">Resumen</h2></div>
            {money.result ? (
              <>
                <dl className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between text-[#526E85]"><dt>Referencias</dt><dd className="font-bold text-[#102F4B]">{lines.length}</dd></div>
                  <div className="flex justify-between text-[#526E85]"><dt>Cantidad total</dt><dd className="font-bold text-[#102F4B]">{lines.reduce((sum, line) => sum + toNumber(line.quantity), 0).toLocaleString("es-CO", { maximumFractionDigits: 3 })}</dd></div>
                  <div className="flex justify-between text-[#526E85]"><dt>Subtotal bruto</dt><dd className="tabular-nums text-[#102F4B]">{formatMoneyCOP(money.result.subtotal_gross)}</dd></div>
                  <div className="flex justify-between text-[#526E85]"><dt>Descuentos por línea</dt><dd className="tabular-nums text-[#178C68]">−{formatMoneyCOP(money.result.line_discount_total)}</dd></div>
                  {money.result.global_discount_total > 0 && <div className="flex justify-between text-[#526E85]"><dt>Descuento general</dt><dd className="tabular-nums text-[#178C68]">−{formatMoneyCOP(money.result.global_discount_total)}</dd></div>}
                  <div className="flex justify-between border-t border-[#EEF6FC] pt-2 text-[#526E85]"><dt>Subtotal neto</dt><dd className="font-bold tabular-nums text-[#102F4B]">{formatMoneyCOP(money.result.subtotal_net)}</dd></div>
                  {money.result.tax_groups.map((group) => (
                    <div key={`${group.tax_id}-${group.rate}-${group.kind}`} className="flex justify-between text-[#526E85]">
                      <dt>{group.name.includes("%") ? group.name : `${group.name} ${group.kind === "percent" ? `${group.rate}%` : "fijo"}`} · base {formatMoneyCOP(group.taxable_base)}</dt>
                      <dd className="tabular-nums text-[#102F4B]">{formatMoneyCOP(group.amount)}</dd>
                    </div>
                  ))}
                  <div className="flex justify-between text-[#526E85]"><dt>Total impuestos</dt><dd className="font-bold tabular-nums text-[#102F4B]">{formatMoneyCOP(money.result.tax_total)}</dd></div>
                </dl>
                <div className="mt-3 flex items-end justify-between rounded-xl bg-[#102F4B] px-3 py-2 text-white">
                  <span className="text-[10px] font-bold uppercase tracking-wide">Total a pagar</span>
                  <span className="text-xl font-extrabold tabular-nums">{formatMoneyCOP(money.result.total)}</span>
                </div>
              </>
            ) : (
              <p className="mt-3 text-xs text-[#9B2C3F]">{money.error}</p>
            )}
            {company?.environment === "sandbox" && (
              <p className="mt-3 rounded-xl bg-[#FFF4E0] p-2 text-[11px] text-[#8A5A12]">El backend recalcula todos los valores antes de guardar. Este documento no tiene validez fiscal.</p>
            )}
          </section>
        </aside>
      </div>

      {message && <p role="alert" className="rounded-xl border border-[#E3A6AE] bg-[#FFF6F7] p-3 text-sm text-[#9B2C3F]">{message}</p>}

      <div className="sticky bottom-0 z-30 border-t border-[#D9ECFA] bg-white/95 py-3 backdrop-blur xl:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" className={secondary} onClick={requestClose}>Cancelar</button>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={secondary} onClick={() => setPreviewOpen(true)} disabled={!lines.length && !customer}>Vista previa</button>
            <button type="button" className={secondary} onClick={openFiscal} title="Validar y preparar la factura">Preparar</button>
            <button type="button" className={primary} onClick={handleFacturar} disabled={emissionBusy}>Facturar</button>
            <button type="button" className={primary} onClick={() => save.mutate()} disabled={savingDisabled}>
              {save.isPending ? "Guardando…" : draftId ? "Guardar cambios" : "Guardar borrador"}
            </button>
          </div>
        </div>
      </div>

      {activeLine && (
        <LineDiscountModal
          open
          line={activeLine}
          onClose={() => setDiscountKey(null)}
          onApply={(type, value, reason) => applyDiscount(activeLine.key, type, value, reason)}
        />
      )}

      {confirmData && (
        <EmissionConfirmModal
          open
          summary={confirmData.summary}
          resolutions={confirmData.resolutions}
          environment={company?.environment || "sandbox"}
          simulatorEnabled={Boolean(emissionConfig.data?.simulator_enabled)}
          realEmissionEnabled={Boolean(
            company?.environment === "production"
              ? emissionConfig.data?.production_emission_enabled
              : emissionConfig.data?.sandbox_emission_enabled
          )}
          busy={emissionBusy}
          onCancel={() => setConfirmData(null)}
          onConfirm={confirmEmission}
        />
      )}

      <EmissionProgressModal
        open={progressOpen}
        state={emissionState}
        onClose={() => setProgressOpen(false)}
        onReconcile={reconcileEmission}
        reconciling={reconciling}
      />

      <EmissionResultModal
        open={resultOpen}
        state={emissionState}
        total={emissionTotal}
        pdfUrl={emissionPdfUrl}
        documentsPending={documentsPending}
        onClose={() => setResultOpen(false)}
        onView={() => { setResultOpen(false); navigate(`/app/facturacion?invoice=${emissionInvoiceId}`); }}
        onNew={() => { window.location.assign("/app/facturacion/nueva"); }}
        onReconcile={reconcileEmission}
        reconciling={reconciling}
      />

      {fiscalOpen && (
        <FiscalPreparationModal
          open
          onClose={() => setFiscalOpen(false)}
          companyId={companyId}
          invoiceId={draftId}
          dirty={dirty}
          onPrepared={() => queryClient.invalidateQueries({ queryKey: ["invoice-preparation", companyId, draftId] })}
        />
      )}

      {previewOpen && (
        <InvoicePreviewModal
          open
          onClose={() => setPreviewOpen(false)}
          companyName={companyName}
          companyNit={companyNit}
          customer={customer}
          lines={lines}
          money={money.result}
          payments={payments}
          notes={notes}
          balanceDue={balanceDue}
        />
      )}

      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Eliminar borrador" size="sm">
        <p className="text-sm text-[#39566F]">El borrador se eliminará definitivamente. Las facturas emitidas nunca se eliminan.</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className={secondary} onClick={() => setDeleteOpen(false)}>Cancelar</button>
          <button type="button" className={primary} disabled={deleteDraft.isPending} onClick={() => { setDeleteOpen(false); deleteDraft.mutate(); }}>
            {deleteDraft.isPending ? "Eliminando…" : "Eliminar"}
          </button>
        </div>
      </Modal>

      <Modal open={discardOpen} onClose={() => setDiscardOpen(false)} title="Descartar factura" size="sm">
        <p className="text-sm text-[#39566F]">Hay datos sin guardar. ¿Deseas descartarlos?</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className={secondary} onClick={() => setDiscardOpen(false)}>Seguir editando</button>
          <button type="button" className={primary} onClick={() => { setDiscardOpen(false); leave(); }}>Descartar</button>
        </div>
      </Modal>

      {clientModalOpen && (
        <ClientModal
          open
          companyId={companyId}
          contact={editingContact}
          onClose={() => { setClientModalOpen(false); setEditingContact(null); }}
          onSelect={(selected) => { setCustomer(contactToCustomer(selected)); }}
        />
      )}
      {productWizardOpen && (
        <ProductWizard
          companyId={companyId}
          onClose={async () => {
            setProductWizardOpen(false);
            await queryClient.invalidateQueries({ queryKey: ["invoice-products", companyId] });
          }}
        />
      )}
    </div>
  );
}

function LineDiscountModal({
  open,
  line,
  onClose,
  onApply,
}: {
  open: boolean;
  line: InvoiceLineDraft;
  onClose: () => void;
  onApply: (type: "" | "percent" | "amount", value: string, reason: string) => void;
}) {
  const [type, setType] = useState<"" | "percent" | "amount">(line.discount_type);
  const [value, setValue] = useState(line.discount_value || "0");
  const [reason, setReason] = useState(line.discount_reason);
  const [error, setError] = useState("");
  const gross = toNumber(line.quantity) * toNumber(line.unit_price);

  const preview = useMemo(() => {
    try {
      const result = computeMoney([
        {
          quantity: line.quantity,
          unit_price: line.unit_price,
          price_includes_tax: line.price_includes_tax,
          taxes: line.taxes,
          discount_type: type,
          discount_value: type ? value || "0" : "0",
          tax_behavior: line.tax_behavior,
        },
      ]);
      return { line: result.lines[0], error: "" };
    } catch (err) {
      return {
        line: null,
        error: err instanceof MoneyError ? err.message : "Revisa el valor del descuento.",
      };
    }
  }, [line, type, value]);

  const submit = () => {
    if (type === "percent" && (toNumber(value) < 0 || toNumber(value) > 100)) {
      setError("El porcentaje debe estar entre 0 y 100.");
      return;
    }
    if (type === "amount" && (toNumber(value) < 0 || toNumber(value) > gross)) {
      setError("El descuento no puede superar el valor de la línea.");
      return;
    }
    if (preview.error) {
      setError(preview.error);
      return;
    }
    onApply(type, type ? value || "0" : "0", type ? reason.trim() : "");
  };

  const activeError = error || preview.error;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Descuento de la línea"
      description={`${line.product_name} · ${toNumber(line.quantity).toLocaleString("es-CO", { maximumFractionDigits: 3 })} × ${formatMoneyCOP(line.unit_price)}`}
      size="md"
      footer={
        <>
          <button type="button" className={secondary} onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className={primary} onClick={submit} disabled={Boolean(activeError)}>
            Aplicar descuento
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <span className="block text-xs font-bold text-[#39566F]">Modalidad</span>
          <div
            className="grid grid-cols-3 gap-1 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-1"
            role="group"
            aria-label="Modalidad de descuento"
          >
            {(
              [
                { value: "", label: "Sin descuento" },
                { value: "percent", label: "% Porcentaje" },
                { value: "amount", label: "$ Valor fijo" },
              ] as const
            ).map((option) => (
              <button
                key={option.value || "none"}
                type="button"
                aria-pressed={type === option.value}
                onClick={() => {
                  setType(option.value);
                  setError("");
                  if (!option.value) setValue("0");
                  else if (value === "0") setValue("");
                }}
                className={cn(
                  "rounded-lg px-2.5 py-2 text-xs font-bold transition-all",
                  type === option.value
                    ? "bg-white text-[#246FC1] shadow-sm ring-1 ring-[#D9ECFA]"
                    : "text-[#526E85] hover:text-[#102F4B]"
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {type !== "" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <span className="block text-xs font-bold text-[#39566F]">
                {type === "percent" ? "Porcentaje de descuento (%)" : "Valor del descuento ($)"}
              </span>
              {type === "percent" ? (
                <PercentInput
                  value={value}
                  onChange={(next) => {
                    setValue(next === "" ? "" : String(Math.min(100, toNumber(next))));
                    setError("");
                  }}
                  ariaLabel="Porcentaje de descuento"
                />
              ) : (
                <AmountInput
                  value={value}
                  onChange={(next) => {
                    setValue(next);
                    setError("");
                  }}
                  decimals={2}
                  ariaLabel="Valor fijo del descuento"
                />
              )}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="line-discount-reason" className="block text-xs font-bold text-[#39566F]">
                Motivo (opcional)
              </label>
              <input
                id="line-discount-reason"
                className={field}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={120}
                placeholder="Promoción, volumen, pronto pago…"
              />
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-[#D9ECFA] bg-gradient-to-br from-[#F8FCFF] to-white p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#39566F]">
              Vista previa en tiempo real
            </span>
            <span className="text-[11px] font-semibold text-[#6C8398]">Base: {formatMoneyCOP(gross)}</span>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            <div className="rounded-xl border border-[#EAF3FB] bg-white px-2.5 py-2">
              <dt className="text-[10px] font-bold uppercase text-[#6C8398]">Descuento</dt>
              <dd className="mt-0.5 font-extrabold tabular-nums text-[#178C68]">
                −{formatMoneyCOP(preview.line?.discount_amount ?? 0)}
              </dd>
            </div>
            <div className="rounded-xl border border-[#EAF3FB] bg-white px-2.5 py-2">
              <dt className="text-[10px] font-bold uppercase text-[#6C8398]">Base neta</dt>
              <dd className="mt-0.5 font-bold tabular-nums text-[#102F4B]">
                {formatMoneyCOP(preview.line?.net_amount ?? gross)}
              </dd>
            </div>
            <div className="rounded-xl border border-[#EAF3FB] bg-white px-2.5 py-2">
              <dt className="text-[10px] font-bold uppercase text-[#6C8398]">Impuestos</dt>
              <dd className="mt-0.5 font-bold tabular-nums text-[#526E85]">
                {formatMoneyCOP(preview.line?.tax_amount ?? 0)}
              </dd>
            </div>
            <div className="rounded-xl border border-[#CFE3F7] bg-[#EEF6FF] px-2.5 py-2">
              <dt className="text-[10px] font-bold uppercase text-[#246FC1]">Total línea</dt>
              <dd className="mt-0.5 font-extrabold tabular-nums text-[#102F4B]">
                {formatMoneyCOP(preview.line?.total ?? gross)}
              </dd>
            </div>
          </dl>
        </div>

        {activeError && (
          <p role="alert" className="rounded-xl border border-[#E3A6AE] bg-[#FFF6F7] px-3 py-2 text-xs font-semibold text-[#9B2C3F]">
            {activeError}
          </p>
        )}
      </div>
    </Modal>
  );
}

function InvoicePreviewModal({
  open,
  onClose,
  companyName,
  companyNit,
  customer,
  lines,
  money,
  payments,
  notes,
  balanceDue,
}: {
  open: boolean;
  onClose: () => void;
  companyName: string;
  companyNit: string;
  customer: CustomerDraft | null;
  lines: InvoiceLineDraft[];
  money: ReturnType<typeof computeMoney> | null;
  payments: PaymentDraft[];
  notes: string;
  balanceDue: number;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Vista previa del borrador" size="xl"
      footer={<button type="button" className={primary} onClick={onClose}>Cerrar</button>}>
      <div className="space-y-4 text-sm text-[#39566F]">
        <p className="rounded-xl border border-[#E3A6AE] bg-[#FFF6F7] p-3 text-center text-xs font-extrabold uppercase tracking-wide text-[#9B2C3F]">Borrador sin validez fiscal</p>
        <div className="grid gap-3 rounded-2xl bg-[#F8FCFF] p-4 sm:grid-cols-2">
          <div><p className="text-[10px] font-bold uppercase text-[#6C8398]">Emisor</p><p className="font-bold text-[#102F4B]">{companyName}</p><p>NIT {companyNit || "—"}</p></div>
          <div><p className="text-[10px] font-bold uppercase text-[#6C8398]">Adquiriente</p><p className="font-bold text-[#102F4B]">{customer?.company_name || "Sin cliente"}</p><p>{customer?.dni || "—"} · {customer?.email || "Sin correo"}</p></div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-[#F8FCFF] text-[#6C8398]"><tr><th className="p-2">Producto</th><th className="p-2">Cant.</th><th className="p-2 text-right">Precio</th><th className="p-2 text-right">Desc.</th><th className="p-2 text-right">Impuesto</th><th className="p-2 text-right">Total</th></tr></thead>
            <tbody className="divide-y divide-[#F1F8FF]">
              {lines.map((line, index) => {
                const computed = money?.lines[index];
                return (
                  <tr key={line.key}>
                    <td className="p-2"><p className="font-bold text-[#102F4B]">{line.product_name}</p><p className="font-mono text-[10px] text-[#6C8398]">{line.variant_sku}</p></td>
                    <td className="p-2">{toNumber(line.quantity)}</td>
                    <td className="p-2 text-right tabular-nums">{formatMoneyCOP(line.unit_price)}</td>
                    <td className="p-2 text-right tabular-nums">{formatMoneyCOP(computed?.discount_amount ?? 0)}</td>
                    <td className="p-2 text-right tabular-nums">{formatMoneyCOP(computed?.tax_amount ?? 0)}</td>
                    <td className="p-2 text-right font-bold tabular-nums text-[#102F4B]">{formatMoneyCOP(computed?.total ?? 0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {money && (
          <div className="ml-auto w-full max-w-xs space-y-1 text-xs">
            <div className="flex justify-between"><span>Subtotal bruto</span><span>{formatMoneyCOP(money.subtotal_gross)}</span></div>
            <div className="flex justify-between"><span>Descuentos</span><span>−{formatMoneyCOP(money.line_discount_total + money.global_discount_total)}</span></div>
            <div className="flex justify-between"><span>Subtotal neto</span><span>{formatMoneyCOP(money.subtotal_net)}</span></div>
            <div className="flex justify-between"><span>Impuestos</span><span>{formatMoneyCOP(money.tax_total)}</span></div>
            <div className="flex justify-between border-t border-[#D9ECFA] pt-1 text-base font-extrabold text-[#102F4B]"><span>Total</span><span>{formatMoneyCOP(money.total)}</span></div>
            <div className="flex justify-between text-[#526E85]"><span>Saldo pendiente</span><span>{formatMoneyCOP(balanceDue)}</span></div>
          </div>
        )}
        <div className="rounded-xl bg-[#F8FCFF] p-3 text-xs">
          <p className="font-bold text-[#39566F]">Medios de pago</p>
          {payments.length ? payments.map((payment) => (
            <p key={payment.key}>{payment.payment_method_id === 2 ? "Crédito" : "Contado"} · {payment.means_payment_name} · {formatMoneyCOP(payment.value_paid)}{payment.due_date ? ` · vence ${payment.due_date}` : ""}</p>
          )) : <p className="text-[#6C8398]">Sin medios de pago registrados.</p>}
        </div>
        {notes && <div><p className="text-[10px] font-bold uppercase text-[#6C8398]">Observaciones</p><p>{notes}</p></div>}
        <p className="flex items-center gap-2 text-xs text-[#8A5A12]"><AlertCircle size={14} /> Este documento es un borrador local. No tiene CUFE, numeración DIAN ni validez fiscal.</p>
      </div>
    </Modal>
  );
}
