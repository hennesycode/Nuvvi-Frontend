import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Building2, CheckCircle2, MapPin, Mail, UserPlus } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { SearchableSelect, type SearchableSelectOption } from "@/components/ui/SearchableSelect";
import type {
  AdminCompanyCatalogs,
  MatiasCatalogOptionRow,
  PlatformClientOption,
} from "@/services/platformInvoicingApi";
import { inventoryToast } from "@/pages/portal/inventoryToast";

const DOC_TYPES_FALLBACK: SearchableSelectOption[] = [
  { value: "NIT", label: "NIT", sublabel: "Persona jurídica / Empresa" },
  { value: "CC", label: "Cédula de ciudadanía", sublabel: "CC" },
  { value: "CE", label: "Cédula de extranjería", sublabel: "CE" },
  { value: "PP", label: "Pasaporte", sublabel: "PP" },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const baseFieldCls =
  "admin-control min-h-[44px] w-full rounded-xl border bg-white px-3 text-base text-[#102F4B] placeholder:text-[#8CA3B7] transition-colors focus:outline-none focus:ring-2 sm:text-sm";
const validBorderCls = "border-[#D9ECFA] focus:border-[#246FC1] focus:ring-[#246FC1]/15";
const okBorderCls = "border-[#178C68]/70 focus:border-[#178C68] focus:ring-[#178C68]/15";
const errBorderCls = "border-[#C94455] bg-[#FFF7F8] focus:border-[#C94455] focus:ring-[#C94455]/15";

function calcDv(digits: string): string {
  const clean = digits.replace(/\D/g, "");
  if (!clean || clean.length > 15) return "";
  const weights = [71, 67, 59, 53, 47, 43, 41, 37, 29, 23, 19, 17, 13, 7, 3];
  const padded = clean.padStart(15, "0");
  const total = padded.split("").reduce((sum, ch, idx) => sum + Number(ch) * weights[idx], 0);
  const rem = total % 11;
  return String(rem === 0 || rem === 1 ? rem : 11 - rem);
}

function rowLabel(row: MatiasCatalogOptionRow) {
  return String(
    row.name ||
      row.description ||
      row.document_name ||
      row.country_name ||
      row.name_city ||
      row.name_department ||
      row.id ||
      ""
  ).trim();
}

function toOptions(rows?: MatiasCatalogOptionRow[]): SearchableSelectOption[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r) => r && r.id !== undefined && r.id !== null && String(r.id) !== "")
    .map((r) => ({
      value: String(r.id),
      label: rowLabel(r),
      sublabel: r.code || r.abbreviation ? `Código ${r.code || r.abbreviation}` : undefined,
      keywords: `${r.code || ""} ${r.abbreviation || ""} ${rowLabel(r)}`,
    }));
}

type FieldKey = "docNumber" | "companyName" | "email" | "mobile" | "address";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-[#9B2C3F]">
      <AlertCircle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>
        <span className="sr-only">Error: </span>
        {message}
      </span>
    </p>
  );
}

export function AdminQuickCustomerModal({
  open,
  catalogs,
  initialCustomer,
  onClose,
  onConfirm,
}: {
  open: boolean;
  catalogs?: AdminCompanyCatalogs;
  initialCustomer?: PlatformClientOption | null;
  onClose: () => void;
  onConfirm: (customer: PlatformClientOption) => void;
}) {
  const [personType, setPersonType] = useState<"juridica" | "natural">("juridica");
  const [docType, setDocType] = useState("NIT");
  const [docNumber, setDocNumber] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [address, setAddress] = useState("");
  const [taxRegimeId, setTaxRegimeId] = useState("2");
  const [taxLevelId, setTaxLevelId] = useState("5");
  const [departmentId, setDepartmentId] = useState("");
  const [cityId, setCityId] = useState("");
  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);

  const docNumberRef = useRef<HTMLInputElement>(null);
  const companyNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const mobileRef = useRef<HTMLInputElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTouched({});
    setSubmitted(false);
    if (initialCustomer) {
      setPersonType(initialCustomer.type_organization_id === 2 ? "natural" : "juridica");
      setDocType(initialCustomer.identity_document_code || "NIT");
      setDocNumber((initialCustomer.dni || "").replace(/\D+/g, ""));
      setCompanyName(initialCustomer.company_name || "");
      setEmail(initialCustomer.email || "");
      setMobile(initialCustomer.mobile || "");
      setAddress(initialCustomer.address || "");
      setTaxRegimeId(initialCustomer.tax_regime_id || "2");
      setTaxLevelId(initialCustomer.tax_level_id || "5");
      setDepartmentId(initialCustomer.department_id || "");
      setCityId(initialCustomer.city_id || "");
    } else {
      setPersonType("juridica");
      setDocType("NIT");
      setDocNumber("");
      setCompanyName("");
      setEmail("");
      setMobile("");
      setAddress("");
      setTaxRegimeId("2");
      setTaxLevelId("5");
      setDepartmentId("");
      setCityId("");
    }
  }, [open, initialCustomer]);

  const cleanDni = docNumber.replace(/\D+/g, "");
  const cleanMobile = mobile.replace(/\D+/g, "");
  const dv = useMemo(() => (docType === "NIT" ? calcDv(cleanDni) : ""), [docType, cleanDni]);

  const errors = useMemo<Partial<Record<FieldKey, string>>>(() => {
    const out: Partial<Record<FieldKey, string>> = {};
    if (!cleanDni) {
      out.docNumber = "Ingresa el número de documento (solo dígitos, sin puntos ni guiones).";
    } else if (docType === "NIT" && (cleanDni.length < 5 || cleanDni.length > 15)) {
      out.docNumber = "El NIT debe tener entre 5 y 15 dígitos antes del DV.";
    } else if (cleanDni.length < 4 || cleanDni.length > 20) {
      out.docNumber = "El documento debe tener entre 4 y 20 dígitos.";
    }

    const trimmedName = companyName.trim();
    if (!trimmedName) {
      out.companyName = personType === "juridica" ? "Ingresa la razón social de la empresa." : "Ingresa el nombre completo del cliente.";
    } else if (trimmedName.length < 2) {
      out.companyName = "Escribe al menos 2 caracteres.";
    } else if (trimmedName.length > 255) {
      out.companyName = "Máximo 255 caracteres permitidos.";
    }

    const trimmedEmail = email.trim();
    if (trimmedEmail && !EMAIL_RE.test(trimmedEmail)) {
      out.email = "Ingresa un correo válido, por ejemplo facturas@empresa.com.";
    }

    if (mobile.trim() && (cleanMobile.length < 7 || cleanMobile.length > 15)) {
      out.mobile = "Ingresa un teléfono válido entre 7 y 15 dígitos.";
    }

    if (address.trim().length > 255) {
      out.address = "La dirección no puede superar 255 caracteres.";
    }

    return out;
  }, [address, cleanDni, cleanMobile.length, companyName, docType, email, mobile, personType]);

  const showErr = (field: FieldKey) => Boolean((submitted || touched[field]) && errors[field]);
  const showOk = (field: FieldKey, value: string) => Boolean((touched[field] || submitted) && value.trim() && !errors[field]);
  const fieldTone = (field: FieldKey, value: string) =>
    showErr(field) ? errBorderCls : showOk(field, value) ? okBorderCls : validBorderCls;

  const markTouched = (field: FieldKey) => setTouched((prev) => ({ ...prev, [field]: true }));

  const accRegimeOptions = useMemo(() => toOptions(catalogs?.accounting_regimes), [catalogs?.accounting_regimes]);
  const fiscalRegimeOptions = useMemo(() => toOptions(catalogs?.fiscal_regimes), [catalogs?.fiscal_regimes]);
  const deptOptions = useMemo(() => toOptions(catalogs?.departments), [catalogs?.departments]);
  const cityOptions = useMemo(() => {
    const raw = catalogs?.cities || [];
    const filtered = departmentId
      ? raw.filter((c) => {
          const dId = c.department_id ?? c.department?.id;
          return dId === undefined || dId === null || String(dId) === departmentId;
        })
      : raw;
    return toOptions(filtered);
  }, [catalogs?.cities, departmentId]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);

    const firstInvalid: Array<[FieldKey, React.RefObject<HTMLInputElement>]> = [
      ["docNumber", docNumberRef],
      ["companyName", companyNameRef],
      ["email", emailRef],
      ["mobile", mobileRef],
      ["address", addressRef],
    ];
    const hit = firstInvalid.find(([key]) => Boolean(errors[key]));
    if (hit) {
      hit[1].current?.focus();
      inventoryToast.warning("Revisa los datos del cliente", errors[hit[0]] || "Hay campos por corregir.");
      return;
    }

    const idDocMatch = (catalogs?.identity_documents || []).find(
      (d) =>
        String(d.abbreviation || "").toUpperCase() === docType.toUpperCase() ||
        String(d.code || "") === (docType === "NIT" ? "31" : docType === "CC" ? "13" : "")
    );
    const saved: PlatformClientOption = {
      key: initialCustomer?.key || `custom:${cleanDni}`,
      source: "custom",
      company_name: companyName.trim(),
      dni: cleanDni,
      verification_digit: dv,
      email: email.trim(),
      mobile: mobile.trim(),
      address: address.trim(),
      identity_document_id: idDocMatch?.id ? String(idDocMatch.id) : initialCustomer?.identity_document_id || "",
      identity_document_code: docType,
      type_organization_id: personType === "juridica" ? 1 : 2,
      tax_regime_id: taxRegimeId || "2",
      tax_level_id: taxLevelId || "5",
      country_id: "45",
      department_id: departmentId,
      city_id: cityId,
    };

    onConfirm(saved);
    if (!saved.email) {
      inventoryToast.info(
        initialCustomer ? "Cliente actualizado sin correo" : "Cliente agregado sin correo",
        "Podrás guardar el borrador, pero te recomendamos añadir correo para enviar PDF y XML."
      );
    } else {
      inventoryToast.success(
        initialCustomer ? "Cliente actualizado" : "Cliente listo para facturar",
        `${saved.company_name} (${saved.identity_document_code} ${saved.dni}${saved.verification_digit ? `-${saved.verification_digit}` : ""}).`
      );
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialCustomer ? "Editar datos del cliente" : "Crear cliente para facturar"}
      description="Los campos marcados con * son obligatorios. Se usará en esta factura y podrás editarlo antes de emitir."
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-[#D9ECFA] bg-white px-4 py-2 text-sm font-semibold text-[#39566F] transition hover:bg-[#F8FCFF]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="quick-customer-form"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#246FC1] px-5 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D5FA8]"
          >
            <UserPlus size={16} aria-hidden="true" />
            {initialCustomer ? "Actualizar cliente" : "Usar este cliente"}
          </button>
        </div>
      }
    >
      <form id="quick-customer-form" onSubmit={handleSave} noValidate className="space-y-5">
        {/* Identificación */}
        <fieldset className="space-y-3.5 rounded-2xl border border-[#E6F1FA] bg-[#FBFDFE] p-4">
          <legend className="flex items-center gap-1.5 px-1.5 text-xs font-bold uppercase tracking-wider text-[#246FC1]">
            <Building2 size={14} aria-hidden="true" />
            Identificación del cliente
          </legend>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs font-semibold text-[#39566F]">Tipo de persona</span>
            <div role="radiogroup" aria-label="Tipo de persona" className="inline-flex rounded-xl border border-[#D9ECFA] bg-white p-1 text-xs font-semibold">
              <button
                type="button"
                role="radio"
                aria-checked={personType === "juridica"}
                onClick={() => { setPersonType("juridica"); setDocType("NIT"); }}
                className={`min-h-[36px] flex-1 rounded-lg px-3.5 py-1.5 transition sm:flex-none ${
                  personType === "juridica" ? "bg-[#246FC1] text-white shadow-sm" : "text-[#39566F] hover:bg-[#F1F8FF]"
                }`}
              >
                Persona jurídica
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={personType === "natural"}
                onClick={() => { setPersonType("natural"); setDocType("CC"); }}
                className={`min-h-[36px] flex-1 rounded-lg px-3.5 py-1.5 transition sm:flex-none ${
                  personType === "natural" ? "bg-[#246FC1] text-white shadow-sm" : "text-[#39566F] hover:bg-[#F1F8FF]"
                }`}
              >
                Persona natural
              </button>
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label htmlFor="qc-doc-type" className="mb-1 block text-xs font-semibold text-[#39566F]">
                Tipo de documento
              </label>
              <SearchableSelect
                id="qc-doc-type"
                options={DOC_TYPES_FALLBACK}
                value={docType}
                onChange={setDocType}
                searchable={false}
                triggerClassName="h-11 leading-none"
              />
            </div>
            <div className="sm:col-span-7">
              <label htmlFor="qc-doc-number" className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#39566F]">
                <span>
                  Número sin puntos <span aria-hidden="true" className="text-[#C94455]">*</span>
                </span>
                {dv && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] px-2 py-0.5 text-[11px] font-bold text-[#246FC1]">
                    <CheckCircle2 size={11} aria-hidden="true" /> DV calculado: {dv}
                  </span>
                )}
              </label>
              <input
                ref={docNumberRef}
                id="qc-doc-number"
                name="docNumber"
                className={`${baseFieldCls} ${fieldTone("docNumber", docNumber)}`}
                value={docNumber}
                onChange={(e) => setDocNumber(e.target.value.replace(/\D+/g, ""))}
                onBlur={() => markTouched("docNumber")}
                placeholder={docType === "NIT" ? "Ej. 901234567" : "Ej. 1006116883"}
                inputMode="numeric"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                data-custom-invalid={showErr("docNumber") ? "true" : undefined}
                aria-invalid={showErr("docNumber") ? "true" : "false"}
                aria-describedby={showErr("docNumber") ? "qc-doc-number-hint qc-doc-number-error" : "qc-doc-number-hint"}
                required
              />
              <span id="qc-doc-number-hint" className="mt-1 block text-[11px] text-[#6C8398]">
                Solo dígitos; el dígito de verificación del NIT se calcula automáticamente.
              </span>
              <FieldError id="qc-doc-number-error" message={showErr("docNumber") ? errors.docNumber : undefined} />
            </div>

            <div className="sm:col-span-12">
              <label htmlFor="qc-company-name" className="mb-1 block text-xs font-semibold text-[#39566F]">
                {personType === "juridica" ? "Razón social" : "Nombre completo"}{" "}
                <span aria-hidden="true" className="text-[#C94455]">*</span>
              </label>
              <input
                ref={companyNameRef}
                id="qc-company-name"
                name="companyName"
                className={`${baseFieldCls} ${fieldTone("companyName", companyName)}`}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                onBlur={() => markTouched("companyName")}
                placeholder={personType === "juridica" ? "Comercializadora Ejemplo S.A.S." : "Juan Pérez Gómez"}
                autoComplete="name"
                maxLength={255}
                data-custom-invalid={showErr("companyName") ? "true" : undefined}
                aria-invalid={showErr("companyName") ? "true" : "false"}
                aria-describedby={showErr("companyName") ? "qc-company-name-error" : undefined}
                required
              />
              <FieldError id="qc-company-name-error" message={showErr("companyName") ? errors.companyName : undefined} />
            </div>
          </div>
        </fieldset>

        {/* Contacto */}
        <fieldset className="space-y-3.5 rounded-2xl border border-[#E6F1FA] bg-[#FBFDFE] p-4">
          <legend className="flex items-center gap-1.5 px-1.5 text-xs font-bold uppercase tracking-wider text-[#246FC1]">
            <Mail size={14} aria-hidden="true" />
            Contacto y envío de factura
          </legend>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="qc-email" className="mb-1 block text-xs font-semibold text-[#39566F]">
                Correo electrónico
              </label>
              <input
                ref={emailRef}
                id="qc-email"
                name="email"
                type="email"
                className={`${baseFieldCls} ${fieldTone("email", email)}`}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => markTouched("email")}
                placeholder="facturas@cliente.com"
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                data-custom-invalid={showErr("email") ? "true" : undefined}
                aria-invalid={showErr("email") ? "true" : "false"}
                aria-describedby={showErr("email") ? "qc-email-hint qc-email-error" : "qc-email-hint"}
              />
              <span id="qc-email-hint" className="mt-1 block text-[11px] text-[#6C8398]">
                Recomendado para entregar el PDF y XML de la factura DIAN.
              </span>
              <FieldError id="qc-email-error" message={showErr("email") ? errors.email : undefined} />
            </div>

            <div>
              <label htmlFor="qc-mobile" className="mb-1 block text-xs font-semibold text-[#39566F]">
                Celular / Teléfono
              </label>
              <input
                ref={mobileRef}
                id="qc-mobile"
                name="mobile"
                type="tel"
                className={`${baseFieldCls} ${fieldTone("mobile", mobile)}`}
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                onBlur={() => markTouched("mobile")}
                placeholder="3001234567"
                inputMode="tel"
                autoComplete="tel"
                data-custom-invalid={showErr("mobile") ? "true" : undefined}
                aria-invalid={showErr("mobile") ? "true" : "false"}
                aria-describedby={showErr("mobile") ? "qc-mobile-error" : undefined}
              />
              <FieldError id="qc-mobile-error" message={showErr("mobile") ? errors.mobile : undefined} />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="qc-address" className="mb-1 block text-xs font-semibold text-[#39566F]">
                Dirección fiscal
              </label>
              <input
                ref={addressRef}
                id="qc-address"
                name="address"
                className={`${baseFieldCls} ${fieldTone("address", address)}`}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                onBlur={() => markTouched("address")}
                placeholder="Cra 43A # 1-50, Oficina 402"
                autoComplete="street-address"
                maxLength={255}
                data-custom-invalid={showErr("address") ? "true" : undefined}
                aria-invalid={showErr("address") ? "true" : "false"}
                aria-describedby={showErr("address") ? "qc-address-error" : undefined}
              />
              <FieldError id="qc-address-error" message={showErr("address") ? errors.address : undefined} />
            </div>
          </div>
        </fieldset>

        {/* Perfil fiscal y ubicación (solo si el catálogo trajo opciones) */}
        {(accRegimeOptions.length > 0 || fiscalRegimeOptions.length > 0 || deptOptions.length > 0 || cityOptions.length > 0) && (
          <fieldset className="space-y-3.5 rounded-2xl border border-[#E6F1FA] bg-[#FBFDFE] p-4">
            <legend className="flex items-center gap-1.5 px-1.5 text-xs font-bold uppercase tracking-wider text-[#246FC1]">
              <MapPin size={14} aria-hidden="true" />
              Perfil fiscal y ubicación
            </legend>

            <div className="grid gap-3.5 sm:grid-cols-2">
              {accRegimeOptions.length > 0 && (
                <div>
                  <label htmlFor="qc-tax-regime" className="mb-1 block text-xs font-semibold text-[#39566F]">
                    Régimen IVA
                  </label>
                  <SearchableSelect
                    id="qc-tax-regime"
                    options={accRegimeOptions}
                    value={taxRegimeId}
                    onChange={setTaxRegimeId}
                    placeholder="Seleccionar régimen"
                    triggerClassName="h-11 leading-none"
                  />
                </div>
              )}
              {fiscalRegimeOptions.length > 0 && (
                <div>
                  <label htmlFor="qc-tax-level" className="mb-1 block text-xs font-semibold text-[#39566F]">
                    Responsabilidad fiscal
                  </label>
                  <SearchableSelect
                    id="qc-tax-level"
                    options={fiscalRegimeOptions}
                    value={taxLevelId}
                    onChange={setTaxLevelId}
                    placeholder="Seleccionar responsabilidad"
                    triggerClassName="h-11 leading-none"
                  />
                </div>
              )}
              {deptOptions.length > 0 && (
                <div>
                  <label htmlFor="qc-department" className="mb-1 block text-xs font-semibold text-[#39566F]">
                    Departamento
                  </label>
                  <SearchableSelect
                    id="qc-department"
                    options={deptOptions}
                    value={departmentId}
                    onChange={(v) => { setDepartmentId(v); setCityId(""); }}
                    placeholder="Seleccionar departamento"
                    triggerClassName="h-11 leading-none"
                  />
                </div>
              )}
              {cityOptions.length > 0 && (
                <div>
                  <label htmlFor="qc-city" className="mb-1 block text-xs font-semibold text-[#39566F]">
                    Ciudad / Municipio
                  </label>
                  <SearchableSelect
                    id="qc-city"
                    options={cityOptions}
                    value={cityId}
                    onChange={setCityId}
                    placeholder="Seleccionar ciudad"
                    triggerClassName="h-11 leading-none"
                  />
                </div>
              )}
            </div>
          </fieldset>
        )}
      </form>
    </Modal>
  );
}
