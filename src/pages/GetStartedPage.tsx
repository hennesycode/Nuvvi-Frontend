import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
  AlertCircle,
} from "lucide-react";
import { AmbientCloudSky3D, CloudFlightOverlay } from "@/components/home/CloudFlight3D";

type StepId = 1 | 2 | 3;

const STEPS: ReadonlyArray<{ id: StepId; label: string; subtitle: string }> = [
  { id: 1, label: "¿Quién eres?", subtitle: "Tus datos personales" },
  { id: 2, label: "Tu empresa", subtitle: "Operación y módulos" },
  { id: 3, label: "Activación", subtitle: "Resumen y acceso" },
];

const OPERATION_MODULES = [
  "Facturación electrónica",
  "POS electrónico",
  "Documento soporte",
  "Eventos RADIAN",
  "Nómina electrónica",
  "API & Webhooks",
] as const;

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
  const [step, setStep] = useState<StepId>(1);

  // Step 1 fields
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phoneDigits, setPhoneDigits] = useState("");
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState<{
    firstName: boolean;
    lastName: boolean;
    phone: boolean;
    email: boolean;
    companyName: boolean;
  }>({
    firstName: false,
    lastName: false,
    phone: false,
    email: false,
    companyName: false,
  });

  // Step 2 fields
  const [companyName, setCompanyName] = useState("");
  const [nit, setNit] = useState("");
  const [modules, setModules] = useState<string[]>(["Facturación electrónica"]);

  useEffect(() => {
    document.documentElement.classList.remove("dark");
    const timer = window.setTimeout(() => setFlightActive(false), 1200);
    return () => {
      window.clearTimeout(timer);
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

  const step1ValidCount = [
    firstNameValidation.valid,
    lastNameValidation.valid,
    phoneValidation.valid,
    emailValidation.valid,
  ].filter(Boolean).length;

  const isStep1Complete = step1ValidCount === 4;

  const companyValidation = useMemo(() => {
    const trimmed = companyName.trim();
    if (!trimmed) return { valid: false, message: "Ingresa el nombre o razón social de tu empresa." };
    if (trimmed.length < 2) return { valid: false, message: "Mínimo 2 caracteres." };
    return { valid: true, message: "Empresa válida" };
  }, [companyName]);

  const toggleModule = (mod: string) => {
    setModules((prev) =>
      prev.includes(mod) ? (prev.length > 1 ? prev.filter((m) => m !== mod) : prev) : [...prev, mod],
    );
  };

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched((prev) => ({
      ...prev,
      firstName: true,
      lastName: true,
      phone: true,
      email: true,
    }));
    if (!isStep1Complete) return;
    setStep(2);
  };

  const handleStep2Submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched((prev) => ({ ...prev, companyName: true }));
    if (!companyValidation.valid) return;
    setStep(3);
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden text-[#102F4B] font-sans antialiased">
      <AmbientCloudSky3D />
      <CloudFlightOverlay active={flightActive} onSkip={() => setFlightActive(false)} />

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
      <main className="relative z-20 mx-auto max-w-[820px] px-5 pb-16 pt-4 md:px-8 md:pt-6">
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
          <div className="rounded-[24px] border border-[#D9ECFA] bg-white/95 p-6 shadow-[0_20px_60px_rgba(16,47,75,0.10)] backdrop-blur-xl sm:p-9">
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
                      <p className="font-manrope text-sm font-extrabold text-[#246FC1]">
                        {step1ValidCount} / 4 listos
                      </p>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-[#EDF8FF]">
                    <motion.div
                      className="h-full rounded-full bg-gradient-to-r from-[#4F9FF0] to-[#178C68]"
                      animate={{ width: `${(step1ValidCount / 4) * 100}%` }}
                      transition={{ duration: 0.3 }}
                    />
                  </div>

                  <div className="mt-7 grid gap-5 sm:grid-cols-2">
                    {/* Nombres */}
                    <div>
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
                            setFirstName(e.target.value);
                            if (!touched.firstName) {
                              setTouched((prev) => ({ ...prev, firstName: true }));
                            }
                          }}
                          onBlur={() => setTouched((prev) => ({ ...prev, firstName: true }))}
                          className={`w-full rounded-xl border bg-[#F8FCFF] py-3 pl-10 pr-4 text-sm font-medium text-[#102F4B] placeholder:text-[#94A8BA] outline-none transition-all ${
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
                    <div>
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
                            setLastName(e.target.value);
                            if (!touched.lastName) {
                              setTouched((prev) => ({ ...prev, lastName: true }));
                            }
                          }}
                          onBlur={() => setTouched((prev) => ({ ...prev, lastName: true }))}
                          className={`w-full rounded-xl border bg-[#F8FCFF] py-3 pl-10 pr-4 text-sm font-medium text-[#102F4B] placeholder:text-[#94A8BA] outline-none transition-all ${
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
                    <div>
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
                          className="w-full bg-transparent px-3.5 py-3 text-sm font-medium text-[#102F4B] placeholder:text-[#94A8BA] outline-none"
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
                    <div>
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
                            setEmail(e.target.value);
                            if (!touched.email) {
                              setTouched((prev) => ({ ...prev, email: true }));
                            }
                          }}
                          onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
                          className={`w-full rounded-xl border bg-[#F8FCFF] py-3 pl-10 pr-4 text-sm font-medium text-[#102F4B] placeholder:text-[#94A8BA] outline-none transition-all ${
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
                            onClick={() => setEmail(emailValidation.suggestion!)}
                            className="font-bold underline hover:text-[#102F4B]"
                          >
                            {emailValidation.suggestion}
                          </button>
                          ?
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-8 flex flex-col-reverse items-center justify-between gap-4 border-t border-[#E6F1FA] pt-6 sm:flex-row">
                    <p className="flex items-center gap-2 text-xs text-[#6C8398]">
                      <ShieldCheck size={15} className="shrink-0 text-[#4F9FF0]" />
                      Tus datos están protegidos bajo estándares de seguridad Nuvvi.
                    </p>
                    <button
                      type="submit"
                      disabled={!isStep1Complete}
                      className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold transition-all sm:w-auto ${
                        isStep1Complete
                          ? "bg-[#246FC1] text-white shadow-[0_8px_24px_rgba(36,111,193,0.28)] hover:bg-[#1B59A1]"
                          : "cursor-not-allowed bg-[#D9ECFA] text-[#6C8398]"
                      }`}
                    >
                      <span>Continuar al paso 2</span>
                      <ArrowRight size={16} />
                    </button>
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
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF8FF] px-3 py-1 text-xs font-bold text-[#246FC1]">
                    <Building2 size={13} />
                    Paso 2 de 3
                  </span>
                  <h2 className="mt-3 font-manrope text-2xl font-extrabold tracking-tight text-[#102F4B] sm:text-3xl">
                    Cuéntanos sobre tu empresa
                  </h2>
                  <p className="mt-1.5 text-sm text-[#6C8398]">
                    Prepararemos el entorno ideal para{" "}
                    <strong className="text-[#102F4B]">
                      {firstName.trim()} {lastName.trim()}
                    </strong>
                    .
                  </p>

                  <div className="mt-6 grid gap-5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="onboarding-company"
                        className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#39566F]"
                      >
                        Nombre o razón social *
                      </label>
                      <input
                        id="onboarding-company"
                        type="text"
                        placeholder="Ej. Comercializadora Nuvvi S.A.S."
                        value={companyName}
                        onChange={(e) => {
                          setCompanyName(e.target.value);
                          if (!touched.companyName) {
                            setTouched((prev) => ({ ...prev, companyName: true }));
                          }
                        }}
                        onBlur={() => setTouched((prev) => ({ ...prev, companyName: true }))}
                        className={`w-full rounded-xl border bg-[#F8FCFF] px-4 py-3 text-sm font-medium text-[#102F4B] placeholder:text-[#94A8BA] outline-none transition-all ${
                          companyValidation.valid
                            ? "border-[#178C68] bg-white ring-2 ring-[#178C68]/10"
                            : touched.companyName
                              ? "border-[#DC2626] bg-white ring-2 ring-[#DC2626]/10"
                              : "border-[#D9ECFA] focus:border-[#4F9FF0] focus:bg-white"
                        }`}
                      />
                      {touched.companyName && !companyValidation.valid && (
                        <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-[#DC2626]">
                          <AlertCircle size={13} />
                          {companyValidation.message}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="onboarding-nit"
                        className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#39566F]"
                      >
                        NIT (opcional)
                      </label>
                      <input
                        id="onboarding-nit"
                        type="text"
                        inputMode="numeric"
                        placeholder="Ej. 901234567"
                        value={nit}
                        onChange={(e) => setNit(e.target.value.replace(/[^\d-]/g, "").slice(0, 14))}
                        className="w-full rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-4 py-3 text-sm font-medium text-[#102F4B] placeholder:text-[#94A8BA] outline-none transition-all focus:border-[#4F9FF0] focus:bg-white"
                      />
                    </div>
                  </div>

                  <div className="mt-6">
                    <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#39566F]">
                      Módulos que necesitas activar
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {OPERATION_MODULES.map((mod) => {
                        const active = modules.includes(mod);
                        return (
                          <button
                            key={mod}
                            type="button"
                            onClick={() => toggleModule(mod)}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm ${
                              active
                                ? "border-[#246FC1] bg-[#EDF8FF] text-[#246FC1]"
                                : "border-[#D9ECFA] bg-white text-[#6C8398] hover:border-[#4F9FF0] hover:text-[#102F4B]"
                            }`}
                          >
                            {active && <Check size={14} />}
                            <span>{mod}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-8 flex items-center justify-between gap-4 border-t border-[#E6F1FA] pt-6">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-4 py-3 text-sm font-semibold text-[#39566F] transition hover:border-[#4F9FF0] hover:text-[#102F4B]"
                    >
                      <ArrowLeft size={15} />
                      Volver
                    </button>
                    <button
                      type="submit"
                      disabled={!companyValidation.valid}
                      className={`inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold transition-all ${
                        companyValidation.valid
                          ? "bg-[#246FC1] text-white shadow-[0_8px_24px_rgba(36,111,193,0.28)] hover:bg-[#1B59A1]"
                          : "cursor-not-allowed bg-[#D9ECFA] text-[#6C8398]"
                      }`}
                    >
                      <span>Continuar al resumen</span>
                      <ArrowRight size={16} />
                    </button>
                  </div>
                </motion.form>
              )}

              {step === 3 && (
                <motion.div
                  key="step-3"
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.24 }}
                >
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D8F5EB] px-3 py-1 text-xs font-bold text-[#178C68]">
                    <CheckCircle2 size={14} />
                    Paso 3 de 3 · Listo
                  </span>
                  <h2 className="mt-3 font-manrope text-2xl font-extrabold tracking-tight text-[#102F4B] sm:text-3xl">
                    ¡Todo listo para comenzar!
                  </h2>
                  <p className="mt-1.5 text-sm text-[#6C8398]">
                    Revisa tus datos antes de ingresar a la plataforma o solicitar activación comercial.
                  </p>

                  <div className="mt-6 grid gap-4 rounded-2xl border border-[#D9ECFA] bg-[#F6FAFE] p-5 sm:grid-cols-2">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#6C8398]">
                        Responsable
                      </p>
                      <p className="mt-1 font-manrope text-base font-bold text-[#102F4B]">
                        {firstName.trim()} {lastName.trim()}
                      </p>
                      <p className="mt-1 text-sm text-[#39566F]">{email.trim()}</p>
                      <p className="mt-0.5 text-sm text-[#39566F]">
                        +57 {formatColombianPhone(phoneDigits)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#6C8398]">
                        Empresa y módulos
                      </p>
                      <p className="mt-1 font-manrope text-base font-bold text-[#102F4B]">
                        {companyName.trim()}
                      </p>
                      {nit.trim() && (
                        <p className="mt-0.5 text-sm text-[#39566F]">NIT: {nit.trim()}</p>
                      )}
                      {selectedPlan && (
                        <p className="mt-0.5 text-xs font-semibold text-[#246FC1]">
                          Plan seleccionado #{selectedPlan}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {modules.map((m) => (
                          <span
                            key={m}
                            className="rounded-full bg-white border border-[#D9ECFA] px-2.5 py-0.5 text-[11px] font-semibold text-[#246FC1]"
                          >
                            {m}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="mt-8 flex flex-col-reverse items-center justify-between gap-4 border-t border-[#E6F1FA] pt-6 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-white px-4 py-3 text-sm font-semibold text-[#39566F] transition hover:border-[#4F9FF0] hover:text-[#102F4B] sm:w-auto"
                    >
                      <ArrowLeft size={15} />
                      Editar datos
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        navigate("/login", {
                          state: {
                            prefillEmail: email.trim(),
                            onboarding: {
                              firstName: firstName.trim(),
                              lastName: lastName.trim(),
                              phone: `+57${phoneDigits}`,
                              email: email.trim(),
                              companyName: companyName.trim(),
                              nit: nit.trim(),
                              modules,
                              planId: selectedPlan,
                            },
                          },
                        })
                      }
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#246FC1] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(36,111,193,0.28)] transition hover:bg-[#1B59A1] sm:w-auto"
                    >
                      <span>Ir a iniciar sesión</span>
                      <ArrowRight size={16} />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
