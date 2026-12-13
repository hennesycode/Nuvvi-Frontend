import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, CheckCircle2, Loader2, MapPin, ShieldCheck, User, X } from "lucide-react";
import apiClient from "@/api/client";
import { Button } from "@/components/ui/button";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/SearchableSelect";
import { toast } from "@/lib/notify";
import { cn } from "@/lib/utils";

export interface CommercialContact {
  id: string;
  tenant: number;
  contact_type: "customer" | "supplier" | "both";
  identity_document_id: string;
  identity_document_code: string;
  identity_document_name: string;
  dni: string;
  verification_digit: string;
  company_name: string;
  type_organization_id: 1 | 2;
  type_organization_label: string;
  email: string;
  mobile: string;
  country_id: string;
  country_name: string;
  department_id: string;
  department_name: string;
  city_id: string;
  city_name: string;
  address: string;
  postal_code: string;
  tax_regime_id: string;
  tax_regime_name: string;
  tax_level_id: string;
  tax_level_name: string;
  merchant_registration: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

type CatalogItem = Record<string, unknown>;

interface PortalCatalogs {
  countries: CatalogItem[];
  departments: CatalogItem[];
  cities: CatalogItem[];
  identity_documents: CatalogItem[];
  organization_types: CatalogItem[];
  accounting_regimes: CatalogItem[];
  fiscal_regimes: CatalogItem[];
}

const inputClass =
  "h-10 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] outline-none transition-all focus:border-[#246FC1] focus:ring-2 focus:ring-[#4F9FF0]/25";

function optId(item?: CatalogItem) {
  return String(item?.id ?? item?.value ?? item?.code ?? item?.uuid ?? "");
}

function optName(item?: CatalogItem) {
  return String(
    item?.name_city ??
      item?.name_department ??
      item?.country_name ??
      item?.document_name ??
      item?.name ??
      item?.label ??
      item?.description ??
      ""
  );
}

function optCode(item?: CatalogItem) {
  return String(item?.city_code ?? item?.code ?? item?.abbreviation ?? "");
}

function cityDeptId(item?: CatalogItem) {
  const dept = item?.department as CatalogItem | undefined;
  return String(dept?.id ?? item?.department_id ?? item?.departmentId ?? "");
}

function calculateNitDv(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 15);
  if (!digits) return "";
  const weights = [71, 67, 59, 53, 47, 43, 41, 37, 29, 23, 19, 17, 13, 7, 3];
  const padded = digits.padStart(15, "0");
  const total = padded.split("").reduce((sum, ch, idx) => sum + Number(ch) * weights[idx], 0);
  const rem = total % 11;
  return String(rem === 0 || rem === 1 ? rem : 11 - rem);
}

export function CommercialContactFormModal({
  initialContact,
  companyId,
  onClose,
  onSaved,
}: {
  initialContact?: CommercialContact | null;
  companyId?: string;
  onClose: () => void;
  onSaved?: (contact: CommercialContact) => void;
}) {
  const isEdit = Boolean(initialContact?.id);
  const queryClient = useQueryClient();

  const [identityDocumentId, setIdentityDocumentId] = useState(initialContact?.identity_document_id || "6");
  const [dni, setDni] = useState(initialContact?.dni || "");
  const [companyName, setCompanyName] = useState(initialContact?.company_name || "");
  const [typeOrgId, setTypeOrgId] = useState<1 | 2>(initialContact?.type_organization_id || 2);

  const [email, setEmail] = useState(initialContact?.email || "");
  const [mobile, setMobile] = useState(initialContact?.mobile || "");
  const [countryId, setCountryId] = useState(initialContact?.country_id || "45");
  const [departmentId, setDepartmentId] = useState(initialContact?.department_id || "");
  const [cityId, setCityId] = useState(initialContact?.city_id || "");
  const [address, setAddress] = useState(initialContact?.address || "");
  const [postalCode, setPostalCode] = useState(initialContact?.postal_code || "000000");

  const [taxRegimeId, setTaxRegimeId] = useState(initialContact?.tax_regime_id || "2");
  const [taxLevelId, setTaxLevelId] = useState(initialContact?.tax_level_id || "5");

  const catalogsQuery = useQuery({
    queryKey: ["portal-catalogs", companyId || "default"],
    staleTime: 5 * 60_000,
    queryFn: async () =>
      (
        await apiClient.get<PortalCatalogs>("/portal/catalogs/", {
          params: companyId ? { company_id: companyId } : undefined,
        })
      ).data,
  });

  const catalogs = catalogsQuery.data;

  const docOptions = useMemo<SearchableSelectOption[]>(
    () =>
      (catalogs?.identity_documents || []).map((d) => ({
        value: optId(d),
        label: optName(d),
        sublabel: optCode(d) ? `Código ${optCode(d)}` : undefined,
      })),
    [catalogs?.identity_documents]
  );

  const countryOptions = useMemo<SearchableSelectOption[]>(
    () =>
      (catalogs?.countries || []).map((c) => ({
        value: optId(c),
        label: optName(c),
      })),
    [catalogs?.countries]
  );

  const deptOptions = useMemo<SearchableSelectOption[]>(
    () =>
      (catalogs?.departments || []).map((d) => ({
        value: optId(d),
        label: optName(d),
      })),
    [catalogs?.departments]
  );

  const cityOptions = useMemo<SearchableSelectOption[]>(() => {
    const all = catalogs?.cities || [];
    const filtered = departmentId ? all.filter((c) => cityDeptId(c) === departmentId) : all;
    return filtered.map((c) => ({
      value: optId(c),
      label: optName(c),
      sublabel: optCode(c) ? `Cód. ${optCode(c)}` : undefined,
    }));
  }, [catalogs?.cities, departmentId]);

  const taxRegimeOptions = useMemo<SearchableSelectOption[]>(
    () =>
      (catalogs?.accounting_regimes || []).map((r) => ({
        value: optId(r),
        label: optName(r),
      })),
    [catalogs?.accounting_regimes]
  );

  const taxLevelOptions = useMemo<SearchableSelectOption[]>(
    () =>
      (catalogs?.fiscal_regimes || []).map((f) => ({
        value: optId(f),
        label: optName(f),
      })),
    [catalogs?.fiscal_regimes]
  );

  const selectedDoc = useMemo(
    () => (catalogs?.identity_documents || []).find((d) => optId(d) === identityDocumentId),
    [catalogs?.identity_documents, identityDocumentId]
  );

  const verificationDigit = useMemo(() => {
    const code = optCode(selectedDoc).toUpperCase();
    const name = optName(selectedDoc).toUpperCase();
    const applies =
      code === "31" ||
      code === "13" ||
      code === "NIT" ||
      code === "CC" ||
      identityDocumentId === "6" ||
      identityDocumentId === "3" ||
      name.includes("NIT") ||
      name.includes("CÉDULA") ||
      name.includes("CEDULA");
    return applies && dni.length >= 5 ? calculateNitDv(dni) : "";
  }, [selectedDoc, identityDocumentId, dni]);

  useEffect(() => {
    if (!initialContact && catalogs?.countries?.length && !countryId) {
      const col = catalogs.countries.find((c) => optName(c).toLowerCase().includes("colombia"));
      if (col) setCountryId(optId(col));
    }
  }, [catalogs?.countries, initialContact, countryId]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const selectedCity = (catalogs?.cities || []).find((c) => optId(c) === cityId);
      const selectedDept = (catalogs?.departments || []).find((d) => optId(d) === departmentId);
      const selectedCountry = (catalogs?.countries || []).find((c) => optId(c) === countryId);
      const selectedRegime = (catalogs?.accounting_regimes || []).find((r) => optId(r) === taxRegimeId);
      const selectedLevel = (catalogs?.fiscal_regimes || []).find((f) => optId(f) === taxLevelId);

      const payload = {
        ...(companyId ? { company_id: companyId } : {}),
        contact_type: "customer",
        identity_document_id: identityDocumentId,
        identity_document_code: optCode(selectedDoc),
        identity_document_name: optName(selectedDoc),
        dni: dni.replace(/\D/g, ""),
        verification_digit: verificationDigit,
        company_name: companyName.trim(),
        type_organization_id: typeOrgId,
        email: email.trim().toLowerCase(),
        mobile: mobile.trim(),
        country_id: countryId || "45",
        country_name: optName(selectedCountry) || "Colombia",
        department_id: departmentId,
        department_name: optName(selectedDept),
        city_id: cityId,
        city_name: optName(selectedCity),
        address: address.trim(),
        postal_code: postalCode.trim() || "000000",
        tax_regime_id: taxRegimeId || "2",
        tax_regime_name: optName(selectedRegime),
        tax_level_id: taxLevelId || "5",
        tax_level_name: optName(selectedLevel),
      };

      if (isEdit && initialContact) {
        return (await apiClient.patch<CommercialContact>(`/portal/contacts/${initialContact.id}/`, payload)).data;
      }
      return (await apiClient.post<CommercialContact>("/portal/contacts/", payload)).data;
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ["portal-contacts"] });
      toast.success(
        isEdit ? "Cliente actualizado" : "Cliente creado",
        `${saved.company_name} quedó listo para facturación.`
      );
      onSaved?.(saved);
      onClose();
    },
    onError: (err: any) => {
      const data = err?.response?.data;
      const msg =
        data?.dni?.[0] ||
        data?.city_id?.[0] ||
        data?.email?.[0] ||
        data?.detail ||
        "No se pudo guardar el cliente comercial.";
      toast.error("Revisa los datos", String(msg));
    },
  });

  const canSubmit =
    Boolean(identityDocumentId) &&
    dni.length >= 5 &&
    companyName.trim().length >= 2 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) &&
    (countryId !== "45" || Boolean(cityId));

  return createPortal(
    <div
      className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-[#102F4B]/45 p-4 backdrop-blur-sm"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#D9ECFA] bg-white p-5 shadow-2xl sm:p-6"
      >
        <div className="mb-5 flex items-start justify-between gap-4 border-b border-[#EEF6FC] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#246FC1]">
              <Building2 size={20} />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#102F4B]">
                {isEdit ? `Editar cliente · ${initialContact?.company_name}` : "Nuevo cliente comercial"}
              </h2>
              <p className="text-xs text-[#6C8398]">
                Información del comprador para facturación electrónica DIAN
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-xl p-2 text-[#6C8398] hover:bg-[#F8FCFF] hover:text-[#102F4B]"
          >
            <X size={18} />
          </button>
        </div>

        <form
          className="space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit) saveMutation.mutate();
          }}
        >
          {/* Sección 1: Identificación */}
          <div className="space-y-3 rounded-2xl border border-[#EEF6FC] bg-[#F8FCFF]/60 p-4">
            <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#246FC1]">
              <User size={14} /> 1. Identificación
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#39566F]">
                  Tipo de identificación <span className="text-[#C94455]">*</span>
                </label>
                <SearchableSelect
                  options={docOptions}
                  value={identityDocumentId}
                  onChange={setIdentityDocumentId}
                  loading={catalogsQuery.isLoading}
                  placeholder="Selecciona tipo de documento"
                  searchPlaceholder="Buscar documento..."
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#39566F]">
                  Tipo de persona <span className="text-[#C94455]">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#D9ECFA] bg-white p-1">
                  {([
                    [2, "Persona Natural"],
                    [1, "Persona Jurídica"],
                  ] as const).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setTypeOrgId(val)}
                      className={cn(
                        "h-8 rounded-lg text-xs font-bold transition-all",
                        typeOrgId === val
                          ? "bg-[#246FC1] text-white shadow-sm"
                          : "text-[#39566F] hover:text-[#102F4B]"
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#39566F]">
                  Número de identificación (sin DV) <span className="text-[#C94455]">*</span>
                </label>
                <div className="flex gap-2">
                  <input
                    required
                    inputMode="numeric"
                    value={dni}
                    onChange={(e) => setDni(e.target.value.replace(/\D/g, "").slice(0, 15))}
                    placeholder="Ej. 900123456"
                    className={inputClass}
                  />
                  {verificationDigit && (
                    <div
                      title="Dígito de verificación calculado (Módulo 11)"
                      className="flex h-10 w-14 shrink-0 items-center justify-center rounded-xl border border-[#D9ECFA] bg-[#E8F0FE] text-xs font-extrabold text-[#246FC1]"
                    >
                      DV {verificationDigit}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#39566F]">
                  Nombre o razón social <span className="text-[#C94455]">*</span>
                </label>
                <input
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Ej. Empresa ABC SAS"
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          {/* Sección 2: Información de contacto */}
          <div className="space-y-3 rounded-2xl border border-[#EEF6FC] bg-[#F8FCFF]/60 p-4">
            <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#246FC1]">
              <MapPin size={14} /> 2. Información de contacto
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#39566F]">
                  Correo electrónico <span className="text-[#C94455]">*</span>
                </label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="facturacion@cliente.com"
                  className={inputClass}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#39566F]">Teléfono / Celular</label>
                <input
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="Ej. 3001234567"
                  className={inputClass}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#39566F]">País</label>
                <SearchableSelect
                  options={countryOptions}
                  value={countryId}
                  onChange={setCountryId}
                  loading={catalogsQuery.isLoading}
                  placeholder="Colombia"
                  searchPlaceholder="Buscar país..."
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#39566F]">Departamento</label>
                <SearchableSelect
                  options={deptOptions}
                  value={departmentId}
                  onChange={(val) => {
                    setDepartmentId(val);
                    setCityId("");
                  }}
                  loading={catalogsQuery.isLoading}
                  placeholder="Todos los departamentos"
                  searchPlaceholder="Buscar departamento..."
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#39566F]">
                  Municipio {countryId === "45" && <span className="text-[#C94455]">*</span>}
                </label>
                <SearchableSelect
                  options={cityOptions}
                  value={cityId}
                  onChange={setCityId}
                  loading={catalogsQuery.isLoading}
                  placeholder="Selecciona municipio"
                  searchPlaceholder="Buscar municipio..."
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#39566F]">Código postal</label>
                <input
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="000000"
                  className={inputClass}
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-bold text-[#39566F]">Dirección</label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Ej. Cra 15 # 80-40"
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          {/* Sección 3: Información tributaria */}
          <div className="space-y-3 rounded-2xl border border-[#EEF6FC] bg-[#F8FCFF]/60 p-4">
            <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#246FC1]">
              <ShieldCheck size={14} /> 3. Información tributaria
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#39566F]">Régimen fiscal</label>
                <SearchableSelect
                  options={taxRegimeOptions}
                  value={taxRegimeId}
                  onChange={setTaxRegimeId}
                  loading={catalogsQuery.isLoading}
                  placeholder="No responsable de IVA"
                  searchPlaceholder="Buscar régimen..."
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#39566F]">Responsabilidad tributaria</label>
                <SearchableSelect
                  options={taxLevelOptions}
                  value={taxLevelId}
                  onChange={setTaxLevelId}
                  loading={catalogsQuery.isLoading}
                  placeholder="No aplica"
                  searchPlaceholder="Buscar responsabilidad..."
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#EEF6FC] pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="rounded-xl border-[#D9ECFA] bg-white text-[#39566F] hover:bg-[#F8FCFF]"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={!canSubmit || saveMutation.isPending}
              className="gap-2 rounded-xl bg-[#246FC1] text-white hover:bg-[#1D5FA8]"
            >
              {saveMutation.isPending ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Guardando...
                </>
              ) : (
                <>
                  <CheckCircle2 size={16} />
                  {isEdit ? "Guardar cambios" : "Guardar cliente"}
                </>
              )}
            </Button>
          </div>
        </form>
      </section>
    </div>,
    document.body
  );
}
