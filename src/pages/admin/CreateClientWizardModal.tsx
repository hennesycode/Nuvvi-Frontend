import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileText,
  Hash,
  IdCard,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  User,
  UserCheck,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/notify";
import { cn } from "@/lib/utils";

export type Environment = "sandbox" | "production";
export type TenantOption = { id: number; name: string; nit?: string; status: string };
export type CatalogItem = Record<string, any>;

export type ClientFormState = {
  request_id: string;
  company_name: string;
  trade_name: string;
  nit: string;
  nit_confirm: string;
  identity_document_id: string;
  country_id: string;
  department_id: string;
  city_id: string;
  verification_digit: string;
  organization_type_id: string;
  accounting_regime_id: string;
  fiscal_regime_id: string;
  address: string;
  mobile: string;
  phone: string;
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  password_confirmation: string;
  environment: Environment;
  tenant_id: string;
  accepted_terms: boolean;
};

export const emptyClientForm = (environment: Environment): ClientFormState => ({
  request_id: crypto.randomUUID(),
  company_name: "",
  trade_name: "",
  nit: "",
  nit_confirm: "",
  identity_document_id: "",
  country_id: "",
  department_id: "",
  city_id: "",
  verification_digit: "",
  organization_type_id: "",
  accounting_regime_id: "",
  fiscal_regime_id: "",
  address: "",
  mobile: "+57",
  phone: "",
  first_name: "",
  last_name: "",
  email: "",
  password: "",
  password_confirmation: "",
  environment,
  tenant_id: "",
  accepted_terms: false,
});

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function optionId(item?: CatalogItem) {
  return String(item?.id ?? item?.value ?? item?.code ?? item?.uuid ?? "");
}

function optionName(item?: CatalogItem) {
  return String(
    item?.name_city ??
      item?.name_department ??
      item?.country_name ??
      item?.document_name ??
      item?.name ??
      item?.label ??
      item?.description ??
      item?.text ??
      ""
  );
}

function optionCode(item?: CatalogItem) {
  return String(
    item?.city_code ?? item?.code ?? item?.abbreviation ?? item?.abbreviation_A2 ?? item?.value ?? item?.id ?? ""
  );
}

function cityDepartmentId(item?: CatalogItem) {
  return String(item?.department?.id ?? item?.department_id ?? item?.departmentId ?? "");
}

function onlyNumbers(value: string, maxLength?: number) {
  const cleaned = value.replace(/\D/g, "");
  return maxLength ? cleaned.slice(0, maxLength) : cleaned;
}

function splitNitAndDv(raw: string) {
  const cleaned = raw.trim();
  if (cleaned.includes("-")) {
    const [base] = cleaned.split("-");
    return onlyNumbers(base, 15);
  }
  return onlyNumbers(cleaned, 15);
}

function calculateNitDv(value: string) {
  const number = onlyNumbers(value, 15);
  if (!number || number.length > 15) return "";
  const weights = [71, 67, 59, 53, 47, 43, 41, 37, 29, 23, 19, 17, 13, 7, 3];
  const padded = number.padStart(15, "0");
  const total = padded.split("").reduce((sum, digit, index) => sum + Number(digit) * weights[index], 0);
  const remainder = total % 11;
  return String(remainder === 0 || remainder === 1 ? remainder : 11 - remainder);
}

function generateSecurePassword(length = 14) {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%&*-_";
  const all = upper + lower + digits + symbols;
  const pick = (pool: string) => pool[Math.floor(Math.random() * pool.length)];
  const required = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  const rest = Array.from({ length: length - required.length }, () => pick(all));
  return [...required, ...rest].sort(() => Math.random() - 0.5).join("");
}

function ColombiaFlag() {
  return (
    <span className="block h-4 w-6 overflow-hidden rounded-[3px] border border-[#D9ECFA] shadow-sm" aria-label="Colombia">
      <span className="block h-1/2 bg-[#FCD116]" />
      <span className="block h-1/4 bg-[#003893]" />
      <span className="block h-1/4 bg-[#CE1126]" />
    </span>
  );
}

type Props = {
  open: boolean;
  environment: Environment;
  form: ClientFormState;
  setForm: React.Dispatch<React.SetStateAction<ClientFormState>>;
  catalogs: {
    countries: CatalogItem[];
    departments: CatalogItem[];
    cities: CatalogItem[];
    identity_documents: CatalogItem[];
    organization_types: CatalogItem[];
    accounting_regimes: CatalogItem[];
    fiscal_regimes: CatalogItem[];
  };
  tenants: TenantOption[];
  tenantsLoading: boolean;
  existingNit: boolean;
  existingEmail: boolean;
  invalidEmailDomain: boolean;
  identityChecking: boolean;
  providerReady: boolean;
  submitting: boolean;
  jumpToStep?: { step: number; nonce: number } | null;
  mode?: "admin" | "public";
  onClose: () => void;
  onSubmit: () => void;
};

const ADMIN_STEPS = [
  { id: 1, title: "Identificación", badge: "PASO 1 DE 5 · IDENTIFICACIÓN", heading: "¿Cómo se identifica tu cliente?" },
  { id: 2, title: "Cliente", badge: "PASO 2 DE 5 · CLIENTE", heading: "Cuéntanos sobre el cliente" },
  { id: 3, title: "Contacto", badge: "PASO 3 DE 5 · CONTACTO", heading: "¿Dónde podemos ubicarlo?" },
  { id: 4, title: "Acceso", badge: "PASO 4 DE 5 · ACCESO", heading: "¿Quién usará la cuenta?" },
  { id: 5, title: "Revisión", badge: "PASO 5 DE 5 · REVISIÓN", heading: "Revisa y crea la cuenta" },
] as const;

const PUBLIC_STEPS = [
  { id: 1, title: "Identificación", badge: "PASO 1 DE 5 · IDENTIFICACIÓN", heading: "¿Cómo te identificas?" },
  { id: 2, title: "Tu empresa", badge: "PASO 2 DE 5 · TU EMPRESA", heading: "Cuéntanos sobre tu empresa" },
  { id: 3, title: "Contacto", badge: "PASO 3 DE 5 · CONTACTO", heading: "¿Dónde podemos ubicarte?" },
  { id: 4, title: "Tu acceso", badge: "PASO 4 DE 5 · ACCESO", heading: "Crea tu acceso a Nuvvi" },
  { id: 5, title: "Revisión", badge: "PASO 5 DE 5 · REVISIÓN", heading: "Revisa y crea tu cuenta" },
] as const;

export function CreateClientWizardModal({
  open,
  environment,
  form,
  setForm,
  catalogs,
  tenants,
  tenantsLoading,
  existingNit,
  existingEmail,
  invalidEmailDomain,
  identityChecking,
  providerReady,
  submitting,
  jumpToStep,
  mode = "admin",
  onClose,
  onSubmit,
}: Props) {
  const isPublic = mode === "public";
  const steps = isPublic ? PUBLIC_STEPS : ADMIN_STEPS;
  const [step, setStep] = useState(1);
  const [taxExpanded, setTaxExpanded] = useState(false);
  const [cityOpen, setCityOpen] = useState(false);
  const [cityQuery, setCityQuery] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const cityRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setStep(1);
      setTaxExpanded(false);
      setTouched({});
    }
  }, [open]);

  useEffect(() => {
    if (open && jumpToStep?.step) {
      setStep(jumpToStep.step);
    }
  }, [open, jumpToStep]);

  useEffect(() => {
    if (!cityOpen) return;
    const handler = (event: MouseEvent) => {
      if (!cityRef.current?.contains(event.target as Node)) setCityOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [cityOpen]);

  const departmentMap = useMemo(() => {
    const map = new Map<string, string>();
    catalogs.departments.forEach((d) => map.set(optionId(d), optionName(d)));
    return map;
  }, [catalogs.departments]);

  const colombia = useMemo(
    () =>
      catalogs.countries.find(
        (c) => optionName(c).toLowerCase() === "colombia" || String(c.abbreviation_A2 || "").toUpperCase() === "CO"
      ),
    [catalogs.countries]
  );

  // Classify main 4 identity documents + remaining ones
  const { primaryDocs, otherDocs } = useMemo(() => {
    const docs = catalogs.identity_documents;
    const findDoc = (codes: string[], keywords: string[]) =>
      docs.find(
        (d) =>
          codes.includes(String(d.code || "").trim()) ||
          codes.includes(String(d.abbreviation || "").toUpperCase()) ||
          keywords.some((k) => normalizeText(optionName(d)).includes(k))
      );

    const nitDoc = findDoc(["31", "NIT"], ["nit"]);
    const ccDoc = findDoc(["13", "CC"], ["ciudadania"]);
    const ceDoc = findDoc(["22", "CE"], ["extranjeria"]);
    const passDoc = findDoc(["41", "PP", "PA"], ["pasaporte"]);

    const primaries = [
      { key: "nit", label: "NIT", icon: Building2, item: nitDoc },
      { key: "cc", label: "Cédula de Ciudadanía", icon: IdCard, item: ccDoc },
      { key: "ce", label: "Cédula de Extranjería", icon: IdCard, item: ceDoc },
      { key: "pass", label: "Pasaporte", icon: FileText, item: passDoc },
    ].filter((entry) => !!entry.item);

    const primaryIds = new Set(primaries.map((p) => optionId(p.item)));
    const others = docs.filter((d) => !primaryIds.has(optionId(d)));
    return { primaryDocs: primaries, otherDocs: others };
  }, [catalogs.identity_documents]);

  // Default to NIT if available when opening
  useEffect(() => {
    if (!form.identity_document_id && primaryDocs.length > 0) {
      const nit = primaryDocs.find((d) => d.key === "nit")?.item || primaryDocs[0].item;
      if (nit) {
        setForm((c) => ({ ...c, identity_document_id: optionId(nit) }));
      }
    }
  }, [form.identity_document_id, primaryDocs, setForm]);

  // Default country to Colombia
  useEffect(() => {
    if (!form.country_id && colombia) {
      setForm((c) => ({ ...c, country_id: optionId(colombia) }));
    }
  }, [colombia, form.country_id, setForm]);

  const selectedDoc = catalogs.identity_documents.find((d) => optionId(d) === form.identity_document_id);
  const docCode = String(selectedDoc?.code || "");
  const docAbbr = String(selectedDoc?.abbreviation || "").toUpperCase();
  const isNit = docAbbr === "NIT" || docCode === "31";
  const requiresDv = ["NIT", "CC"].includes(docAbbr) || ["31", "13"].includes(docCode);

  // Suggest organization_type_id based on document type
  const suggestedOrgType = useMemo(() => {
    const juridica = catalogs.organization_types.find(
      (o) => String(o.code) === "1" || normalizeText(optionName(o)).includes("juridica")
    );
    const natural = catalogs.organization_types.find(
      (o) => String(o.code) === "2" || normalizeText(optionName(o)).includes("natural")
    );
    return isNit ? juridica || catalogs.organization_types[0] : natural || catalogs.organization_types[1] || catalogs.organization_types[0];
  }, [catalogs.organization_types, isNit]);

  useEffect(() => {
    if (!form.organization_type_id && suggestedOrgType) {
      setForm((c) => ({ ...c, organization_type_id: optionId(suggestedOrgType) }));
    }
  }, [form.organization_type_id, suggestedOrgType, setForm]);

  // Auto-select sensible defaults for accounting_regime_id & fiscal_regime_id when empty
  useEffect(() => {
    if (!catalogs.accounting_regimes.length || !catalogs.fiscal_regimes.length) return;
    setForm((c) => {
      let nextAcc = c.accounting_regime_id;
      let nextFis = c.fiscal_regime_id;
      if (!nextAcc) {
        const noIva = catalogs.accounting_regimes.find(
          (r) => String(r.code) === "49" || normalizeText(optionName(r)).includes("no responsable")
        );
        const iva = catalogs.accounting_regimes.find(
          (r) => String(r.code) === "48" || normalizeText(optionName(r)).includes("iva")
        );
        const picked = isNit ? iva || catalogs.accounting_regimes[0] : noIva || catalogs.accounting_regimes[0];
        if (picked) nextAcc = optionId(picked);
      }
      if (!nextFis) {
        const noAplica = catalogs.fiscal_regimes.find(
          (r) => String(r.code || "").toUpperCase().includes("R-99") || normalizeText(optionName(r)).includes("no aplica")
        );
        const picked = noAplica || catalogs.fiscal_regimes[0];
        if (picked) nextFis = optionId(picked);
      }
      if (nextAcc === c.accounting_regime_id && nextFis === c.fiscal_regime_id) return c;
      return { ...c, accounting_regime_id: nextAcc, fiscal_regime_id: nextFis };
    });
  }, [catalogs.accounting_regimes, catalogs.fiscal_regimes, isNit, setForm]);

  // Auto-calculate DV
  useEffect(() => {
    const dv = requiresDv ? calculateNitDv(form.nit) : "";
    if (form.verification_digit !== dv) {
      setForm((c) => ({ ...c, verification_digit: dv }));
    }
  }, [form.nit, form.verification_digit, requiresDv, setForm]);

  // Real-time AJAX duplicate notifications
  useEffect(() => {
    if (open && existingNit && /^\d{5,15}$/.test(form.nit)) {
      toast.error(
        "Documento ya registrado",
        isPublic
          ? `El número ${form.nit} ya tiene una cuenta registrada en NUVVI.`
          : `El número ${form.nit} ya está registrado en ${environment === "sandbox" ? "Sandbox" : "Producción"}.`
      );
    }
  }, [open, existingNit, form.nit, environment, isPublic]);

  useEffect(() => {
    if (open && existingEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      toast.error("Correo ya registrado", isPublic ? "Ya existe una cuenta registrada con este correo electrónico." : "Ya existe un cliente o usuario con este correo electrónico.");
    } else if (open && invalidEmailDomain && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      toast.error("Dominio de correo inválido", isPublic ? "Verifica que el dominio del correo electrónico exista y pueda recibir mensajes." : "El dominio no existe en DNS; MATIAS rechazará este correo.");
    }
  }, [open, existingEmail, invalidEmailDomain, form.email, isPublic]);

  const selectedOrg = catalogs.organization_types.find((o) => optionId(o) === form.organization_type_id);
  const selectedAcc = catalogs.accounting_regimes.find((r) => optionId(r) === form.accounting_regime_id);
  const selectedFis = catalogs.fiscal_regimes.find((r) => optionId(r) === form.fiscal_regime_id);
  const selectedCity = catalogs.cities.find((c) => optionId(c) === form.city_id);

  const filteredCities = useMemo(() => {
    const q = normalizeText(cityQuery);
    const list = catalogs.cities;
    if (!q) return list.slice(0, 120);
    return list
      .filter((c) => {
        const cityName = normalizeText(optionName(c));
        const deptName = normalizeText(departmentMap.get(cityDepartmentId(c)) || "");
        return cityName.includes(q) || deptName.includes(q);
      })
      .slice(0, 120);
  }, [catalogs.cities, cityQuery, departmentMap]);

  const mobileDigits = form.mobile.replace(/^\+57/, "").replace(/\D/g, "").slice(0, 10);
  const phoneDigits = form.phone.replace(/^\+57/, "").replace(/\D/g, "").slice(0, 10);

  // Password strength rules
  const pwdChecks = {
    min8: form.password.length >= 8,
    min12: form.password.length >= 12,
    hasNumber: /\d/.test(form.password),
    hasUpperLower: /[a-z]/.test(form.password) && /[A-Z]/.test(form.password),
    hasSymbol: /[^A-Za-z0-9]/.test(form.password),
  };
  const pwdScore = [pwdChecks.min8, pwdChecks.hasNumber, pwdChecks.hasUpperLower, pwdChecks.hasSymbol].filter(Boolean).length;

  // Step validations
  const step1Valid =
    !!selectedDoc &&
    /^\d{5,15}$/.test(form.nit) &&
    form.nit === form.nit_confirm &&
    !existingNit &&
    !identityChecking;

  const step2Valid =
    form.company_name.trim().length >= 3 &&
    form.company_name.trim().length <= 100 &&
    !!selectedOrg &&
    !!selectedAcc &&
    !!selectedFis;

  const step3Valid =
    /^\+57\d{10}$/.test(form.mobile) &&
    !!selectedCity &&
    form.address.trim().length >= 5 &&
    (!phoneDigits || phoneDigits.length === 10);

  const step4Valid =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) &&
    !existingEmail &&
    !invalidEmailDomain &&
    !identityChecking &&
    form.first_name.trim().length >= 2 &&
    form.last_name.trim().length >= 2 &&
    pwdChecks.min8 &&
    form.password === form.password_confirmation;

  const stepValidMap: Record<number, boolean> = {
    1: step1Valid,
    2: step2Valid,
    3: step3Valid,
    4: step4Valid,
    5: step1Valid && step2Valid && step3Valid && step4Valid && form.accepted_terms && (isPublic || providerReady),
  };

  // Progress %
  const progressChecks = [
    !!selectedDoc,
    /^\d{5,15}$/.test(form.nit) && form.nit === form.nit_confirm && !existingNit,
    form.company_name.trim().length >= 3,
    !!selectedOrg,
    !!selectedAcc && !!selectedFis,
    /^\+57\d{10}$/.test(form.mobile),
    !!selectedCity,
    form.address.trim().length >= 5,
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) && !existingEmail && !invalidEmailDomain,
    form.first_name.trim().length >= 2 && form.last_name.trim().length >= 2,
    pwdChecks.min8 && form.password === form.password_confirmation,
    form.accepted_terms,
  ];
  const progressPct = Math.round((progressChecks.filter(Boolean).length / progressChecks.length) * 100);

  if (!open) return null;

  const currentStepMeta = steps[step - 1];
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (progressPct / 100) * circumference;

  const handleNextStep = () => {
    if (step === 1 && !step1Valid) {
      setTouched((t) => ({ ...t, nit: true, nit_confirm: true }));
      if (!selectedDoc) {
        toast.warning("Tipo de documento", "Selecciona el tipo de documento del cliente.");
      } else if (!/^\d{5,15}$/.test(form.nit)) {
        toast.warning("Documento inválido", "Ingresa entre 5 y 15 dígitos numéricos.");
      } else if (existingNit) {
        toast.error("Documento duplicado", "Ya existe un cliente con este número en el ambiente actual.");
      } else if (form.nit !== form.nit_confirm) {
        toast.warning("Confirmación pendiente", "Los números de documento no coinciden.");
      } else if (identityChecking) {
        toast.info("Verificando documento", "Espera un segundo mientras validamos disponibilidad.");
      }
      return;
    }
    if (step === 2 && !step2Valid) {
      if (form.company_name.trim().length < 3) {
        toast.warning("Razón social requerida", "Ingresa al menos 3 caracteres.");
      } else {
        toast.warning("Datos tributarios", "Completa el tipo de contribuyente, régimen y responsabilidad.");
      }
      return;
    }
    if (step === 3 && !step3Valid) {
      if (!/^\+57\d{10}$/.test(form.mobile)) {
        toast.warning("Celular inválido", "Ingresa un número celular colombiano de 10 dígitos.");
      } else if (!selectedCity) {
        toast.warning("Ciudad requerida", "Selecciona la ciudad o municipio del cliente.");
      } else if (form.address.trim().length < 5) {
        toast.warning("Dirección inválida", "Ingresa una dirección de al menos 5 caracteres.");
      } else if (phoneDigits.length > 0 && phoneDigits.length < 10) {
        toast.warning("Teléfono fijo inválido", "Si ingresas teléfono fijo, debe tener 10 dígitos.");
      }
      return;
    }
    if (step === 4 && !step4Valid) {
      setTouched((t) => ({ ...t, email: true }));
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
        toast.warning("Correo inválido", "Ingresa un correo electrónico válido.");
      } else if (existingEmail) {
        toast.error("Correo duplicado", "Ya existe un cliente o usuario con este correo.");
      } else if (invalidEmailDomain) {
        toast.error("Dominio inválido", "El dominio del correo no existe en DNS.");
      } else if (form.first_name.trim().length < 2 || form.last_name.trim().length < 2) {
        toast.warning("Titular requerido", "Ingresa nombres y apellidos del titular.");
      } else if (!pwdChecks.min8) {
        toast.warning("Contraseña insegura", "La contraseña debe tener al menos 8 caracteres.");
      } else if (form.password !== form.password_confirmation) {
        toast.warning("Contraseñas distintas", "La confirmación de contraseña no coincide.");
      } else if (identityChecking) {
        toast.info("Verificando correo", "Espera un segundo mientras validamos disponibilidad.");
      }
      return;
    }
    setStep((s) => s + 1);
  };

  const handleFinalSubmit = () => {
    if (!isPublic && !providerReady) {
      toast.error("Proveedor no listo", "Verifica la conexión con MATIAS antes de crear el cliente.");
      return;
    }
    if (!form.accepted_terms) {
      toast.warning("Confirmación requerida", "Marca la casilla para confirmar que los datos son verídicos.");
      return;
    }
    onSubmit();
  };

  const selectCity = (city: CatalogItem) => {
    const deptId = cityDepartmentId(city);
    setForm((c) => ({
      ...c,
      city_id: optionId(city),
      department_id: deptId || c.department_id,
      country_id: c.country_id || (colombia ? optionId(colombia) : ""),
    }));
    setCityOpen(false);
  };

  const handleSelectDoc = (doc: CatalogItem) => {
    const docId = optionId(doc);
    const abbr = String(doc.abbreviation || "").toUpperCase();
    const code = String(doc.code || "");
    const nextIsNit = abbr === "NIT" || code === "31";
    const juridica = catalogs.organization_types.find((o) => String(o.code) === "1" || normalizeText(optionName(o)).includes("juridica"));
    const natural = catalogs.organization_types.find((o) => String(o.code) === "2" || normalizeText(optionName(o)).includes("natural"));
    const nextOrg = nextIsNit ? juridica : natural;
    setForm((c) => ({
      ...c,
      identity_document_id: docId,
      organization_type_id: nextOrg ? optionId(nextOrg) : c.organization_type_id,
    }));
  };

  const wizardCard = (
    <div
      className={cn(
        "flex w-full flex-col overflow-hidden rounded-3xl border border-[#D9ECFA] bg-[#F8FCFF]",
        isPublic
          ? "shadow-[0_24px_70px_rgba(16,47,75,0.10)]"
          : "max-h-[94vh] max-w-6xl shadow-2xl"
      )}
    >
      {/* Header */}
      {!isPublic && (
        <div className="flex items-center justify-between border-b border-[#D9ECFA] bg-white px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#E8F0FE] text-[#246FC1]">
              <Building2 size={20} />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#102F4B] font-manrope">Crear cliente</h2>
              <p className="text-xs text-[#6C8398]">
                Registro integrado en NUVVI y MATIAS ({environment === "sandbox" ? "Sandbox" : "Producción"})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-xl p-2 text-[#6C8398] transition-colors hover:bg-[#F8FCFF] hover:text-[#102F4B]"
          >
            <X size={20} />
          </button>
        </div>
      )}

      {/* Body: Left Stepper + Preview, Right Active Step */}
      <div className={cn("grid flex-1 lg:grid-cols-[290px_1fr]", !isPublic && "overflow-y-auto")}>
            {/* Left Sidebar */}
            <aside className="flex flex-col gap-4 border-b border-[#D9ECFA] bg-white/80 p-5 lg:border-b-0 lg:border-r">
              {/* Progress ring */}
              <div className="flex items-center gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-3.5 shadow-sm">
                <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
                  <svg className="h-12 w-12 -rotate-90" viewBox="0 0 48 48">
                    <circle cx="24" cy="24" r={radius} fill="none" stroke="#E8F0FE" strokeWidth="4.5" />
                    <circle
                      cx="24"
                      cy="24"
                      r={radius}
                      fill="none"
                      stroke="#246FC1"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      className="transition-all duration-300"
                    />
                  </svg>
                  <span className="absolute text-[11px] font-extrabold text-[#102F4B]">{progressPct}%</span>
                </div>
                <div>
                  <p className="text-sm font-extrabold text-[#102F4B]">Tu avance</p>
                  <p className="text-xs text-[#6C8398]">{progressPct}% de los datos completados</p>
                </div>
              </div>

              {/* 5 Steps */}
              <nav aria-label="Pasos de creación" className="space-y-1.5">
                {steps.map((item) => {
                  const isCurrent = step === item.id;
                  const isCompleted = item.id < step || (item.id !== step && stepValidMap[item.id] && item.id < 5);
                  const canJump = item.id < step || isCompleted;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!canJump && !isCurrent}
                      onClick={() => canJump && setStep(item.id)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-all",
                        isCurrent
                          ? "border border-[#D9ECFA] bg-[#E8F0FE] text-[#246FC1]"
                          : canJump
                          ? "hover:bg-[#F8FCFF] text-[#102F4B]"
                          : "cursor-default text-[#8EA3B5]"
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                          isCurrent
                            ? "bg-[#246FC1] text-white"
                            : isCompleted
                            ? "bg-[#D8F5EB] text-[#178C68]"
                            : "border border-[#D9ECFA] bg-white text-[#8EA3B5]"
                        )}
                      >
                        {isCompleted && !isCurrent ? <Check size={14} /> : item.id}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold leading-tight">{item.title}</p>
                        <p className="text-[11px] font-medium opacity-75">
                          {isCurrent ? "actual" : isCompleted ? "completado" : "pendiente"}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </nav>

              {/* Live Preview Card */}
              <div className="mt-auto rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-sm">
                <p className="mb-3 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#6C8398]">
                  <Eye size={13} className="text-[#246FC1]" /> Vista previa
                </p>
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#246FC1] text-sm font-extrabold text-white">
                    {(form.company_name.trim()[0] || "C").toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-extrabold text-[#102F4B]">
                      {form.company_name.trim() ? form.company_name.trim().toUpperCase() : "Razón social"}
                    </p>
                    {form.trade_name.trim() && (
                      <p className="truncate text-xs text-[#6C8398]">{form.trade_name.trim()}</p>
                    )}
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {selectedDoc && (
                        <span className="rounded-full bg-[#E8F0FE] px-2.5 py-0.5 text-[11px] font-bold text-[#246FC1]">
                          {optionName(selectedDoc)}
                        </span>
                      )}
                      {form.nit && (
                        <span className="text-xs font-bold text-[#39566F]">
                          {form.nit}
                          {form.verification_digit ? `-${form.verification_digit}` : ""}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#EEF6FC] pt-3">
                  {selectedOrg && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F8FCFF] px-2.5 py-1 text-[11px] font-semibold text-[#39566F]">
                      <User size={11} /> {optionName(selectedOrg)}
                    </span>
                  )}
                  {selectedAcc && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F8FCFF] px-2.5 py-1 text-[11px] font-semibold text-[#39566F]">
                      <Building2 size={11} /> {optionName(selectedAcc)}
                    </span>
                  )}
                </div>

                <div className="mt-3 space-y-1.5 border-t border-[#EEF6FC] pt-3 text-xs text-[#526579]">
                  <p className="flex items-center gap-2 truncate">
                    <MapPin size={13} className="shrink-0 text-[#8EA3B5]" />
                    <span className="truncate">
                      {selectedCity
                        ? `${optionName(selectedCity)}${departmentMap.get(cityDepartmentId(selectedCity)) ? ` · ${departmentMap.get(cityDepartmentId(selectedCity))}` : ""}`
                        : "Ciudad / Municipio"}
                    </span>
                  </p>
                  <p className="flex items-center gap-2 truncate">
                    <Smartphone size={13} className="shrink-0 text-[#8EA3B5]" />
                    <span>{mobileDigits ? `+57 ${mobileDigits}` : "Celular"}</span>
                  </p>
                  <p className="flex items-center gap-2 truncate">
                    <UserCheck size={13} className="shrink-0 text-[#8EA3B5]" />
                    <span className="truncate">
                      {form.first_name || form.last_name
                        ? `${form.first_name} ${form.last_name}`.trim().toUpperCase()
                        : "Titular de la cuenta"}
                    </span>
                  </p>
                  <p className="flex items-center gap-2 truncate">
                    <Mail size={13} className="shrink-0 text-[#8EA3B5]" />
                    <span className="truncate">{form.email ? form.email.trim().toLowerCase() : "correo@cliente.com"}</span>
                  </p>
                </div>
              </div>
            </aside>

            {/* Right Content Area */}
            <div className="flex flex-col justify-between p-6">
              <div className="rounded-3xl border border-[#D9ECFA] bg-white p-6 shadow-sm">
                {/* Step Header */}
                <div className="mb-6 flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E8F0FE] text-[#246FC1]">
                    {step === 1 && <IdCard size={22} />}
                    {step === 2 && <Building2 size={22} />}
                    {step === 3 && <MapPin size={22} />}
                    {step === 4 && <UserCheck size={22} />}
                    {step === 5 && <ShieldCheck size={22} />}
                  </div>
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#246FC1]">
                      {currentStepMeta.badge}
                    </p>
                    <h3 className="text-xl font-extrabold text-[#102F4B] font-manrope">{currentStepMeta.heading}</h3>
                  </div>
                </div>

                {/* STEP 1: IDENTIFICACIÓN */}
                {step === 1 && (
                  <div className="space-y-5">
                    <div>
                      <label className="mb-2 block text-xs font-bold text-[#39566F]">Tipo de documento</label>
                      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                        {primaryDocs.map(({ key, label, icon: Icon, item }) => {
                          const id = optionId(item);
                          const active = form.identity_document_id === id;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => handleSelectDoc(item!)}
                              className={cn(
                                "relative flex items-center gap-2.5 rounded-2xl border p-3 text-left transition-all",
                                active
                                  ? "border-[#246FC1] bg-[#E8F0FE]/60 text-[#102F4B] ring-2 ring-[#4F9FF0]/25"
                                  : "border-[#D9ECFA] bg-white text-[#39566F] hover:border-[#9CC5F3] hover:bg-[#F8FCFF]"
                              )}
                            >
                              <span
                                className={cn(
                                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                                  active ? "bg-[#246FC1] text-white" : "bg-[#F8FCFF] text-[#6C8398]"
                                )}
                              >
                                <Icon size={18} />
                              </span>
                              <span className="pr-5 text-xs font-bold leading-snug">{label}</span>
                              <span
                                className={cn(
                                  "absolute right-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full border",
                                  active ? "border-[#246FC1] bg-[#246FC1] text-white" : "border-[#C5D8EA] bg-white"
                                )}
                              >
                                {active && <Check size={12} />}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {otherDocs.length > 0 && (
                        <div className="mt-3 flex items-center gap-3 rounded-2xl border border-dashed border-[#D9ECFA] bg-[#F8FCFF] px-3.5 py-2.5">
                          <span className="shrink-0 text-xs font-semibold text-[#6C8398]">Otro tipo...</span>
                          <select
                            value={otherDocs.some((d) => optionId(d) === form.identity_document_id) ? form.identity_document_id : ""}
                            onChange={(e) => {
                              const found = otherDocs.find((d) => optionId(d) === e.target.value);
                              if (found) handleSelectDoc(found);
                            }}
                            className="h-9 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-xs font-semibold text-[#102F4B] outline-none"
                          >
                            <option value="">Elige otro tipo de documento</option>
                            {otherDocs.map((d) => (
                              <option key={optionId(d)} value={optionId(d)}>
                                {optionName(d)}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                          Número del documento <span className="text-[#C94455]">*</span>
                        </label>
                        <div className="relative">
                          <Hash size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8EA3B5]" />
                          <input
                            inputMode="numeric"
                            value={form.nit}
                            onBlur={() => setTouched((t) => ({ ...t, nit: true }))}
                            onChange={(e) => setForm((c) => ({ ...c, nit: splitNitAndDv(e.target.value) }))}
                            placeholder="900123456"
                            className={cn(
                              "h-11 w-full rounded-xl border bg-white pl-9 pr-9 text-sm text-[#102F4B] outline-none transition-all focus:ring-2",
                              existingNit || (touched.nit && !/^\d{5,15}$/.test(form.nit))
                                ? "border-[#C94455] focus:ring-[#C94455]/20"
                                : "border-[#D9ECFA] focus:ring-[#4F9FF0]/25"
                            )}
                          />
                          {identityChecking && form.nit.length >= 5 && (
                            <Loader2 size={15} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-[#246FC1]" />
                          )}
                          {!identityChecking && /^\d{5,15}$/.test(form.nit) && !existingNit && (
                            <CheckCircle2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#178C68]" />
                          )}
                        </div>
                        <p className="mt-1.5 text-[11px] text-[#6C8398]">
                          Solo números. Si escribes el DV (900123456-8), lo separamos y lo comprobamos.
                        </p>
                        {existingNit && (
                          <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-[#C94455]">
                            <AlertCircle size={13} /> {isPublic ? "Ya existe una cuenta registrada con este número." : "Ya existe un cliente con este número en este ambiente."}
                          </p>
                        )}
                        {touched.nit && form.nit && !/^\d{5,15}$/.test(form.nit) && (
                          <p className="mt-1 text-xs font-semibold text-[#C94455]">Ingresa entre 5 y 15 dígitos.</p>
                        )}
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                          Confirma el número del documento <span className="text-[#C94455]">*</span>
                        </label>
                        <div className="relative">
                          <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8EA3B5]" />
                          <input
                            inputMode="numeric"
                            value={form.nit_confirm}
                            onPaste={(e) => {
                              e.preventDefault();
                              toast.warning("Pegado desactivado", "Escribe manualmente la confirmación del documento.");
                            }}
                            onBlur={() => setTouched((t) => ({ ...t, nit_confirm: true }))}
                            onChange={(e) => setForm((c) => ({ ...c, nit_confirm: onlyNumbers(e.target.value, 15) }))}
                            placeholder="Repite el número"
                            className={cn(
                              "h-11 w-full rounded-xl border bg-white pl-9 pr-9 text-sm text-[#102F4B] outline-none transition-all focus:ring-2",
                              touched.nit_confirm && form.nit_confirm && form.nit !== form.nit_confirm
                                ? "border-[#C94455] focus:ring-[#C94455]/20"
                                : "border-[#D9ECFA] focus:ring-[#4F9FF0]/25"
                            )}
                          />
                          {form.nit_confirm && form.nit === form.nit_confirm && (
                            <CheckCircle2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#178C68]" />
                          )}
                        </div>
                        <p className="mt-1.5 text-[11px] text-[#6C8398]">Escríbelo de nuevo; pegar está desactivado.</p>
                        {touched.nit_confirm && form.nit_confirm && form.nit !== form.nit_confirm && (
                          <p className="mt-1 text-xs font-semibold text-[#C94455]">Los números no coinciden.</p>
                        )}
                      </div>
                    </div>

                    {/* DV Box */}
                    <div className="flex items-center gap-3.5 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">
                        <ShieldCheck size={20} />
                      </div>
                      <div className="flex-1">
                        <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#526579]">
                          Dígito de verificación (DV)
                        </p>
                        <p className="text-xs italic text-[#6C8398]">
                          {!requiresDv
                            ? "No aplica para este tipo de documento"
                            : form.nit
                            ? `DV calculado automáticamente para ${form.nit}: `
                            : "Se calcula al escribir el documento"}
                        </p>
                      </div>
                      {requiresDv && form.verification_digit && (
                        <span className="flex h-10 min-w-10 items-center justify-center rounded-xl bg-[#246FC1] px-3 text-base font-extrabold text-white">
                          {form.verification_digit}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* STEP 2: CLIENTE */}
                {step === 2 && (
                  <div className="space-y-4">
                    {!isPublic && (
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                        Cuenta comercial (opcional)
                      </label>
                      <select
                        value={form.tenant_id}
                        onChange={(e) => setForm((c) => ({ ...c, tenant_id: e.target.value }))}
                        className="h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] outline-none focus:ring-2 focus:ring-[#4F9FF0]/25"
                      >
                        <option value="">Crear una cuenta nueva para este cliente</option>
                        {tenants
                          .filter((t) => t.status === "active")
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                              {t.nit ? ` · NIT ${t.nit}` : ""}
                            </option>
                          ))}
                      </select>
                      <p className="mt-1 text-[11px] text-[#6C8398]">
                        {tenantsLoading
                          ? "Cargando cuentas comerciales…"
                          : "Agrupa este cliente dentro de una cuenta existente o deja vacío para crear una nueva."}
                      </p>
                    </div>
                    )}

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                        Nombre o razón social <span className="text-[#C94455]">*</span>
                      </label>
                      <div className="relative">
                        <Building2 size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8EA3B5]" />
                        <input
                          maxLength={100}
                          value={form.company_name}
                          onChange={(e) => setForm((c) => ({ ...c, company_name: e.target.value }))}
                          placeholder="Ej: EMPRESA DEMO SAS"
                          className="h-11 w-full rounded-xl border border-[#D9ECFA] bg-white pl-9 pr-9 text-sm text-[#102F4B] outline-none focus:ring-2 focus:ring-[#4F9FF0]/25"
                        />
                        {form.company_name.trim().length >= 3 && (
                          <CheckCircle2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#178C68]" />
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-[#6C8398]">
                        Tal como aparece en el RUT · Se guardará en mayúsculas (máx. 100 caracteres)
                      </p>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                        Nombre comercial <span className="font-normal text-[#8EA3B5]">(opcional)</span>
                      </label>
                      <div className="relative">
                        <Store size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8EA3B5]" />
                        <input
                          maxLength={250}
                          value={form.trade_name}
                          onChange={(e) => setForm((c) => ({ ...c, trade_name: e.target.value }))}
                          placeholder="Nombre comercial del establecimiento"
                          className="h-11 w-full rounded-xl border border-[#D9ECFA] bg-white pl-9 pr-9 text-sm text-[#102F4B] outline-none focus:ring-2 focus:ring-[#4F9FF0]/25"
                        />
                        {form.trade_name.trim().length > 0 && (
                          <CheckCircle2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#178C68]" />
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-[#6C8398]">
                        El nombre con el que lo conocen sus clientes, si es distinto de la razón social.
                      </p>
                    </div>

                    <div>
                      <label className="mb-2 block text-xs font-bold text-[#39566F]">Tipo de contribuyente</label>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {catalogs.organization_types.map((org) => {
                          const id = optionId(org);
                          const active = form.organization_type_id === id;
                          const isJuridica = String(org.code) === "1" || normalizeText(optionName(org)).includes("juridica");
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => setForm((c) => ({ ...c, organization_type_id: id }))}
                              className={cn(
                                "relative flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-all",
                                active
                                  ? "border-[#246FC1] bg-[#E8F0FE]/60 text-[#102F4B] ring-2 ring-[#4F9FF0]/25"
                                  : "border-[#D9ECFA] bg-white text-[#39566F] hover:border-[#9CC5F3]"
                              )}
                            >
                              <span
                                className={cn(
                                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                                  active ? "bg-[#246FC1] text-white" : "bg-[#F8FCFF] text-[#6C8398]"
                                )}
                              >
                                {isJuridica ? <Building2 size={18} /> : <User size={18} />}
                              </span>
                              <span className="pr-6 text-sm font-bold">{optionName(org)}</span>
                              <span
                                className={cn(
                                  "absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full border",
                                  active ? "border-[#246FC1] bg-[#246FC1] text-white" : "border-[#C5D8EA] bg-white"
                                )}
                              >
                                {active && <Check size={12} />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {suggestedOrgType && form.organization_type_id === optionId(suggestedOrgType) && (
                        <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-[#D9ECFA] bg-[#F0F7FF] px-3 py-2 text-xs font-semibold text-[#246FC1]">
                          <Sparkles size={14} /> Sugerido según el tipo de documento
                        </div>
                      )}
                    </div>

                    {/* Collapsible Tax Information */}
                    <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">
                            <FileText size={17} />
                          </div>
                          <div>
                            <p className="text-xs font-extrabold text-[#102F4B]">Datos tributarios</p>
                            <p className="text-xs text-[#6C8398]">
                              {selectedAcc ? optionName(selectedAcc) : "Régimen por definir"} ·{" "}
                              {selectedFis ? `${optionCode(selectedFis)} ${optionName(selectedFis)}` : "Responsabilidad"}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setTaxExpanded((v) => !v)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#D9ECFA] bg-white px-3 py-1.5 text-xs font-bold text-[#246FC1] hover:bg-[#E8F0FE]"
                        >
                          {taxExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                          Cambiar
                        </button>
                      </div>

                      {taxExpanded && (
                        <div className="mt-4 space-y-4 border-t border-[#D9ECFA] pt-4">
                          <div>
                            <label className="mb-2 block text-xs font-bold text-[#39566F]">Régimen contable</label>
                            <div className="grid gap-2.5 sm:grid-cols-2">
                              {catalogs.accounting_regimes.map((reg) => {
                                const id = optionId(reg);
                                const active = form.accounting_regime_id === id;
                                return (
                                  <button
                                    key={id}
                                    type="button"
                                    onClick={() => setForm((c) => ({ ...c, accounting_regime_id: id }))}
                                    className={cn(
                                      "relative flex items-start gap-2.5 rounded-xl border p-3 text-left transition-all",
                                      active
                                        ? "border-[#246FC1] bg-white ring-2 ring-[#4F9FF0]/25"
                                        : "border-[#D9ECFA] bg-white/70 hover:bg-white"
                                    )}
                                  >
                                    <div className="min-w-0 flex-1 pr-5">
                                      <p className="text-xs font-bold text-[#102F4B]">{optionName(reg)}</p>
                                      <p className="text-[11px] text-[#6C8398]">{optionCode(reg)}</p>
                                    </div>
                                    <span
                                      className={cn(
                                        "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                                        active ? "border-[#246FC1] bg-[#246FC1] text-white" : "border-[#C5D8EA]"
                                      )}
                                    >
                                      {active && <Check size={10} />}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div>
                            <label className="mb-2 block text-xs font-bold text-[#39566F]">Tipo de responsabilidad</label>
                            <div className="grid gap-2 sm:grid-cols-2">
                              {catalogs.fiscal_regimes.map((fis) => {
                                const id = optionId(fis);
                                const active = form.fiscal_regime_id === id;
                                return (
                                  <button
                                    key={id}
                                    type="button"
                                    onClick={() => setForm((c) => ({ ...c, fiscal_regime_id: id }))}
                                    className={cn(
                                      "flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-all",
                                      active
                                        ? "border-[#246FC1] bg-white ring-2 ring-[#4F9FF0]/25"
                                        : "border-[#D9ECFA] bg-white/70 hover:bg-white"
                                    )}
                                  >
                                    <div className="min-w-0">
                                      <p className="text-[11px] font-extrabold text-[#246FC1]">{optionCode(fis)}</p>
                                      <p className="truncate text-xs font-semibold text-[#102F4B]">{optionName(fis)}</p>
                                    </div>
                                    <span
                                      className={cn(
                                        "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                                        active ? "border-[#246FC1] bg-[#246FC1] text-white" : "border-[#C5D8EA]"
                                      )}
                                    >
                                      {active && <Check size={10} />}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* STEP 3: CONTACTO */}
                {step === 3 && (
                  <div className="space-y-4">
                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                          Número de celular <span className="text-[#C94455]">*</span>
                        </label>
                        <div className="flex h-11 overflow-hidden rounded-xl border border-[#D9ECFA] bg-white focus-within:ring-2 focus-within:ring-[#4F9FF0]/25">
                          <span className="flex items-center gap-2 border-r border-[#D9ECFA] bg-[#F8FCFF] px-3 text-xs font-bold text-[#102F4B]">
                            <ColombiaFlag /> +57
                          </span>
                          <input
                            inputMode="numeric"
                            value={mobileDigits}
                            onChange={(e) => setForm((c) => ({ ...c, mobile: `+57${onlyNumbers(e.target.value, 10)}` }))}
                            placeholder="300 123 4567"
                            className="min-w-0 flex-1 px-3 text-sm text-[#102F4B] outline-none"
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-[#6C8398]">10 dígitos celulares en Colombia</p>
                      </div>

                      <div ref={cityRef} className="relative">
                        <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                          Ciudad/Municipio <span className="text-[#C94455]">*</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setCityQuery("");
                            setCityOpen((v) => !v);
                          }}
                          className="flex h-11 w-full items-center justify-between rounded-xl border border-[#D9ECFA] bg-white px-3 text-left text-sm text-[#102F4B] outline-none hover:border-[#9CC5F3]"
                        >
                          <span className={cn("truncate", !selectedCity && "text-[#8EA3B5]")}>
                            {selectedCity
                              ? `${optionName(selectedCity)}${departmentMap.get(cityDepartmentId(selectedCity)) ? ` · ${departmentMap.get(cityDepartmentId(selectedCity))}` : ""}`
                              : "Buscar ciudad o municipio"}
                          </span>
                          <ChevronDown size={16} className="shrink-0 text-[#6C8398]" />
                        </button>
                        <p className="mt-1 text-[11px] text-[#6C8398]">
                          Escribe para buscar; no hace falta poner tildes
                        </p>

                        {cityOpen && (
                          <div className="absolute left-0 right-0 top-[calc(100%-14px)] z-50 overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white shadow-xl">
                            <div className="flex items-center gap-2 border-b border-[#EEF6FC] px-3 py-2">
                              <Search size={14} className="text-[#8EA3B5]" />
                              <input
                                autoFocus
                                value={cityQuery}
                                onChange={(e) => setCityQuery(e.target.value)}
                                placeholder="Ej: Bogota, Medellin, Cali..."
                                className="h-8 w-full text-sm text-[#102F4B] outline-none placeholder:text-[#8EA3B5]"
                              />
                            </div>
                            <div className="max-h-56 overflow-y-auto p-1">
                              {filteredCities.map((city) => {
                                const dept = departmentMap.get(cityDepartmentId(city));
                                return (
                                  <button
                                    key={optionId(city)}
                                    type="button"
                                    onClick={() => selectCity(city)}
                                    className={cn(
                                      "flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors",
                                      optionId(city) === form.city_id
                                        ? "bg-[#E8F0FE] font-bold text-[#246FC1]"
                                        : "text-[#39566F] hover:bg-[#F8FCFF]"
                                    )}
                                  >
                                    <span>{optionName(city)}</span>
                                    {dept && <span className="text-xs text-[#8EA3B5]">{dept}</span>}
                                  </button>
                                );
                              })}
                              {!filteredCities.length && (
                                <p className="px-3 py-4 text-center text-xs text-[#6C8398]">Sin resultados.</p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                        Dirección principal <span className="text-[#C94455]">*</span>
                      </label>
                      <div className="relative">
                        <MapPin size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8EA3B5]" />
                        <input
                          value={form.address}
                          onChange={(e) => setForm((c) => ({ ...c, address: e.target.value }))}
                          placeholder="Ej.: Calle 10 # 20-30, oficina 401"
                          className="h-11 w-full rounded-xl border border-[#D9ECFA] bg-white pl-9 pr-3 text-sm text-[#102F4B] outline-none focus:ring-2 focus:ring-[#4F9FF0]/25"
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-[#6C8398]">Mínimo 5 caracteres</p>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                        Teléfono fijo <span className="font-normal text-[#8EA3B5]">(opcional)</span>
                      </label>
                      <div className="flex h-11 overflow-hidden rounded-xl border border-[#D9ECFA] bg-white focus-within:ring-2 focus-within:ring-[#4F9FF0]/25">
                        <span className="flex items-center gap-2 border-r border-[#D9ECFA] bg-[#F8FCFF] px-3 text-xs font-bold text-[#102F4B]">
                          <Phone size={13} /> +57
                        </span>
                        <input
                          inputMode="numeric"
                          value={phoneDigits}
                          onChange={(e) => {
                            const digits = onlyNumbers(e.target.value, 10);
                            setForm((c) => ({ ...c, phone: digits ? `+57${digits}` : "" }));
                          }}
                          placeholder="601 123 4567"
                          className="min-w-0 flex-1 px-3 text-sm text-[#102F4B] outline-none"
                        />
                      </div>
                      {phoneDigits.length > 0 && phoneDigits.length < 10 && (
                        <p className="mt-1 text-xs font-semibold text-[#C94455]">
                          Si ingresas teléfono fijo, debe tener 10 dígitos.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* STEP 4: ACCESO */}
                {step === 4 && (
                  <div className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                        Correo electrónico <span className="text-[#C94455]">*</span>
                      </label>
                      <div className="relative">
                        <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8EA3B5]" />
                        <input
                          type="email"
                          value={form.email}
                          onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                          onChange={(e) => setForm((c) => ({ ...c, email: e.target.value }))}
                          placeholder="cliente@empresa.com"
                          className={cn(
                            "h-11 w-full rounded-xl border bg-white pl-9 pr-9 text-sm text-[#102F4B] outline-none transition-all focus:ring-2",
                            existingEmail || invalidEmailDomain || (touched.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
                              ? "border-[#C94455] focus:ring-[#C94455]/20"
                              : "border-[#D9ECFA] focus:ring-[#4F9FF0]/25"
                          )}
                        />
                        {identityChecking && form.email.includes("@") && (
                          <Loader2 size={15} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-[#246FC1]" />
                        )}
                        {!identityChecking && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) && !existingEmail && !invalidEmailDomain && (
                          <CheckCircle2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#178C68]" />
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-[#6C8398]">
                        Será su usuario para iniciar sesión. Validamos unicidad y DNS del dominio en tiempo real.
                      </p>
                      {existingEmail && (
                        <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-[#C94455]">
                          <AlertCircle size={13} /> Ya existe un cliente o usuario con este correo.
                        </p>
                      )}
                      {invalidEmailDomain && !existingEmail && (
                        <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-[#C94455]">
                          <AlertCircle size={13} /> {isPublic ? "El dominio del correo no existe o no puede recibir mensajes." : "El dominio del correo no existe en DNS; MATIAS lo rechazará."}
                        </p>
                      )}
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                          Nombres del titular <span className="text-[#C94455]">*</span>
                        </label>
                        <input
                          maxLength={100}
                          value={form.first_name}
                          onChange={(e) => setForm((c) => ({ ...c, first_name: e.target.value }))}
                          placeholder="Ej: Laura"
                          className="h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3.5 text-sm text-[#102F4B] outline-none focus:ring-2 focus:ring-[#4F9FF0]/25"
                        />
                        <p className="mt-1 text-[11px] text-[#6C8398]">Se guardará en mayúsculas</p>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                          Apellidos del titular <span className="text-[#C94455]">*</span>
                        </label>
                        <input
                          maxLength={100}
                          value={form.last_name}
                          onChange={(e) => setForm((c) => ({ ...c, last_name: e.target.value }))}
                          placeholder="Ej: Ramírez"
                          className="h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3.5 text-sm text-[#102F4B] outline-none focus:ring-2 focus:ring-[#4F9FF0]/25"
                        />
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
                      <div className="grid gap-4 md:grid-cols-2">
                        <div>
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <label className="text-xs font-bold text-[#39566F]">
                              Contraseña <span className="text-[#C94455]">*</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                const generated = generateSecurePassword(14);
                                setForm((c) => ({ ...c, password: generated, password_confirmation: generated }));
                                setShowPassword(true);
                                setShowConfirmPassword(true);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-bold text-[#246FC1] hover:underline"
                            >
                              <Sparkles size={13} /> Generar contraseña segura
                            </button>
                          </div>
                          <div className="relative">
                            <KeyRound size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8EA3B5]" />
                            <input
                              type={showPassword ? "text" : "password"}
                              autoComplete="new-password"
                              value={form.password}
                              onChange={(e) => setForm((c) => ({ ...c, password: e.target.value }))}
                              placeholder="Mínimo 8 caracteres"
                              className="h-11 w-full rounded-xl border border-[#D9ECFA] bg-white pl-9 pr-10 text-sm text-[#102F4B] outline-none focus:ring-2 focus:ring-[#4F9FF0]/25"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6C8398] hover:text-[#102F4B]"
                            >
                              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                          </div>

                          {/* Strength bar */}
                          <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                            {[1, 2, 3, 4].map((idx) => (
                              <div
                                key={idx}
                                className={cn(
                                  "h-1.5 rounded-full transition-colors",
                                  pwdScore >= idx
                                    ? pwdScore >= 4
                                      ? "bg-[#178C68]"
                                      : pwdScore >= 2
                                      ? "bg-[#4F9FF0]"
                                      : "bg-[#C94455]"
                                    : "bg-[#D9ECFA]"
                                )}
                              />
                            ))}
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-1 text-[11px]">
                            <span className={pwdChecks.min8 ? "font-semibold text-[#178C68]" : "text-[#6C8398]"}>
                              • 8 caracteres o más
                            </span>
                            <span className={pwdChecks.hasUpperLower ? "font-semibold text-[#178C68]" : "text-[#6C8398]"}>
                              • Mayúsculas y minúsculas
                            </span>
                            <span className={pwdChecks.hasNumber ? "font-semibold text-[#178C68]" : "text-[#6C8398]"}>
                              • Un número
                            </span>
                            <span className={pwdChecks.hasSymbol ? "font-semibold text-[#178C68]" : "text-[#6C8398]"}>
                              • Un símbolo
                            </span>
                          </div>
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                            Confirmar contraseña <span className="text-[#C94455]">*</span>
                          </label>
                          <div className="relative">
                            <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8EA3B5]" />
                            <input
                              type={showConfirmPassword ? "text" : "password"}
                              autoComplete="new-password"
                              value={form.password_confirmation}
                              onChange={(e) => setForm((c) => ({ ...c, password_confirmation: e.target.value }))}
                              placeholder="Repite la contraseña"
                              className="h-11 w-full rounded-xl border border-[#D9ECFA] bg-white pl-9 pr-10 text-sm text-[#102F4B] outline-none focus:ring-2 focus:ring-[#4F9FF0]/25"
                            />
                            <button
                              type="button"
                              onClick={() => setShowConfirmPassword((v) => !v)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6C8398] hover:text-[#102F4B]"
                            >
                              {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                          </div>
                          {form.password_confirmation && form.password !== form.password_confirmation && (
                            <p className="mt-1.5 text-xs font-semibold text-[#C94455]">Las contraseñas no coinciden.</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 5: REVISIÓN */}
                {step === 5 && (
                  <div className="space-y-4">
                    {!isPublic && !providerReady && (
                      <div className="flex items-center gap-2 rounded-2xl border border-[#F5C8C8] bg-[#FFF6F6] p-3.5 text-xs font-semibold text-[#A63E4B]">
                        <AlertCircle size={16} /> La conexión con MATIAS en este ambiente no está lista. Verifica la conexión antes de crear el cliente.
                      </div>
                    )}

                    <div className="grid gap-4 md:grid-cols-2">
                      <SummaryCard title="Identificación" icon={<IdCard size={15} />} onEdit={() => setStep(1)}>
                        <SummaryRow label="Tipo de documento" value={optionName(selectedDoc)} />
                        <SummaryRow
                          label="Número del documento"
                          value={`${form.nit}${form.verification_digit ? `-${form.verification_digit}` : ""}`}
                        />
                      </SummaryCard>

                      <SummaryCard title="Cliente" icon={<Building2 size={15} />} onEdit={() => setStep(2)}>
                        <SummaryRow label="Nombre o razón social" value={form.company_name.trim().toUpperCase()} />
                        {form.trade_name.trim() && <SummaryRow label="Nombre comercial" value={form.trade_name.trim()} />}
                        <SummaryRow label="Tipo de contribuyente" value={optionName(selectedOrg)} />
                        <SummaryRow label="Régimen contable" value={optionName(selectedAcc)} />
                        <SummaryRow label="Tipo de responsabilidad" value={`${optionCode(selectedFis)} · ${optionName(selectedFis)}`} />
                      </SummaryCard>

                      <SummaryCard title="Contacto" icon={<MapPin size={15} />} onEdit={() => setStep(3)}>
                        <SummaryRow label="Número de celular" value={form.mobile} />
                        <SummaryRow label="Dirección principal" value={form.address} />
                        <SummaryRow
                          label="Ciudad/Municipio"
                          value={
                            selectedCity
                              ? `${optionName(selectedCity)}${departmentMap.get(cityDepartmentId(selectedCity)) ? ` · ${departmentMap.get(cityDepartmentId(selectedCity))}` : ""}`
                              : "-"
                          }
                        />
                        {form.phone && <SummaryRow label="Teléfono fijo" value={form.phone} />}
                      </SummaryCard>

                      <SummaryCard title="Acceso" icon={<UserCheck size={15} />} onEdit={() => setStep(4)}>
                        <SummaryRow label="Titular de la cuenta" value={`${form.first_name} ${form.last_name}`.trim().toUpperCase()} />
                        <SummaryRow label="Correo electrónico" value={form.email.trim().toLowerCase()} />
                        <SummaryRow label="Contraseña" value="••••••••••••" />
                      </SummaryCard>
                    </div>

                    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
                      <input
                        type="checkbox"
                        checked={form.accepted_terms}
                        onChange={(e) => setForm((c) => ({ ...c, accepted_terms: e.target.checked }))}
                        className="mt-0.5 h-4 w-4 rounded border-[#9CC5F3] text-[#246FC1]"
                      />
                      <span className="text-xs leading-relaxed text-[#39566F]">
                        {isPublic ? (
                          <>
                            Confirmo que la información suministrada es verídica, autorizo el{" "}
                            <a href="/politica-de-tratamiento-de-datos" target="_blank" rel="noreferrer" className="font-bold text-[#246FC1] hover:underline">
                              tratamiento de mis datos personales
                            </a>{" "}
                            y acepto los{" "}
                            <a href="/terminos-y-condiciones" target="_blank" rel="noreferrer" className="font-bold text-[#246FC1] hover:underline">
                              términos y condiciones
                            </a>{" "}
                            para crear mi cuenta en NUVVI.
                          </>
                        ) : (
                          "Confirmo que la información del cliente es verídica y autorizo su creación en NUVVI y su sincronización con MATIAS API."
                        )}
                      </span>
                    </label>
                  </div>
                )}
              </div>

              {/* Footer Actions */}
              <div className="mt-5 flex items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => (step === 1 ? onClose() : setStep((s) => s - 1))}
                  disabled={submitting}
                  className="h-11 rounded-xl border-[#D9ECFA] bg-white px-5 text-[#39566F]"
                >
                  {step === 1 ? (isPublic ? "Volver al inicio" : "Cancelar") : "← Atrás"}
                </Button>

                {step < 5 ? (
                  <Button
                    type="button"
                    onClick={handleNextStep}
                    className="h-11 rounded-xl bg-[#246FC1] px-6 font-bold text-white hover:bg-[#1B5AA0]"
                  >
                    Continuar →
                  </Button>
                ) : (
                  <Button
                    type="button"
                    disabled={submitting}
                    onClick={handleFinalSubmit}
                    className="h-11 rounded-xl bg-[#178C68] px-6 font-bold text-white hover:bg-[#127254]"
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={16} className="mr-2 animate-spin" /> {isPublic ? "Creando tu cuenta…" : "Creando cliente…"}
                      </>
                    ) : (
                      <>
                        <UserCheck size={16} className="mr-2" /> {isPublic ? "Crear mi cuenta" : "Crear cliente"}
                      </>
                    )}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
  );

  if (isPublic) {
    return wizardCard;
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-[#102F4B]/40 p-3 backdrop-blur-sm sm:p-5"
      >
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.98 }}
          className="flex w-full max-w-6xl justify-center"
        >
          {wizardCard}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

function SummaryCard({
  title,
  icon,
  onEdit,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF]/60 p-4">
      <div className="mb-3 flex items-center justify-between border-b border-[#EEF6FC] pb-2">
        <span className="flex items-center gap-2 text-xs font-extrabold text-[#102F4B]">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#E8F0FE] text-[#246FC1]">{icon}</span>
          {title}
        </span>
        <button type="button" onClick={onEdit} className="text-xs font-bold text-[#246FC1] hover:underline">
          Editar
        </button>
      </div>
      <div className="space-y-1.5 text-xs">{children}</div>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-[#6C8398]">{label}</span>
      <span className="text-right font-bold text-[#102F4B]">{value || "-"}</span>
    </div>
  );
}
