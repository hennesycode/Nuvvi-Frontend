import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { motion } from "framer-motion";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { API_URL } from "@/config/env";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/notify";
import {
  CreateClientWizardModal,
  emptyClientForm,
  type CatalogItem,
  type ClientFormState,
} from "@/pages/admin/CreateClientWizardModal";

type PublicCatalogs = {
  countries: CatalogItem[];
  departments: CatalogItem[];
  cities: CatalogItem[];
  identity_documents: CatalogItem[];
  organization_types: CatalogItem[];
  accounting_regimes: CatalogItem[];
  fiscal_regimes: CatalogItem[];
};

type RegistrationResult = {
  id: string;
  legal_name: string;
  trade_name: string;
  nit: string;
  verification_digit: string;
  identity_document_name: string;
  email: string;
  username: string;
  owner_full_name: string;
  status_label: string;
  email_sent: boolean;
  login_url: string;
  created_at: string;
};

// Dedicated client without Authorization headers so stale sessions never interfere.
const publicApi = axios.create({
  baseURL: API_URL,
  headers: { "Content-Type": "application/json" },
});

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

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function getApiErrorMessage(error: unknown, fallback: string) {
  const data = (error as { response?: { data?: Record<string, unknown> } })?.response?.data;
  if (!data) return fallback;
  if (typeof data.detail === "string") return data.detail;
  const firstKey = Object.keys(data)[0];
  const val = firstKey ? data[firstKey] : null;
  if (Array.isArray(val) && typeof val[0] === "string") return val[0];
  if (typeof val === "string") return val;
  return fallback;
}

const EMPTY_CATALOGS: PublicCatalogs = {
  countries: [],
  departments: [],
  cities: [],
  identity_documents: [],
  organization_types: [],
  accounting_regimes: [],
  fiscal_regimes: [],
};

export function PublicClientRegistrationPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState<ClientFormState>(() => emptyClientForm("sandbox"));
  const [checkedIdentity, setCheckedIdentity] = useState({ nit: "", email: "" });
  const [honeypot, setHoneypot] = useState("");
  const [result, setResult] = useState<RegistrationResult | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const catalogsQuery = useQuery({
    queryKey: ["public-client-registration-catalogs"],
    queryFn: async () => (await publicApi.get<PublicCatalogs>("/public/client-registration/catalogs/")).data,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  const identityCheckQuery = useQuery({
    queryKey: ["public-client-identity-check", form.request_id, checkedIdentity.nit, checkedIdentity.email],
    queryFn: async () =>
      (
        await publicApi.get<{ nit_exists: boolean; email_exists: boolean; email_domain_valid?: boolean }>(
          "/public/client-registration/identity-check/",
          {
            params: {
              request_id: form.request_id,
              nit: checkedIdentity.nit,
              email: checkedIdentity.email,
            },
          }
        )
      ).data,
    enabled: !!checkedIdentity.nit || !!checkedIdentity.email,
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setCheckedIdentity({
        nit: /^\d{5,15}$/.test(form.nit) ? form.nit : "",
        email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email) ? normalizeEmail(form.email) : "",
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [form.nit, form.email]);

  const catalogs = catalogsQuery.data || EMPTY_CATALOGS;
  const existingNit = checkedIdentity.nit === form.nit && !!identityCheckQuery.data?.nit_exists;
  const existingEmail = checkedIdentity.email === normalizeEmail(form.email) && !!identityCheckQuery.data?.email_exists;
  const invalidEmailDomain =
    checkedIdentity.email === normalizeEmail(form.email) && identityCheckQuery.data?.email_domain_valid === false;

  const selectedIdentityDocument = catalogs.identity_documents.find((item) => optionId(item) === form.identity_document_id);
  const selectedOrganizationType = catalogs.organization_types.find((item) => optionId(item) === form.organization_type_id);
  const selectedAccountingRegime = catalogs.accounting_regimes.find((item) => optionId(item) === form.accounting_regime_id);
  const selectedFiscalRegime = catalogs.fiscal_regimes.find((item) => optionId(item) === form.fiscal_regime_id);

  const registerMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        request_id: form.request_id,
        company_name: form.company_name,
        trade_name: form.trade_name,
        nit: form.nit,
        identity_document_id: form.identity_document_id,
        identity_document_code: optionCode(selectedIdentityDocument),
        identity_document_name: optionName(selectedIdentityDocument),
        verification_digit: form.verification_digit,
        organization_type_id: form.organization_type_id,
        organization_type_code: optionCode(selectedOrganizationType),
        organization_type_name: optionName(selectedOrganizationType),
        accounting_regime_id: form.accounting_regime_id,
        accounting_regime_code: optionCode(selectedAccountingRegime),
        accounting_regime_name: optionName(selectedAccountingRegime),
        fiscal_regime_id: form.fiscal_regime_id,
        fiscal_regime_code: optionCode(selectedFiscalRegime),
        fiscal_regime_name: optionName(selectedFiscalRegime),
        email: normalizeEmail(form.email),
        first_name: form.first_name,
        last_name: form.last_name,
        country_id: form.country_id,
        department_id: form.department_id,
        city_id: form.city_id,
        address: form.address,
        mobile: form.mobile,
        phone: form.phone,
        password: form.password,
        password_confirmation: form.password_confirmation,
        accepted_terms: form.accepted_terms,
        website: honeypot,
      };
      return (await publicApi.post<RegistrationResult>("/public/client-registration/", payload)).data;
    },
    onSuccess: (data) => {
      setResult(data);
      window.scrollTo({ top: 0, behavior: "smooth" });
      toast.success("¡Cuenta creada!", "Tu registro en Nuvvi se completó correctamente.");
    },
    onError: (error) => {
      toast.error("No pudimos completar tu registro", getApiErrorMessage(error, "Revisa tus datos e inténtalo de nuevo."));
    },
  });

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      toast.success("Copiado", `${label} copiado al portapapeles.`);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      toast.error("No se pudo copiar", "Selecciona y copia el texto manualmente.");
    }
  };

  const catalogsReady = catalogs.identity_documents.length > 0 && catalogs.cities.length > 0;

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#F4F9FF] text-[#102F4B]">
      {/* Subtle branded ambient glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[#4F9FF0]/12 blur-3xl" />
        <div className="absolute -right-24 top-32 h-96 w-96 rounded-full bg-[#178C68]/8 blur-3xl" />
      </div>

      {/* Top Navigation */}
      <header className="relative z-10 border-b border-[#D9ECFA] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/logo-favicon-nuvvi.png" alt="Nuvvi" className="h-9 w-9 object-contain" />
            <div>
              <span className="block font-manrope text-base font-extrabold tracking-tight text-[#102F4B]">NUVVI</span>
              <span className="block text-[11px] font-medium text-[#6C8398]">Registro de clientes</span>
            </div>
          </Link>

          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] px-3.5 py-2 text-xs font-bold text-[#246FC1] transition hover:bg-[#E8F0FE]"
          >
            ¿Ya tienes cuenta? <span className="underline">Inicia sesión</span>
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        {result ? (
          <motion.section
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto max-w-2xl overflow-hidden rounded-3xl border border-[#D9ECFA] bg-white shadow-[0_24px_70px_rgba(16,47,75,0.10)]"
          >
            {/* Dynamic Success Header */}
            <div className="bg-gradient-to-br from-[#0C1E33] via-[#1D5FA8] to-[#246FC1] px-6 py-10 text-center text-white sm:px-10">
              <div className="relative mx-auto mb-5 flex h-24 w-24 items-center justify-center">
                <motion.span
                  initial={{ scale: 0.6, opacity: 0.7 }}
                  animate={{ scale: 1.35, opacity: 0 }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
                  className="absolute inset-0 rounded-full bg-[#3DD5A2]/40"
                />
                <motion.div
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 220, damping: 14, delay: 0.1 }}
                  className="relative flex h-20 w-20 items-center justify-center rounded-full bg-[#178C68] shadow-[0_12px_30px_rgba(23,140,104,0.45)] ring-4 ring-white/25"
                >
                  <Check size={42} strokeWidth={3} className="text-white" />
                </motion.div>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#D8F5EB]">
                <Sparkles size={13} /> Registro completado
              </span>
              <h1 className="mt-4 font-manrope text-2xl font-extrabold tracking-tight sm:text-3xl">
                ¡Listo! Tu cuenta ha sido creada
              </h1>
              <p className="mx-auto mt-2.5 max-w-lg text-sm leading-relaxed text-[#D9ECFA]">
                Un administrador del sistema se encargará de revisar tu información y completar la habilitación de tu cuenta.
              </p>
            </div>

            <div className="space-y-6 p-6 sm:p-8">
              {/* Email status banner */}
              <div
                className={
                  result.email_sent
                    ? "flex items-start gap-3 rounded-2xl border border-[#A7E6D1] bg-[#EBFBF5] p-4 text-sm text-[#145943]"
                    : "flex items-start gap-3 rounded-2xl border border-[#F5D6A0] bg-[#FFF8EB] p-4 text-sm text-[#7A4B00]"
                }
              >
                <Mail size={20} className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-bold">
                    {result.email_sent
                      ? `Enviamos tus datos de acceso a ${result.email}`
                      : "Tu cuenta está activa; guarda tus datos de acceso"}
                  </p>
                  <p className="mt-1 text-xs opacity-90">
                    {result.email_sent
                      ? "Revisa tu bandeja de entrada (o correo no deseado). Por seguridad no enviamos tu contraseña en texto plano."
                      : "No pudimos entregar el correo automático en este instante, pero ya puedes iniciar sesión con el correo y contraseña que creaste."}
                  </p>
                </div>
              </div>

              {/* Access details */}
              <div className="rounded-2xl border border-[#D9ECFA] bg-[#F8FCFF] p-5">
                <p className="mb-3 text-[11px] font-extrabold uppercase tracking-wider text-[#246FC1]">
                  Tus datos de acceso
                </p>
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-3 border-b border-[#E5F0FA] pb-2.5">
                    <span className="text-[#6C8398]">Empresa / Titular</span>
                    <span className="text-right font-bold text-[#102F4B]">{result.legal_name}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-b border-[#E5F0FA] pb-2.5">
                    <span className="text-[#6C8398]">{result.identity_document_name || "Documento"}</span>
                    <span className="font-bold text-[#102F4B]">
                      {result.nit}
                      {result.verification_digit ? `-${result.verification_digit}` : ""}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-b border-[#E5F0FA] pb-2.5">
                    <span className="text-[#6C8398]">Correo de acceso</span>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#102F4B]">{result.email}</span>
                      <button
                        type="button"
                        onClick={() => handleCopy("Correo", result.email)}
                        className="rounded-lg p-1.5 text-[#246FC1] transition hover:bg-[#E8F0FE]"
                        aria-label="Copiar correo"
                      >
                        {copiedField === "Correo" ? <Check size={14} /> : <Copy size={14} />}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-b border-[#E5F0FA] pb-2.5">
                    <span className="text-[#6C8398]">Usuario</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#102F4B]">{result.username}</span>
                      <button
                        type="button"
                        onClick={() => handleCopy("Usuario", result.username)}
                        className="rounded-lg p-1.5 text-[#246FC1] transition hover:bg-[#E8F0FE]"
                        aria-label="Copiar usuario"
                      >
                        {copiedField === "Usuario" ? <Check size={14} /> : <Copy size={14} />}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#6C8398]">Contraseña</span>
                    <span className="text-right text-xs font-semibold text-[#526579]">
                      La que definiste en el paso 4
                    </span>
                  </div>
                </div>
              </div>

              {/* Next steps timeline */}
              <div className="space-y-3 rounded-2xl border border-[#EEF6FC] bg-white p-5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6C8398]">¿Qué sigue ahora?</p>
                <div className="flex items-start gap-3">
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#178C68]" />
                  <div>
                    <p className="text-sm font-bold text-[#102F4B]">Cuenta creada en Nuvvi</p>
                    <p className="text-xs text-[#6C8398]">Tu perfil de empresa y usuario titular ya están registrados.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Mail size={18} className="mt-0.5 shrink-0 text-[#246FC1]" />
                  <div>
                    <p className="text-sm font-bold text-[#102F4B]">Confirmación con datos de acceso</p>
                    <p className="text-xs text-[#6C8398]">
                      {result.email_sent
                        ? "Te enviamos un correo con el resumen y el enlace directo para iniciar sesión."
                        : "Guarda tu correo y usuario para iniciar sesión cuando lo necesites."}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Clock size={18} className="mt-0.5 shrink-0 text-[#B97812]" />
                  <div>
                    <p className="text-sm font-bold text-[#102F4B]">Revisión por el administrador</p>
                    <p className="text-xs text-[#6C8398]">
                      Nuestro equipo validará tus datos, asignará tu plan y activará los servicios que necesites.
                    </p>
                  </div>
                </div>
              </div>

              {/* CTAs */}
              <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
                <Button
                  type="button"
                  onClick={() => navigate("/login")}
                  className="h-12 rounded-xl bg-[#246FC1] px-7 text-sm font-bold text-white shadow-[0_10px_26px_rgba(36,111,193,0.28)] hover:bg-[#1B5AA0]"
                >
                  Ir a iniciar sesión <ArrowRight size={16} className="ml-2" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate("/")}
                  className="h-12 rounded-xl border-[#D9ECFA] bg-white px-6 text-sm font-bold text-[#39566F] hover:bg-[#F8FCFF]"
                >
                  Volver al inicio
                </Button>
              </div>
            </div>
          </motion.section>
        ) : (
          <div className="space-y-6">
            {/* Promo / Intro Hero */}
            <motion.section
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col justify-between gap-5 rounded-3xl border border-[#D9ECFA] bg-gradient-to-r from-[#0C1E33] via-[#174C88] to-[#246FC1] p-6 text-white shadow-[0_18px_48px_rgba(16,47,75,0.12)] lg:flex-row lg:items-center lg:p-7"
            >
              <div className="max-w-2xl">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#D9ECFA]">
                  <UserCheck size={13} /> Registro autónomo de clientes
                </span>
                <h1 className="mt-3 font-manrope text-2xl font-extrabold tracking-tight sm:text-3xl">
                  Crea tu cuenta en Nuvvi paso a paso
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-[#D9ECFA]">
                  Completa tu información tributaria, de contacto y acceso en menos de 2 minutos. Al finalizar creamos tu cuenta al instante y te enviamos tus datos de ingreso por correo.
                </p>
              </div>

              <div className="grid shrink-0 gap-2.5 sm:grid-cols-3 lg:grid-cols-1">
                <div className="flex items-center gap-2.5 rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold backdrop-blur-sm">
                  <ShieldCheck size={16} className="shrink-0 text-[#7CE5C2]" />
                  <span>Datos protegidos y validados</span>
                </div>
                <div className="flex items-center gap-2.5 rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold backdrop-blur-sm">
                  <Mail size={16} className="shrink-0 text-[#A8D1FF]" />
                  <span>Correo automático de acceso</span>
                </div>
                <div className="flex items-center gap-2.5 rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold backdrop-blur-sm">
                  <Clock size={16} className="shrink-0 text-[#FFE29A]" />
                  <span>Revisión y acompañamiento</span>
                </div>
              </div>
            </motion.section>

            {/* Hidden honeypot for anti-bot protection */}
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              className="pointer-events-none fixed -left-[9999px] h-0 w-0 opacity-0"
            />

            {catalogsQuery.isLoading ? (
              <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 rounded-3xl border border-[#D9ECFA] bg-white p-10 text-center shadow-sm">
                <Loader2 size={28} className="animate-spin text-[#246FC1]" />
                <p className="text-sm font-bold text-[#102F4B]">Preparando formulario de registro…</p>
                <p className="text-xs text-[#6C8398]">Cargando tipos de documento, regímenes y municipios de Colombia.</p>
              </div>
            ) : catalogsQuery.isError || !catalogsReady ? (
              <div className="flex min-h-[300px] flex-col items-center justify-center gap-4 rounded-3xl border border-[#F5C8C8] bg-white p-10 text-center shadow-sm">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF6F6] text-[#C94455]">
                  <AlertCircle size={24} />
                </div>
                <div>
                  <p className="text-base font-extrabold text-[#102F4B]">No pudimos cargar los catálogos de registro</p>
                  <p className="mt-1 text-sm text-[#6C8398]">
                    Verifica tu conexión e inténtalo de nuevo. Si el problema persiste, contacta a nuestro equipo.
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={() => void catalogsQuery.refetch()}
                  className="h-11 rounded-xl bg-[#246FC1] px-5 font-bold text-white hover:bg-[#1B5AA0]"
                >
                  <RefreshCw size={15} className="mr-2" /> Reintentar
                </Button>
              </div>
            ) : (
              <CreateClientWizardModal
                open
                mode="public"
                environment="sandbox"
                form={form}
                setForm={setForm}
                catalogs={catalogs}
                tenants={[]}
                tenantsLoading={false}
                existingNit={existingNit}
                existingEmail={existingEmail}
                invalidEmailDomain={invalidEmailDomain}
                identityChecking={identityCheckQuery.isFetching}
                providerReady
                submitting={registerMutation.isPending}
                onClose={() => navigate("/")}
                onSubmit={() => registerMutation.mutate()}
              />
            )}
          </div>
        )}
      </main>

      <footer className="relative z-10 mt-6 border-t border-[#D9ECFA] bg-white/80 py-5 text-center text-xs text-[#6C8398]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-5 gap-y-2 px-4">
          <span>© {new Date().getFullYear()} Nuvvi</span>
          <Link to="/terminos-y-condiciones" className="hover:text-[#246FC1] hover:underline">
            Términos y condiciones
          </Link>
          <Link to="/politica-de-tratamiento-de-datos" className="hover:text-[#246FC1] hover:underline">
            Tratamiento de datos
          </Link>
          <Link to="/politica-de-privacidad" className="hover:text-[#246FC1] hover:underline">
            Privacidad
          </Link>
        </div>
      </footer>
    </div>
  );
}
