import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Building2, CheckCircle2, Loader2, Search, UserRound } from "lucide-react";
import apiClient from "@/api/client";
import { Modal } from "@/components/ui/Modal";
import { inventoryApiError } from "../inventoryValidation";
import { inventoryToast } from "../inventoryToast";
import type { AcquirerLookupResult, CatalogRecord, ContactRow } from "./billingTypes";

const field = "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#246FC1]";
const primary = "rounded-xl bg-[#246FC1] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1F5FA8] disabled:opacity-50";
const secondary = "rounded-xl border border-[#D9ECFA] bg-white px-3 py-2 text-xs font-bold text-[#246FC1] disabled:opacity-40";

function calculateDv(value: string) {
  const digits = value.replace(/\D/g, "");
  if (!digits || digits.length > 15) return "";
  const weights = [71, 67, 59, 53, 47, 43, 41, 37, 29, 23, 19, 17, 13, 7, 3];
  const padded = digits.padStart(15, "0");
  const total = padded.split("").reduce((sum, digit, index) => sum + Number(digit) * weights[index], 0);
  const remainder = total % 11;
  return String(remainder === 0 || remainder === 1 ? remainder : 11 - remainder);
}

function catalogValue(item?: CatalogRecord) {
  return String(item?.id ?? item?.code ?? "");
}

function cityLabel(item: CatalogRecord) {
  return String(item.name_city || item.name || item.city_code || item.id || "");
}

function cityDepartment(item?: CatalogRecord) {
  return String(item?.department?.id ?? (item as any)?.department_id ?? "");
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
  const [companyName, setCompanyName] = useState(contact?.company_name || "");
  const [email, setEmail] = useState(contact?.email || "");
  const [typeOrganization, setTypeOrganization] = useState(String(contact?.type_organization_id || 2));
  const [taxRegime, setTaxRegime] = useState(contact?.tax_regime_id || "2");
  const [taxLevel, setTaxLevel] = useState(contact?.tax_level_id || "5");
  const [country, setCountry] = useState(contact?.country_id || "45");
  const [department, setDepartment] = useState(contact?.department_id || "");
  const [city, setCity] = useState(contact?.city_id || "");
  const [address, setAddress] = useState(contact?.address || "");
  const [mobile, setMobile] = useState(contact?.mobile || "");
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
  const identityOptions = catalogs.identity_documents || [];
  const organizationOptions = catalogs.organization_types || [];
  const fiscalOptions = catalogs.fiscal_regimes || [];
  const countryOptions = catalogs.countries || [];
  const cityOptions = useMemo(
    () => (catalogs.cities || []).filter((item) => !department || cityDepartment(item) === department),
    [catalogs.cities, department]
  );
  const selectedIdentity = identityOptions.find((item) => catalogValue(item) === identityId);
  const dianCode = String(selectedIdentity?.code || contact?.identity_document_code || "");
  const numericDocument = ["11", "12", "13", "21", "22", "31"].includes(dianCode);
  const needsDv = ["13", "31"].includes(dianCode) || ["NIT", "CC"].some((value) => String(selectedIdentity?.abbreviation || "").toUpperCase().includes(value));

  const save = useMutation({
    retry: false,
    mutationFn: async () => {
      if (!identityId || !dni.trim() || !companyName.trim() || !email.trim()) {
        throw new Error("Completa tipo de identificación, número, nombre y correo.");
      }
      if (country === "45" && !city) {
        throw new Error("Selecciona el municipio del cliente.");
      }
      const selectedCity = cityOptions.find((item) => catalogValue(item) === city);
      const payload = {
        identity_document_id: identityId,
        identity_document_code: dianCode,
        identity_document_name: String(selectedIdentity?.document_name || selectedIdentity?.name || contact?.identity_document_name || ""),
        dni: dni.trim(),
        verification_digit: needsDv ? calculateDv(dni) : "",
        company_name: companyName.trim(),
        email: email.trim(),
        type_organization_id: Number(typeOrganization),
        tax_regime_id: taxRegime,
        tax_regime_name: String(fiscalOptions.find((item) => catalogValue(item) === taxRegime)?.description || contact?.tax_regime_name || ""),
        tax_level_id: taxLevel,
        country_id: country,
        department_id: department || cityDepartment(selectedCity),
        department_name: String(selectedCity?.department?.name_department || contact?.department_name || ""),
        city_id: city,
        city_name: String(selectedCity ? cityLabel(selectedCity) : contact?.city_name || ""),
        address,
        mobile,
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
      const detail = error?.message?.startsWith("Completa") || error?.message?.startsWith("Selecciona el municipio") ? error.message : inventoryApiError(error?.response?.data) || "No se pudo guardar el cliente.";
      if (detail.toLowerCase().includes("municipio") || detail.toLowerCase().includes("dirección") || detail.toLowerCase().includes("postal")) setAddressOpen(true);
      if (detail.toLowerCase().includes("régimen") || detail.toLowerCase().includes("fiscal")) setFiscalOpen(true);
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
      else if (current.trim() !== incoming) warnings.push(`${label}: la DIAN devolvió un valor distinto y se conservó el tuyo.`);
    };
    setIfEmpty(companyName, data.company_name, "Nombre", setCompanyName);
    setIfEmpty(email, data.email, "Correo", setEmail);
    if (data.country_id) setCountry(data.country_id);
    if (data.city_id) {
      const selectedCity = (catalogs.cities || []).find((item) => catalogValue(item) === String(data.city_id));
      if (selectedCity) {
        setCity(catalogValue(selectedCity));
        setDepartment(cityDepartment(selectedCity));
      }
    }
    if (data.address) setAddress((current) => current || data.address || "");
    if (data.mobile) setMobile((current) => current || data.mobile || "");
    if (warnings.length) setMessage(warnings.join(" "));
  };

  const depOptions = catalogs.departments || [];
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
      <form id="client-form" className="space-y-5" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
        {catalogsQuery.isError && (
          <p role="alert" className="rounded-xl border border-[#E3A6AE] bg-[#FFF6F7] p-3 text-xs text-[#9B2C3F]">
            No se pudieron cargar los catálogos fiscales. Verifica la conexión MATIAS antes de crear clientes.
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
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold text-[#39566F]">Tipo de documento *
              <select className={field} value={identityId} onChange={(event) => setIdentityId(event.target.value)} required>
                <option value="">Selecciona</option>
                {identityOptions.map((item) => <option key={catalogValue(item)} value={catalogValue(item)}>{String(item.document_name || item.name || item.code)}</option>)}
              </select>
            </label>
            <div className="space-y-1">
              <span className="text-xs font-semibold text-[#39566F]">Número de identificación *</span>
              <div className="flex gap-2">
                <input
                  className={field}
                  value={dni}
                  onChange={(event) => setDni(event.target.value.replace(numericDocument ? /\D/g : /\s/g, "").toUpperCase())}
                  required
                  placeholder="Sin guiones ni DV"
                />
                <button type="button" className={`${secondary} shrink-0`} onClick={consult} disabled={lookupLoading || !identityId || !dni.trim()}>
                  {lookupLoading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Consultar
                </button>
              </div>
              {needsDv && dni && <p className="text-[11px] text-[#6C8398]">DV calculado: <b>{calculateDv(dni) || "—"}</b></p>}
            </div>
          </div>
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
          <label className="space-y-1 text-xs font-semibold text-[#39566F]">Nombre o razón social *
            <input className={field} value={companyName} onChange={(event) => setCompanyName(event.target.value)} required maxLength={255} />
          </label>
          <label className="space-y-1 text-xs font-semibold text-[#39566F]">Correo electrónico *
            <input className={field} type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={255} />
          </label>
          <p className="text-[11px] text-[#6C8398]">Para compradores sin correo, la representación gráfica impresa se definirá en una fase posterior; no se inventan direcciones.</p>
        </section>

        <details open={fiscalOpen} onToggle={(event) => setFiscalOpen((event.target as HTMLDetailsElement).open)} className="rounded-2xl border border-[#D9ECFA] p-4">
          <summary className="cursor-pointer text-sm font-extrabold text-[#102F4B]">Información fiscal adicional</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold text-[#39566F]">Tipo de organización
              <select className={field} value={typeOrganization} onChange={(event) => setTypeOrganization(event.target.value)}>
                {organizationOptions.map((item) => <option key={catalogValue(item)} value={String(item.code ?? item.id)}>{String(item.description || item.name)}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold text-[#39566F]">Responsabilidad fiscal
              <select className={field} value={taxRegime} onChange={(event) => setTaxRegime(event.target.value)}>
                {fiscalOptions.map((item) => <option key={catalogValue(item)} value={catalogValue(item)}>{String(item.description || item.name)}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold text-[#39566F]">Nivel tributario
              <input className={field} value={taxLevel} onChange={(event) => setTaxLevel(event.target.value)} maxLength={50} />
            </label>
          </div>
        </details>

        <details open={addressOpen} onToggle={(event) => setAddressOpen((event.target as HTMLDetailsElement).open)} className="rounded-2xl border border-[#D9ECFA] p-4">
          <summary className="cursor-pointer text-sm font-extrabold text-[#102F4B]">Dirección y contacto</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold text-[#39566F]">País
              <select className={field} value={country} onChange={(event) => { setCountry(event.target.value); setDepartment(""); setCity(""); }}>
                {countryOptions.map((item) => <option key={catalogValue(item)} value={catalogValue(item)}>{String(item.name || item.description)}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold text-[#39566F]">Departamento
              <select className={field} value={department} onChange={(event) => { setDepartment(event.target.value); setCity(""); }}>
                <option value="">Selecciona</option>
                {depOptions.map((item) => <option key={catalogValue(item)} value={catalogValue(item)}>{String(item.name_department || item.name)}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold text-[#39566F]">Municipio {country === "45" && "*"}
              <select className={field} value={city} onChange={(event) => { const value = event.target.value; setCity(value); const selected = cityOptions.find((item) => catalogValue(item) === value); if (selected) setDepartment(cityDepartment(selected)); }}>
                <option value="">Selecciona</option>
                {cityOptions.map((item) => <option key={catalogValue(item)} value={catalogValue(item)}>{cityLabel(item)}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold text-[#39566F]">Código postal
              <input className={field} value={postalCode} onChange={(event) => setPostalCode(event.target.value)} maxLength={20} />
            </label>
            <label className="space-y-1 text-xs font-semibold text-[#39566F] sm:col-span-2">Dirección
              <input className={field} value={address} onChange={(event) => setAddress(event.target.value)} maxLength={255} />
            </label>
            <label className="space-y-1 text-xs font-semibold text-[#39566F]">Teléfono
              <input className={field} value={mobile} onChange={(event) => setMobile(event.target.value)} maxLength={50} />
            </label>
          </div>
        </details>

        {message && <p role="alert" className="rounded-xl border border-[#E3A6AE] bg-[#FFF6F7] p-3 text-xs text-[#9B2C3F]">{message}</p>}
      </form>
    </Modal>
  );
}
