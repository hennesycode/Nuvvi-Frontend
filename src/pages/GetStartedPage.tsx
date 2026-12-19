import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  FileText,
  Mail,
  MapPin,
  ShieldCheck,
  Sparkles,
  Store,
  User,
  UserRound,
  Users,
} from "lucide-react";
import {
  AmbientCloudSky3D,
  CloudFlightOverlay,
  CloudFreeFallOverlay,
} from "@/components/home/CloudFlight3D";
import {
  StepActivationPlan,
  type ChosenOfferPayload,
} from "@/components/onboarding/StepActivationPlan";
import {
  type FiscalDocumentType,
  type PersonType,
  formatFiscalDocument,
  sanitizeDocumentInput,
  validateCompanyName,
  validateFiscalDocument,
} from "@/utils/colombianDocuments";
import {
  DOC_VOLUME_OPTIONS,
  PAYROLL_SIZE_OPTIONS,
  type DocVolumeOption,
  type PayrollSizeOption,
  needsInvoicingModule,
  needsPayrollModule,
} from "@/utils/planRecommendation";
import { syncPublicLead } from "@/services/leadsApi";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { COLOMBIA_DEPARTMENTS, MAIN_CITIES_BY_DEPARTMENT } from "@/data/colombiaLocations";

type StepId = 1 | 2 | 3;

const STEPS: ReadonlyArray<{ id: StepId; label: string; subtitle: string }> = [
  { id: 1, label: "¿Quién eres?", subtitle: "Datos y permisos" },
  { id: 2, label: "Tu empresa", subtitle: "Identidad y volumen" },
  { id: 3, label: "Activación", subtitle: "Plan recomendado" },
];

const PERSON_TYPE_OPTIONS: ReadonlyArray<{
  value: PersonType;
  title: string;
  subtitle: string;
  defaultDoc: FiscalDocumentType;
}> = [
  {
    value: "juridica",
    title: "Persona jurídica",
    subtitle: "S.A.S., Ltda., S.A. o entidad",
    defaultDoc: "NIT",
  },
  {
    value: "natural",
    title: "Persona natural",
    subtitle: "Independiente o negocio propio",
    defaultDoc: "CC",
  },
];

const OPERATION_MODULES = [
  "Facturación electrónica",
  "POS electrónico",
  "Documento soporte",
  "Eventos RADIAN",
  "Nómina electrónica",
  "API & Webhooks",
] as const;

const STEP_FIELD_EASE = [0.22, 1, 0.36, 1] as const;

const NAME_REGEX = /^[A-Za-zÁÉÍÓÚáéíóúÑñÜü\s'-]{2,60}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const EMAIL_TYPOS: Record<string, string> = {
  "gmial.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gamil.com": "gmail.com",
  "hotmal.com": "hotmail.com",
  "hotmai.com": "hotmail.com",
  "outlok.com": "outlook.com",
  "yaho.com": "yahoo.com",
};

function ColombiaFlagAnimated() {
  return (
    <motion.div
      className="relative flex h-6 w-8 shrink-0 items-center justify-center overflow-hidden rounded-[5px] border border-[#BFDDFB] shadow-sm"
      animate={{ rotate: [0, -1.5, 1.5, 0] }}
      transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
      aria-label="Bandera de Colombia"
    >
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <rect x="0" y="0" width="36" height="12" fill="#FCD116" />
        <rect x="0" y="12" width="36" height="6" fill="#003893" />
        <rect x="0" y="18" width="36" height="6" fill="#CE1126" />
        {/* Animated light sheen across the flag */}
        <motion.rect
          x="-18"
          y="0"
          width="14"
          height="24"
          fill="url(#flag-sheen)"
          animate={{ x: [-18, 42] }}
          transition={{ duration: 2.6, repeat: Infinity, repeatDelay: 1.8, ease: "easeInOut" }}
        />
        <defs>
          <linearGradient id="flag-sheen" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>
    </motion.div>
  );
}

function formatColombianPhone(digits: string): string {
  const clean = digits.replace(/\D/g, "").slice(0, 10);
  if (clean.length <= 3) return clean;
  if (clean.length <= 6) return `${clean.slice(0, 3)} ${clean.slice(3)}`;
  return `${clean.slice(0, 3)} ${clean.slice(3, 6)} ${clean.slice(6)}`;
}

export function GetStartedPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const selectedPlan = searchParams.get("plan");

  const [flightActive, setFlightActive] = useState(true);
  const [freeFallActive, setFreeFallActive] = useState(false);
  const freeFallTimerRef = useRef<number | null>(null);
  const [step, setStep] = useState<StepId>(1);

  // Step 1 fields
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phoneDigits, setPhoneDigits] = useState("");
  const [email, setEmail] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [touched, setTouched] = useState<{
    firstName: boolean;
    lastName: boolean;
    phone: boolean;
    email: boolean;
    terms: boolean;
    privacy: boolean;
    personType: boolean;
    companyName: boolean;
    documentNumber: boolean;
    department: boolean;
    city: boolean;
    address: boolean;
    docVolume: boolean;
    payrollSize: boolean;
  }>({
    firstName: false,
    lastName: false,
    phone: false,
    email: false,
    terms: false,
    privacy: false,
    personType: false,
    companyName: false,
    documentNumber: false,
    department: false,
    city: false,
    address: false,
    docVolume: false,
    payrollSize: false,
  });

  // Step 2 fields
  const [personType, setPersonType] = useState<PersonType | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [documentType, setDocumentType] = useState<FiscalDocumentType>("NIT");
  const [documentDigits, setDocumentDigits] = useState("");
  const [department, setDepartment] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [modules, setModules] = useState<string[]>(["Facturación electrónica"]);
  const [docVolume, setDocVolume] = useState<DocVolumeOption | null>(null);
  const [payrollSize, setPayrollSize] = useState<PayrollSizeOption | null>(null);

  const departmentOptions = useMemo(
    () => COLOMBIA_DEPARTMENTS.map((dept) => ({ value: dept, label: dept })),
    [],
  );
  const availableCities = useMemo(
    () => (department ? MAIN_CITIES_BY_DEPARTMENT[department] ?? [] : []),
    [department],
  );
  const cityOptions = useMemo(
    () => availableCities.map((c) => ({ value: c, label: c })),
    [availableCities],
  );
  const handleSelectDepartment = (nextDept: string) => {
    setDepartment(nextDept);
    setTouched((prev) => ({ ...prev, department: true }));
    const nextCities = MAIN_CITIES_BY_DEPARTMENT[nextDept] ?? [];
    setCity(nextCities.length === 1 ? nextCities[0] : "");
  };

  useEffect(() => {
    document.documentElement.classList.remove("dark");
    const timer = window.setTimeout(() => setFlightActive(false), 1200);
    return () => {
      window.clearTimeout(timer);
      if (freeFallTimerRef.current) window.clearTimeout(freeFallTimerRef.current);
      document.documentElement.classList.add("dark");
    };
  }, []);

  // Real-time validations for Step 1
  const firstNameValidation = useMemo(() => {
    const trimmed = firstName.trim();
    if (!trimmed) return { valid: false, message: "Ingresa tus nombres." };
    if (trimmed.length < 2) return { valid: false, message: "Mínimo 2 caracteres." };
    if (!NAME_REGEX.test(trimmed)) {
      return { valid: false, message: "Usa solo letras y espacios válidos." };
    }
    return { valid: true, message: "Nombre válido" };
  }, [firstName]);

  const lastNameValidation = useMemo(() => {
    const trimmed = lastName.trim();
    if (!trimmed) return { valid: false, message: "Ingresa tus apellidos." };
    if (trimmed.length < 2) return { valid: false, message: "Mínimo 2 caracteres." };
    if (!NAME_REGEX.test(trimmed)) {
      return { valid: false, message: "Usa solo letras y espacios válidos." };
    }
    return { valid: true, message: "Apellido válido" };
  }, [lastName]);

  const phoneValidation = useMemo(() => {
    if (!phoneDigits) return { valid: false, message: "Ingresa tu número celular en Colombia." };
    if (phoneDigits.length < 10) {
      return {
        valid: false,
        message: `Faltan ${10 - phoneDigits.length} dígito${10 - phoneDigits.length === 1 ? "" : "s"} (10 dígitos).`,
      };
    }
    if (!phoneDigits.startsWith("3")) {
      return {
        valid: false,
        message: "Los celulares en Colombia comienzan por 3 (ej. 300 123 4567).",
      };
    }
    return { valid: true, message: "Celular +57 válido" };
  }, [phoneDigits]);

  const emailValidation = useMemo(() => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) return { valid: false, message: "Ingresa tu correo electrónico.", suggestion: null as string | null };
    if (!EMAIL_REGEX.test(trimmed)) {
      return { valid: false, message: "Escribe un correo válido (ej. nombre@empresa.co).", suggestion: null as string | null };
    }
    const domain = trimmed.split("@")[1] ?? "";
    const suggestedDomain = EMAIL_TYPOS[domain];
    if (suggestedDomain) {
      const localPart = trimmed.split("@")[0];
      return {
        valid: true,
        message: "Correo válido",
        suggestion: `${localPart}@${suggestedDomain}`,
      };
    }
    return { valid: true, message: "Correo electrónico verificado", suggestion: null as string | null };
  }, [email]);

  const step1TotalRequired = 6;
  const step1ValidCount = [
    firstNameValidation.valid,
    lastNameValidation.valid,
    phoneValidation.valid,
    emailValidation.valid,
    acceptedTerms,
    acceptedPrivacy,
  ].filter(Boolean).length;

  const isStep1Complete = step1ValidCount === step1TotalRequired;

  const companyValidation = useMemo(
    () => validateCompanyName(companyName, personType),
    [companyName, personType],
  );

  const documentValidation = useMemo(
    () => validateFiscalDocument(documentDigits, documentType),
    [documentDigits, documentType],
  );

  const fullOwnerName = useMemo(
    () => `${firstName.trim()} ${lastName.trim()}`.trim(),
    [firstName, lastName],
  );

  const showDocVolumeQuestion = useMemo(() => needsInvoicingModule(modules), [modules]);
  const showPayrollSizeQuestion = useMemo(() => needsPayrollModule(modules), [modules]);

  const step2Checks = [
    personType !== null,
    companyValidation.valid,
    documentValidation.valid,
    Boolean(department.trim()),
    Boolean(city.trim()),
    address.trim().length >= 5,
    modules.length > 0,
    ...(showDocVolumeQuestion ? [docVolume !== null] : []),
    ...(showPayrollSizeQuestion ? [payrollSize !== null] : []),
  ];
  const step2TotalRequired = step2Checks.length;
  const step2ValidCount = step2Checks.filter(Boolean).length;

  const isStep2Complete = step2ValidCount === step2TotalRequired;

  const handleSelectPersonType = (nextType: PersonType) => {
    setPersonType(nextType);
    setTouched((prev) => ({ ...prev, personType: true }));
    if (!documentDigits) {
      setDocumentType(nextType === "juridica" ? "NIT" : "CC");
    }
  };

  const handleSelectDocumentType = (nextDoc: FiscalDocumentType) => {
    if (nextDoc === documentType) return;
    setDocumentType(nextDoc);
    setDocumentDigits((prev) => sanitizeDocumentInput(prev, nextDoc));
  };

  const toggleModule = (mod: string) => {
    setModules((prev) =>
      prev.includes(mod) ? (prev.length > 1 ? prev.filter((m) => m !== mod) : prev) : [...prev, mod],
    );
  };

  const sourcePath = `${window.location.pathname}${window.location.search}`;
  const lastOfferKeyRef = useRef("");

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched((prev) => ({
      ...prev,
      firstName: true,
      lastName: true,
      phone: true,
      email: true,
      terms: true,
      privacy: true,
    }));
    if (!isStep1Complete) return;
    void syncPublicLead({
      source: "comenzar",
      source_path: sourcePath,
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      phone: `+57${phoneDigits}`,
      email: email.trim(),
      accepted_terms: acceptedTerms,
      accepted_privacy: acceptedPrivacy,
      preferred_plan_id: selectedPlan || "",
      funnel_stage: "step_1",
    });
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleStep2Submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched((prev) => ({
      ...prev,
      personType: true,
      companyName: true,
      documentNumber: true,
      docVolume: showDocVolumeQuestion,
      payrollSize: showPayrollSizeQuestion,
    }));
    if (!isStep2Complete) return;
    void syncPublicLead({
      source: "comenzar",
      source_path: sourcePath,
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      phone: `+57${phoneDigits}`,
      email: email.trim(),
      accepted_terms: acceptedTerms,
      accepted_privacy: acceptedPrivacy,
      person_type: personType || "",
      company_name: companyName.trim(),
      document_type: documentType,
      document_number: documentDigits,
      verification_digit: documentValidation.verificationDigit,
      modules,
      doc_volume: showDocVolumeQuestion ? docVolume || "" : "",
      payroll_size: showPayrollSizeQuestion ? payrollSize || "" : "",
      preferred_plan_id: selectedPlan || "",
      extra_data: {
        department: department.trim(),
        city: city.trim(),
        address: address.trim(),
      },
      funnel_stage: "step_2",
    });
    setStep(3);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleOfferSnapshot = useCallback(
    (payload: {
      recommendedOffer: ChosenOfferPayload | null;
      selectedOffer: ChosenOfferPayload | null;
      billingCycle: "monthly" | "yearly";
    }) => {
      const key = JSON.stringify([
        payload.recommendedOffer?.kind,
        payload.recommendedOffer?.id,
        payload.selectedOffer?.kind,
        payload.selectedOffer?.id,
        payload.billingCycle,
      ]);
      if (key === lastOfferKeyRef.current) return;
      lastOfferKeyRef.current = key;
      void syncPublicLead({
        source: "comenzar",
        source_path: sourcePath,
        billing_cycle: payload.billingCycle,
        recommended_offer: payload.recommendedOffer || {},
        selected_offer: payload.selectedOffer || {},
        funnel_stage: "step_3",
      });
    },
    [sourcePath],
  );

  const formattedDocumentDisplay =
    documentType === "NIT" && documentValidation.verificationDigit
      ? `${formatFiscalDocument(documentDigits, "NIT")}-${documentValidation.verificationDigit}`
      : formatFiscalDocument(documentDigits, documentType);

  const pendingCheckoutStateRef = useRef<{
    pathname: string;
    state: Record<string, unknown>;
  } | null>(null);

  const navigateNowFromFreeFall = () => {
    if (freeFallTimerRef.current) {
      window.clearTimeout(freeFallTimerRef.current);
      freeFallTimerRef.current = null;
    }
    const target = pendingCheckoutStateRef.current;
    pendingCheckoutStateRef.current = null;
    if (target) {
      navigate(target.pathname, { state: target.state });
    }
  };

  const handleCompleteOnboarding = (chosenOffer: ChosenOfferPayload | null) => {
    void syncPublicLead({
      source: "comenzar",
      source_path: sourcePath,
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      phone: `+57${phoneDigits}`,
      email: email.trim(),
      person_type: personType || "",
      company_name: companyName.trim(),
      document_type: documentType,
      document_number: documentDigits,
      verification_digit: documentValidation.verificationDigit,
      modules,
      doc_volume: showDocVolumeQuestion ? docVolume || "" : "",
      payroll_size: showPayrollSizeQuestion ? payrollSize || "" : "",
      billing_cycle: chosenOffer?.billingCycle || "",
      selected_offer: chosenOffer || {},
      extra_data: {
        department: department.trim(),
        city: city.trim(),
        address: address.trim(),
      },
      funnel_stage: "pending_payment",
    });

    const onboardingPayload = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      phone: `+57${phoneDigits}`,
      email: email.trim(),
      consents: {
        terms: acceptedTerms,
        privacy: acceptedPrivacy,
      },
      companyName: companyName.trim(),
      personType,
      documentType,
      documentNumber: documentDigits,
      verificationDigit: documentValidation.verificationDigit,
      nit: documentType === "NIT" ? documentDigits : "",
      department: department.trim(),
      city: city.trim(),
      address: address.trim(),
      modules,
      docVolume: showDocVolumeQuestion ? docVolume : null,
      payrollSize: showPayrollSizeQuestion ? payrollSize : null,
      planId: chosenOffer?.kind === "plan" ? String(chosenOffer.id) : selectedPlan,
      selectedOffer: chosenOffer,
    };

    if (chosenOffer?.quoteOnly) {
      navigate("/login", {
        state: {
          prefillEmail: email.trim(),
          intent: "quote",
          onboarding: onboardingPayload,
        },
      });
      return;
    }

    pendingCheckoutStateRef.current = {
      pathname: "/pago",
      state: { onboarding: onboardingPayload },
    };
    setFreeFallActive(true);
    freeFallTimerRef.current = window.setTimeout(() => {
      navigateNowFromFreeFall();
    }, 900);
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="relative min-h-screen overflow-x-hidden text-[#102F4B] font-sans antialiased">
      <AmbientCloudSky3D />
      <CloudFlightOverlay active={flightActive} onSkip={() => setFlightActive(false)} />
      <CloudFreeFallOverlay
        active={freeFallActive}
        title="Descendiendo hacia tu pago seguro..."
        onSkip={navigateNowFromFreeFall}
      />

      {/* Top Navigation */}
      <header className="relative z-20 mx-auto flex max-w-[1200px] items-center justify-between px-5 py-5 md:px-8">
        <Link
          to="/"
          className="inline-flex items-center gap-2.5 rounded-xl bg-white/80 px-3 py-1.5 backdrop-blur-md border border-[#D9ECFA] shadow-sm transition hover:bg-white"
        >
          <img src="/logo-favicon-nuvvi.png" alt="Nuvvi" className="h-8 w-8" />
          <span className="font-manrope text-base font-extrabold tracking-tight text-[#102F4B]">
            NUVVI
          </span>
        </Link>

        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold text-[#39566F] transition hover:bg-white/70 hover:text-[#102F4B]"
          >
            <ArrowLeft size={15} />
            Volver al inicio
          </Link>
          <Link
            to="/login"
            className="rounded-xl border border-[#D9ECFA] bg-white/90 px-4 py-2 text-sm font-semibold text-[#246FC1] shadow-sm transition hover:border-[#4F9FF0] hover:bg-white"
          >
            Iniciar sesión
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`relative z-20 mx-auto px-4 pb-16 pt-3 transition-[max-width] duration-300 sm:px-6 md:px-8 md:pt-6 ${
          step === 3 ? "max-w-[960px]" : "max-w-[820px]"
        }`}
      >
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.55, delay: flightActive ? 0.85 : 0.05, ease: [0.22, 1, 0.36, 1] }}
        >
          {/* Stepper Header */}
          <div className="mb-6 rounded-2xl border border-[#D9ECFA] bg-white/90 p-4 shadow-[0_8px_30px_rgba(36,111,193,0.08)] backdrop-blur-md sm:p-5">
            <div className="grid grid-cols-3 gap-2 sm:gap-4">
              {STEPS.map((item) => {
                const isDone = step > item.id;
                const isCurrent = step === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={item.id > step}
                    onClick={() => {
                      if (item.id < step) setStep(item.id);
                    }}
                    className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all sm:p-3 ${
                      isCurrent
                        ? "border-[#4F9FF0] bg-[#EDF8FF] shadow-sm"
                        : isDone
                          ? "border-[#BCE8D7] bg-[#F2FCF8] hover:border-[#178C68]/50"
                          : "border-transparent bg-[#F8FCFF] opacity-65 cursor-not-allowed"
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                        isDone
                          ? "bg-[#178C68] text-white"
                          : isCurrent
                            ? "bg-[#246FC1] text-white"
                            : "bg-[#D9ECFA] text-[#39566F]"
                      }`}
                    >
                      {isDone ? <Check size={14} /> : item.id}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-manrope text-xs font-bold text-[#102F4B] sm:text-sm">
                        {item.label}
                      </p>
                      <p className="hidden truncate text-[11px] text-[#6C8398] sm:block">
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Wizard Card */}
          <div className="rounded-[22px] border border-[#D9ECFA] bg-white/95 p-4 shadow-[0_20px_60px_rgba(16,47,75,0.10)] backdrop-blur-xl sm:rounded-[24px] sm:p-8 lg:p-9">
            <AnimatePresence mode="wait">
              {step === 1 && (
                <motion.form
                  key="step-1"
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.24 }}
                  onSubmit={handleStep1Submit}
                  noValidate
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF8FF] px-3 py-1 text-xs font-bold text-[#246FC1]">
                        <Sparkles size={13} />
                        Paso 1 de 3
                      </span>
                      <h1 className="mt-3 font-manrope text-2xl font-extrabold tracking-tight text-[#102F4B] sm:text-3xl">
                        ¿Quién eres?
                      </h1>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#6C8398]">
                        Cuéntanos quién liderará la cuenta para personalizar tu experiencia en Nuvvi.
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#D9ECFA] bg-[#F6FAFE] px-3.5 py-2 text-right">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6C8398]">
                        Validación
                      </p>
                      <motion.p
                        key={step1ValidCount}
                        initial={{ scale: 0.9, opacity: 0.7 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: "spring", stiffness: 420, damping: 24 }}
                        className={`font-manrope text-sm font-extrabold ${
                          isStep1Complete ? "text-[#178C68]" : "text-[#246FC1]"
                        }`}
                      >
                        {step1ValidCount} / {step1TotalRequired} listos
                      </motion.p>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-[#EDF8FF]">
                    <motion.div
                      className="h-full rounded-full bg-gradient-to-r from-[#4F9FF0] to-[#178C68]"
                      animate={{ width: `${(step1ValidCount / step1TotalRequired) * 100}%` }}
                      transition={{ duration: 0.3, ease: STEP_FIELD_EASE }}
                    />
                  </div>

                  <div className="mt-7 grid gap-5 sm:grid-cols-2">
                    {/* Nombres */}
                    <div className="min-w-0">
                      <label
                        htmlFor="onboarding-first-name"
                        className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#39566F]"
                      >
                        <span>Nombres *</span>
                        {firstNameValidation.valid && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold normal-case text-[#178C68]">
                            <CheckCircle2 size={13} />
                            Correcto
                          </span>
                        )}
                      </label>
                      <div className="relative">
                        <User
                          size={16}
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6C8398]"
                        />
                        <input
                          id="onboarding-first-name"
                          type="text"
                          autoComplete="given-name"
                          placeholder="Ej. Laura Sofía"
                          value={firstName}
                          onChange={(e) => {
                            setFirstName(e.target.value.toLocaleUpperCase("es-CO"));
                            if (!touched.firstName) {
                              setTouched((prev) => ({ ...prev, firstName: true }));
                            }
                          }}
                          onBlur={() => setTouched((prev) => ({ ...prev, firstName: true }))}
                          className={`w-full rounded-xl border bg-[#F8FCFF] py-3 pl-10 pr-4 text-sm font-medium uppercase text-[#102F4B] placeholder:normal-case placeholder:text-[#94A8BA] outline-none transition-all ${
                            firstNameValidation.valid
                              ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                              : touched.firstName
                                ? "border-[#DC2626] bg-white ring-2 ring-[#DC2626]/10"
                                : "border-[#D9ECFA] focus:border-[#4F9FF0] focus:bg-white focus:ring-2 focus:ring-[#4F9FF0]/15"
                          }`}
                        />
                      </div>
                      {touched.firstName && !firstNameValidation.valid && (
                        <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-[#DC2626]">
                          <AlertCircle size={13} />
                          {firstNameValidation.message}
                        </p>
                      )}
                    </div>

                    {/* Apellidos */}
                    <div className="min-w-0">
                      <label
                        htmlFor="onboarding-last-name"
                        className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#39566F]"
                      >
                        <span>Apellidos *</span>
                        {lastNameValidation.valid && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold normal-case text-[#178C68]">
                            <CheckCircle2 size={13} />
                            Correcto
                          </span>
                        )}
                      </label>
                      <div className="relative">
                        <User
                          size={16}
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6C8398]"
                        />
                        <input
                          id="onboarding-last-name"
                          type="text"
                          autoComplete="family-name"
                          placeholder="Ej. Martínez Gómez"
                          value={lastName}
                          onChange={(e) => {
                            setLastName(e.target.value.toLocaleUpperCase("es-CO"));
                            if (!touched.lastName) {
                              setTouched((prev) => ({ ...prev, lastName: true }));
                            }
                          }}
                          onBlur={() => setTouched((prev) => ({ ...prev, lastName: true }))}
                          className={`w-full rounded-xl border bg-[#F8FCFF] py-3 pl-10 pr-4 text-sm font-medium uppercase text-[#102F4B] placeholder:normal-case placeholder:text-[#94A8BA] outline-none transition-all ${
                            lastNameValidation.valid
                              ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                              : touched.lastName
                                ? "border-[#DC2626] bg-white ring-2 ring-[#DC2626]/10"
                                : "border-[#D9ECFA] focus:border-[#4F9FF0] focus:bg-white focus:ring-2 focus:ring-[#4F9FF0]/15"
                          }`}
                        />
                      </div>
                      {touched.lastName && !lastNameValidation.valid && (
                        <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-[#DC2626]">
                          <AlertCircle size={13} />
                          {lastNameValidation.message}
                        </p>
                      )}
                    </div>

                    {/* Número de teléfono (+57 Colombia por defecto) */}
                    <div className="min-w-0">
                      <label
                        htmlFor="onboarding-phone"
                        className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#39566F]"
                      >
                        <span>Número de teléfono *</span>
                        {phoneValidation.valid && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold normal-case text-[#178C68]">
                            <CheckCircle2 size={13} />
                            {phoneValidation.message}
                          </span>
                        )}
                      </label>
                      <div
                        className={`flex items-center overflow-hidden rounded-xl border bg-[#F8FCFF] transition-all ${
                          phoneValidation.valid
                            ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                            : touched.phone
                              ? "border-[#DC2626] bg-white ring-2 ring-[#DC2626]/10"
                              : "border-[#D9ECFA] focus-within:border-[#4F9FF0] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#4F9FF0]/15"
                        }`}
                      >
                        <div className="flex shrink-0 items-center gap-2 border-r border-[#D9ECFA] bg-[#EDF8FF]/70 px-3 py-3">
                          <ColombiaFlagAnimated />
                          <span className="font-manrope text-sm font-bold text-[#102F4B]">
                            +57
                          </span>
                        </div>
                        <input
                          id="onboarding-phone"
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel-national"
                          placeholder="300 123 4567"
                          value={formatColombianPhone(phoneDigits)}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                            setPhoneDigits(digits);
                            if (!touched.phone) {
                              setTouched((prev) => ({ ...prev, phone: true }));
                            }
                          }}
                          onBlur={() => setTouched((prev) => ({ ...prev, phone: true }))}
                          className="w-full min-w-0 flex-1 bg-transparent px-3 py-3 text-sm font-medium text-[#102F4B] placeholder:text-[#94A8BA] outline-none sm:px-3.5"
                        />
                      </div>
                      {touched.phone && !phoneValidation.valid ? (
                        <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-[#DC2626]">
                          <AlertCircle size={13} />
                          {phoneValidation.message}
                        </p>
                      ) : (
                        <p className="mt-1.5 text-[11px] text-[#6C8398]">
                          Indicativo Colombia (+57) · 10 dígitos
                        </p>
                      )}
                    </div>

                    {/* Correo electrónico */}
                    <div className="min-w-0">
                      <label
                        htmlFor="onboarding-email"
                        className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#39566F]"
                      >
                        <span>Correo electrónico *</span>
                        {emailValidation.valid && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold normal-case text-[#178C68]">
                            <CheckCircle2 size={13} />
                            Válido
                          </span>
                        )}
                      </label>
                      <div className="relative">
                        <Mail
                          size={16}
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6C8398]"
                        />
                        <input
                          id="onboarding-email"
                          type="email"
                          autoComplete="email"
                          placeholder="tu@empresa.com"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value.toLocaleUpperCase("es-CO"));
                            if (!touched.email) {
                              setTouched((prev) => ({ ...prev, email: true }));
                            }
                          }}
                          onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
                          className={`w-full rounded-xl border bg-[#F8FCFF] py-3 pl-10 pr-4 text-sm font-medium uppercase text-[#102F4B] placeholder:normal-case placeholder:text-[#94A8BA] outline-none transition-all ${
                            emailValidation.valid
                              ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                              : touched.email
                                ? "border-[#DC2626] bg-white ring-2 ring-[#DC2626]/10"
                                : "border-[#D9ECFA] focus:border-[#4F9FF0] focus:bg-white focus:ring-2 focus:ring-[#4F9FF0]/15"
                          }`}
                        />
                      </div>
                      {touched.email && !emailValidation.valid && (
                        <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-[#DC2626]">
                          <AlertCircle size={13} />
                          {emailValidation.message}
                        </p>
                      )}
                      {emailValidation.suggestion && (
                        <p className="mt-1.5 text-xs text-[#246FC1]">
                          ¿Quisiste decir{" "}
                          <button
                            type="button"
                            onClick={() => setEmail(emailValidation.suggestion!.toLocaleUpperCase("es-CO"))}
                            className="font-bold underline hover:text-[#102F4B]"
                          >
                            {emailValidation.suggestion}
                          </button>
                          ?
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Consentimientos legales y WhatsApp */}
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, delay: 0.1, ease: STEP_FIELD_EASE }}
                    className="mt-6 space-y-2.5 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4"
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#39566F]">
                      Permisos y privacidad
                    </p>

                    {/* Términos y condiciones (obligatorio) */}
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl px-1 py-1 text-xs leading-relaxed text-[#39566F] transition hover:text-[#102F4B] sm:text-sm">
                      <span className="relative mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center">
                        <input
                          type="checkbox"
                          checked={acceptedTerms}
                          onChange={(e) => {
                            setAcceptedTerms(e.target.checked);
                            setTouched((prev) => ({ ...prev, terms: true }));
                          }}
                          className="peer sr-only"
                        />
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-md border transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-[#4F9FF0] peer-focus-visible:ring-offset-1 ${
                            acceptedTerms
                              ? "border-[#178C68] bg-[#178C68] text-white"
                              : touched.terms && !acceptedTerms
                                ? "border-[#DC2626] bg-white"
                                : "border-[#BFDDFB] bg-white"
                          }`}
                        >
                          {acceptedTerms && (
                            <motion.span
                              initial={{ scale: 0 }}
                              animate={{ scale: 1 }}
                              transition={{ type: "spring", stiffness: 520, damping: 24 }}
                            >
                              <Check size={13} strokeWidth={3} />
                            </motion.span>
                          )}
                        </span>
                      </span>
                      <span>
                        Acepto los{" "}
                        <Link
                          to="/terminos-y-condiciones"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold text-[#246FC1] underline underline-offset-2 hover:text-[#102F4B]"
                        >
                          Términos y condiciones
                        </Link>{" "}
                        de Nuvvi. <span className="text-[#DC2626]">*</span>
                      </span>
                    </label>

                    {/* Política de privacidad (obligatorio) */}
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl px-1 py-1 text-xs leading-relaxed text-[#39566F] transition hover:text-[#102F4B] sm:text-sm">
                      <span className="relative mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center">
                        <input
                          type="checkbox"
                          checked={acceptedPrivacy}
                          onChange={(e) => {
                            setAcceptedPrivacy(e.target.checked);
                            setTouched((prev) => ({ ...prev, privacy: true }));
                          }}
                          className="peer sr-only"
                        />
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-md border transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-[#4F9FF0] peer-focus-visible:ring-offset-1 ${
                            acceptedPrivacy
                              ? "border-[#178C68] bg-[#178C68] text-white"
                              : touched.privacy && !acceptedPrivacy
                                ? "border-[#DC2626] bg-white"
                                : "border-[#BFDDFB] bg-white"
                          }`}
                        >
                          {acceptedPrivacy && (
                            <motion.span
                              initial={{ scale: 0 }}
                              animate={{ scale: 1 }}
                              transition={{ type: "spring", stiffness: 520, damping: 24 }}
                            >
                              <Check size={13} strokeWidth={3} />
                            </motion.span>
                          )}
                        </span>
                      </span>
                      <span>
                        Acepto la{" "}
                        <Link
                          to="/politica-de-privacidad"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold text-[#246FC1] underline underline-offset-2 hover:text-[#102F4B]"
                        >
                          Política de privacidad
                        </Link>{" "}
                        y el tratamiento de datos personales. <span className="text-[#DC2626]">*</span>
                      </span>
                    </label>

                    {((touched.terms && !acceptedTerms) || (touched.privacy && !acceptedPrivacy)) && (
                      <p className="flex items-center gap-1 pt-0.5 text-xs font-medium text-[#DC2626]">
                        <AlertCircle size={13} className="shrink-0" />
                        Debes aceptar los términos y la política de privacidad para continuar.
                      </p>
                    )}
                  </motion.div>

                  <div className="mt-8 flex flex-col-reverse items-center justify-between gap-4 border-t border-[#E6F1FA] pt-6 sm:flex-row">
                    <p className="flex items-center gap-2 text-xs text-[#6C8398]">
                      <ShieldCheck size={15} className="shrink-0 text-[#4F9FF0]" />
                      Tus datos están protegidos bajo estándares de seguridad Nuvvi.
                    </p>
                    <motion.button
                      type="submit"
                      disabled={!isStep1Complete}
                      whileHover={isStep1Complete ? { scale: 1.015 } : undefined}
                      whileTap={isStep1Complete ? { scale: 0.985 } : undefined}
                      className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold transition-all sm:w-auto ${
                        isStep1Complete
                          ? "bg-[#246FC1] text-white shadow-[0_8px_24px_rgba(36,111,193,0.28)] hover:bg-[#1B59A1]"
                          : "cursor-not-allowed bg-[#D9ECFA] text-[#6C8398]"
                      }`}
                    >
                      <span>Continuar al paso 2</span>
                      <ArrowRight size={16} />
                    </motion.button>
                  </div>
                </motion.form>
              )}

              {step === 2 && (
                <motion.form
                  key="step-2"
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.24 }}
                  onSubmit={handleStep2Submit}
                  noValidate
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF8FF] px-3 py-1 text-xs font-bold text-[#246FC1]">
                        <Building2 size={13} />
                        Paso 2 de 3
                      </span>
                      <h2 className="mt-3 font-manrope text-2xl font-extrabold tracking-tight text-[#102F4B] sm:text-3xl">
                        Tu empresa
                      </h2>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#6C8398]">
                        Solo lo esencial para preparar tu entorno,{" "}
                        <strong className="text-[#102F4B]">
                          {firstName.trim() || "tu negocio"}
                        </strong>
                        .
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#D9ECFA] bg-[#F6FAFE] px-3.5 py-2 text-right">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6C8398]">
                        Validación
                      </p>
                      <motion.p
                        key={`${step2ValidCount}-${step2TotalRequired}`}
                        initial={{ scale: 0.9, opacity: 0.7 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: "spring", stiffness: 420, damping: 24 }}
                        className={`font-manrope text-sm font-extrabold ${
                          isStep2Complete ? "text-[#178C68]" : "text-[#246FC1]"
                        }`}
                      >
                        {step2ValidCount} / {step2TotalRequired} listos
                      </motion.p>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-[#EDF8FF]">
                    <motion.div
                      className="h-full rounded-full bg-gradient-to-r from-[#4F9FF0] to-[#178C68]"
                      animate={{ width: `${(step2ValidCount / step2TotalRequired) * 100}%` }}
                      transition={{ duration: 0.3, ease: STEP_FIELD_EASE }}
                    />
                  </div>

                  {/* Tipo de empresa */}
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, delay: 0.04, ease: STEP_FIELD_EASE }}
                    className="mt-7"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#39566F]">
                        Tipo de empresa *
                      </span>
                      {personType && (
                        <motion.span
                          key={`person-selected-${personType}`}
                          initial={{ opacity: 0, scale: 0.85 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ type: "spring", stiffness: 460, damping: 24 }}
                          className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[#178C68]"
                        >
                          <CheckCircle2 size={13} />
                          Seleccionado
                        </motion.span>
                      )}
                    </div>

                    <div
                      role="radiogroup"
                      aria-label="Tipo de empresa"
                      className="grid gap-3 sm:grid-cols-2"
                    >
                      {PERSON_TYPE_OPTIONS.map((option) => {
                        const isSelected = personType === option.value;
                        const Icon = option.value === "juridica" ? Building2 : UserRound;
                        return (
                          <motion.button
                            key={option.value}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            whileHover={{ y: -2 }}
                            whileTap={{ scale: 0.985 }}
                            transition={{ type: "spring", stiffness: 450, damping: 28 }}
                            onClick={() => handleSelectPersonType(option.value)}
                            className={`group relative flex items-center gap-3.5 rounded-2xl border p-4 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#4F9FF0] focus-visible:ring-offset-2 ${
                              isSelected
                                ? "border-[#246FC1] bg-[#EDF8FF]/90 shadow-[0_6px_20px_rgba(36,111,193,0.12)] ring-2 ring-[#246FC1]/10"
                                : touched.personType && !personType
                                  ? "border-[#FCA5A5] bg-[#FEF2F2]/40 hover:border-[#4F9FF0]"
                                  : "border-[#D9ECFA] bg-[#F8FCFF] hover:border-[#4F9FF0] hover:bg-white"
                            }`}
                          >
                            <span
                              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
                                isSelected
                                  ? "bg-[#246FC1] text-white shadow-sm"
                                  : "bg-white text-[#246FC1] border border-[#D9ECFA] group-hover:border-[#4F9FF0]/60"
                              }`}
                            >
                              <Icon size={20} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="font-manrope text-sm font-extrabold text-[#102F4B]">
                                {option.title}
                              </p>
                              <p className="mt-0.5 text-xs text-[#6C8398]">
                                {option.subtitle}
                              </p>
                            </div>
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                                isSelected
                                  ? "border-[#178C68] bg-[#178C68] text-white"
                                  : "border-[#BFDDFB] bg-white"
                              }`}
                              aria-hidden="true"
                            >
                              {isSelected && (
                                <motion.span
                                  initial={{ scale: 0, rotate: -25 }}
                                  animate={{ scale: 1, rotate: 0 }}
                                  transition={{ type: "spring", stiffness: 520, damping: 24 }}
                                >
                                  <Check size={12} strokeWidth={3} />
                                </motion.span>
                              )}
                            </span>
                          </motion.button>
                        );
                      })}
                    </div>
                    {touched.personType && !personType && (
                      <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-[#DC2626]">
                        <AlertCircle size={13} />
                        Elige si eres persona jurídica o persona natural.
                      </p>
                    )}
                  </motion.div>

                  {/* Razón social + NIT o Cédula */}
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, delay: 0.09, ease: STEP_FIELD_EASE }}
                    className="mt-6 grid gap-5 sm:grid-cols-2"
                  >
                    {/* Razón social */}
                    <div className="min-w-0">
                      <label
                        htmlFor="onboarding-company"
                        className="mb-1.5 flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-[#39566F]"
                      >
                        <motion.span
                          key={personType === "natural" ? "natural-label" : "juridica-label"}
                          initial={{ opacity: 0, y: 3 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.16 }}
                          className="truncate"
                        >
                          {personType === "natural" ? "Nombre o razón social *" : "Razón social *"}
                        </motion.span>
                        {companyValidation.valid && (
                          <motion.span
                            initial={{ opacity: 0, scale: 0.85 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ type: "spring", stiffness: 460, damping: 24 }}
                            className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold normal-case text-[#178C68]"
                          >
                            <CheckCircle2 size={13} />
                            Correcto
                          </motion.span>
                        )}
                      </label>
                      <div className="relative">
                        {personType === "natural" ? (
                          <Store
                            size={16}
                            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6C8398]"
                          />
                        ) : (
                          <Building2
                            size={16}
                            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6C8398]"
                          />
                        )}
                        <input
                          id="onboarding-company"
                          type="text"
                          autoComplete="organization"
                          placeholder={
                            personType === "natural"
                              ? "Ej. Tienda La Esquina o tu nombre"
                              : "Ej. Comercializadora Nuvvi S.A.S."
                          }
                          value={companyName}
                          onChange={(e) => {
                            setCompanyName(e.target.value.toLocaleUpperCase("es-CO"));
                            if (!touched.companyName) {
                              setTouched((prev) => ({ ...prev, companyName: true }));
                            }
                          }}
                          onBlur={() => setTouched((prev) => ({ ...prev, companyName: true }))}
                          className={`w-full rounded-xl border bg-[#F8FCFF] py-3 pl-10 pr-4 text-sm font-medium uppercase text-[#102F4B] placeholder:normal-case placeholder:text-[#94A8BA] outline-none transition-all ${
                            companyValidation.valid
                              ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                              : touched.companyName
                                ? "border-[#DC2626] bg-white ring-2 ring-[#DC2626]/10"
                                : "border-[#D9ECFA] focus:border-[#4F9FF0] focus:bg-white focus:ring-2 focus:ring-[#4F9FF0]/15"
                          }`}
                        />
                      </div>
                      {touched.companyName && !companyValidation.valid && (
                        <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-[#DC2626]">
                          <AlertCircle size={13} className="shrink-0" />
                          <span>{companyValidation.message}</span>
                        </p>
                      )}
                      {personType === "natural" &&
                        fullOwnerName &&
                        companyName.trim().toLowerCase() !== fullOwnerName.toLowerCase() && (
                          <motion.button
                            type="button"
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.18 }}
                            onClick={() => {
                              setCompanyName(fullOwnerName);
                              setTouched((prev) => ({ ...prev, companyName: true }));
                            }}
                            className="mt-1.5 inline-flex max-w-full items-center gap-1 rounded-lg bg-[#EDF8FF] px-2.5 py-1 text-left text-[11px] font-semibold text-[#246FC1] transition hover:bg-[#DCEFFE]"
                          >
                            <Sparkles size={11} className="shrink-0" />
                            <span className="truncate">Usar mi nombre: {fullOwnerName}</span>
                          </motion.button>
                        )}
                    </div>

                    {/* NIT o Cédula con DV DIAN automático */}
                    <div className="min-w-0">
                      <label
                        htmlFor="onboarding-document"
                        className="mb-1.5 flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-[#39566F]"
                      >
                        <span className="truncate">NIT o cédula *</span>
                        {documentValidation.valid && (
                          <motion.span
                            key={`doc-valid-${documentType}-${documentValidation.verificationDigit}`}
                            initial={{ opacity: 0, scale: 0.85 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ type: "spring", stiffness: 460, damping: 24 }}
                            className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold normal-case text-[#178C68]"
                          >
                            <CheckCircle2 size={13} />
                            {documentType === "NIT"
                              ? `DV ${documentValidation.verificationDigit}`
                              : "Válida"}
                          </motion.span>
                        )}
                      </label>
                      <div
                        className={`flex w-full min-w-0 items-center overflow-hidden rounded-xl border bg-[#F8FCFF] transition-all ${
                          documentValidation.valid
                            ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                            : touched.documentNumber
                              ? "border-[#DC2626] bg-white ring-2 ring-[#DC2626]/10"
                              : "border-[#D9ECFA] focus-within:border-[#4F9FF0] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#4F9FF0]/15"
                        }`}
                      >
                        {/* Segmented selector NIT | CC with smooth spring slider */}
                        <div
                          role="radiogroup"
                          aria-label="Tipo de documento fiscal"
                          className="relative grid shrink-0 grid-cols-2 items-center self-stretch border-r border-[#D9ECFA] bg-[#EDF8FF]/70 p-1"
                        >
                          <motion.span
                            aria-hidden="true"
                            animate={{ x: documentType === "NIT" ? 0 : "100%" }}
                            transition={{ type: "spring", stiffness: 520, damping: 34 }}
                            className="pointer-events-none absolute left-1 top-1 bottom-1 w-[calc(50%-4px)] rounded-lg border border-[#D9ECFA] bg-white shadow-sm"
                          />
                          {(["NIT", "CC"] as const).map((docOption) => {
                            const active = documentType === docOption;
                            return (
                              <button
                                key={docOption}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                onClick={() => handleSelectDocumentType(docOption)}
                                className={`relative z-10 rounded-lg px-2 py-1.5 text-xs font-extrabold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#4F9FF0] sm:px-2.5 ${
                                  active
                                    ? "text-[#246FC1]"
                                    : "text-[#6C8398] hover:text-[#102F4B]"
                                }`}
                              >
                                {docOption}
                              </button>
                            );
                          })}
                        </div>

                        <input
                          id="onboarding-document"
                          type="text"
                          inputMode="numeric"
                          placeholder={documentType === "NIT" ? "901234567" : "1020345678"}
                          value={formatFiscalDocument(documentDigits, documentType)}
                          onChange={(e) => {
                            const clean = sanitizeDocumentInput(e.target.value, documentType);
                            setDocumentDigits(clean);
                            if (!touched.documentNumber) {
                              setTouched((prev) => ({ ...prev, documentNumber: true }));
                            }
                          }}
                          onBlur={() => setTouched((prev) => ({ ...prev, documentNumber: true }))}
                          className="w-full min-w-0 flex-1 bg-transparent px-2.5 py-3 text-sm font-medium text-[#102F4B] placeholder:text-[#94A8BA] outline-none tabular-nums sm:px-3.5"
                        />

                        {/* Auto-calculated DIAN Verification Digit badge */}
                        {documentType === "NIT" && documentValidation.verificationDigit && (
                          <motion.div
                            key={`dv-${documentValidation.verificationDigit}`}
                            initial={{ opacity: 0, x: 8, scale: 0.9 }}
                            animate={{ opacity: 1, x: 0, scale: 1 }}
                            transition={{ type: "spring", stiffness: 460, damping: 26 }}
                            className="flex shrink-0 items-center gap-1 self-stretch border-l border-[#BCE8D7] bg-[#EBFBF5] px-2 text-xs font-extrabold text-[#178C68] sm:px-3"
                            title="Dígito de verificación DIAN calculado automáticamente"
                          >
                            <span className="text-[10px] font-bold uppercase opacity-75">DV</span>
                            <span className="font-manrope text-sm tabular-nums">
                              {documentValidation.verificationDigit}
                            </span>
                          </motion.div>
                        )}
                      </div>

                      {touched.documentNumber && !documentValidation.valid ? (
                        <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-[#DC2626]">
                          <AlertCircle size={13} />
                          {documentValidation.message}
                        </p>
                      ) : (
                        <p className="mt-1.5 text-[11px] text-[#6C8398]">
                          {documentType === "NIT"
                            ? documentValidation.verificationDigit
                              ? `NIT completo: ${formattedDocumentDisplay} · DV automático`
                              : "Sin dígito de verificación · lo calculamos por ti"
                            : "Cédula de ciudadanía · entre 6 y 10 dígitos"}
                        </p>
                      )}
                    </div>
                  </motion.div>

                  {/* Ubicación y dirección */}
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, delay: 0.12, ease: STEP_FIELD_EASE }}
                    className="mt-5 grid gap-4 sm:grid-cols-2"
                  >
                    <div className="min-w-0">
                      <label className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#39566F]">
                        <span>Departamento *</span>
                        {department && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold normal-case text-[#178C68]">
                            <CheckCircle2 size={13} />
                            Listo
                          </span>
                        )}
                      </label>
                      <SearchableSelect
                        options={departmentOptions}
                        value={department}
                        onChange={handleSelectDepartment}
                        placeholder="Selecciona departamento"
                        searchPlaceholder="Buscar departamento…"
                        ariaLabel="Departamento"
                        triggerClassName={`h-11 font-medium ${
                          department
                            ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                            : "bg-[#F8FCFF] hover:bg-white"
                        }`}
                      />
                    </div>

                    <div className="min-w-0">
                      <label className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#39566F]">
                        <span>Ciudad / Municipio *</span>
                        {city && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold normal-case text-[#178C68]">
                            <CheckCircle2 size={13} />
                            Listo
                          </span>
                        )}
                      </label>
                      {availableCities.length > 0 ? (
                        <SearchableSelect
                          options={cityOptions}
                          value={city}
                          onChange={(val) => {
                            setCity(val);
                            setTouched((prev) => ({ ...prev, city: true }));
                          }}
                          placeholder="Selecciona ciudad"
                          searchPlaceholder="Buscar ciudad o municipio…"
                          ariaLabel="Ciudad o municipio"
                          triggerClassName={`h-11 font-medium ${
                            city
                              ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                              : "bg-[#F8FCFF] hover:bg-white"
                          }`}
                        />
                      ) : (
                        <input
                          type="text"
                          value={city}
                          onChange={(e) => {
                            setCity(e.target.value.toLocaleUpperCase("es-CO"));
                            if (!touched.city) setTouched((prev) => ({ ...prev, city: true }));
                          }}
                          placeholder="Escribe tu ciudad"
                          className={`h-11 w-full rounded-xl border px-3.5 text-sm font-medium uppercase text-[#102F4B] placeholder:normal-case placeholder:text-[#94A8BA] outline-none transition-all ${
                            city
                              ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                              : "border-[#D9ECFA] bg-[#F8FCFF] focus:border-[#4F9FF0] focus:bg-white"
                          }`}
                        />
                      )}
                    </div>

                    <div className="min-w-0 sm:col-span-2">
                      <label
                        htmlFor="onboarding-address"
                        className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#39566F]"
                      >
                        <span>Dirección *</span>
                        {address.trim().length >= 5 && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold normal-case text-[#178C68]">
                            <CheckCircle2 size={13} />
                            Lista
                          </span>
                        )}
                      </label>
                      <div className="relative">
                        <MapPin
                          size={16}
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6C8398]"
                        />
                        <input
                          id="onboarding-address"
                          type="text"
                          autoComplete="street-address"
                          placeholder="Ej. Carrera 6 # 33-33"
                          value={address}
                          onChange={(e) => {
                            setAddress(e.target.value.toLocaleUpperCase("es-CO"));
                            if (!touched.address) setTouched((prev) => ({ ...prev, address: true }));
                          }}
                          onBlur={() => setTouched((prev) => ({ ...prev, address: true }))}
                          className={`w-full rounded-xl border bg-[#F8FCFF] py-3 pl-10 pr-4 text-sm font-medium uppercase text-[#102F4B] placeholder:normal-case placeholder:text-[#94A8BA] outline-none transition-all ${
                            address.trim().length >= 5
                              ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                              : touched.address
                                ? "border-[#DC2626] bg-white ring-2 ring-[#DC2626]/10"
                                : "border-[#D9ECFA] focus:border-[#4F9FF0] focus:bg-white focus:ring-2 focus:ring-[#4F9FF0]/15"
                          }`}
                        />
                      </div>
                      {touched.address && address.trim().length < 5 && (
                        <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-[#DC2626]">
                          <AlertCircle size={13} />
                          Ingresa una dirección válida (mínimo 5 caracteres).
                        </p>
                      )}
                    </div>
                  </motion.div>

                  {/* Módulos que necesitas activar */}
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, delay: 0.14, ease: STEP_FIELD_EASE }}
                    className="mt-6"
                  >
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#39566F]">
                        Módulos que necesitas activar
                      </p>
                      <span className="text-[11px] font-semibold text-[#6C8398]">
                        {modules.length} seleccionado{modules.length === 1 ? "" : "s"}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {OPERATION_MODULES.map((mod) => {
                        const active = modules.includes(mod);
                        return (
                          <motion.button
                            key={mod}
                            type="button"
                            aria-pressed={active}
                            whileHover={{ y: -1 }}
                            whileTap={{ scale: 0.96 }}
                            transition={{ type: "spring", stiffness: 500, damping: 28 }}
                            onClick={() => toggleModule(mod)}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#4F9FF0] sm:text-sm ${
                              active
                                ? "border-[#246FC1] bg-[#EDF8FF] text-[#246FC1] shadow-sm"
                                : "border-[#D9ECFA] bg-white text-[#6C8398] hover:border-[#4F9FF0] hover:text-[#102F4B]"
                            }`}
                          >
                            {active && (
                              <motion.span
                                initial={{ scale: 0.5, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ type: "spring", stiffness: 520, damping: 24 }}
                                className="inline-flex"
                              >
                                <Check size={14} strokeWidth={2.5} />
                              </motion.span>
                            )}
                            <span>{mod}</span>
                          </motion.button>
                        );
                      })}
                    </div>
                    <p className="mt-2 text-[11px] text-[#6C8398]">
                      Podrás activar o cambiar módulos y datos tributarios después desde tu panel.
                    </p>
                  </motion.div>

                  {/* Preguntas rápidas dinámicas para recomendar el plan ideal */}
                  {showDocVolumeQuestion && (
                    <motion.div
                      key="doc-volume-question"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, ease: STEP_FIELD_EASE }}
                      className="mt-6 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4"
                    >
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#39566F]">
                          <FileText size={14} className="text-[#246FC1]" />
                          ¿Cuántos documentos emites al mes? *
                        </label>
                        {docVolume && (
                          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[#178C68]">
                            <CheckCircle2 size={13} />
                            Listo
                          </span>
                        )}
                      </div>
                      <div
                        role="radiogroup"
                        aria-label="Volumen mensual de documentos"
                        className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
                      >
                        {DOC_VOLUME_OPTIONS.map((opt) => {
                          const selected = docVolume === opt.value;
                          return (
                            <motion.button
                              key={opt.value}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              whileHover={{ y: -1 }}
                              whileTap={{ scale: 0.97 }}
                              transition={{ type: "spring", stiffness: 500, damping: 28 }}
                              onClick={() => {
                                setDocVolume(opt.value);
                                setTouched((prev) => ({ ...prev, docVolume: true }));
                              }}
                              className={`flex min-h-[56px] flex-col items-start justify-center rounded-xl border px-3 py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#4F9FF0] ${
                                selected
                                  ? "border-[#246FC1] bg-[#EDF8FF] shadow-sm ring-2 ring-[#246FC1]/10"
                                  : touched.docVolume && !docVolume
                                    ? "border-[#FCA5A5] bg-white hover:border-[#4F9FF0]"
                                    : "border-[#D9ECFA] bg-white hover:border-[#4F9FF0]"
                              }`}
                            >
                              <span className="font-manrope text-xs font-extrabold text-[#102F4B] sm:text-sm">
                                {opt.label}
                              </span>
                              <span className="mt-0.5 text-[11px] text-[#6C8398]">
                                {opt.helper}
                              </span>
                            </motion.button>
                          );
                        })}
                      </div>
                      {touched.docVolume && !docVolume && (
                        <p className="mt-2 flex items-center gap-1 text-xs font-medium text-[#DC2626]">
                          <AlertCircle size={13} className="shrink-0" />
                          Elige un rango aproximado para recomendarte el mejor plan.
                        </p>
                      )}
                    </motion.div>
                  )}

                  {showPayrollSizeQuestion && (
                    <motion.div
                      key="payroll-size-question"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, ease: STEP_FIELD_EASE }}
                      className="mt-4 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4"
                    >
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#39566F]">
                          <Users size={14} className="text-[#246FC1]" />
                          ¿Cuántos empleados liquidas al mes? *
                        </label>
                        {payrollSize && (
                          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[#178C68]">
                            <CheckCircle2 size={13} />
                            Listo
                          </span>
                        )}
                      </div>
                      <div
                        role="radiogroup"
                        aria-label="Cantidad de empleados en nómina"
                        className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
                      >
                        {PAYROLL_SIZE_OPTIONS.map((opt) => {
                          const selected = payrollSize === opt.value;
                          return (
                            <motion.button
                              key={opt.value}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              whileHover={{ y: -1 }}
                              whileTap={{ scale: 0.97 }}
                              transition={{ type: "spring", stiffness: 500, damping: 28 }}
                              onClick={() => {
                                setPayrollSize(opt.value);
                                setTouched((prev) => ({ ...prev, payrollSize: true }));
                              }}
                              className={`flex min-h-[56px] flex-col items-start justify-center rounded-xl border px-3 py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#4F9FF0] ${
                                selected
                                  ? "border-[#246FC1] bg-[#EDF8FF] shadow-sm ring-2 ring-[#246FC1]/10"
                                  : touched.payrollSize && !payrollSize
                                    ? "border-[#FCA5A5] bg-white hover:border-[#4F9FF0]"
                                    : "border-[#D9ECFA] bg-white hover:border-[#4F9FF0]"
                              }`}
                            >
                              <span className="font-manrope text-xs font-extrabold text-[#102F4B] sm:text-sm">
                                {opt.label}
                              </span>
                              <span className="mt-0.5 text-[11px] text-[#6C8398]">
                                {opt.helper}
                              </span>
                            </motion.button>
                          );
                        })}
                      </div>
                      {touched.payrollSize && !payrollSize && (
                        <p className="mt-2 flex items-center gap-1 text-xs font-medium text-[#DC2626]">
                          <AlertCircle size={13} className="shrink-0" />
                          Elige un rango de empleados para calcular tu plan de nómina o combo.
                        </p>
                      )}
                    </motion.div>
                  )}

                  <div className="mt-8 flex flex-col-reverse items-center justify-between gap-4 border-t border-[#E6F1FA] pt-6 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-4 py-3 text-sm font-semibold text-[#39566F] transition hover:border-[#4F9FF0] hover:text-[#102F4B] sm:w-auto"
                    >
                      <ArrowLeft size={15} />
                      Volver
                    </button>
                    <motion.button
                      type="submit"
                      disabled={!isStep2Complete}
                      whileHover={isStep2Complete ? { scale: 1.015 } : undefined}
                      whileTap={isStep2Complete ? { scale: 0.98 } : undefined}
                      className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold transition-all sm:w-auto ${
                        isStep2Complete
                          ? "bg-[#246FC1] text-white shadow-[0_8px_24px_rgba(36,111,193,0.28)] hover:bg-[#1B59A1]"
                          : "cursor-not-allowed bg-[#D9ECFA] text-[#6C8398]"
                      }`}
                    >
                      <span>Ver plan recomendado</span>
                      <ArrowRight size={16} />
                    </motion.button>
                  </div>
                </motion.form>
              )}

              {step === 3 && (
                <StepActivationPlan
                  key="step-3"
                  summary={{
                    ownerName: fullOwnerName,
                    email: email.trim(),
                    phoneDisplay: `+57 ${formatColombianPhone(phoneDigits)}`,
                    companyName: companyName.trim(),
                    personTypeLabel:
                      personType === "natural" ? "Persona natural" : "Persona jurídica",
                    documentLabel: documentDigits
                      ? `${documentType} ${formattedDocumentDisplay}`
                      : "",
                    modules,
                    docVolume: showDocVolumeQuestion ? docVolume : null,
                    payrollSize: showPayrollSizeQuestion ? payrollSize : null,
                    preferredPlanId: selectedPlan,
                  }}
                  onEditStep2={() => {
                    setStep(2);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  onOfferSnapshot={handleOfferSnapshot}
                  onComplete={handleCompleteOnboarding}
                />
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </main>
    </div>
    </MotionConfig>
  );
}
