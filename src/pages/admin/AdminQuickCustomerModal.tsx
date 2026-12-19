import { useEffect, useMemo, useState } from "react";
import { UserPlus } from "lucide-react";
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

const fieldCls =
  "h-11 w-full rounded-xl border border-[#D9ECFA] bg-white px-3 text-sm text-[#102F4B] placeholder:text-[#8CA3B7] focus:border-[#246FC1] focus:outline-none focus:ring-2 focus:ring-[#246FC1]/15";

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
    row.name || row.description || row.document_name || row.country_name || row.name_city || row.name_department || row.id || ""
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

  useEffect(() => {
    if (!open) return;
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

  const dv = useMemo(() => (docType === "NIT" ? calcDv(docNumber) : ""), [docType, docNumber]);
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
    const cleanDni = docNumber.replace(/\D+/g, "");
    if (!cleanDni || !companyName.trim()) {
      inventoryToast.error("Datos incompletos", "Ingresa el nombre o razón social y el documento (solo dígitos).");
      return;
    }
    const idDocMatch = (catalogs?.identity_documents || []).find(
      (d) =>
        String(d.abbreviation || "").toUpperCase() === docType.toUpperCase() ||
        String(d.code || "") === (docType === "NIT" ? "31" : docType === "CC" ? "13" : "")
    );
    onConfirm({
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
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialCustomer ? "Editar datos del cliente" : "Crear cliente para facturar"}
      description="Se usará en esta factura y podrás reutilizarlo cuando emitas documentos."
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#D9ECFA] bg-white px-4 py-2.5 text-sm font-semibold text-[#39566F]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="quick-customer-form"
            className="inline-flex items-center gap-2 rounded-xl bg-[#246FC1] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1D5FA8]"
          >
            <UserPlus size={16} />
            {initialCustomer ? "Actualizar cliente" : "Usar este cliente"}
          </button>
        </div>
      }
    >
      <form id="quick-customer-form" onSubmit={handleSave} className="space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span className="text-xs font-bold uppercase tracking-wider text-[#6C8398]">Tipo de persona</span>
          <div className="inline-flex rounded-xl border border-[#D9ECFA] bg-[#F8FCFF] p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => { setPersonType("juridica"); setDocType("NIT"); }}
              className={`rounded-lg px-3.5 py-1.5 transition ${personType === "juridica" ? "bg-[#246FC1] text-white" : "text-[#39566F]"}`}
            >
              Persona jurídica
            </button>
            <button
              type="button"
              onClick={() => { setPersonType("natural"); setDocType("CC"); }}
              className={`rounded-lg px-3.5 py-1.5 transition ${personType === "natural" ? "bg-[#246FC1] text-white" : "text-[#39566F]"}`}
            >
              Persona natural
            </button>
          </div>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#39566F]">Tipo de documento</label>
            <SearchableSelect
              options={DOC_TYPES_FALLBACK}
              value={docType}
              onChange={setDocType}
              searchable={false}
              triggerClassName="h-11 leading-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#39566F]">
              Número sin puntos {dv ? <span className="text-[#246FC1] font-bold">· DV {dv}</span> : null}
            </label>
            <input
              className={fieldCls}
              value={docNumber}
              onChange={(e) => setDocNumber(e.target.value.replace(/\D+/g, ""))}
              placeholder={docType === "NIT" ? "901234567" : "1006116883"}
              inputMode="numeric"
              required
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-[#39566F]">
              {personType === "juridica" ? "Razón social" : "Nombre completo"}
            </label>
            <input
              className={fieldCls}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder={personType === "juridica" ? "Comercializadora Ejemplo S.A.S." : "Juan Pérez"}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#39566F]">Correo para factura electrónica</label>
            <input
              type="email"
              className={fieldCls}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="facturas@cliente.com"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#39566F]">Celular / Teléfono</label>
            <input
              className={fieldCls}
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="3001234567"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-[#39566F]">Dirección fiscal</label>
            <input
              className={fieldCls}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Cra 43A # 1-50"
            />
          </div>

          {accRegimeOptions.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Régimen IVA</label>
              <SearchableSelect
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
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Responsabilidad fiscal</label>
              <SearchableSelect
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
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Departamento</label>
              <SearchableSelect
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
              <label className="mb-1 block text-xs font-semibold text-[#39566F]">Ciudad / Municipio</label>
              <SearchableSelect
                options={cityOptions}
                value={cityId}
                onChange={setCityId}
                placeholder="Seleccionar ciudad"
                triggerClassName="h-11 leading-none"
              />
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}
