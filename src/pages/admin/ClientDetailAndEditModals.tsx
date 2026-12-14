import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  IdCard,
  KeyRound,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Search,
  Settings,
  ShieldCheck,
  Store,
  User,
  UserCheck,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/notify";
import { cn } from "@/lib/utils";
import type { Company } from "@/types";
import type { CatalogItem, Environment } from "./CreateClientWizardModal";

type Catalogs = {
  countries: CatalogItem[];
  departments: CatalogItem[];
  cities: CatalogItem[];
  identity_documents: CatalogItem[];
  organization_types: CatalogItem[];
  accounting_regimes: CatalogItem[];
  fiscal_regimes: CatalogItem[];
};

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

function optionLabel(item?: CatalogItem) {
  const name = optionName(item);
  const code = optionCode(item);
  return name ? `${code ? `(${code}) - ` : ""}${name}` : optionId(item);
}

function cityDepartmentId(item?: CatalogItem) {
  return String(item?.department?.id ?? item?.department_id ?? item?.departmentId ?? "");
}

function onlyNumbers(value: string, maxLength?: number) {
  const cleaned = value.replace(/\D/g, "");
  return maxLength ? cleaned.slice(0, maxLength) : cleaned;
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

function formatDate(value?: string | null) {
  if (!value) return "Sin registro";
  return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function statusStyle(value?: string) {
  if (["REGISTERED", "ACTIVE", "READY_TO_INVOICE", "COMPANY_REGISTERED"].includes(value || "")) {
    return "bg-[#D8F5EB] text-[#178C68]";
  }
  if (
    [
      "PENDING_CREATION",
      "PENDING_UPDATE",
      "DRAFT",
      "TAX_INFORMATION_PENDING",
      "DIAN_SOFTWARE_PENDING",
      "RESOLUTION_PENDING",
      "CERTIFICATE_PENDING",
    ].includes(value || "")
  ) {
    return "bg-[#FFF3E0] text-[#B97812]";
  }
  return "bg-[#FDE8E8] text-[#C94455]";
}

function StatusPill({ value, label }: { value?: string; label?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-3 py-1 text-xs font-bold", statusStyle(value))}>
      {label || value || "Sin estado"}
    </span>
  );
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

const inputClass =
  "h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3.5 text-sm text-[#102F4B] outline-none transition-all focus:ring-2 focus:ring-[#4F9FF0]/25";

function ModalShell({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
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
          className="flex max-h-[93vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-[#D9ECFA] bg-[#F8FCFF] shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-[#D9ECFA] bg-white px-6 py-4">
            <div>
              <h2 className="text-lg font-extrabold text-[#102F4B] font-manrope">{title}</h2>
              {subtitle && <p className="text-xs text-[#6C8398]">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="rounded-xl p-2 text-[#6C8398] hover:bg-[#F8FCFF] hover:text-[#102F4B]"
            >
              <X size={20} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-6">{children}</div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

function ReadCard({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2 border-b border-[#EEF6FC] pb-2.5">
        <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">{icon}</span>
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#102F4B]">{title}</h3>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">{children}</div>
    </div>
  );
}

function ReadField({ label, value, full = false }: { label: string; value?: React.ReactNode; full?: boolean }) {
  return (
    <div className={cn("rounded-xl bg-[#F8FCFF] px-3 py-2.5", full && "sm:col-span-2")}>
      <p className="text-[11px] font-bold uppercase tracking-wide text-[#6C8398]">{label}</p>
      <div className="mt-0.5 break-words text-sm font-semibold text-[#102F4B]">{value || "-"}</div>
    </div>
  );
}

export function ClientDetailModal({
  company,
  catalogs,
  environment,
  onClose,
  onEdit,
  onStats,
  onSettings,
  dianSlot,
}: {
  company: Company;
  catalogs: Catalogs;
  environment: Environment;
  onClose: () => void;
  onEdit: () => void;
  onStats: () => void;
  onSettings: () => void;
  dianSlot: React.ReactNode;
}) {
  const [tab, setTab] = useState<"resumen" | "proveedor" | "dian" | "actividad">("resumen");
  const link = company.provider_link;

  const countryItem = catalogs.countries.find((c) => optionId(c) === String(company.country_id));
  const departmentItem = catalogs.departments.find((d) => optionId(d) === String(company.department_id));
  const cityItem = catalogs.cities.find((c) => optionId(c) === String(company.city_id));
  const docItem = catalogs.identity_documents.find((d) => optionId(d) === String(company.identity_document_id));
  const orgItem = catalogs.organization_types.find((o) => optionId(o) === String(company.organization_type_id));
  const accItem = catalogs.accounting_regimes.find((r) => optionId(r) === String(company.accounting_regime_id));
  const fisItem = catalogs.fiscal_regimes.find((f) => optionId(f) === String(company.fiscal_regime_id));

  const recommendation = !link?.matias_client_uuid
    ? "Sin client_uuid confirmado. Usa Sincronizar para consultar el registro remoto."
    : !link.enabled_in_provider
    ? "Cliente vinculado pero deshabilitado en MATIAS. Habilítalo solo si ya está autorizado."
    : link.last_error_message
    ? "La última operación reportó un error. Revisa el detalle y la actividad antes de reintentar."
    : "Cliente sincronizado correctamente. Verifica software, resolución, rangos y certificado en la pestaña DIAN.";

  return (
    <ModalShell
      title={company.legal_name}
      subtitle={`NIT ${company.nit}${company.verification_digit ? `-${company.verification_digit}` : ""} · Vista de solo lectura`}
      onClose={onClose}
    >
      {/* Top summary bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D9ECFA] bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#246FC1] text-lg font-extrabold text-white">
            {(company.legal_name?.[0] || "C").toUpperCase()}
          </div>
          <div>
            <p className="text-base font-extrabold text-[#102F4B]">{company.legal_name}</p>
            {company.trade_name && <p className="text-xs font-medium text-[#6C8398]">Nombre comercial: {company.trade_name}</p>}
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <StatusPill value={link?.provider_status} label={`Proveedor: ${link?.provider_status_label || "Sin registro"}`} />
              <StatusPill value={company.onboarding_status} label={company.onboarding_status_label} />
              <span className="rounded-full bg-[#E8F0FE] px-3 py-1 text-xs font-bold text-[#246FC1]">
                {environment === "sandbox" ? "Sandbox · Pruebas" : "Producción"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={onEdit} className="h-10 rounded-xl bg-[#246FC1] px-4 text-xs font-bold text-white hover:bg-[#1B5AA0]">
            <Pencil size={14} className="mr-1.5" /> Editar cliente
          </Button>
          <Button
            variant="outline"
            onClick={onStats}
            className="h-10 rounded-xl border-[#D9ECFA] bg-white px-3.5 text-xs font-bold text-[#39566F]"
          >
            <BarChart3 size={14} className="mr-1.5" /> Estadísticas
          </Button>
          <Button
            variant="outline"
            onClick={onSettings}
            className="h-10 rounded-xl border-[#D9ECFA] bg-white px-3.5 text-xs font-bold text-[#39566F]"
          >
            <Settings size={14} className="mr-1.5" /> Configuración
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div role="tablist" className="mb-5 flex flex-wrap gap-2">
        {(
          [
            ["resumen", "Ficha completa"],
            ["proveedor", "Vínculo MATIAS"],
            ["dian", "Configuración DIAN"],
            ["actividad", "Actividad"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn(
              "h-10 rounded-xl px-4 text-xs font-extrabold transition-all",
              tab === key
                ? "bg-[#246FC1] text-white shadow-sm"
                : "border border-[#D9ECFA] bg-white text-[#526579] hover:bg-[#E8F0FE] hover:text-[#246FC1]"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "resumen" && (
        <div className="grid gap-4 md:grid-cols-2">
          <ReadCard title="Identificación" icon={<IdCard size={15} />}>
            <ReadField
              label="Tipo de documento"
              value={docItem ? optionLabel(docItem) : company.identity_document_name || company.identity_document_code}
            />
            <ReadField
              label="Número de documento"
              value={`${company.nit}${company.verification_digit ? `-${company.verification_digit}` : ""}`}
            />
            <ReadField label="Dígito de verificación (DV)" value={company.verification_digit || "No aplica"} />
            <ReadField label="Estado local" value={company.local_status_label || company.local_status} />
          </ReadCard>

          <ReadCard title="Cliente y datos tributarios" icon={<Building2 size={15} />}>
            <ReadField label="Razón social" value={company.legal_name} />
            <ReadField label="Nombre comercial" value={company.trade_name || "No registrado"} />
            <ReadField
              label="Tipo de contribuyente"
              value={orgItem ? optionName(orgItem) : company.organization_type_name || company.organization_type_id}
            />
            <ReadField
              label="Régimen contable"
              value={accItem ? optionLabel(accItem) : company.accounting_regime_name || company.accounting_regime_id}
            />
            <ReadField
              label="Tipo de responsabilidad"
              value={fisItem ? optionLabel(fisItem) : company.fiscal_regime_name || company.fiscal_regime_id}
              full
            />
          </ReadCard>

          <ReadCard title="Ubicación y contacto" icon={<MapPin size={15} />}>
            <ReadField
              label="País"
              value={
                <span className="inline-flex items-center gap-2">
                  <ColombiaFlag /> {countryItem ? optionName(countryItem) : "Colombia"}
                </span>
              }
            />
            <ReadField
              label="Departamento"
              value={departmentItem ? optionName(departmentItem) : company.department_id || "-"}
            />
            <ReadField label="Ciudad / Municipio" value={cityItem ? optionName(cityItem) : company.city_id} />
            <ReadField label="Dirección principal" value={company.address} />
            <ReadField label="Celular" value={company.mobile} />
            <ReadField label="Teléfono fijo" value={company.phone || "No registrado"} />
          </ReadCard>

          <ReadCard title="Acceso y gestión interna" icon={<UserCheck size={15} />}>
            <ReadField label="Nombres del titular" value={company.owner_first_name} />
            <ReadField label="Apellidos del titular" value={company.owner_last_name} />
            <ReadField label="Correo electrónico" value={company.email} full />
            <ReadField label="Ejecutivo asignado" value={company.assigned_executive || "Sin asignar"} />
            <ReadField label="Fecha de registro" value={formatDate(company.created_at)} />
            {company.notes && <ReadField label="Notas internas" value={company.notes} full />}
          </ReadCard>
        </div>
      )}

      {tab === "proveedor" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <ReadField label="client_uuid MATIAS" value={link?.matias_client_uuid || "Aún no confirmado"} />
              <ReadField label="ID interno MATIAS" value={link?.matias_company_id || "-"} />
              <ReadField label="Última sincronización" value={formatDate(link?.last_sync_at)} />
              <ReadField label="Último error" value={link?.last_error_message || "Ninguno"} />
            </div>
            <p className="mt-3 rounded-xl bg-[#F8FCFF] p-3 text-xs text-[#39566F]">
              <b className="text-[#102F4B]">Recomendación:</b> {recommendation}
            </p>
          </div>
          <div className="rounded-2xl border border-[#D9ECFA] bg-white p-4">
            <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-[#6C8398]">Snapshot remoto MATIAS</p>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-xl bg-[#F8FCFF] p-3.5 text-xs text-[#39566F]">
              {JSON.stringify(link?.last_remote_snapshot || {}, null, 2)}
            </pre>
          </div>
        </div>
      )}

      {tab === "dian" && dianSlot}

      {tab === "actividad" && (
        <div className="space-y-2.5">
          {company.recent_attempts.length ? (
            company.recent_attempts.map((attempt) => (
              <div key={attempt.id} className="rounded-2xl border border-[#D9ECFA] bg-white p-3.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <b className="text-[#102F4B]">{attempt.operation}</b>
                  <StatusPill value={attempt.successful ? "REGISTERED" : "SYNC_ERROR"} label={attempt.successful ? "Correcto" : "Error"} />
                </div>
                <p className="mt-1 text-xs text-[#6C8398]">
                  {attempt.http_method} {attempt.endpoint} · HTTP {attempt.http_status ?? "-"} · {formatDate(attempt.created_at)}
                </p>
                {attempt.error_message && <p className="mt-1 text-xs font-semibold text-[#C94455]">{attempt.error_message}</p>}
              </div>
            ))
          ) : (
            <div className="rounded-2xl border border-[#D9ECFA] bg-white p-6 text-center text-sm text-[#6C8398]">
              Sin intentos registrados para este cliente.
            </div>
          )}
        </div>
      )}
    </ModalShell>
  );
}

export function EditClientModal({
  company,
  catalogs,
  onClose,
  onSave,
  busy,
}: {
  company: Company;
  catalogs: Catalogs;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => void;
  busy: boolean;
}) {
  const [form, setForm] = useState({
    company_name: company.legal_name || "",
    trade_name: company.trade_name || "",
    nit: company.nit || "",
    email: company.email || "",
    owner_first_name: company.owner_first_name || "",
    owner_last_name: company.owner_last_name || "",
    identity_document_id: company.identity_document_id || "",
    verification_digit: company.verification_digit || "",
    organization_type_id: company.organization_type_id || "",
    accounting_regime_id: company.accounting_regime_id || "",
    fiscal_regime_id: company.fiscal_regime_id || "",
    country_id: company.country_id || "",
    department_id: company.department_id || "",
    city_id: company.city_id || "",
    address: company.address || "",
    mobile: company.mobile || "+57",
    phone: company.phone || "",
    notes: company.notes || "",
    assigned_executive: company.assigned_executive || "",
    onboarding_status: company.onboarding_status || "COMPANY_REGISTERED",
    access_email: company.access_user?.email || company.email || "",
    access_username: company.access_user?.username || "",
    access_is_active: company.access_user ? company.access_user.is_active : true,
    access_password: "",
    access_password_confirmation: "",
  });
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [showPassword, setShowPassword] = useState(false);
  const [cityOpen, setCityOpen] = useState(false);
  const [cityQuery, setCityQuery] = useState("");
  const cityRef = useRef<HTMLDivElement>(null);

  const isLinkedToMatias = !!company.provider_link?.matias_client_uuid;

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

  const identity = catalogs.identity_documents.find((item) => optionId(item) === form.identity_document_id);
  const organization = catalogs.organization_types.find((item) => optionId(item) === form.organization_type_id);
  const accounting = catalogs.accounting_regimes.find((item) => optionId(item) === form.accounting_regime_id);
  const fiscal = catalogs.fiscal_regimes.find((item) => optionId(item) === form.fiscal_regime_id);
  const selectedCity = catalogs.cities.find((item) => optionId(item) === form.city_id);

  useEffect(() => {
    const abbr = String(identity?.abbreviation || "").toUpperCase();
    const code = String(identity?.code || "");
    const applies = ["NIT", "CC"].includes(abbr) || ["31", "13"].includes(code);
    const dv = applies ? calculateNitDv(form.nit) : "";
    setForm((current) => (current.verification_digit === dv ? current : { ...current, verification_digit: dv }));
  }, [form.nit, identity?.abbreviation, identity?.code]);

  const filteredCities = useMemo(() => {
    const q = normalizeText(cityQuery);
    if (!q) return catalogs.cities.slice(0, 120);
    return catalogs.cities
      .filter((c) => {
        const cityName = normalizeText(optionName(c));
        const deptName = normalizeText(departmentMap.get(cityDepartmentId(c)) || "");
        return cityName.includes(q) || deptName.includes(q);
      })
      .slice(0, 120);
  }, [catalogs.cities, cityQuery, departmentMap]);

  const mobileDigits = form.mobile.replace(/^\+57/, "").replace(/\D/g, "").slice(0, 10);
  const phoneDigits = form.phone.replace(/^\+57/, "").replace(/\D/g, "").slice(0, 10);

  const step1Valid =
    form.company_name.trim().length >= 3 &&
    !!identity &&
    /^\d{5,15}$/.test(form.nit) &&
    !!organization &&
    !!accounting &&
    !!fiscal &&
    !!selectedCity &&
    form.address.trim().length >= 5;

  const step2Valid =
    form.owner_first_name.trim().length >= 2 &&
    form.owner_last_name.trim().length >= 2 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) &&
    /^\+57\d{10}$/.test(form.mobile) &&
    (!phoneDigits || phoneDigits.length === 10);

  const usernameTrimmed = form.access_username.trim().toLowerCase();
  const hasPasswordInput = Boolean(form.access_password || form.access_password_confirmation);
  const step3Valid =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.access_email.trim()) &&
    (!usernameTrimmed || (usernameTrimmed.length >= 3 && /^[a-z0-9._-]+$/.test(usernameTrimmed))) &&
    (!hasPasswordInput || (form.access_password.length >= 8 && form.access_password === form.access_password_confirmation));

  const handleNext = () => {
    if (step === 1) {
      if (!step1Valid) {
        if (form.company_name.trim().length < 3) {
          toast.warning("Razón social requerida", "Ingresa al menos 3 caracteres.");
        } else if (!identity) {
          toast.warning("Tipo de documento", "Selecciona el tipo de identificación.");
        } else if (!/^\d{5,15}$/.test(form.nit)) {
          toast.warning("Identificación inválida", "Debe tener entre 5 y 15 dígitos.");
        } else if (!organization || !accounting || !fiscal) {
          toast.warning("Datos tributarios", "Completa contribuyente, régimen y responsabilidad.");
        } else if (!selectedCity) {
          toast.warning("Ciudad requerida", "Selecciona la ciudad o municipio del cliente.");
        } else if (form.address.trim().length < 5) {
          toast.warning("Dirección inválida", "Ingresa al menos 5 caracteres.");
        }
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (!step2Valid) {
        if (form.owner_first_name.trim().length < 2 || form.owner_last_name.trim().length < 2) {
          toast.warning("Titular requerido", "Ingresa nombres y apellidos del titular.");
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
          toast.warning("Correo inválido", "Ingresa un correo electrónico válido.");
        } else if (!/^\+57\d{10}$/.test(form.mobile)) {
          toast.warning("Celular inválido", "Ingresa un celular colombiano de 10 dígitos.");
        } else if (phoneDigits.length > 0 && phoneDigits.length < 10) {
          toast.warning("Teléfono fijo inválido", "Si ingresas teléfono fijo, debe tener 10 dígitos.");
        }
        return;
      }
      setStep(3);
    }
  };

  const handleSave = () => {
    if (!step1Valid) {
      setStep(1);
      toast.warning("Revisa el Paso 1", "Completa todos los datos obligatorios del cliente.");
      return;
    }
    if (!step2Valid) {
      setStep(2);
      toast.warning("Revisa el Paso 2", "Completa los datos del titular y contacto.");
      return;
    }
    if (!step3Valid) {
      setStep(3);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.access_email.trim())) {
        toast.warning("Correo de acceso inválido", "Ingresa un correo válido para el acceso al portal.");
      } else if (usernameTrimmed && (usernameTrimmed.length < 3 || !/^[a-z0-9._-]+$/.test(usernameTrimmed))) {
        toast.warning("Usuario inválido", "Usa mínimo 3 caracteres (letras, números, ., _, -).");
      } else if (form.access_password.length < 8) {
        toast.warning("Contraseña muy corta", "La nueva contraseña debe tener mínimo 8 caracteres.");
      } else {
        toast.warning("Las contraseñas no coinciden", "Verifica la confirmación de la nueva contraseña.");
      }
      return;
    }

    const payload: Record<string, unknown> = {
      ...form,
      email: form.email.trim().toLowerCase(),
      access_email: form.access_email.trim().toLowerCase(),
      access_username: usernameTrimmed,
      phone: phoneDigits ? `+57${phoneDigits}` : "",
      identity_document_code: optionCode(identity),
      identity_document_name: optionName(identity),
      organization_type_code: optionCode(organization),
      organization_type_name: optionName(organization),
      accounting_regime_code: optionCode(accounting),
      accounting_regime_name: optionName(accounting),
      fiscal_regime_code: optionCode(fiscal),
      fiscal_regime_name: optionName(fiscal),
    };
    if (!form.access_password) {
      delete payload.access_password;
      delete payload.access_password_confirmation;
    }
    onSave(payload);
  };

  return (
    <ModalShell
      title={`Editar cliente · ${company.legal_name}`}
      subtitle="Actualiza información tributaria, contacto o credenciales de acceso al portal empresarial."
      onClose={onClose}
    >
      {/* Stepper */}
      <div className="mb-5 grid gap-2.5 sm:grid-cols-3">
        {[
          { id: 1 as const, label: "1. Datos y ubicación", ok: step1Valid },
          { id: 2 as const, label: "2. Titular y contacto", ok: step2Valid },
          { id: 3 as const, label: "3. Datos de acceso", ok: step3Valid },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setStep(item.id)}
            className={cn(
              "flex items-center justify-between rounded-2xl border px-4 py-3 text-left text-xs font-extrabold transition-all",
              step === item.id
                ? "border-[#246FC1] bg-[#E8F0FE] text-[#246FC1]"
                : "border-[#D9ECFA] bg-white text-[#526579] hover:bg-[#F8FCFF]"
            )}
          >
            <span>{item.label}</span>
            {item.ok && <CheckCircle2 size={16} className="text-[#178C68]" />}
          </button>
        ))}
      </div>

      <div className="rounded-3xl border border-[#D9ECFA] bg-white p-6 shadow-sm">
        {step === 1 ? (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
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
                    className={cn(inputClass, "pl-9")}
                  />
                </div>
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
                    placeholder="Nombre comercial"
                    className={cn(inputClass, "pl-9")}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                  Tipo de documento <span className="text-[#C94455]">*</span>
                </label>
                <select
                  value={form.identity_document_id}
                  onChange={(e) => setForm((c) => ({ ...c, identity_document_id: e.target.value }))}
                  className={inputClass}
                >
                  <option value="">Seleccionar tipo</option>
                  {catalogs.identity_documents.map((d) => (
                    <option key={optionId(d)} value={optionId(d)}>
                      {optionLabel(d)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-bold text-[#39566F]">
                    Número de documento {form.verification_digit ? `(DV: ${form.verification_digit})` : ""}
                  </label>
                  {isLinkedToMatias && (
                    <span className="text-[11px] font-semibold text-[#6C8398]">Fijo en MATIAS</span>
                  )}
                </div>
                <input
                  inputMode="numeric"
                  readOnly={isLinkedToMatias}
                  value={form.nit}
                  onChange={(e) => setForm((c) => ({ ...c, nit: onlyNumbers(e.target.value, 15) }))}
                  className={cn(inputClass, isLinkedToMatias && "bg-[#F8FCFF] text-[#526579]")}
                />
              </div>
            </div>

            {/* Tipo de contribuyente */}
            <div>
              <label className="mb-2 block text-xs font-bold text-[#39566F]">
                Tipo de contribuyente <span className="text-[#C94455]">*</span>
              </label>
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
                        "relative flex items-center gap-3 rounded-2xl border p-3 text-left transition-all",
                        active
                          ? "border-[#246FC1] bg-[#E8F0FE]/60 text-[#102F4B] ring-2 ring-[#4F9FF0]/25"
                          : "border-[#D9ECFA] bg-white text-[#39566F] hover:border-[#9CC5F3]"
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                          active ? "bg-[#246FC1] text-white" : "bg-[#F8FCFF] text-[#6C8398]"
                        )}
                      >
                        {isJuridica ? <Building2 size={16} /> : <User size={16} />}
                      </span>
                      <span className="text-xs font-bold">{optionName(org)}</span>
                      {active && <Check size={15} className="ml-auto text-[#246FC1]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                  Régimen contable <span className="text-[#C94455]">*</span>
                </label>
                <select
                  value={form.accounting_regime_id}
                  onChange={(e) => setForm((c) => ({ ...c, accounting_regime_id: e.target.value }))}
                  className={inputClass}
                >
                  <option value="">Seleccionar régimen</option>
                  {catalogs.accounting_regimes.map((r) => (
                    <option key={optionId(r)} value={optionId(r)}>
                      {optionLabel(r)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                  Tipo de responsabilidad <span className="text-[#C94455]">*</span>
                </label>
                <select
                  value={form.fiscal_regime_id}
                  onChange={(e) => setForm((c) => ({ ...c, fiscal_regime_id: e.target.value }))}
                  className={inputClass}
                >
                  <option value="">Seleccionar responsabilidad</option>
                  {catalogs.fiscal_regimes.map((f) => (
                    <option key={optionId(f)} value={optionId(f)}>
                      {optionLabel(f)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                  Estado de alistamiento DIAN
                </label>
                <select
                  value={form.onboarding_status}
                  onChange={(e) => setForm((c) => ({ ...c, onboarding_status: e.target.value }))}
                  className={inputClass}
                >
                  <option value="COMPANY_REGISTERED">Empresa registrada</option>
                  <option value="TAX_INFORMATION_PENDING">Datos tributarios pendientes</option>
                  <option value="DIAN_SOFTWARE_PENDING">Software DIAN pendiente</option>
                  <option value="RESOLUTION_PENDING">Resolución pendiente</option>
                  <option value="CERTIFICATE_PENDING">Certificado pendiente</option>
                  <option value="READY_TO_INVOICE">Lista para facturar</option>
                </select>
              </div>

              <div ref={cityRef} className="relative">
                <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                  Ciudad / Municipio <span className="text-[#C94455]">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setCityQuery("");
                    setCityOpen((v) => !v);
                  }}
                  className="flex h-11 w-full items-center justify-between rounded-xl border border-[#D9ECFA] bg-white px-3.5 text-left text-sm text-[#102F4B]"
                >
                  <span className="truncate">
                    {selectedCity
                      ? `${optionName(selectedCity)}${departmentMap.get(cityDepartmentId(selectedCity)) ? ` · ${departmentMap.get(cityDepartmentId(selectedCity))}` : ""}`
                      : "Buscar ciudad"}
                  </span>
                  <Search size={15} className="text-[#6C8398]" />
                </button>
                {cityOpen && (
                  <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-50 overflow-hidden rounded-2xl border border-[#D9ECFA] bg-white shadow-xl">
                    <div className="border-b border-[#EEF6FC] p-2">
                      <input
                        autoFocus
                        value={cityQuery}
                        onChange={(e) => setCityQuery(e.target.value)}
                        placeholder="Escribe sin tildes..."
                        className="h-9 w-full rounded-xl bg-[#F8FCFF] px-3 text-sm outline-none"
                      />
                    </div>
                    <div className="max-h-52 overflow-y-auto p-1">
                      {filteredCities.map((c) => (
                        <button
                          key={optionId(c)}
                          type="button"
                          onClick={() => {
                            setForm((curr) => ({
                              ...curr,
                              city_id: optionId(c),
                              department_id: cityDepartmentId(c) || curr.department_id,
                            }));
                            setCityOpen(false);
                          }}
                          className={cn(
                            "flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs",
                            optionId(c) === form.city_id ? "bg-[#E8F0FE] font-bold text-[#246FC1]" : "hover:bg-[#F8FCFF]"
                          )}
                        >
                          <span>{optionName(c)}</span>
                          <span className="text-[#8EA3B5]">{departmentMap.get(cityDepartmentId(c))}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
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
                    className={cn(inputClass, "pl-9")}
                  />
                </div>
              </div>
            </div>
          </div>
        ) : step === 2 ? (
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                Nombres del titular <span className="text-[#C94455]">*</span>
              </label>
              <input
                value={form.owner_first_name}
                onChange={(e) => setForm((c) => ({ ...c, owner_first_name: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                Apellidos del titular <span className="text-[#C94455]">*</span>
              </label>
              <input
                value={form.owner_last_name}
                onChange={(e) => setForm((c) => ({ ...c, owner_last_name: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                Correo electrónico <span className="text-[#C94455]">*</span>
              </label>
              <div className="relative">
                <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8EA3B5]" />
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((c) => ({ ...c, email: e.target.value }))}
                  className={cn(inputClass, "pl-9")}
                />
              </div>
              {form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) && (
                <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-[#C94455]">
                  <AlertCircle size={13} /> Ingresa un correo electrónico válido.
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                Celular <span className="text-[#C94455]">*</span>
              </label>
              <div className="flex h-11 overflow-hidden rounded-xl border border-[#D9ECFA] bg-white">
                <span className="flex items-center gap-2 border-r border-[#D9ECFA] bg-[#F8FCFF] px-3 text-xs font-bold text-[#102F4B]">
                  <ColombiaFlag /> +57
                </span>
                <input
                  inputMode="numeric"
                  value={mobileDigits}
                  onChange={(e) => setForm((c) => ({ ...c, mobile: `+57${onlyNumbers(e.target.value, 10)}` }))}
                  className="min-w-0 flex-1 px-3 text-sm outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                Teléfono fijo <span className="font-normal text-[#8EA3B5]">(opcional)</span>
              </label>
              <div className="flex h-11 overflow-hidden rounded-xl border border-[#D9ECFA] bg-white">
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
                  placeholder="Opcional"
                  className="min-w-0 flex-1 px-3 text-sm outline-none"
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-bold text-[#39566F]">Ejecutivo asignado</label>
              <input
                value={form.assigned_executive}
                onChange={(e) => setForm((c) => ({ ...c, assigned_executive: e.target.value }))}
                placeholder="Nombre del ejecutivo NUVVI"
                className={inputClass}
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-bold text-[#39566F]">Notas internas</label>
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm((c) => ({ ...c, notes: e.target.value }))}
                placeholder="Observaciones internas sobre este cliente"
                className="w-full rounded-xl border border-[#D9ECFA] bg-white p-3 text-sm text-[#102F4B] outline-none focus:ring-2 focus:ring-[#4F9FF0]/25"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">
                  <KeyRound size={18} />
                </div>
                <div>
                  <p className="text-sm font-extrabold text-[#102F4B]">
                    {company.access_user ? company.access_user.full_name || company.access_user.email : "Sin usuario asignado"}
                  </p>
                  <p className="text-xs text-[#6C8398]">
                    {company.access_user?.last_login
                      ? `Último ingreso: ${formatDate(company.access_user.last_login)}`
                      : "Aún no registra ingresos al portal"}
                  </p>
                </div>
              </div>
              <span
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-bold",
                  form.access_is_active ? "bg-[#D8F5EB] text-[#178C68]" : "bg-[#FDE8E8] text-[#C94455]"
                )}
              >
                {form.access_is_active ? "Acceso activo" : "Acceso suspendido"}
              </span>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                  Correo de acceso al portal <span className="text-[#C94455]">*</span>
                </label>
                <div className="relative">
                  <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8EA3B5]" />
                  <input
                    type="email"
                    value={form.access_email}
                    onChange={(e) => setForm((c) => ({ ...c, access_email: e.target.value }))}
                    className={cn(inputClass, "pl-9")}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                  Nombre de usuario <span className="font-normal text-[#8EA3B5]">(opcional)</span>
                </label>
                <div className="relative">
                  <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8EA3B5]" />
                  <input
                    value={form.access_username}
                    onChange={(e) => setForm((c) => ({ ...c, access_username: e.target.value.toLowerCase() }))}
                    placeholder="ej. cristal.joyeros"
                    className={cn(inputClass, "pl-9")}
                  />
                </div>
              </div>

              <div className="md:col-span-2 flex items-center justify-between rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-4 py-3">
                <div>
                  <p className="text-xs font-bold text-[#102F4B]">Estado del acceso al portal</p>
                  <p className="text-[11px] text-[#6C8398]">Permite habilitar o bloquear el inicio de sesión del titular.</p>
                </div>
                <input
                  type="checkbox"
                  checked={form.access_is_active}
                  onChange={(e) => setForm((c) => ({ ...c, access_is_active: e.target.checked }))}
                  className="h-4 w-4 rounded border-[#D9ECFA] text-[#246FC1]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                  Nueva contraseña <span className="font-normal text-[#8EA3B5]">(opcional, mín. 8 caracteres)</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={form.access_password}
                    onChange={(e) => setForm((c) => ({ ...c, access_password: e.target.value }))}
                    placeholder="Dejar vacío para conservar actual"
                    className={cn(inputClass, "pr-10")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6C8398] hover:text-[#102F4B]"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#39566F]">
                  Confirmar nueva contraseña
                </label>
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={form.access_password_confirmation}
                  onChange={(e) => setForm((c) => ({ ...c, access_password_confirmation: e.target.value }))}
                  placeholder="Repite la nueva contraseña"
                  className={inputClass}
                />
                {form.access_password_confirmation && form.access_password !== form.access_password_confirmation && (
                  <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-[#C94455]">
                    <AlertCircle size={13} /> Las contraseñas no coinciden.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="mt-5 flex items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => (step === 1 ? onClose() : setStep(step === 3 ? 2 : 1))}
          className="h-11 rounded-xl border-[#D9ECFA] bg-white px-5 text-[#39566F]"
        >
          {step === 1 ? "Cancelar" : "← Atrás"}
        </Button>

        {step < 3 ? (
          <Button
            type="button"
            disabled={busy}
            onClick={handleNext}
            className="h-11 rounded-xl bg-[#246FC1] px-6 font-bold text-white hover:bg-[#1B5AA0]"
          >
            Continuar →
          </Button>
        ) : (
          <Button
            type="button"
            disabled={busy}
            onClick={handleSave}
            className="h-11 rounded-xl bg-[#178C68] px-6 font-bold text-white hover:bg-[#127254]"
          >
            {busy ? (
              <>
                <Loader2 size={16} className="mr-2 animate-spin" /> Guardando…
              </>
            ) : (
              <>
                <ShieldCheck size={16} className="mr-2" /> Guardar cambios
              </>
            )}
          </Button>
        )}
      </div>
    </ModalShell>
  );
}
