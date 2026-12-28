import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion, MotionConfig } from "framer-motion";
import axios from "axios";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  ExternalLink,
  Landmark,
  Loader2,
  Lock,
  QrCode,
  RotateCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wallet,
} from "lucide-react";
import { AmbientCloudSky3D } from "@/components/home/CloudFlight3D";
import { PaymentCard3D } from "@/components/checkout/PaymentCard3D";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { API_URL } from "@/config/env";
import {
  CARD_BRANDS,
  CARD_BRAND_ORDER,
  detectCardBrand,
  formatCardNumber,
  formatExpiry,
  validateCardForm,
  type CardBrandMeta,
} from "@/utils/cardPayment";
import type { ApiResponse, Plan, PlanBundle } from "@/types";
import { annualSaving, money, percent } from "@/pages/admin/planPresentation";
import {
  DIAN_DOC_TYPES,
  DIAN_TAX_REGIME_OPTIONS,
  COLOMBIA_DEPARTMENTS,
  MAIN_CITIES_BY_DEPARTMENT,
} from "@/data/colombiaLocations";
import {
  calculateNitVerificationDigit,
  onlyDigits,
} from "@/utils/colombianDocuments";
import { getStoredLeadSessionToken } from "@/services/leadsApi";
import {
  wompiCheckoutApi,
  type WompiPublicMethod,
} from "@/services/wompiCheckoutApi";

interface CheckoutNavState {
  onboarding?: {
    firstName?: string;
    lastName?: string;
    phone?: string;
    email?: string;
    companyName?: string;
    personType?: "juridica" | "natural" | null;
    documentType?: "NIT" | "CC";
    documentNumber?: string;
    department?: string;
    city?: string;
    address?: string;
    selectedOffer?: {
      kind: "plan" | "bundle";
      id: number;
      name: string;
      billingCycle: "monthly" | "yearly";
      price: string | null;
      quoteOnly?: boolean;
    } | null;
  };
}

const CHECKOUT_DRAFT_KEY = "nuvvi_checkout_draft";

const formatCop = (value: string | number | null | undefined) => {
  if (value === null || value === undefined || value === "") return "A medida";
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return "A medida";
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(num);
};

const extractRows = <T,>(data?: ApiResponse<T> | T[]): T[] =>
  Array.isArray(data) ? data : data?.results ?? [];

const METHOD_ICON: Record<string, typeof CreditCard> = {
  CARD: CreditCard,
  PSE: Landmark,
  NEQUI: Smartphone,
  DAVIPLATA: Wallet,
  BANCOLOMBIA_TRANSFER: Landmark,
  BANCOLOMBIA_QR: QrCode,
  BANCOLOMBIA_BNPL: Wallet,
  BANCOLOMBIA_COLLECT: Building2,
  SU_PLUS: Wallet,
};

const METHOD_HINT: Record<string, string> = {
  CARD: "Crédito o débito · Tokenización segura PCI-DSS",
  PSE: "Débito desde cualquier banco en Colombia",
  NEQUI: "Aprobación instantánea desde tu app Nequi",
  DAVIPLATA: "Pago rápido con tu billetera Daviplata",
  BANCOLOMBIA_TRANSFER: "Aprobación directa con tu cuenta Bancolombia",
  BANCOLOMBIA_QR: "Escanea el código QR desde tu app bancaria",
  BANCOLOMBIA_BNPL: "Financiación a cuotas con Wompi",
  BANCOLOMBIA_COLLECT: "Pago en efectivo en corresponsal bancario",
  SU_PLUS: "Financiación digital SU+Pay",
};

type CheckoutMethodOption = WompiPublicMethod & {
  isCardGroup?: boolean;
  cardBrands?: CardBrandMeta[];
};

export function CheckoutPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const initialOnboarding = useMemo(() => {
    const state = (location.state as CheckoutNavState | null)?.onboarding;
    if (state) {
      try {
        window.sessionStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify(state));
      } catch {
        // ignore
      }
      return state;
    }
    try {
      const saved = window.sessionStorage.getItem(CHECKOUT_DRAFT_KEY);
      return saved ? (JSON.parse(saved) as CheckoutNavState["onboarding"]) : null;
    } catch {
      return null;
    }
  }, [location.state]);

  // Offer state
  const [offerKind, setOfferKind] = useState<"plan" | "bundle">(
    initialOnboarding?.selectedOffer?.kind ?? "plan",
  );
  const [offerId, setOfferId] = useState<number>(
    initialOnboarding?.selectedOffer?.id ?? 2,
  );
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">(
    initialOnboarding?.selectedOffer?.billingCycle ?? "monthly",
  );
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

  // DIAN Billing Data
  const [personType, setPersonType] = useState<"juridica" | "natural">(
    initialOnboarding?.personType === "natural" ? "natural" : "juridica",
  );
  const [documentType, setDocumentType] = useState<"NIT" | "CC" | "CE" | "PP" | "TI" | "DIE">(
    initialOnboarding?.documentType ??
      (initialOnboarding?.personType === "natural" ? "CC" : "NIT"),
  );
  const [documentNumber, setDocumentNumber] = useState(
    onlyDigits(initialOnboarding?.documentNumber ?? ""),
  );
  const [legalName, setLegalName] = useState(
    initialOnboarding?.companyName ||
      `${initialOnboarding?.firstName ?? ""} ${initialOnboarding?.lastName ?? ""}`.trim(),
  );
  const [billingEmail, setBillingEmail] = useState(initialOnboarding?.email ?? "");
  const [phoneDigits, setPhoneDigits] = useState(
    onlyDigits(initialOnboarding?.phone ?? "").slice(-10),
  );
  const [department, setDepartment] = useState(initialOnboarding?.department ?? "");
  const [city, setCity] = useState(initialOnboarding?.city ?? "");
  const [address, setAddress] = useState(initialOnboarding?.address ?? "");
  const [taxRegime, setTaxRegime] = useState(
    initialOnboarding?.personType === "juridica" ? "responsable_iva" : "no_responsable_iva",
  );

  // Optional separate Account Holder data ("¿Crear cuenta con los mismos datos de facturación?")
  const [sameAccountAsBilling, setSameAccountAsBilling] = useState(true);
  const [acctFirstName, setAcctFirstName] = useState(initialOnboarding?.firstName ?? "");
  const [acctLastName, setAcctLastName] = useState(initialOnboarding?.lastName ?? "");
  const [acctDocType, setAcctDocType] = useState<"NIT" | "CC" | "CE" | "PP" | "TI" | "DIE">("CC");
  const [acctDocNumber, setAcctDocNumber] = useState("");
  const [acctEmail, setAcctEmail] = useState(initialOnboarding?.email ?? "");
  const [acctPhone, setAcctPhone] = useState(onlyDigits(initialOnboarding?.phone ?? "").slice(-10));

  // Payment method state
  const [selectedMethodKey, setSelectedMethodKey] = useState<string>("");
  const [nequiPhone, setNequiPhone] = useState(
    onlyDigits(initialOnboarding?.phone ?? "").slice(-10),
  );
  const [pseBankCode, setPseBankCode] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [cardHolder, setCardHolder] = useState(legalName);
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvc, setCardCvc] = useState("");
  const [cardInstallments, setCardInstallments] = useState("1");
  const [cardFlipped, setCardFlipped] = useState(false);
  const [cardTouched, setCardTouched] = useState({
    number: false,
    holder: false,
    expiry: false,
    cvc: false,
  });

  // Acceptance & submission state
  const [acceptWompiTerms, setAcceptWompiTerms] = useState(false);
  const [acceptWompiData, setAcceptWompiData] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Queries
  const plansQuery = useQuery({
    queryKey: ["checkout-public-plans"],
    queryFn: async () =>
      extractRows(
        (await axios.get<ApiResponse<Plan> | Plan[]>(`${API_URL}/plans/commercial-proposals/`)).data,
      ),
    staleTime: 60_000,
  });

  const bundlesQuery = useQuery({
    queryKey: ["checkout-public-bundles"],
    queryFn: async () =>
      extractRows(
        (await axios.get<ApiResponse<PlanBundle> | PlanBundle[]>(`${API_URL}/plan-bundles/`)).data,
      ),
    staleTime: 60_000,
  });

  const wompiQuery = useQuery({
    queryKey: ["checkout-wompi-methods"],
    queryFn: () => wompiCheckoutApi.getMethods(),
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  });

  const wompiConfig = wompiQuery.data;
  const enabledMethods = useMemo(() => wompiConfig?.methods ?? [], [wompiConfig?.methods]);

  // Wompi expone Visa, Mastercard y Amex como métodos CARD independientes.
  // En el checkout se presentan como un único medio de pago "Tarjeta débito o crédito".
  const methodOptions = useMemo<CheckoutMethodOption[]>(() => {
    const cardMethods = enabledMethods.filter((m) => m.wompi_code === "CARD");
    const cardBrands = CARD_BRAND_ORDER.filter((brandKey) =>
      cardMethods.some((m) => m.key === brandKey),
    ).map((brandKey) => CARD_BRANDS[brandKey]);
    const visibleCardBrands =
      cardBrands.length > 0 ? cardBrands : CARD_BRAND_ORDER.map((brandKey) => CARD_BRANDS[brandKey]);

    const options: CheckoutMethodOption[] = [];
    let cardGroupAdded = false;
    for (const method of enabledMethods) {
      if (method.wompi_code === "CARD") {
        if (cardGroupAdded) continue;
        options.push({
          key: method.key,
          label: "Tarjeta débito o crédito",
          wompi_code: "CARD",
          category: "Visa · Mastercard · American Express",
          isCardGroup: true,
          cardBrands: visibleCardBrands,
        });
        cardGroupAdded = true;
        continue;
      }
      options.push(method);
    }
    return options;
  }, [enabledMethods]);

  const selectedMethod: CheckoutMethodOption | undefined = useMemo(
    () => methodOptions.find((m) => m.key === selectedMethodKey) ?? methodOptions[0],
    [methodOptions, selectedMethodKey],
  );

  // Keep selected method valid if admin disables it dynamically
  useEffect(() => {
    if (methodOptions.length === 0) {
      if (selectedMethodKey) setSelectedMethodKey("");
      return;
    }
    if (!methodOptions.some((m) => m.key === selectedMethodKey)) {
      setSelectedMethodKey(methodOptions[0].key);
    }
  }, [methodOptions, selectedMethodKey]);

  const pseBanksQuery = useQuery({
    queryKey: ["checkout-pse-banks"],
    queryFn: () => wompiCheckoutApi.getPseBanks(),
    enabled: Boolean(wompiConfig?.is_enabled && selectedMethod?.wompi_code === "PSE"),
    staleTime: 1_800_000,
  });

  const plans = useMemo(() => plansQuery.data ?? [], [plansQuery.data]);
  const bundles = useMemo(() => bundlesQuery.data ?? [], [bundlesQuery.data]);

  const currentOffer = useMemo(() => {
    if (offerKind === "bundle") {
      const b = bundles.find((item) => item.id === offerId);
      if (b) {
        return {
          kind: "bundle" as const,
          id: b.id,
          name: `Combo ${b.name}`,
          subtitle: `${b.billing_plan_details.name} + ${b.payroll_plan_details.name}`,
          monthlyPrice: b.monthly_price,
          yearlyPrice: b.yearly_price,
          certificateFee: Number(b.checkout_certificate_fee || b.billing_plan_details.checkout_certificate_fee || 0),
          certificateIncludedAnnual: Boolean(
            b.certificate_included_annual ?? b.billing_plan_details.certificate_included_annual,
          ),
          quoteOnly: b.quote_only,
          discountPercent: b.discount_percent,
        };
      }
    }
    const p =
      plans.find((item) => item.id === offerId) ??
      plans.find((item) => !item.quote_only && item.plan_type === "invoicing");
    if (!p) return null;
    return {
      kind: "plan" as const,
      id: p.id,
      name: p.name,
      subtitle: p.short_description || "Suscripción Nuvvi",
      monthlyPrice: p.monthly_price,
      yearlyPrice: p.yearly_price,
      certificateFee: Number(p.checkout_certificate_fee || 0),
      certificateIncludedAnnual: Boolean(p.certificate_included_annual),
      quoteOnly: p.quote_only,
      discountPercent: 0,
    };
  }, [offerKind, offerId, plans, bundles]);

  // Sync resolved fallback offer id if initial id doesn't exist
  useEffect(() => {
    if (currentOffer && (currentOffer.id !== offerId || currentOffer.kind !== offerKind)) {
      setOfferKind(currentOffer.kind);
      setOfferId(currentOffer.id);
    }
  }, [currentOffer, offerId, offerKind]);

  const activePrice = currentOffer
    ? billingCycle === "monthly"
      ? currentOffer.monthlyPrice
      : currentOffer.yearlyPrice
    : null;
  const activeCertificateFee =
    currentOffer && billingCycle === "monthly" && currentOffer.certificateFee > 0
      ? currentOffer.certificateFee
      : 0;
  const certificateIncludedYearly = Boolean(
    currentOffer && billingCycle === "yearly" && currentOffer.certificateIncludedAnnual,
  );
  const totalPayable =
    activePrice !== null ? Number(activePrice) + activeCertificateFee : null;
  const saving = currentOffer
    ? annualSaving(currentOffer.monthlyPrice, currentOffer.yearlyPrice)
    : null;

  const computedDv =
    documentType === "NIT" ? calculateNitVerificationDigit(documentNumber) : "";

  const availableCities = useMemo(
    () => MAIN_CITIES_BY_DEPARTMENT[department] ?? [],
    [department],
  );

  const docTypeOptions = useMemo(
    () => DIAN_DOC_TYPES.map((opt) => ({ value: opt.value, label: opt.label })),
    [],
  );

  const departmentOptions = useMemo(
    () => COLOMBIA_DEPARTMENTS.map((dept) => ({ value: dept, label: dept })),
    [],
  );

  const cityOptions = useMemo(
    () => availableCities.map((c) => ({ value: c, label: c })),
    [availableCities],
  );

  const taxRegimeOptions = useMemo(
    () =>
      DIAN_TAX_REGIME_OPTIONS.map((reg) => ({
        value: reg.value,
        label: reg.label,
        sublabel: reg.code,
        keywords: reg.helper,
      })),
    [],
  );

  const pseBankOptions = useMemo(
    () => (pseBanksQuery.data ?? []).map((bank) => ({ value: bank.code, label: bank.name })),
    [pseBanksQuery.data],
  );

  const installmentOptions = useMemo(
    () =>
      [1, 2, 3, 6, 12, 24, 36].map((n) => ({
        value: String(n),
        label: `${n} ${n === 1 ? "cuota" : "cuotas"}`,
      })),
    [],
  );

  const handleDepartmentChange = (nextDept: string) => {
    setDepartment(nextDept);
    const list = MAIN_CITIES_BY_DEPARTMENT[nextDept] ?? [];
    setCity(list[0] ?? "");
  };

  // Validations
  const billingValid =
    documentNumber.length >= 5 &&
    legalName.trim().length >= 2 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(billingEmail.trim()) &&
    phoneDigits.length === 10 &&
    department.trim().length > 0 &&
    city.trim().length >= 2 &&
    address.trim().length >= 5;

  const cardDigits = onlyDigits(cardNumber);
  const [expMonth, expYear] = cardExpiry.split("/");
  const cardValidation = useMemo(
    () =>
      validateCardForm({
        number: cardNumber,
        holder: cardHolder,
        expiry: cardExpiry,
        cvc: cardCvc,
      }),
    [cardNumber, cardHolder, cardExpiry, cardCvc],
  );
  const cardBrand = cardValidation.brand;

  const methodValid = useMemo(() => {
    if (!wompiConfig?.ready_for_online_payment) return true;
    if (!selectedMethod) return false;
    if (selectedMethod.wompi_code === "NEQUI") return nequiPhone.length === 10;
    if (selectedMethod.wompi_code === "PSE") return pseBankCode.length > 0;
    if (selectedMethod.wompi_code === "CARD") {
      if (!wompiConfig.can_charge_direct_api) return true;
      return cardValidation.valid;
    }
    return true;
  }, [wompiConfig, selectedMethod, nequiPhone, pseBankCode, cardValidation]);

  const markCardTouched = (field: keyof typeof cardTouched) => {
    setCardTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  };
  const cardFieldError = (field: keyof typeof cardTouched) =>
    cardTouched[field] ? cardValidation.errors[field] : undefined;

  const handleCardNumberChange = (raw: string) => {
    const digits = onlyDigits(raw);
    const nextBrand = detectCardBrand(digits);
    setCardNumber(digits.slice(0, nextBrand === "amex" ? 15 : 16));
  };

  const acceptanceRequired = Boolean(wompiConfig?.ready_for_online_payment);
  const acceptanceOk =
    !acceptanceRequired ||
    (acceptWompiTerms &&
      (!wompiConfig?.acceptance.presigned_personal_data_auth?.acceptance_token || acceptWompiData));

  const accountValid =
    sameAccountAsBilling ||
    (acctFirstName.trim().length >= 2 &&
      acctLastName.trim().length >= 2 &&
      acctDocNumber.length >= 5 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(acctEmail.trim()) &&
      acctPhone.length === 10);

  const canSubmit = Boolean(
    currentOffer &&
      !currentOffer.quoteOnly &&
      billingValid &&
      accountValid &&
      methodValid &&
      acceptanceOk &&
      !submitting,
  );

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");
    if (!currentOffer) return;

    if (!billingValid) {
      setSubmitError("Completa todos los datos de facturación electrónica DIAN antes de continuar.");
      return;
    }
    if (!accountValid) {
      setSubmitError("Completa los datos para crear tu cuenta de acceso (nombres, apellidos, documento, correo y celular).");
      return;
    }
    if (!methodValid) {
      if (selectedMethod?.wompi_code === "CARD" && wompiConfig?.can_charge_direct_api) {
        setCardTouched({ number: true, holder: true, expiry: true, cvc: true });
      }
      setSubmitError("Completa los datos del método de pago seleccionado.");
      return;
    }
    if (!acceptanceOk) {
      setSubmitError("Debes aceptar las políticas de Wompi para continuar con el pago.");
      return;
    }

    setSubmitting(true);
    try {
      const selectedRegimeMeta = DIAN_TAX_REGIME_OPTIONS.find((r) => r.value === taxRegime);
      const orderResp = await wompiCheckoutApi.createOrder({
        offer_kind: currentOffer.kind,
        offer_id: currentOffer.id,
        billing_cycle: billingCycle,
        payment_method_key: selectedMethod?.key ?? "",
        session_token: getStoredLeadSessionToken(),
        billing_data: {
          person_type: personType,
          document_type: documentType,
          document_number: documentNumber,
          legal_name: legalName.trim(),
          email: billingEmail.trim().toLowerCase(),
          phone: phoneDigits,
          department,
          city: city.trim(),
          address: address.trim(),
          tax_regime: taxRegime,
          fiscal_responsibilities: selectedRegimeMeta?.code ?? "R-99-PN",
        },
        account_data: sameAccountAsBilling
          ? { same_as_billing: true }
          : {
              same_as_billing: false,
              first_name: acctFirstName.trim(),
              last_name: acctLastName.trim(),
              document_type: acctDocType,
              document_number: acctDocNumber,
              email: acctEmail.trim().toLowerCase(),
              phone: acctPhone,
            },
      });

      const { order, web_checkout_url, wompi_ready } = orderResp;

      // If Wompi is not yet configured in admin, show saved pending order cleanly
      if (!wompi_ready || !selectedMethod) {
        navigate(`/pago/resultado?ref=${encodeURIComponent(order.reference)}&mode=offline`);
        return;
      }

      const acceptanceToken =
        wompiConfig?.acceptance.presigned_acceptance?.acceptance_token || "";
      const personalAuthToken =
        wompiConfig?.acceptance.presigned_personal_data_auth?.acceptance_token || "";

      // If direct API charge isn't available or method uses hosted Web Checkout, redirect to Wompi
      const hostedOnlyTypes = new Set([
        "DAVIPLATA",
        "BANCOLOMBIA_BNPL",
        "BANCOLOMBIA_COLLECT",
        "SU_PLUS",
      ]);
      if (
        !wompiConfig?.can_charge_direct_api ||
        !acceptanceToken ||
        hostedOnlyTypes.has(selectedMethod.wompi_code)
      ) {
        if (web_checkout_url) {
          window.location.href = web_checkout_url;
          return;
        }
        navigate(`/pago/resultado?ref=${encodeURIComponent(order.reference)}`);
        return;
      }

      let paymentData: Record<string, unknown> = {};
      if (selectedMethod.wompi_code === "CARD") {
        const cardToken = await wompiCheckoutApi.tokenizeCard(
          wompiConfig.public_key,
          wompiConfig.environment,
          {
            number: cardDigits,
            cvc: onlyDigits(cardCvc),
            exp_month: expMonth ?? "",
            exp_year: expYear ?? "",
            card_holder: cardHolder.trim(),
          },
        );
        paymentData = {
          token: cardToken,
          installments: Number(cardInstallments) || 1,
        };
      } else if (selectedMethod.wompi_code === "NEQUI") {
        paymentData = { phone_number: nequiPhone };
      } else if (selectedMethod.wompi_code === "PSE") {
        paymentData = { financial_institution_code: pseBankCode };
      }

      const chargeResp = await wompiCheckoutApi.chargeOrder(order.reference, {
        acceptance_token: acceptanceToken,
        accept_personal_auth: personalAuthToken,
        payment_data: paymentData,
      });

      if (chargeResp.async_payment_url) {
        window.location.href = chargeResp.async_payment_url;
        return;
      }
      if (chargeResp.use_web_checkout && chargeResp.web_checkout_url) {
        window.location.href = chargeResp.web_checkout_url;
        return;
      }

      navigate(`/pago/resultado?ref=${encodeURIComponent(order.reference)}`);
    } catch (err: unknown) {
      let msg = "No pudimos iniciar el pago. Intenta de nuevo.";
      if (axios.isAxiosError(err)) {
        const data = err.response?.data as { detail?: string; error?: { reason?: string; messages?: unknown } } | undefined;
        if (typeof data === "object" && data) {
          msg = data.detail || data.error?.reason || msg;
        } else if (err.message === "Network Error" || !err.response) {
          msg =
            "No pudimos comunicarnos con la pasarela de pago. Verifica tu conexión o intenta de nuevo en unos segundos.";
        } else if (err.response.status >= 500) {
          msg = "La pasarela de pago no respondió correctamente en este momento. Intenta de nuevo en unos segundos.";
        }
      } else if (err instanceof Error && err.message && err.message !== "Network Error") {
        msg = err.message;
      }
      setSubmitError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen overflow-x-hidden text-[#102F4B] font-sans antialiased">
        <AmbientCloudSky3D />

        {/* Header */}
        <header className="relative z-20 mx-auto flex max-w-[1160px] items-center justify-between px-4 py-4 sm:px-6 md:px-8">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-xl border border-[#D9ECFA] bg-white/85 px-3 py-1.5 backdrop-blur-md shadow-sm transition hover:bg-white"
          >
            <img src="/logo-favicon-nuvvi.png" alt="Nuvvi" className="h-7 w-7" />
            <span className="font-manrope text-sm font-extrabold tracking-tight text-[#102F4B]">
              NUVVI
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A7E6D1] bg-[#EBFBF5]/95 px-3 py-1.5 text-[11px] font-bold text-[#178C68] shadow-sm">
              <Lock size={12} />
              <span className="hidden sm:inline">Pago seguro cifrado con</span> Wompi
            </span>
            <Link
              to="/comenzar"
              className="inline-flex items-center gap-1 rounded-xl border border-[#D9ECFA] bg-white/85 px-3 py-1.5 text-xs font-semibold text-[#39566F] transition hover:bg-white hover:text-[#102F4B]"
            >
              <ArrowLeft size={14} />
              <span className="hidden sm:inline">Volver</span>
            </Link>
          </div>
        </header>

        {/* Main checkout body */}
        <main className="relative z-20 mx-auto max-w-[1160px] px-4 pb-16 pt-2 sm:px-6 md:px-8">
          <motion.div
            initial={{ opacity: 0, y: -18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="mb-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 border border-[#D9ECFA] px-3 py-1 text-xs font-bold text-[#246FC1] shadow-sm">
                <Sparkles size={13} />
                Finalizar suscripción
              </span>
              <h1 className="mt-2 font-manrope text-2xl font-extrabold tracking-tight text-[#102F4B] sm:text-3xl">
                Pago seguro y facturación DIAN
              </h1>
              <p className="mt-1 text-sm text-[#526E85]">
                Completa tus datos fiscales y elige tu medio de pago habilitado en Wompi.
              </p>
            </div>

            {/* Mobile collapsible order summary */}
            {currentOffer && (
              <div className="mb-4 overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white/95 shadow-sm lg:hidden">
                <button
                  type="button"
                  onClick={() => setMobileSummaryOpen((o) => !o)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left"
                >
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#246FC1]">
                      Resumen del pedido
                    </p>
                    <p className="font-manrope text-sm font-extrabold text-[#102F4B]">
                      {currentOffer.name} · {billingCycle === "monthly" ? "Mensual" : "Anual"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-manrope text-base font-extrabold text-[#102F4B] tabular-nums">
                      {formatCop(totalPayable)}
                    </span>
                    {mobileSummaryOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </div>
                </button>
                {mobileSummaryOpen && (
                  <div className="border-t border-[#E6F1FA] bg-[#F8FCFF] p-4 space-y-3 text-xs">
                    <p className="text-[#526E85]">{currentOffer.subtitle}</p>
                    <div className="grid grid-cols-2 gap-1 rounded-xl bg-white border border-[#D9ECFA] p-1">
                      {(["monthly", "yearly"] as const).map((cycle) => (
                        <button
                          key={cycle}
                          type="button"
                          onClick={() => setBillingCycle(cycle)}
                          className={`rounded-lg py-1.5 font-bold transition ${
                            billingCycle === cycle
                              ? "bg-[#102F4B] text-white"
                              : "text-[#39566F]"
                          }`}
                        >
                          {cycle === "monthly" ? "Mensual" : "Anual · Ahorra"}
                        </button>
                      ))}
                    </div>
                    <div className="space-y-1.5 border-t border-[#E6F1FA] pt-2.5 text-xs">
                      {saving && billingCycle === "yearly" ? (
                        <>
                          <div className="flex justify-between text-[#6C8398]">
                            <span>Precio sin descuento (12 meses)</span>
                            <span className="line-through tabular-nums">
                              {formatCop(Number(currentOffer.monthlyPrice) * 12)}
                            </span>
                          </div>
                          <div className="flex justify-between font-bold text-[#178C68]">
                            <span>Descuento pago anual ({percent(saving.percent)}%)</span>
                            <span className="tabular-nums">- {money(saving.amount)}</span>
                          </div>
                        </>
                      ) : (
                        <div className="flex justify-between text-[#526E85]">
                          <span>Suscripción {billingCycle === "monthly" ? "mensual" : "anual"}</span>
                          <span className="font-semibold text-[#102F4B] tabular-nums">{formatCop(activePrice)}</span>
                        </div>
                      )}
                      {activeCertificateFee > 0 && (
                        <div className="flex justify-between gap-2 text-[#526E85]">
                          <span>Certificado digital anual (1 por NIT)</span>
                          <span className="font-semibold text-[#102F4B] tabular-nums">{formatCop(activeCertificateFee)}</span>
                        </div>
                      )}
                      {certificateIncludedYearly && (
                        <div className="flex justify-between gap-2 text-[#526E85]">
                          <span>Certificado digital anual</span>
                          <span className="font-bold text-[#178C68]">Incluido</span>
                        </div>
                      )}
                      <div className="flex justify-between font-extrabold text-[#102F4B] pt-1.5 border-t border-[#E6F1FA]">
                        <span>Total a pagar hoy</span>
                        <span className="text-[#246FC1] tabular-nums">{formatCop(totalPayable)}</span>
                      </div>
                      {activeCertificateFee > 0 && (
                        <p className="text-[11px] text-[#6C8398]">
                          Próxima renovación mensual: <strong>{formatCop(activePrice)}</strong> (sin volver a cobrar el certificado durante su vigencia anual).
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            <form
              onSubmit={handlePay}
              noValidate
              className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_370px] lg:items-start"
            >
              {/* LEFT COLUMN: 3 modular sections */}
              <div className="space-y-5 min-w-0">
                {/* SECTION 1: Datos de facturación DIAN */}
                <section className="rounded-[22px] border border-[#D9ECFA] bg-white/95 p-5 shadow-[0_12px_36px_rgba(16,47,75,0.06)] backdrop-blur-xl sm:p-6">
                  <div className="flex items-center justify-between gap-2 border-b border-[#EEF6FC] pb-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#246FC1] text-xs font-extrabold text-white">
                        1
                      </span>
                      <div>
                        <h2 className="font-manrope text-base font-extrabold text-[#102F4B] sm:text-lg">
                          Datos de facturación electrónica (DIAN)
                        </h2>
                        <p className="text-xs text-[#6C8398]">
                          Emitiremos tu factura electrónica con estos datos legales.
                        </p>
                      </div>
                    </div>
                    {(() => {
                      const pendingItems = [
                        Boolean(documentNumber.length >= 6),
                        Boolean(legalName.trim().length >= 2),
                        Boolean(billingEmail.includes("@")),
                        Boolean(phoneDigits.length === 10),
                        Boolean(department.trim()),
                        Boolean(city.trim()),
                        Boolean(address.trim().length >= 5),
                        Boolean(taxRegime),
                      ];
                      const missingCount = pendingItems.filter((ok) => !ok).length;
                      if (billingValid || missingCount === 0) {
                        return (
                          <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#D8F5EB] px-2.5 py-1 text-[11px] font-bold text-[#178C68]">
                            <CheckCircle2 size={13} />
                            Completo
                          </span>
                        );
                      }
                      return (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                          <AlertCircle size={13} />
                          {missingCount} {missingCount === 1 ? "pendiente" : "pendientes"}
                        </span>
                      );
                    })()}
                  </div>

                  {/* Persona tipo */}
                  <div className="mt-5 grid grid-cols-2 gap-2.5">
                    {(["juridica", "natural"] as const).map((pt) => {
                      const active = personType === pt;
                      return (
                        <button
                          key={pt}
                          type="button"
                          onClick={() => {
                            setPersonType(pt);
                            if (!documentNumber) {
                              setDocumentType(pt === "juridica" ? "NIT" : "CC");
                            }
                            setTaxRegime(pt === "juridica" ? "responsable_iva" : "no_responsable_iva");
                          }}
                          className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-bold transition sm:text-sm ${
                            active
                              ? "border-[#246FC1] bg-[#EDF8FF] text-[#246FC1] ring-2 ring-[#246FC1]/10"
                              : "border-[#D9ECFA] bg-[#F8FCFF] text-[#39566F] hover:border-[#4F9FF0]"
                          }`}
                        >
                          {pt === "juridica" ? "Persona jurídica" : "Persona natural"}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    {/* Tipo doc */}
                    <div className="min-w-0 space-y-1.5">
                      <span className="block text-xs font-bold uppercase tracking-wider text-[#39566F]">
                        Tipo de documento *
                      </span>
                      <SearchableSelect
                        options={docTypeOptions}
                        value={documentType}
                        onChange={(val) => setDocumentType(val as typeof documentType)}
                        placeholder="Selecciona tipo"
                        searchPlaceholder="Buscar documento (NIT, CC, CE)…"
                        ariaLabel="Tipo de documento"
                        triggerClassName="h-11 bg-[#F8FCFF] font-medium hover:bg-white"
                      />
                    </div>

                    {/* Número doc sin puntos ni comas + DV */}
                    <label className="min-w-0 space-y-1.5">
                      <span className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#39566F]">
                        <span>Número (sin puntos) *</span>
                        {documentNumber.length >= 6 ? (
                          documentType === "NIT" && computedDv ? (
                            <span className="text-[11px] font-bold normal-case text-[#178C68]">
                              DV {computedDv}
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold normal-case text-[#178C68]">Listo</span>
                          )
                        ) : (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold normal-case text-amber-800">Pendiente</span>
                        )}
                      </span>
                      <div className={`flex overflow-hidden rounded-xl border transition-colors ${
                        documentNumber.length >= 6
                          ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                          : "border-amber-400 bg-amber-50/75 ring-2 ring-amber-200/60 focus-within:border-[#4F9FF0] focus-within:bg-white"
                      }`}>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={documentNumber}
                          onChange={(e) => setDocumentNumber(onlyDigits(e.target.value).slice(0, 15))}
                          placeholder={documentType === "NIT" ? "901234567" : "1020345678"}
                          className="h-11 w-full min-w-0 flex-1 bg-transparent px-3 text-sm font-medium text-[#102F4B] outline-none tabular-nums"
                        />
                        {documentType === "NIT" && computedDv && (
                          <span className="flex items-center border-l border-[#BCE8D7] bg-[#EBFBF5] px-3 text-xs font-extrabold text-[#178C68] tabular-nums">
                            DV {computedDv}
                          </span>
                        )}
                      </div>
                    </label>

                    {/* Razón social */}
                    <label className="min-w-0 space-y-1.5 sm:col-span-2">
                      <span className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#39566F]">
                        <span>{personType === "juridica" ? "Razón social *" : "Nombre completo *"}</span>
                        {legalName.trim().length < 2 && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold normal-case text-amber-800">Pendiente</span>
                        )}
                      </span>
                      <input
                        type="text"
                        value={legalName}
                        onChange={(e) => setLegalName(e.target.value.toLocaleUpperCase("es-CO"))}
                        placeholder={
                          personType === "juridica"
                            ? "Ej. Comercializadora Nuvvi S.A.S."
                            : "Ej. Laura Sofía Martínez Gómez"
                        }
                        className={`h-11 w-full rounded-xl border px-3.5 text-sm font-medium uppercase text-[#102F4B] placeholder:normal-case outline-none transition-colors ${
                          legalName.trim().length >= 2
                            ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                            : "border-amber-400 bg-amber-50/75 ring-2 ring-amber-200/60 focus:border-[#4F9FF0] focus:bg-white"
                        }`}
                      />
                    </label>

                    {/* Correo factura electrónica */}
                    <label className="min-w-0 space-y-1.5">
                      <span className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#39566F]">
                        <span>Correo para factura XML/PDF *</span>
                        {!billingEmail.includes("@") && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold normal-case text-amber-800">Pendiente</span>
                        )}
                      </span>
                      <input
                        type="email"
                        value={billingEmail}
                        onChange={(e) => setBillingEmail(e.target.value.toLocaleUpperCase("es-CO"))}
                        placeholder="facturacion@empresa.co"
                        className={`h-11 w-full rounded-xl border px-3.5 text-sm font-medium uppercase text-[#102F4B] placeholder:normal-case outline-none transition-colors ${
                          billingEmail.includes("@")
                            ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                            : "border-amber-400 bg-amber-50/75 ring-2 ring-amber-200/60 focus:border-[#4F9FF0] focus:bg-white"
                        }`}
                      />
                    </label>

                    {/* Celular */}
                    <label className="min-w-0 space-y-1.5">
                      <span className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#39566F]">
                        <span>Celular (+57) *</span>
                        {phoneDigits.length !== 10 && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold normal-case text-amber-800">Pendiente</span>
                        )}
                      </span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        value={phoneDigits}
                        onChange={(e) => setPhoneDigits(onlyDigits(e.target.value).slice(0, 10))}
                        placeholder="3001234567"
                        className={`h-11 w-full rounded-xl border px-3.5 text-sm font-medium text-[#102F4B] outline-none tabular-nums transition-colors ${
                          phoneDigits.length === 10
                            ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                            : "border-amber-400 bg-amber-50/75 ring-2 ring-amber-200/60 focus:border-[#4F9FF0] focus:bg-white"
                        }`}
                      />
                    </label>

                    {/* Departamento */}
                    <div className="min-w-0 space-y-1.5">
                      <span className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#39566F]">
                        <span>Departamento *</span>
                        {!department && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold normal-case text-amber-800">Pendiente</span>
                        )}
                      </span>
                      <SearchableSelect
                        options={departmentOptions}
                        value={department}
                        onChange={handleDepartmentChange}
                        placeholder="Selecciona departamento"
                        searchPlaceholder="Buscar departamento…"
                        ariaLabel="Departamento"
                        triggerClassName={`h-11 font-medium transition-colors ${
                          department
                            ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                            : "border-amber-400 bg-amber-50/75 ring-2 ring-amber-200/60 hover:bg-white"
                        }`}
                      />
                    </div>

                    {/* Ciudad */}
                    <div className="min-w-0 space-y-1.5">
                      <span className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#39566F]">
                        <span>Ciudad / Municipio *</span>
                        {!city && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold normal-case text-amber-800">Pendiente</span>
                        )}
                      </span>
                      {availableCities.length > 0 ? (
                        <SearchableSelect
                          options={cityOptions}
                          value={city}
                          onChange={setCity}
                          placeholder="Selecciona ciudad"
                          searchPlaceholder="Buscar ciudad o municipio…"
                          ariaLabel="Ciudad o municipio"
                          triggerClassName={`h-11 font-medium transition-colors ${
                            city
                              ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                              : "border-amber-400 bg-amber-50/75 ring-2 ring-amber-200/60 hover:bg-white"
                          }`}
                        />
                      ) : (
                        <input
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value.toLocaleUpperCase("es-CO"))}
                          placeholder="Escribe tu ciudad"
                          className={`h-11 w-full rounded-xl border px-3.5 text-sm font-medium uppercase text-[#102F4B] placeholder:normal-case outline-none transition-colors ${
                            city.trim()
                              ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                              : "border-amber-400 bg-amber-50/75 ring-2 ring-amber-200/60 focus:border-[#4F9FF0] focus:bg-white"
                          }`}
                        />
                      )}
                    </div>

                    {/* Dirección fiscal */}
                    <label className="min-w-0 space-y-1.5">
                      <span className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#39566F]">
                        <span>Dirección fiscal *</span>
                        {address.trim().length < 5 && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold normal-case text-amber-800">Pendiente</span>
                        )}
                      </span>
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value.toLocaleUpperCase("es-CO"))}
                        placeholder="Ej. Cra 15 # 93-47 Of. 402"
                        className={`h-11 w-full rounded-xl border px-3.5 text-sm font-medium uppercase text-[#102F4B] placeholder:normal-case outline-none transition-colors ${
                          address.trim().length >= 5
                            ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                            : "border-amber-400 bg-amber-50/75 ring-2 ring-amber-200/60 focus:border-[#4F9FF0] focus:bg-white"
                        }`}
                      />
                    </label>

                    {/* Responsabilidad / Régimen fiscal */}
                    <div className="min-w-0 space-y-1.5">
                      <span className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#39566F]">
                        <span>Responsabilidad fiscal DIAN *</span>
                        {!taxRegime && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold normal-case text-amber-800">Pendiente</span>
                        )}
                      </span>
                      <SearchableSelect
                        options={taxRegimeOptions}
                        value={taxRegime}
                        onChange={setTaxRegime}
                        placeholder="Selecciona responsabilidad"
                        searchPlaceholder="Buscar régimen o código…"
                        ariaLabel="Responsabilidad fiscal DIAN"
                        triggerClassName={`h-11 font-medium transition-colors ${
                          taxRegime
                            ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                            : "border-amber-400 bg-amber-50/75 ring-2 ring-amber-200/60 hover:bg-white"
                        }`}
                      />
                    </div>
                  </div>

                  {/* Account Creation Option */}
                  <div className="mt-5 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4 space-y-3.5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#246FC1]">
                          Cuenta de acceso a Nuvvi
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-[#102F4B]">
                          ¿Quieres crear tu cuenta con estos mismos datos de facturación?
                        </p>
                      </div>
                      <div className="grid shrink-0 grid-cols-2 gap-1 rounded-xl border border-[#D9ECFA] bg-white p-1">
                        <button
                          type="button"
                          onClick={() => setSameAccountAsBilling(true)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                            sameAccountAsBilling
                              ? "bg-[#246FC1] text-white shadow-sm"
                              : "text-[#39566F] hover:text-[#102F4B]"
                          }`}
                        >
                          Sí, los mismos
                        </button>
                        <button
                          type="button"
                          onClick={() => setSameAccountAsBilling(false)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                            !sameAccountAsBilling
                              ? "bg-[#246FC1] text-white shadow-sm"
                              : "text-[#39566F] hover:text-[#102F4B]"
                          }`}
                        >
                          No, otros datos
                        </button>
                      </div>
                    </div>

                    {sameAccountAsBilling ? (
                      <p className="rounded-xl border border-[#A7E6D1] bg-[#EBFBF5] px-3.5 py-2.5 text-xs leading-relaxed text-[#178C68]">
                        Tu usuario de ingreso será{" "}
                        <strong className="tabular-nums">{documentNumber || "tu número de documento"}</strong>{" "}
                        y enviaremos el enlace seguro para crear tu contraseña a{" "}
                        <strong>{billingEmail.trim() || "tu correo"}</strong>.
                      </p>
                    ) : (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2 }}
                        className="grid gap-3.5 pt-1 sm:grid-cols-2"
                      >
                        <label className="min-w-0 space-y-1">
                          <span className="block text-xs font-bold uppercase tracking-wider text-[#39566F]">
                            Nombres *
                          </span>
                          <input
                            type="text"
                            value={acctFirstName}
                            onChange={(e) => setAcctFirstName(e.target.value)}
                            placeholder="Ej. Laura Sofía"
                            className="h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3.5 text-sm font-medium text-[#102F4B] outline-none focus:border-[#4F9FF0]"
                          />
                        </label>
                        <label className="min-w-0 space-y-1">
                          <span className="block text-xs font-bold uppercase tracking-wider text-[#39566F]">
                            Apellidos *
                          </span>
                          <input
                            type="text"
                            value={acctLastName}
                            onChange={(e) => setAcctLastName(e.target.value)}
                            placeholder="Ej. Martínez Gómez"
                            className="h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3.5 text-sm font-medium text-[#102F4B] outline-none focus:border-[#4F9FF0]"
                          />
                        </label>
                        <div className="min-w-0 space-y-1">
                          <span className="block text-xs font-bold uppercase tracking-wider text-[#39566F]">
                            Tipo de documento *
                          </span>
                          <SearchableSelect
                            options={docTypeOptions}
                            value={acctDocType}
                            onChange={(val) => setAcctDocType(val as typeof acctDocType)}
                            placeholder="Selecciona tipo"
                            searchPlaceholder="Buscar tipo…"
                            ariaLabel="Tipo de documento de la cuenta"
                            triggerClassName="h-11 bg-white font-medium"
                          />
                        </div>
                        <label className="min-w-0 space-y-1">
                          <span className="block text-xs font-bold uppercase tracking-wider text-[#39566F]">
                            Número de documento (usuario) *
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={acctDocNumber}
                            onChange={(e) => setAcctDocNumber(onlyDigits(e.target.value).slice(0, 15))}
                            placeholder="1020345678"
                            className="h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3.5 text-sm font-medium text-[#102F4B] outline-none focus:border-[#4F9FF0] tabular-nums"
                          />
                        </label>
                        <label className="min-w-0 space-y-1">
                          <span className="block text-xs font-bold uppercase tracking-wider text-[#39566F]">
                            Correo de acceso *
                          </span>
                          <input
                            type="email"
                            value={acctEmail}
                            onChange={(e) => setAcctEmail(e.target.value)}
                            placeholder="usuario@empresa.co"
                            className="h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3.5 text-sm font-medium text-[#102F4B] outline-none focus:border-[#4F9FF0]"
                          />
                          <p className="text-[11px] text-[#6C8398]">
                            Aquí llegarán tus credenciales. La factura irá a {billingEmail.trim() || "tu correo fiscal"}.
                          </p>
                        </label>
                        <label className="min-w-0 space-y-1">
                          <span className="block text-xs font-bold uppercase tracking-wider text-[#39566F]">
                            Celular (+57) *
                          </span>
                          <input
                            type="tel"
                            inputMode="numeric"
                            value={acctPhone}
                            onChange={(e) => setAcctPhone(onlyDigits(e.target.value).slice(0, 10))}
                            placeholder="3001234567"
                            className="h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3.5 text-sm font-medium text-[#102F4B] outline-none focus:border-[#4F9FF0] tabular-nums"
                          />
                        </label>
                      </motion.div>
                    )}
                  </div>
                </section>

                {/* SECTION 2: Método de pago dinámico (Wompi) */}
                <section className="rounded-[22px] border border-[#D9ECFA] bg-white/95 p-5 shadow-[0_12px_36px_rgba(16,47,75,0.06)] backdrop-blur-xl sm:p-6">
                  <div className="flex items-center gap-3 border-b border-[#EEF6FC] pb-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#246FC1] text-xs font-extrabold text-white">
                      2
                    </span>
                    <div>
                      <h2 className="font-manrope text-base font-extrabold text-[#102F4B] sm:text-lg">
                        Método de pago
                      </h2>
                      <p className="text-xs text-[#6C8398]">
                        Medios habilitados en tiempo real desde nuestra pasarela Wompi.
                      </p>
                    </div>
                  </div>

                  {wompiQuery.isLoading ? (
                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                      {[0, 1, 2, 3].map((idx) => (
                        <div key={idx} className="h-16 animate-pulse rounded-2xl bg-[#F4F9FF]" />
                      ))}
                    </div>
                  ) : !wompiConfig?.ready_for_online_payment || enabledMethods.length === 0 ? (
                    <div className="mt-5 rounded-2xl border border-[#F5D487] bg-[#FFF8E6] p-4 text-sm text-[#946200]">
                      <p className="font-bold">
                        Pasarela Wompi temporalmente en configuración
                      </p>
                      <p className="mt-1 text-xs leading-relaxed">
                        {wompiConfig?.reason ||
                          "Aún no hay medios de pago activos en este entorno."}{" "}
                        Puedes confirmar tu orden ahora y nuestro equipo te enviará el enlace seguro de pago Wompi.
                      </p>
                    </div>
                  ) : (
                    <>
                      {wompiConfig?.environment === "sandbox" && (
                        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-xs text-amber-900">
                          <AlertCircle size={16} className="mt-0.5 shrink-0 text-amber-600" />
                          <div>
                            <p className="font-bold">Modo de pruebas activo (Wompi Sandbox)</p>
                            <p className="mt-0.5 leading-relaxed text-amber-800/90">
                              Los pagos realizados en este ambiente son simulados con credenciales de prueba de Wompi y <strong>no generan cobros reales</strong>.
                            </p>
                          </div>
                        </div>
                      )}
                      <div
                        role="radiogroup"
                        aria-label="Métodos de pago habilitados"
                        className="mt-5 grid gap-2.5 sm:grid-cols-2"
                      >
                        {methodOptions.map((method) => {
                          const active = selectedMethod?.key === method.key;
                          const Icon = METHOD_ICON[method.wompi_code] ?? CreditCard;
                          const isCardGroup = Boolean(method.isCardGroup);
                          return (
                            <motion.button
                              key={method.key}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              whileHover={{ y: -1 }}
                              whileTap={{ scale: 0.985 }}
                              onClick={() => setSelectedMethodKey(method.key)}
                              className={`flex min-h-[64px] items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors ${
                                isCardGroup ? "sm:col-span-2" : ""
                              } ${
                                active
                                  ? "border-[#246FC1] bg-[#EDF8FF]/90 ring-2 ring-[#246FC1]/12 shadow-sm"
                                  : "border-[#D9ECFA] bg-[#F8FCFF] hover:border-[#4F9FF0] hover:bg-white"
                              }`}
                            >
                              <span
                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                                  active
                                    ? "bg-[#246FC1] text-white"
                                    : "border border-[#D9ECFA] bg-white text-[#246FC1]"
                                }`}
                              >
                                <Icon size={18} />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-manrope text-sm font-extrabold text-[#102F4B]">
                                  {method.label}
                                </p>
                                {isCardGroup ? (
                                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                                    <span className="flex items-center gap-1">
                                      {(method.cardBrands ?? []).map((brandItem) => (
                                        <span
                                          key={brandItem.key}
                                          className="inline-flex h-6 items-center rounded-md border border-[#E6F1FA] bg-white px-1 shadow-sm"
                                        >
                                          <img
                                            src={brandItem.logo}
                                            alt={brandItem.label}
                                            className="h-4 w-auto object-contain"
                                          />
                                        </span>
                                      ))}
                                    </span>
                                    <span className="text-[11px] text-[#6C8398]">
                                      Crédito o débito · Tokenización segura PCI-DSS
                                    </span>
                                  </div>
                                ) : (
                                  <p className="truncate text-[11px] text-[#6C8398]">
                                    {method.category}
                                  </p>
                                )}
                              </div>
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                  active
                                    ? "border-[#178C68] bg-[#178C68] text-white"
                                    : "border-[#BFDDFB] bg-white"
                                }`}
                              >
                                {active && <Check size={12} strokeWidth={3} />}
                              </span>
                            </motion.button>
                          );
                        })}
                      </div>

                      {/* Context-aware subform for selected Wompi payment method */}
                      {selectedMethod && (
                        <motion.div
                          key={selectedMethod.key}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.22 }}
                          className="mt-4 space-y-3 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4 sm:p-5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-[#246FC1]">
                              {METHOD_HINT[selectedMethod.wompi_code] ?? "Procesamiento seguro vía Wompi."}
                            </p>
                            {selectedMethod.wompi_code === "CARD" && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#A7E6D1] bg-[#EBFBF5] px-2.5 py-0.5 text-[10px] font-bold text-[#178C68]">
                                <ShieldCheck size={12} />
                                Protección PCI-DSS
                              </span>
                            )}
                          </div>

                          {selectedMethod.wompi_code === "NEQUI" && (
                            <label className="block space-y-1">
                              <span className="text-xs font-bold text-[#39566F]">
                                Número celular registrado en Nequi *
                              </span>
                              <input
                                type="tel"
                                inputMode="numeric"
                                value={nequiPhone}
                                onChange={(e) => setNequiPhone(onlyDigits(e.target.value).slice(0, 10))}
                                placeholder="3001234567"
                                className="h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3.5 text-sm font-medium text-[#102F4B] outline-none focus:border-[#4F9FF0] tabular-nums sm:max-w-xs"
                              />
                            </label>
                          )}

                          {selectedMethod.wompi_code === "PSE" && (
                            <div className="space-y-1">
                              <span className="block text-xs font-bold text-[#39566F]">
                                Selecciona tu banco *
                              </span>
                              <SearchableSelect
                                options={pseBankOptions}
                                value={pseBankCode}
                                onChange={setPseBankCode}
                                loading={pseBanksQuery.isLoading}
                                placeholder="Elige tu banco"
                                searchPlaceholder="Buscar banco (Bancolombia, Davivienda…)…"
                                ariaLabel="Banco PSE"
                                triggerClassName="h-11 bg-white font-medium"
                              />
                            </div>
                          )}

                          {selectedMethod.wompi_code === "CARD" && (
                            <div className="space-y-4">
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-[#D9ECFA] bg-white/85 px-3 py-2.5">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#6C8398]">
                                  Tarjetas aceptadas
                                </span>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {(selectedMethod.cardBrands ??
                                    CARD_BRAND_ORDER.map((brandKey) => CARD_BRANDS[brandKey])
                                  ).map((brandItem) => (
                                    <span
                                      key={brandItem.key}
                                      className="inline-flex h-7 items-center rounded-md border border-[#E6F1FA] bg-white px-1.5 shadow-sm"
                                    >
                                      <img
                                        src={brandItem.logo}
                                        alt={brandItem.label}
                                        className="h-5 w-auto object-contain"
                                      />
                                    </span>
                                  ))}
                                </div>
                                <span className="ml-auto inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#6C8398]">
                                  Con
                                  <img
                                    src="/images/payments/wompi.png"
                                    alt="Wompi"
                                    className="h-3.5 w-auto object-contain opacity-80"
                                  />
                                </span>
                              </div>

                              {wompiConfig.can_charge_direct_api ? (
                                <>
                                  <div className="grid gap-5 md:grid-cols-[minmax(0,280px)_minmax(0,1fr)] md:items-start">
                                    <div className="mx-auto w-full max-w-[340px] space-y-2.5 md:max-w-none">
                                      <PaymentCard3D
                                        number={cardNumber}
                                        holder={cardHolder}
                                        expiry={cardExpiry}
                                        cvc={cardCvc}
                                        brand={cardBrand}
                                        flipped={cardFlipped}
                                        acceptedBrands={
                                          selectedMethod.cardBrands ??
                                          CARD_BRAND_ORDER.map((brandKey) => CARD_BRANDS[brandKey])
                                        }
                                        onFlip={() => setCardFlipped((value) => !value)}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => setCardFlipped((value) => !value)}
                                        aria-pressed={cardFlipped}
                                        className="mx-auto flex items-center gap-1.5 rounded-full border border-[#D9ECFA] bg-white px-3 py-1.5 text-[11px] font-bold text-[#39566F] shadow-sm transition hover:border-[#4F9FF0] hover:text-[#246FC1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246FC1]/40"
                                      >
                                        <RotateCw
                                          size={12}
                                          className={`transition-transform duration-300 ${
                                            cardFlipped ? "rotate-180" : ""
                                          }`}
                                        />
                                        {cardFlipped ? "Ver frente de la tarjeta" : "Ver reverso y CVV"}
                                      </button>
                                    </div>

                                    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                                      <label className="min-w-0 space-y-1 sm:col-span-2">
                                        <span className="flex items-center justify-between gap-2 text-xs font-bold text-[#39566F]">
                                          <span>Número de tarjeta *</span>
                                          {cardBrand && (
                                            <motion.span
                                              key={cardBrand}
                                              initial={{ opacity: 0, y: -3 }}
                                              animate={{ opacity: 1, y: 0 }}
                                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#246FC1]"
                                            >
                                              {CARD_BRANDS[cardBrand].label}
                                            </motion.span>
                                          )}
                                        </span>
                                        <input
                                          id="checkout-card-number"
                                          name="cardNumber"
                                          type="text"
                                          inputMode="numeric"
                                          autoComplete="cc-number"
                                          autoCorrect="off"
                                          autoCapitalize="off"
                                          spellCheck={false}
                                          value={formatCardNumber(cardNumber, cardBrand)}
                                          onChange={(e) => handleCardNumberChange(e.target.value)}
                                          onFocus={() => setCardFlipped(false)}
                                          onBlur={() => markCardTouched("number")}
                                          placeholder="4532 0151 1283 0366"
                                          aria-invalid={Boolean(cardFieldError("number"))}
                                          aria-describedby={
                                            cardFieldError("number")
                                              ? "checkout-card-number-error"
                                              : undefined
                                          }
                                          className={`h-11 w-full rounded-xl border bg-white px-3.5 text-sm font-medium text-[#102F4B] outline-none transition-colors tabular-nums focus:ring-2 ${
                                            cardFieldError("number")
                                              ? "border-[#E8A0A0] focus:border-[#C94455] focus:ring-[#C94455]/15"
                                              : "border-[#D9ECFA] focus:border-[#4F9FF0] focus:ring-[#4F9FF0]/15"
                                          }`}
                                        />
                                        {cardFieldError("number") && (
                                          <p
                                            id="checkout-card-number-error"
                                            role="alert"
                                            className="text-[11px] font-semibold text-[#C94455]"
                                          >
                                            {cardFieldError("number")}
                                          </p>
                                        )}
                                      </label>

                                      <label className="min-w-0 space-y-1 sm:col-span-2">
                                        <span className="text-xs font-bold text-[#39566F]">
                                          Nombre como aparece en la tarjeta *
                                        </span>
                                        <input
                                          id="checkout-card-holder"
                                          name="cc-name"
                                          type="text"
                                          autoComplete="cc-name"
                                          autoCorrect="off"
                                          autoCapitalize="characters"
                                          spellCheck={false}
                                          maxLength={80}
                                          value={cardHolder}
                                          onChange={(e) => setCardHolder(e.target.value)}
                                          onFocus={() => setCardFlipped(false)}
                                          onBlur={() => markCardTouched("holder")}
                                          placeholder="ALEJANDRO MARTINEZ LOPEZ"
                                          aria-invalid={Boolean(cardFieldError("holder"))}
                                          aria-describedby={
                                            cardFieldError("holder")
                                              ? "checkout-card-holder-error"
                                              : undefined
                                          }
                                          className={`h-11 w-full rounded-xl border bg-white px-3.5 text-sm uppercase text-[#102F4B] outline-none transition-colors focus:ring-2 ${
                                            cardFieldError("holder")
                                              ? "border-[#E8A0A0] focus:border-[#C94455] focus:ring-[#C94455]/15"
                                              : "border-[#D9ECFA] focus:border-[#4F9FF0] focus:ring-[#4F9FF0]/15"
                                          }`}
                                        />
                                        {cardFieldError("holder") && (
                                          <p
                                            id="checkout-card-holder-error"
                                            role="alert"
                                            className="text-[11px] font-semibold text-[#C94455]"
                                          >
                                            {cardFieldError("holder")}
                                          </p>
                                        )}
                                      </label>

                                      <label className="min-w-0 space-y-1">
                                        <span className="text-xs font-bold text-[#39566F]">
                                          Vence (MM/AA) *
                                        </span>
                                        <input
                                          id="checkout-card-expiry"
                                          name="cc-exp"
                                          type="text"
                                          inputMode="numeric"
                                          autoComplete="cc-exp"
                                          maxLength={5}
                                          value={formatExpiry(cardExpiry)}
                                          onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                                          onFocus={() => setCardFlipped(false)}
                                          onBlur={() => markCardTouched("expiry")}
                                          placeholder="08/29"
                                          aria-invalid={Boolean(cardFieldError("expiry"))}
                                          aria-describedby={
                                            cardFieldError("expiry")
                                              ? "checkout-card-expiry-error"
                                              : undefined
                                          }
                                          className={`h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-[#102F4B] outline-none transition-colors tabular-nums focus:ring-2 ${
                                            cardFieldError("expiry")
                                              ? "border-[#E8A0A0] focus:border-[#C94455] focus:ring-[#C94455]/15"
                                              : "border-[#D9ECFA] focus:border-[#4F9FF0] focus:ring-[#4F9FF0]/15"
                                          }`}
                                        />
                                        {cardFieldError("expiry") && (
                                          <p
                                            id="checkout-card-expiry-error"
                                            role="alert"
                                            className="text-[11px] font-semibold text-[#C94455]"
                                          >
                                            {cardFieldError("expiry")}
                                          </p>
                                        )}
                                      </label>

                                      <label className="min-w-0 space-y-1">
                                        <span className="text-xs font-bold text-[#39566F]">CVV *</span>
                                        <input
                                          id="checkout-card-cvc"
                                          name="cc-csc"
                                          type="password"
                                          inputMode="numeric"
                                          autoComplete="cc-csc"
                                          maxLength={4}
                                          value={onlyDigits(cardCvc).slice(0, 4)}
                                          onChange={(e) =>
                                            setCardCvc(onlyDigits(e.target.value).slice(0, 4))
                                          }
                                          onFocus={() => setCardFlipped(true)}
                                          onBlur={() => {
                                            markCardTouched("cvc");
                                            setCardFlipped(false);
                                          }}
                                          placeholder="123"
                                          aria-invalid={Boolean(cardFieldError("cvc"))}
                                          aria-describedby={
                                            cardFieldError("cvc") ? "checkout-card-cvc-error" : undefined
                                          }
                                          className={`h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-[#102F4B] outline-none transition-colors tabular-nums focus:ring-2 ${
                                            cardFieldError("cvc")
                                              ? "border-[#E8A0A0] focus:border-[#C94455] focus:ring-[#C94455]/15"
                                              : "border-[#D9ECFA] focus:border-[#4F9FF0] focus:ring-[#4F9FF0]/15"
                                          }`}
                                        />
                                        {cardFieldError("cvc") && (
                                          <p
                                            id="checkout-card-cvc-error"
                                            role="alert"
                                            className="text-[11px] font-semibold text-[#C94455]"
                                          >
                                            {cardFieldError("cvc")}
                                          </p>
                                        )}
                                      </label>

                                      <div className="min-w-0 space-y-1 sm:col-span-2">
                                        <span className="block text-xs font-bold text-[#39566F]">Cuotas</span>
                                        <SearchableSelect
                                          options={installmentOptions}
                                          value={cardInstallments}
                                          onChange={setCardInstallments}
                                          searchable={false}
                                          placeholder="Cuotas"
                                          ariaLabel="Número de cuotas"
                                          triggerClassName="h-11 bg-white font-medium"
                                        />
                                      </div>
                                    </div>
                                  </div>

                                  <p className="text-[11px] leading-relaxed text-[#6C8398]">
                                    El número de tarjeta y el CVV se envían cifrados directamente a Wompi
                                    para generar un token seguro. Nuvvi solo recibe el token, nunca los
                                    datos completos de tu tarjeta.
                                  </p>

                                  <div className="grid gap-2 rounded-xl border border-[#D9ECFA] bg-white/80 p-3 text-[11px] font-semibold text-[#526E85] sm:grid-cols-3">
                                    <span className="flex items-center gap-1.5">
                                      <Lock size={13} className="shrink-0 text-[#178C68]" />
                                      Cifrado TLS 256-bit
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                      <ShieldCheck size={13} className="shrink-0 text-[#178C68]" />
                                      Tokenización directa Wompi
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                      <CreditCard size={13} className="shrink-0 text-[#246FC1]" />
                                      Nuvvi no almacena tu tarjeta
                                    </span>
                                  </div>
                                </>
                              ) : (
                                <p className="text-xs text-[#526E85]">
                                  Al continuar te redirigiremos al checkout seguro de Wompi para ingresar
                                  tu tarjeta.
                                </p>
                              )}
                            </div>
                          )}
                        </motion.div>
                      )}
                    </>
                  )}
                </section>

                {/* SECTION 3: Autorización y pago */}
                <section className="rounded-[22px] border border-[#D9ECFA] bg-white/95 p-5 shadow-[0_12px_36px_rgba(16,47,75,0.06)] backdrop-blur-xl sm:p-6">
                  {acceptanceRequired && (
                    <div className="mb-4 space-y-2.5 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4 text-xs text-[#39566F]">
                      <label className="flex cursor-pointer items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={acceptWompiTerms}
                          onChange={(e) => setAcceptWompiTerms(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-[#BFDDFB] text-[#246FC1]"
                        />
                        <span>
                          Acepto haber leído los{" "}
                          {wompiConfig?.acceptance.presigned_acceptance?.permalink ? (
                            <a
                              href={wompiConfig.acceptance.presigned_acceptance.permalink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 font-bold text-[#246FC1] underline"
                            >
                              términos y reglamento de Wompi
                              <ExternalLink size={11} />
                            </a>
                          ) : (
                            <strong>términos y reglamento de Wompi</strong>
                          )}
                          .
                        </span>
                      </label>
                      {wompiConfig?.acceptance.presigned_personal_data_auth?.acceptance_token && (
                        <label className="flex cursor-pointer items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={acceptWompiData}
                            onChange={(e) => setAcceptWompiData(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-[#BFDDFB] text-[#246FC1]"
                          />
                          <span>
                            Autorizo el{" "}
                            {wompiConfig.acceptance.presigned_personal_data_auth.permalink ? (
                              <a
                                href={wompiConfig.acceptance.presigned_personal_data_auth.permalink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 font-bold text-[#246FC1] underline"
                              >
                                tratamiento de datos personales de Wompi
                                <ExternalLink size={11} />
                              </a>
                            ) : (
                              <strong>tratamiento de datos personales de Wompi</strong>
                            )}
                            .
                          </span>
                        </label>
                      )}
                    </div>
                  )}

                  {submitError && (
                    <div className="mb-4 flex items-start gap-2 rounded-xl border border-[#F8B4B4] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#B91C1C]">
                      <AlertCircle size={15} className="mt-0.5 shrink-0" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  <motion.button
                    type="submit"
                    disabled={!canSubmit}
                    whileHover={canSubmit ? { scale: 1.01 } : undefined}
                    whileTap={canSubmit ? { scale: 0.985 } : undefined}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl px-6 py-4 font-manrope text-base font-extrabold transition-all ${
                      canSubmit
                        ? "bg-[#246FC1] text-white shadow-[0_10px_28px_rgba(36,111,193,0.3)] hover:bg-[#1B59A1]"
                        : "cursor-not-allowed bg-[#D9ECFA] text-[#6C8398]"
                    }`}
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={18} className="animate-spin" />
                        <span>Procesando orden segura...</span>
                      </>
                    ) : wompiConfig?.ready_for_online_payment ? (
                      <>
                        <Lock size={17} />
                        <span>Pagar {formatCop(totalPayable)} con Wompi</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck size={17} />
                        <span>Confirmar orden y recibir enlace de pago</span>
                      </>
                    )}
                  </motion.button>
                </section>
              </div>

              {/* RIGHT COLUMN: Sticky Order Summary (desktop) */}
              <aside className="hidden lg:block lg:sticky lg:top-6">
                <div className="overflow-hidden rounded-[22px] border border-[#D9ECFA] bg-white/95 p-6 shadow-[0_16px_42px_rgba(16,47,75,0.08)] backdrop-blur-xl space-y-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#246FC1]">
                      Resumen de compra
                    </span>
                    {wompiConfig?.environment === "sandbox" && wompiConfig.is_enabled && (
                      <span className="rounded-full bg-[#FFF8E6] border border-[#F5D487] px-2 py-0.5 text-[10px] font-bold text-[#946200]">
                        Modo pruebas
                      </span>
                    )}
                  </div>

                  {!currentOffer ? (
                    <div className="h-28 animate-pulse rounded-2xl bg-[#F4F9FF]" />
                  ) : (
                    <>
                      <div className="rounded-2xl border border-[#D9ECFA] bg-gradient-to-br from-[#F4FAFF] to-[#EDF8FF] p-4">
                        <h3 className="font-manrope text-xl font-extrabold text-[#102F4B]">
                          {currentOffer.name}
                        </h3>
                        <p className="mt-1 text-xs text-[#526E85]">{currentOffer.subtitle}</p>
                        {currentOffer.discountPercent > 0 && (
                          <span className="mt-2 inline-flex rounded-full bg-[#D8F5EB] px-2.5 py-0.5 text-[11px] font-bold text-[#178C68]">
                            {currentOffer.discountPercent}% dto. combo
                          </span>
                        )}
                      </div>

                      {/* Billing Cycle Toggle */}
                      <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#D9ECFA] bg-[#F4F9FF] p-1">
                        <button
                          type="button"
                          onClick={() => setBillingCycle("monthly")}
                          className={`rounded-lg py-2 text-xs font-bold transition ${
                            billingCycle === "monthly"
                              ? "bg-[#102F4B] text-white shadow-sm"
                              : "text-[#39566F] hover:text-[#102F4B]"
                          }`}
                        >
                          Mensual
                        </button>
                        <button
                          type="button"
                          onClick={() => setBillingCycle("yearly")}
                          className={`rounded-lg py-2 text-xs font-bold transition ${
                            billingCycle === "yearly"
                              ? "bg-[#102F4B] text-white shadow-sm"
                              : "text-[#39566F] hover:text-[#102F4B]"
                          }`}
                        >
                          Anual · Ahorra
                        </button>
                      </div>

                      <div className="space-y-2.5 border-y border-[#E6F1FA] py-4 text-sm">
                        {saving && billingCycle === "yearly" ? (
                          <>
                            <div className="flex justify-between text-[#526E85]">
                              <span>Precio sin descuento (12 meses)</span>
                              <span className="font-medium text-[#6C8398] line-through tabular-nums">
                                {formatCop(Number(currentOffer.monthlyPrice) * 12)}
                              </span>
                            </div>
                            <div className="flex justify-between text-xs font-bold text-[#178C68]">
                              <span>Descuento pago anual ({percent(saving.percent)}%)</span>
                              <span className="tabular-nums">- {money(saving.amount)}</span>
                            </div>
                            <div className="flex justify-between text-[#526E85]">
                              <span>Suscripción anual</span>
                              <span className="font-semibold text-[#102F4B] tabular-nums">
                                {formatCop(activePrice)}
                              </span>
                            </div>
                          </>
                        ) : (
                          <div className="flex justify-between text-[#526E85]">
                            <span>Suscripción {billingCycle === "monthly" ? "mensual" : "anual"}</span>
                            <span className="font-semibold text-[#102F4B] tabular-nums">
                              {formatCop(activePrice)}
                            </span>
                          </div>
                        )}
                        {activeCertificateFee > 0 && (
                          <div className="flex items-start justify-between gap-3 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-3 py-2.5">
                            <div>
                              <p className="text-xs font-bold text-[#102F4B]">Certificado digital anual</p>
                              <p className="text-[11px] text-[#6C8398]">Firma electrónica DIAN · Vigencia 12 meses</p>
                            </div>
                            <span className="shrink-0 text-sm font-bold text-[#102F4B] tabular-nums">
                              {formatCop(activeCertificateFee)}
                            </span>
                          </div>
                        )}
                        {certificateIncludedYearly && (
                          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#B9E8D7] bg-[#F2FBF7] px-3 py-2.5">
                            <div>
                              <p className="text-xs font-bold text-[#0F6B52]">Certificado digital anual</p>
                              <p className="text-[11px] text-[#178C68]">Incluido con tu pago anual</p>
                            </div>
                            <span className="shrink-0 rounded-full bg-[#D8F5EB] px-2.5 py-0.5 text-[11px] font-bold text-[#0F6B52]">
                              Incluido
                            </span>
                          </div>
                        )}
                        <div className="flex items-baseline justify-between border-t border-[#EEF6FC] pt-2.5">
                          <span className="font-manrope text-base font-extrabold text-[#102F4B]">
                            Total a pagar hoy
                          </span>
                          <span className="font-manrope text-2xl font-extrabold text-[#246FC1] tabular-nums">
                            {formatCop(totalPayable)}
                          </span>
                        </div>
                        {activeCertificateFee > 0 && (
                          <p className="text-[11px] leading-snug text-[#526E85]">
                            Próxima renovación mensual: <strong className="text-[#102F4B]">{formatCop(activePrice)}</strong> (el certificado se cobra una sola vez al año por NIT).
                          </p>
                        )}
                        <p className="text-[11px] text-[#6C8398]">
                          COP · El valor final se verifica en servidor al crear la orden.
                        </p>
                      </div>
                    </>
                  )}

                  <ul className="space-y-2 text-xs text-[#39566F]">
                    <li className="flex items-center gap-2">
                      <ShieldCheck size={15} className="shrink-0 text-[#178C68]" />
                      <span>Transacción cifrada TLS 256-bit vía Wompi</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 size={15} className="shrink-0 text-[#178C68]" />
                      <span>Factura electrónica DIAN enviada a tu correo</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Lock size={15} className="shrink-0 text-[#246FC1]" />
                      <span>Nunca almacenamos los datos de tu tarjeta</span>
                    </li>
                  </ul>
                </div>
              </aside>
            </form>
          </motion.div>
        </main>
      </div>
    </MotionConfig>
  );
}
