import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Building2, CheckCircle2, Info, Loader2, Search, UserRound } from "lucide-react";
import apiClient from "@/api/client";
import { Modal } from "@/components/ui/Modal";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/SearchableSelect";
import { inventoryApiError } from "../inventoryValidation";
import { inventoryToast } from "../inventoryToast";
import type { AcquirerLookupResult, CatalogRecord, ContactRow } from "./billingTypes";

const field = "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]";
const primary = "rounded-xl bg-[#246FC1] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50";
const secondary = "rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-xs font-bold text-[#246FC1] disabled:opacity-40";
const invalidField = "border-[#E3A6AE] focus-visible:outline-[#C94455]";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^3\d{9}$/;
const POSTAL_RE = /^\d{6}$/;
const TAX_LEVEL_RE = /^[1-9]\d?$/;
const DOMAIN_SUGGESTIONS = ["gmail.com", "outlook.com", "empresa.com"];

function calculateDv(value: string) {
  const digits = value.replace(/\D/g, "");
  if (!digits || digits.length > 15) return "";
  const weights = [71, 67, 59, 53, 47, 43, 41, 37, 29, 23, 19, 17, 13, 7, 3];
  const padded = digits.padStart(15, "0");
  const total = padded.split("").reduce((sum, digit, index) => sum + Number(digit) * weights[index], 0);
  const remainder = total % 11;
  return String(remainder === 0 || remainder === 1 ? remainder : 11 - remainder);
}

function normalizePhone(value: string) {
  let digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("57") && digits.length > 10) digits = digits.slice(2);
  return digits.slice(0, 10);
}

function catalogValue(item?: CatalogRecord) {
  return String(item?.id ?? item?.code ?? "");
}

function identityLabel(item: CatalogRecord) {
  return String(item.document_name || item.name || item.code || "");
}

function organizationValue(item: CatalogRecord) {
  return String(item.code ?? item.id ?? "");
}

function optionLabel(item: CatalogRecord) {
  return String(item.description || item.name || item.document_name || item.code || "");
}

function countryLabel(item: CatalogRecord) {
  return String(item.name || item.country_name || (item as any).name_country || item.description || (item as any).country || item.code || "");
}

function departmentLabel(item: CatalogRecord) {
  return String((item as any).name_department || item.name || item.description || item.code || "");
}

function cityLabel(item: CatalogRecord) {
  return String(item.name_city || item.name || item.city_code || item.id || "");
}

function cityDepartment(item?: CatalogRecord) {
  return String(item?.department?.id ?? (item as any)?.department_id ?? "");
}

const TAX_LEVEL_OPTIONS: SearchableSelectOption[] = [
  { value: "5", label: "R-99-PN · No aplica / Otros", sublabel: "Por defecto para personas naturales o sin responsabilidad especial", keywords: "5 r-99-pn no aplica otros" },
  { value: "1", label: "O-13 · Gran contribuyente", keywords: "1 o-13 gran contribuyente" },
  { value: "2", label: "O-15 · Autorretenedor", keywords: "2 o-15 autorretenedor" },
  { value: "3", label: "O-23 · Agente de retención IVA", keywords: "3 o-23 agente retencion iva" },
  { value: "4", label: "O-47 · Régimen simple de tributación", keywords: "4 o-47 regimen simple" },
];

function FieldInfo({ id, text }: { id: string; text: string }) {
  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        aria-label="Más información sobre este campo"
        aria-describedby={id}
        className="rounded-full p-0.5 text-[#6C8398] transition-colors hover:text-[#246FC1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]"
      >
        <Info size={13} />
      </button>
      <span
        id={id}
        role="tooltip"
        className="pointer-events-none absolute left-0 top-full z-[120] mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-xl bg-[#102F4B] px-3 py-2 text-[11px] font-normal leading-snug text-white opacity-0 shadow-[0_10px_28px_rgba(16,47,75,0.28)] transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
      >
        {text}
      </span>
    </span>
  );
}

export function ClientModal({
  open,
  companyId,
  contact,
  onClose,
  onSelect,
}: {
  open: boolean;
  companyId: string;
  contact?: ContactRow | null;
  onClose: () => void;
  onSelect: (contact: ContactRow) => void;
}) {
  const queryClient = useQueryClient();
  const editing = Boolean(contact);
  const [identityId, setIdentityId] = useState(contact?.identity_document_id || "");
  const [dni, setDni] = useState(contact?.dni || "");
  const [companyName, setCompanyName] = useState((contact?.company_name || "").toUpperCase());
  const [email, setEmail] = useState(contact?.email || "");
  const [emailFocused, setEmailFocused] = useState(false);
  const [typeOrganization, setTypeOrganization] = useState(String(contact?.type_organization_id || 2));
  const [taxRegime, setTaxRegime] = useState(contact?.tax_regime_id || "2");
  const [taxLevel, setTaxLevel] = useState(contact?.tax_level_id || "5");
  const [country, setCountry] = useState(contact?.country_id || "45");
  const [department, setDepartment] = useState(contact?.department_id || "");
  const [city, setCity] = useState(contact?.city_id || "");
  const [address, setAddress] = useState((contact?.address || "").toUpperCase());
  const [mobile, setMobile] = useState(normalizePhone(contact?.mobile || ""));
  const [postalCode, setPostalCode] = useState(contact?.postal_code || "000000");
  const [lookup, setLookup] = useState<AcquirerLookupResult | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [fiscalOpen, setFiscalOpen] = useState(false);
  const [addressOpen, setAddressOpen] = useState(false);

  const catalogsQuery = useQuery({
    queryKey: ["billing-catalogs", companyId],
    enabled: open && Boolean(companyId),
    retry: false,
    staleTime: 5 * 60_000,
    queryFn: async () => (await apiClient.get<Record<string, CatalogRecord[]>>("/portal/catalogs/", { params: { company_id: companyId } })).data,
  });
  const catalogs = catalogsQuery.data || {};
  const identityOptions = useMemo(() => catalogs.identity_documents || [], [catalogs.identity_documents]);
  const organizationOptions = useMemo(() => catalogs.organization_types || [], [catalogs.organization_types]);
  const accountingRegimeOptions = useMemo(() => catalogs.accounting_regimes || [], [catalogs.accounting_regimes]);
  const fiscalOptions = useMemo(() => catalogs.fiscal_regimes || [], [catalogs.fiscal_regimes]);
  const countryOptions = useMemo(() => catalogs.countries || [], [catalogs.countries]);
  const departmentOptions = useMemo(() => catalogs.departments || [], [catalogs.departments]);
  const colombiaId = useMemo(() => {
    const found = (catalogs.countries || []).find((item) => String(item.code || "").toUpperCase() === "CO");
    return found ? catalogValue(found) : "45";
  }, [catalogs.countries]);

  const cityOptions = useMemo(
    () => (catalogs.cities || []).filter((item) => department && cityDepartment(item) === department),
    [catalogs.cities, department]
  );

  const identitySelectOptions = useMemo<SearchableSelectOption[]>(
    () =>
      identityOptions.map((item) => ({
        value: catalogValue(item),
        label: identityLabel(item),
        keywords: `${item.code ?? ""} ${item.abbreviation ?? ""}`.trim(),
      })),
    [identityOptions]
  );
  const organizationSelectOptions = useMemo<SearchableSelectOption[]>(
    () => organizationOptions.map((item) => ({ value: organizationValue(item), label: optionLabel(item), keywords: String(item.code ?? "") })),
    [organizationOptions]
  );
  const regimeSelectOptions = useMemo<SearchableSelectOption[]>(() => {
    if (accountingRegimeOptions.length) {
      return accountingRegimeOptions.map((item) => ({
        value: catalogValue(item),
        label: optionLabel(item),
        keywords: String(item.code ?? ""),
      }));
    }
    return [
      { value: "2", label: "No responsable de IVA", keywords: "2 49 no responsable iva" },
      { value: "1", label: "Responsable de IVA", keywords: "1 48 responsable iva" },
    ];
  }, [accountingRegimeOptions]);
  const taxLevelSelectOptions = useMemo<SearchableSelectOption[]>(() => {
    const base = TAX_LEVEL_OPTIONS.some((item) => item.value === taxLevel)
      ? TAX_LEVEL_OPTIONS
      : [...TAX_LEVEL_OPTIONS, { value: taxLevel, label: `Código ${taxLevel}` }];
    if (!fiscalOptions.length) return base;
    return fiscalOptions.map((item) => {
      const value = catalogValue(item);
      const known = TAX_LEVEL_OPTIONS.find((opt) => opt.value === value);
      return {
        value,
        label: known ? known.label : optionLabel(item),
        sublabel: known?.sublabel,
        keywords: `${known?.keywords || ""} ${item.code ?? ""} ${optionLabel(item)}`.trim(),
      };
    });
  }, [fiscalOptions, taxLevel]);
  const countrySelectOptions = useMemo<SearchableSelectOption[]>(
    () => countryOptions.map((item) => ({ value: catalogValue(item), label: countryLabel(item), keywords: String(item.code ?? "") })),
    [countryOptions]
  );
  const departmentSelectOptions = useMemo<SearchableSelectOption[]>(
    () => departmentOptions.map((item) => ({ value: catalogValue(item), label: departmentLabel(item), keywords: String(item.code ?? "") })),
    [departmentOptions]
  );
  const citySelectOptions = useMemo<SearchableSelectOption[]>(
    () =>
      cityOptions.map((item) => ({
        value: catalogValue(item),
        label: cityLabel(item),
        sublabel: item.city_code ? `Código ${item.city_code}` : undefined,
        keywords: String(item.city_code ?? ""),
      })),
    [cityOptions]
  );

  useEffect(() => {
    if (!countryOptions.length) return;
    const exists = countryOptions.some((item) => catalogValue(item) === country);
    if (exists) return;
    const colombia = countryOptions.find((item) => String(item.code || "").toUpperCase() === "CO" || /colombia/i.test(countryLabel(item)));
    setCountry(catalogValue(colombia || countryOptions[0]));
    setDepartment("");
    setCity("");
  }, [countryOptions, country]);

  useEffect(() => {
    if (department || !city) return;
    const selected = (catalogs.cities || []).find((item) => catalogValue(item) === city);
    if (selected) setDepartment(cityDepartment(selected));
  }, [catalogs.cities, city, department]);

  const selectedIdentity = identityOptions.find((item) => catalogValue(item) === identityId);
  const dianCode = String(selectedIdentity?.code || contact?.identity_document_code || "");
  const numericDocument = ["11", "12", "13", "21", "22", "31"].includes(dianCode);
  const needsDv = ["13", "31"].includes(dianCode) || ["NIT", "CC"].some((value) => String(selectedIdentity?.abbreviation || "").toUpperCase().includes(value));

  const normalizedEmail = email.trim().toLowerCase();
  const emailValid = EMAIL_RE.test(normalizedEmail);
  const phoneValid = mobile === "" || PHONE_RE.test(mobile);
  const postalValid = postalCode === "" || (country === colombiaId ? POSTAL_RE.test(postalCode) : /^\d{1,6}$/.test(postalCode));
  const taxLevelValid = TAX_LEVEL_RE.test(taxLevel.trim());
  const emailDomainQuery = email.includes("@") ? email.split("@")[1].toLowerCase() : "";
  const domainMatches = DOMAIN_SUGGESTIONS.filter((domain) => !emailDomainQuery || domain.startsWith(emailDomainQuery));
  const emailSuggestions = emailFocused && email.includes("@") && !emailValid ? (domainMatches.length ? domainMatches : DOMAIN_SUGGESTIONS) : [];

  const applyEmailDomain = (domain: string) => {
    const [local] = email.split("@");
    setEmail(`${local || "nombre"}@${domain}`);
  };

  const save = useMutation({
    retry: false,
    mutationFn: async () => {
      if (!identityId || !dni.trim() || !companyName.trim() || !email.trim()) {
        throw new Error("Completa tipo de identificación, número, nombre y correo.");
      }
      if (!emailValid) throw new Error("Ingresa un correo electrónico válido.");
      if (!phoneValid) throw new Error("El teléfono debe tener 10 dígitos y empezar por 3.");
      if (!postalValid) throw new Error("El código postal debe tener 6 dígitos numéricos.");
      if (!taxLevelValid) throw new Error("El nivel tributario debe ser un número entero entre 1 y 99.");
      if (country === colombiaId && !city) {
        throw new Error("Selecciona el municipio del cliente.");
      }
      const selectedCity = cityOptions.find((item) => catalogValue(item) === city);
      const selectedDepartment = departmentOptions.find((item) => catalogValue(item) === department);
      const payload = {
        identity_document_id: identityId,
        identity_document_code: dianCode,
        identity_document_name: String(selectedIdentity?.document_name || selectedIdentity?.name || contact?.identity_document_name || ""),
        dni: dni.trim(),
        verification_digit: needsDv ? calculateDv(dni) : "",
        company_name: companyName.trim().toUpperCase(),
        email: normalizedEmail,
        type_organization_id: Number(typeOrganization),
        tax_regime_id: taxRegime,
        tax_regime_name: String(
          accountingRegimeOptions.find((item) => catalogValue(item) === taxRegime)?.description ||
            accountingRegimeOptions.find((item) => catalogValue(item) === taxRegime)?.name ||
            contact?.tax_regime_name ||
            ""
        ),
        tax_level_id: taxLevel.trim(),
        tax_level_name: String(
          fiscalOptions.find((item) => catalogValue(item) === taxLevel.trim())?.description ||
            fiscalOptions.find((item) => catalogValue(item) === taxLevel.trim())?.name ||
            TAX_LEVEL_OPTIONS.find((item) => item.value === taxLevel.trim())?.label ||
            contact?.tax_level_name ||
            ""
        ),
        country_id: country,
        department_id: department || cityDepartment(selectedCity),
        department_name: String(selectedCity?.department?.name_department || (selectedDepartment ? departmentLabel(selectedDepartment) : contact?.department_name || "")),
        city_id: city,
        city_name: String(selectedCity ? cityLabel(selectedCity) : contact?.city_name || ""),
        address: address.trim().toUpperCase(),
        mobile: mobile.trim(),
        postal_code: postalCode || "000000",
      };
      if (editing && contact) {
        return (await apiClient.patch<ContactRow>(`/portal/contacts/${contact.id}/`, payload, { params: { company_id: companyId } })).data;
      }
      return (await apiClient.post<ContactRow>("/portal/contacts/", payload, { params: { company_id: companyId } })).data;
    },
    onSuccess: async (saved) => {
      inventoryToast.success(editing ? "Cliente actualizado" : "Cliente creado", saved.company_name);
      await queryClient.invalidateQueries({ queryKey: ["billing-contacts", companyId] });
      onSelect(saved);
      onClose();
    },
    onError: (error: any) => {
      const detail = !error?.response && error?.message ? error.message : inventoryApiError(error?.response?.data) || "No se pudo guardar el cliente.";
      if (detail.toLowerCase().includes("municipio") || detail.toLowerCase().includes("dirección") || detail.toLowerCase().includes("postal")) setAddressOpen(true);
      if (detail.toLowerCase().includes("régimen") || detail.toLowerCase().includes("fiscal") || detail.toLowerCase().includes("tributario")) setFiscalOpen(true);
      setMessage(detail);
      inventoryToast.error("No se pudo guardar el cliente", detail);
    },
  });

  const consult = async () => {
    setMessage("");
    setLookup(null);
    if (!identityId || !dni.trim()) {
      setMessage("Selecciona el tipo de identificación e ingresa el número.");
      return;
    }
    setLookupLoading(true);
    try {
      const local = await apiClient.get<{ results: ContactRow[] }>("/portal/contacts/", {
        params: { company_id: companyId, search: dni.trim(), contact_type: "customer", page_size: 100 },
      });
      const exact = local.data.results.find((item) => item.dni === dni.trim());
      if (exact) {
        inventoryToast.info("Cliente existente seleccionado", exact.company_name);
        onSelect(exact);
        onClose();
        return;
      }
    } catch {
      // Si la búsqueda local falla, la consulta externa sigue disponible.
    }
    try {
      const response = await apiClient.get<AcquirerLookupResult>("/invoicing/acquirer/", {
        params: { company_id: companyId, identity_document_id: identityId, identification_number: dni.trim() },
      });
      setLookup(response.data);
      if (["found", "partial"].includes(response.data.status)) applyLookup(response.data);
      else if (["invalid", "mismatch", "rate_limited"].includes(response.data.status)) setMessage(response.data.message);
    } catch (error: any) {
      const detail = inventoryApiError(error?.response?.data) || "No se pudo consultar la DIAN. Puedes continuar manualmente.";
      setMessage(detail);
    } finally {
      setLookupLoading(false);
    }
  };

  const applyLookup = (result: AcquirerLookupResult) => {
    const data = result.data;
    const warnings: string[] = [];
    const setIfEmpty = (current: string, incoming: string | undefined, label: string, setter: (value: string) => void) => {
      if (!incoming) return;
      if (!current.trim()) setter(incoming);
      else if (current.trim().toLowerCase() !== incoming.trim().toLowerCase()) warnings.push(`${label}: la DIAN devolvió un valor distinto y se conservó el tuyo.`);
    };
    setIfEmpty(companyName, data.company_name?.toUpperCase(), "Nombre", setCompanyName);
    setIfEmpty(email, data.email?.toLowerCase(), "Correo", setEmail);
    if (data.country_id) setCountry(data.country_id);
    if (data.city_id) {
      const selectedCity = (catalogs.cities || []).find((item) => catalogValue(item) === String(data.city_id));
      if (selectedCity) {
        setCity(catalogValue(selectedCity));
        setDepartment(cityDepartment(selectedCity));
      }
    }
    if (data.address) setAddress((current) => current || String(data.address).toUpperCase());
    if (data.mobile) setMobile((current) => current || normalizePhone(data.mobile || ""));
    if (warnings.length) setMessage(warnings.join(" "));
  };

  const selectedLookupOk = lookup && ["found", "partial"].includes(lookup.status);
  const selectedLookupUnavailable = lookup && ["sandbox_unavailable", "not_configured", "not_found", "timeout", "upstream_error", "unavailable"].includes(lookup.status);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? "Editar cliente" : "Nuevo cliente"}
      description="Registra el adquiriente sin salir de la factura."
      size="lg"
      busy={save.isPending}
      footer={
        <>
          <button type="button" className={secondary} disabled={save.isPending} onClick={onClose}>Cancelar</button>
          <button type="submit" form="client-form" className={primary} disabled={save.isPending || catalogsQuery.isError}>
            {save.isPending ? "Guardando…" : editing ? "Guardar cambios" : "Guardar y seleccionar"}
          </button>
        </>
      }
    >
      <form id="client-form" noValidate className="space-y-5" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
        {catalogsQuery.isError && (
          <p role="alert" className="rounded-xl border border-[#E3A6AE] bg-[#FFF6F7] p-3 text-xs text-[#9B2C3F]">
            No se pudieron cargar los catálogos fiscales. Verifica la conexión antes de crear clientes.
          </p>
        )}

        <section className="space-y-3 rounded-2xl border border-[#D9ECFA] p-4">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#E8F0FE] text-[#246FC1]"><UserRound size={17} /></span>
            <div>
              <h3 className="text-sm font-extrabold text-[#102F4B]">Identificación</h3>
              <p className="text-xs text-[#526E85]">Busca en NUVVI y, si no existe, consulta la DIAN.</p>
            </div>
          </div>
          <div className="grid items-start gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <span className="block text-xs font-semibold text-[#39566F]">Tipo de documento *</span>
              <SearchableSelect
                options={identitySelectOptions}
                value={identityId}
                onChange={setIdentityId}
                placeholder="Selecciona"
                searchPlaceholder="Buscar tipo de documento…"
                ariaLabel="Tipo de documento"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="client-dni" className="block text-xs font-semibold text-[#39566F]">Número de identificación *</label>
              <div className="flex gap-2">
                <input
                  id="client-dni"
                  className={`${field} min-w-0 flex-1`}
                  value={dni}
                  onChange={(event) => setDni(event.target.value.replace(numericDocument ? /\D/g : /\s/g, "").toUpperCase())}
                  required
                  maxLength={30}
                  placeholder="Sin guiones ni DV"
                  autoComplete="off"
                />
                <button
                  type="button"
                  className={`${secondary} inline-flex h-10 shrink-0 items-center gap-1.5`}
                  onClick={consult}
                  disabled={lookupLoading || !identityId || !dni.trim()}
                >
                  {lookupLoading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Consultar
                </button>
              </div>
            </div>
          </div>
          {needsDv && dni && <p className="text-[11px] text-[#6C8398]">DV calculado: <b>{calculateDv(dni) || "—"}</b></p>}
          {selectedLookupOk && (
            <p className="flex items-center gap-2 rounded-xl bg-[#D8F5EB] p-3 text-xs font-semibold text-[#178C68]">
              <CheckCircle2 size={15} /> {lookup?.status === "found" ? "Información encontrada mediante DIAN." : "Información parcial encontrada."} Revisa y completa los datos.
            </p>
          )}
          {selectedLookupUnavailable && (
            <p className="flex items-center gap-2 rounded-xl bg-[#FFF4E0] p-3 text-xs font-semibold text-[#8A5A12]">
              <AlertCircle size={15} /> {lookup?.message}
            </p>
          )}
        </section>

        <section className="space-y-3 rounded-2xl border border-[#D9ECFA] p-4">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#E8F0FE] text-[#246FC1]"><Building2 size={17} /></span>
            <h3 className="text-sm font-extrabold text-[#102F4B]">Datos principales</h3>
          </div>
          <div className="space-y-1">
            <label htmlFor="client-name" className="block text-xs font-semibold text-[#39566F]">Nombre o razón social *</label>
            <input
              id="client-name"
              className={field}
              value={companyName}
              onChange={(event) => setCompanyName(event.target.value.toUpperCase())}
              required
              maxLength={255}
              autoComplete="organization"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="client-email" className="block text-xs font-semibold text-[#39566F]">Correo electrónico *</label>
            <div className="relative">
              <input
                id="client-email"
                className={`${field} pr-10 ${email && !emailValid ? invalidField : ""}`}
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                onFocus={() => setEmailFocused(true)}
                onBlur={() => {
                  setEmailFocused(false);
                  setEmail((current) => current.trim().toLowerCase());
                }}
                required
                maxLength={255}
                autoComplete="email"
                inputMode="email"
                aria-invalid={Boolean(email && !emailValid)}
                aria-describedby="client-email-status"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
                {email && (emailValid ? <CheckCircle2 size={16} className="text-[#178C68]" /> : <AlertCircle size={16} className="text-[#C94455]" />)}
              </span>
            </div>
            {email && !emailValid && (
              <p id="client-email-status" role="alert" className="text-[11px] font-medium text-[#C94455]">
                Ingresa un correo válido, por ejemplo nombre@empresa.com.
              </p>
            )}
            {emailValid && (
              <p id="client-email-status" className="flex items-center gap-1 text-[11px] font-medium text-[#178C68]">
                <CheckCircle2 size={12} /> Correo válido
              </p>
            )}
            {emailSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-[#6C8398]">Sugerencias</span>
                {emailSuggestions.map((domain) => (
                  <button
                    key={domain}
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => applyEmailDomain(domain)}
                    className="rounded-lg border border-[#D9ECFA] bg-[#F8FCFF] px-2 py-1 text-[11px] font-semibold text-[#246FC1] transition-colors hover:bg-[#E8F0FE]"
                  >
                    @{domain}
                  </button>
                ))}
              </div>
            )}
          </div>
          <p className="text-[11px] text-[#6C8398]">Para compradores sin correo, la representación gráfica impresa se definirá en una fase posterior; no se inventan direcciones.</p>
        </section>

        <details open={fiscalOpen} onToggle={(event) => setFiscalOpen((event.target as HTMLDetailsElement).open)} className="rounded-2xl border border-[#D9ECFA] p-4">
          <summary className="cursor-pointer text-sm font-extrabold text-[#102F4B]">Información fiscal adicional</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <span className="block text-xs font-semibold text-[#39566F]">Tipo de organización</span>
              <SearchableSelect
                options={organizationSelectOptions}
                value={typeOrganization}
                onChange={setTypeOrganization}
                searchable={false}
                placeholder="Selecciona"
                ariaLabel="Tipo de organización"
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[#39566F]">Régimen tributario (IVA)</span>
                <FieldInfo
                  id="client-tax-regime-help"
                  text="Indica si el cliente es Responsable de IVA (código 48) o No responsable de IVA (código 49). Lo verificas en su RUT o según su actividad económica."
                />
              </div>
              <SearchableSelect
                options={regimeSelectOptions}
                value={taxRegime}
                onChange={setTaxRegime}
                searchable={false}
                placeholder="Selecciona"
                ariaLabel="Régimen tributario (IVA)"
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                <label htmlFor="client-tax-level" className="text-xs font-semibold text-[#39566F]">Responsabilidad fiscal (RUT)</label>
                <FieldInfo
                  id="client-tax-level-help"
                  text="Responsabilidad del cliente ante la DIAN. La encuentras en la casilla 53 («Responsabilidades, calidades y atributos») de su RUT. Si no tiene responsabilidades especiales, deja «R-99-PN · No aplica»."
                />
              </div>
              <SearchableSelect
                id="client-tax-level"
                options={taxLevelSelectOptions}
                value={taxLevel}
                onChange={setTaxLevel}
                searchable={false}
                placeholder="Selecciona la responsabilidad fiscal"
                ariaLabel="Responsabilidad fiscal (RUT)"
              />
            </div>
          </div>
        </details>

        <details open={addressOpen} onToggle={(event) => setAddressOpen((event.target as HTMLDetailsElement).open)} className="rounded-2xl border border-[#D9ECFA] p-4">
          <summary className="cursor-pointer text-sm font-extrabold text-[#102F4B]">Dirección y contacto</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <span className="block text-xs font-semibold text-[#39566F]">País</span>
              <SearchableSelect
                options={countrySelectOptions}
                value={country}
                onChange={(value) => {
                  setCountry(value);
                  setDepartment("");
                  setCity("");
                }}
                placeholder="Selecciona"
                searchPlaceholder="Buscar país…"
                ariaLabel="País"
              />
            </div>
            <div className="space-y-1">
              <span className="block text-xs font-semibold text-[#39566F]">Departamento</span>
              <SearchableSelect
                options={departmentSelectOptions}
                value={department}
                onChange={(value) => {
                  setDepartment(value);
                  setCity("");
                }}
                placeholder="Selecciona"
                searchPlaceholder="Buscar departamento…"
                clearable
                ariaLabel="Departamento"
              />
            </div>
            <div className="space-y-1">
              <span className="block text-xs font-semibold text-[#39566F]">Municipio {country === colombiaId && "*"}</span>
              <SearchableSelect
                options={citySelectOptions}
                value={city}
                onChange={(value) => {
                  setCity(value);
                  const selected = cityOptions.find((item) => catalogValue(item) === value);
                  if (selected) setDepartment(cityDepartment(selected));
                }}
                placeholder={department ? "Selecciona" : "Selecciona departamento primero"}
                searchPlaceholder="Buscar municipio…"
                disabled={!department}
                clearable
                ariaLabel="Municipio"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="client-postal" className="block text-xs font-semibold text-[#39566F]">Código postal</label>
              <input
                id="client-postal"
                className={`${field} ${!postalValid ? invalidField : ""}`}
                value={postalCode}
                onChange={(event) => setPostalCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                maxLength={6}
                autoComplete="postal-code"
                aria-invalid={!postalValid}
              />
              {!postalValid && <p role="alert" className="text-[11px] font-medium text-[#C94455]">El código postal debe tener 6 dígitos numéricos.</p>}
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label htmlFor="client-address" className="block text-xs font-semibold text-[#39566F]">Dirección</label>
              <input
                id="client-address"
                className={field}
                value={address}
                onChange={(event) => setAddress(event.target.value.toUpperCase())}
                maxLength={255}
                autoComplete="street-address"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="client-mobile" className="block text-xs font-semibold text-[#39566F]">Teléfono</label>
              <input
                id="client-mobile"
                className={`${field} ${!phoneValid ? invalidField : ""}`}
                value={mobile}
                onChange={(event) => setMobile(normalizePhone(event.target.value))}
                inputMode="tel"
                maxLength={10}
                autoComplete="tel"
                aria-invalid={!phoneValid}
              />
              {!phoneValid && <p role="alert" className="text-[11px] font-medium text-[#C94455]">Debe tener 10 dígitos y empezar por 3.</p>}
            </div>
          </div>
        </details>

        {message && <p role="alert" className="rounded-xl border border-[#E3A6AE] bg-[#FFF6F7] p-3 text-xs text-[#9B2C3F]">{message}</p>}
      </form>
    </Modal>
  );
}
